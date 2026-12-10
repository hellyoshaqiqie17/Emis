import crypto from "node:crypto";
import { getAuthSecretKey } from "@/lib/auth";
import { todayIsoDate } from "@/lib/phase1-constants";

export const QR_TOKEN_PREFIX = "EMISQR1";
export const STUDENT_QR_PREFIX = "EMISSTU1";
export const STUDENT_STATIC_QR_PREFIX = "EMISSTU2";
export const QR_ROTATION_SECONDS = 10;
export const QR_GRACE_WINDOW_MS = 3_000;
export const QR_AUTO_CHECKOUT_COOLDOWN_MS = 15 * 60 * 1000;

export type StudentQrIdentity = {
  id: number;
  schoolId: number;
  tokenVersion: number;
};

export type StudentStaticQrIdentity = {
  id: number;
  schoolId: number;
};

export type SignedStaticStudentQr = {
  token: string;
  cardPin: string;
};

export type ParsedStudentQrInput =
  | {
      kind: "STUDENT_STATIC_QR";
      userId: number;
      sig: string;
    }
  | {
      kind: "STUDENT_QR";
      userId: number;
      dateCompact: string; // YYYYMMDD
      dateIso: string; // YYYY-MM-DD
      slot: number;
      sig: string;
    };

export type QrSessionCryptoInput = {
  id: number;
  schoolId: number;
  date: string;
  sessionCode: string;
  dailySecret: string;
  rotationSeconds: number;
  status: string;
};

export type SignedQrWindow = {
  slot: number;
  token: string;
  pin: string;
  validFromMs: number;
  expiresAtMs: number;
};

export type ParsedQrInput =
  | {
      kind: "QR";
      sessionCode: string;
      slot: number;
      sig: string;
    }
  | {
      kind: "PIN";
      pin: string;
    };

export type QrVerifyResult =
  | { ok: true; slot: number }
  | {
      ok: false;
      code:
        | "SESSION_PAUSED"
        | "SESSION_CLOSED"
        | "WRONG_DATE"
        | "EXPIRED_QR"
        | "INVALID_SIG";
      message: string;
    };

function resolveServerSecret(overrideSecret?: string): string {
  if (overrideSecret && overrideSecret.length >= 16) {
    return overrideSecret;
  }
  return Buffer.from(getAuthSecretKey()).toString("utf8");
}

export function generateDailyQrSecret(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generateQrSessionCode(isoDate: string): string {
  const compact = isoDate.replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `QRS-${compact}-${rand}`;
}

export function getQrSlot(
  nowMs: number = Date.now(),
  rotationSeconds: number = QR_ROTATION_SECONDS,
): number {
  const periodMs = Math.max(5, rotationSeconds) * 1000;
  return Math.floor(nowMs / periodMs);
}

export function getSlotBounds(
  slot: number,
  rotationSeconds: number = QR_ROTATION_SECONDS,
): { validFromMs: number; expiresAtMs: number } {
  const periodMs = Math.max(5, rotationSeconds) * 1000;
  const validFromMs = slot * periodMs;
  return {
    validFromMs,
    expiresAtMs: validFromMs + periodMs,
  };
}

function computeSlotDigest(
  session: QrSessionCryptoInput,
  slot: number,
  serverSecret?: string,
): Buffer {
  const key = `${resolveServerSecret(serverSecret)}:${session.dailySecret}`;
  const payload = [
    QR_TOKEN_PREFIX,
    session.id,
    session.schoolId,
    session.date,
    session.sessionCode,
    slot,
  ].join("|");
  return crypto.createHmac("sha256", key).update(payload).digest();
}

export function signQrSlot(
  session: QrSessionCryptoInput,
  slot: number,
  serverSecret?: string,
): SignedQrWindow {
  const digest = computeSlotDigest(session, slot, serverSecret);
  const sigHex = digest.subarray(0, 12).toString("hex"); // 24 hex chars (96-bit MAC)
  const pinNum = (digest.readUInt32BE(28) & 0x7fffffff) % 1_000_000;
  const pin = String(pinNum).padStart(6, "0");
  const { validFromMs, expiresAtMs } = getSlotBounds(slot, session.rotationSeconds);
  return {
    slot,
    token: `${QR_TOKEN_PREFIX}.${session.sessionCode}.${slot}.${sigHex}`,
    pin,
    validFromMs,
    expiresAtMs,
  };
}

export function buildRotatingQrPayload(
  session: QrSessionCryptoInput,
  nowMs: number = Date.now(),
  serverSecret?: string,
): {
  serverNowMs: number;
  rotationSeconds: number;
  current: SignedQrWindow;
  next: SignedQrWindow;
} {
  const rotationSeconds = Math.max(5, session.rotationSeconds || QR_ROTATION_SECONDS);
  const currentSlot = getQrSlot(nowMs, rotationSeconds);
  return {
    serverNowMs: nowMs,
    rotationSeconds,
    current: signQrSlot(session, currentSlot, serverSecret),
    next: signQrSlot(session, currentSlot + 1, serverSecret),
  };
}

export function parseQrScanInput(raw: string): ParsedQrInput | null {
  const cleaned = typeof raw === "string" ? raw.trim() : "";
  if (!cleaned || cleaned.length > 160) return null;

  if (/^\d{6}$/.test(cleaned)) {
    return { kind: "PIN", pin: cleaned };
  }

  const parts = cleaned.split(".");
  if (parts.length !== 4 || parts[0] !== QR_TOKEN_PREFIX) {
    return null;
  }

  const [, sessionCode, slotRaw, sig] = parts;
  if (!/^[A-Z0-9-]{8,32}$/.test(sessionCode)) return null;
  if (!/^\d{5,14}$/.test(slotRaw)) return null;
  if (!/^[0-9a-f]{24}$/i.test(sig)) return null;

  const slot = Number(slotRaw);
  if (!Number.isSafeInteger(slot) || slot <= 0) return null;

  return {
    kind: "QR",
    sessionCode,
    slot,
    sig: sig.toLowerCase(),
  };
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkSessionActiveAndToday(
  session: QrSessionCryptoInput,
  nowMs: number,
): QrVerifyResult | null {
  if (session.status === "PAUSED") {
    return {
      ok: false,
      code: "SESSION_PAUSED",
      message: "Sesi presensi QR sedang dijeda oleh guru/admin.",
    };
  }
  if (session.status !== "ACTIVE") {
    return {
      ok: false,
      code: "SESSION_CLOSED",
      message: "Sesi presensi QR sudah ditutup.",
    };
  }
  const today = todayIsoDate(new Date(nowMs));
  if (session.date !== today) {
    return {
      ok: false,
      code: "WRONG_DATE",
      message:
        "QR Code ini bukan untuk tanggal hari ini. Minta guru/admin generate QR harian yang baru.",
    };
  }
  return null;
}

export function verifyQrSlotToken(params: {
  session: QrSessionCryptoInput;
  slot: number;
  sig: string;
  nowMs?: number;
  graceWindowMs?: number;
  serverSecret?: string;
}): QrVerifyResult {
  const nowMs = params.nowMs ?? Date.now();
  const graceMs = params.graceWindowMs ?? QR_GRACE_WINDOW_MS;
  const sessionErr = checkSessionActiveAndToday(params.session, nowMs);
  if (sessionErr) return sessionErr;

  const rotationSeconds = Math.max(5, params.session.rotationSeconds || QR_ROTATION_SECONDS);
  const periodMs = rotationSeconds * 1000;
  const nowSlot = getQrSlot(nowMs, rotationSeconds);

  if (params.slot > nowSlot) {
    return {
      ok: false,
      code: "INVALID_SIG",
      message: "Token QR belum berlaku atau tidak valid.",
    };
  }

  if (params.slot < nowSlot - 1) {
    return {
      ok: false,
      code: "EXPIRED_QR",
      message:
        "QR Code sudah kedaluwarsa (berganti tiap 10 detik). Scan langsung dari layar guru/kiosk, bukan dari screenshot.",
    };
  }

  if (params.slot === nowSlot - 1) {
    const slotEndMs = (params.slot + 1) * periodMs;
    if (nowMs - slotEndMs > graceMs) {
      return {
        ok: false,
        code: "EXPIRED_QR",
        message:
          "QR Code sudah kedaluwarsa (berganti tiap 10 detik). Scan langsung dari layar guru/kiosk, bukan dari screenshot.",
      };
    }
  }

  const expected = signQrSlot(params.session, params.slot, params.serverSecret);
  const expectedSig = expected.token.split(".")[3] ?? "";
  if (!safeEqualStrings(expectedSig, params.sig.toLowerCase())) {
    return {
      ok: false,
      code: "INVALID_SIG",
      message: "Tanda tangan QR tidak valid atau sesi telah diputar ulang oleh guru/admin.",
    };
  }

  return { ok: true, slot: params.slot };
}

export function verifyQrPin(params: {
  session: QrSessionCryptoInput;
  pin: string;
  nowMs?: number;
  graceWindowMs?: number;
  serverSecret?: string;
}): QrVerifyResult {
  const nowMs = params.nowMs ?? Date.now();
  const graceMs = params.graceWindowMs ?? QR_GRACE_WINDOW_MS;
  const sessionErr = checkSessionActiveAndToday(params.session, nowMs);
  if (sessionErr) return sessionErr;

  const rotationSeconds = Math.max(5, params.session.rotationSeconds || QR_ROTATION_SECONDS);
  const periodMs = rotationSeconds * 1000;
  const nowSlot = getQrSlot(nowMs, rotationSeconds);

  const cur = signQrSlot(params.session, nowSlot, params.serverSecret);
  if (safeEqualStrings(cur.pin, params.pin)) {
    return { ok: true, slot: nowSlot };
  }

  const prevSlot = nowSlot - 1;
  const prevEndMs = (prevSlot + 1) * periodMs;
  if (nowMs - prevEndMs <= graceMs) {
    const prev = signQrSlot(params.session, prevSlot, params.serverSecret);
    if (safeEqualStrings(prev.pin, params.pin)) {
      return { ok: true, slot: prevSlot };
    }
  }

  return {
    ok: false,
    code: "EXPIRED_QR",
    message:
      "Kode 6-digit salah atau sudah kedaluwarsa (berganti tiap 10 detik). Lihat kode terbaru di layar guru.",
  };
}

export function hashDeviceToken(
  rawDeviceId: string | null | undefined,
  schoolId: number,
  date: string,
  serverSecret?: string,
): string | null {
  const clean = typeof rawDeviceId === "string" ? rawDeviceId.trim() : "";
  if (!clean || clean.length < 8 || clean.length > 128) return null;
  return crypto
    .createHmac("sha256", resolveServerSecret(serverSecret))
    .update(`QRDEV|${schoolId}|${date}|${clean}`)
    .digest("hex")
    .slice(0, 48);
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// ==================== STUDENT STATIC PRINTABLE QR (PERMANENT, HMAC-SIGNED) ====================

function computeStudentStaticDigest(
  student: StudentStaticQrIdentity,
  serverSecret?: string,
): Buffer {
  const key = `${resolveServerSecret(serverSecret)}:STUDENT_STATIC_QR_V2`;
  const payload = [STUDENT_STATIC_QR_PREFIX, student.id, student.schoolId].join("|");
  return crypto.createHmac("sha256", key).update(payload).digest();
}

export function signStudentStaticQr(
  student: StudentStaticQrIdentity,
  serverSecret?: string,
): SignedStaticStudentQr {
  const digest = computeStudentStaticDigest(student, serverSecret);
  const sigHex = digest.subarray(0, 12).toString("hex"); // 24 hex chars (96-bit MAC)
  const pinNum = (digest.readUInt32BE(28) & 0x7fffffff) % 1_000_000;
  const cardPin = String(pinNum).padStart(6, "0");
  return {
    token: `${STUDENT_STATIC_QR_PREFIX}.${student.id}.${sigHex}`,
    cardPin,
  };
}

export function verifyStudentStaticQrToken(params: {
  student: StudentStaticQrIdentity;
  sig: string;
  serverSecret?: string;
}): QrVerifyResult {
  const expected = signStudentStaticQr(params.student, params.serverSecret);
  const expectedSig = expected.token.split(".")[2] ?? "";
  if (!safeEqualStrings(expectedSig, params.sig.toLowerCase())) {
    return {
      ok: false,
      code: "INVALID_SIG",
      message: "Tanda tangan Kartu QR siswa tidak valid atau bukan kartu resmi lembaga.",
    };
  }
  return { ok: true, slot: 0 };
}

export function verifyStudentStaticQrPin(params: {
  student: StudentStaticQrIdentity;
  pin: string;
  serverSecret?: string;
}): QrVerifyResult {
  const expected = signStudentStaticQr(params.student, params.serverSecret);
  if (safeEqualStrings(expected.cardPin, params.pin.trim())) {
    return { ok: true, slot: 0 };
  }
  return {
    ok: false,
    code: "INVALID_SIG",
    message: "Kode 6-digit kartu siswa tidak cocok. Periksa kembali kode pada Kartu QR siswa.",
  };
}

// ==================== STUDENT PERSONAL ROTATING QR (LEGACY COMPAT) ====================

function computeStudentSlotDigest(
  student: StudentQrIdentity,
  dateIso: string,
  slot: number,
  serverSecret?: string,
): Buffer {
  const key = `${resolveServerSecret(serverSecret)}:STUDENT_QR:${dateIso}:${student.tokenVersion}`;
  const payload = [
    STUDENT_QR_PREFIX,
    student.id,
    student.schoolId,
    dateIso,
    slot,
  ].join("|");
  return crypto.createHmac("sha256", key).update(payload).digest();
}

export function signStudentQrSlot(
  student: StudentQrIdentity,
  dateIso: string,
  slot: number,
  rotationSeconds: number = QR_ROTATION_SECONDS,
  serverSecret?: string,
): SignedQrWindow {
  const digest = computeStudentSlotDigest(student, dateIso, slot, serverSecret);
  const sigHex = digest.subarray(0, 12).toString("hex"); // 24 hex chars (96-bit MAC)
  const pinNum = (digest.readUInt32BE(28) & 0x7fffffff) % 1_000_000;
  const pin = String(pinNum).padStart(6, "0");
  const dateCompact = dateIso.replace(/-/g, "");
  const { validFromMs, expiresAtMs } = getSlotBounds(slot, rotationSeconds);
  return {
    slot,
    token: `${STUDENT_QR_PREFIX}.${student.id}.${dateCompact}.${slot}.${sigHex}`,
    pin,
    validFromMs,
    expiresAtMs,
  };
}

export function buildStudentRotatingQrPayload(
  student: StudentQrIdentity,
  nowMs: number = Date.now(),
  serverSecret?: string,
): {
  serverNowMs: number;
  dateIso: string;
  rotationSeconds: number;
  current: SignedQrWindow;
  next: SignedQrWindow;
} {
  const dateIso = todayIsoDate(new Date(nowMs));
  const currentSlot = getQrSlot(nowMs, QR_ROTATION_SECONDS);
  const nextSlot = currentSlot + 1;
  const nextDateIso = todayIsoDate(new Date(nextSlot * QR_ROTATION_SECONDS * 1000));
  return {
    serverNowMs: nowMs,
    dateIso,
    rotationSeconds: QR_ROTATION_SECONDS,
    current: signStudentQrSlot(
      student,
      dateIso,
      currentSlot,
      QR_ROTATION_SECONDS,
      serverSecret,
    ),
    next: signStudentQrSlot(
      student,
      nextDateIso,
      nextSlot,
      QR_ROTATION_SECONDS,
      serverSecret,
    ),
  };
}

export function parseStudentQrInput(raw: string): ParsedStudentQrInput | null {
  const cleaned = typeof raw === "string" ? raw.trim() : "";
  if (!cleaned || cleaned.length > 160) return null;

  const parts = cleaned.split(".");

  // Static printable Student QR: EMISSTU2.<userId>.<sig24hex>
  if (parts.length === 3 && parts[0] === STUDENT_STATIC_QR_PREFIX) {
    const [, userIdRaw, sig] = parts;
    if (!/^\d{1,10}$/.test(userIdRaw)) return null;
    if (!/^[0-9a-f]{24}$/i.test(sig)) return null;
    const userId = Number(userIdRaw);
    if (!Number.isSafeInteger(userId) || userId <= 0) return null;
    return {
      kind: "STUDENT_STATIC_QR",
      userId,
      sig: sig.toLowerCase(),
    };
  }

  // Legacy rotating Student QR: EMISSTU1.<userId>.<YYYYMMDD>.<slot>.<sig24hex>
  if (parts.length !== 5 || parts[0] !== STUDENT_QR_PREFIX) {
    return null;
  }

  const [, userIdRaw, dateCompact, slotRaw, sig] = parts;
  if (!/^\d{1,10}$/.test(userIdRaw)) return null;
  if (!/^\d{8}$/.test(dateCompact)) return null;
  if (!/^\d{5,14}$/.test(slotRaw)) return null;
  if (!/^[0-9a-f]{24}$/i.test(sig)) return null;

  const userId = Number(userIdRaw);
  const slot = Number(slotRaw);
  if (!Number.isSafeInteger(userId) || userId <= 0) return null;
  if (!Number.isSafeInteger(slot) || slot <= 0) return null;

  const dateIso = `${dateCompact.slice(0, 4)}-${dateCompact.slice(4, 6)}-${dateCompact.slice(6, 8)}`;
  return {
    kind: "STUDENT_QR",
    userId,
    dateCompact,
    dateIso,
    slot,
    sig: sig.toLowerCase(),
  };
}

export function verifyStudentQrToken(params: {
  student: StudentQrIdentity;
  dateIso: string;
  slot: number;
  sig: string;
  nowMs?: number;
  graceWindowMs?: number;
  serverSecret?: string;
}): QrVerifyResult {
  const nowMs = params.nowMs ?? Date.now();
  const graceMs = params.graceWindowMs ?? QR_GRACE_WINDOW_MS;
  const today = todayIsoDate(new Date(nowMs));

  if (params.dateIso !== today) {
    return {
      ok: false,
      code: "WRONG_DATE",
      message:
        "QR Siswa ini bukan untuk tanggal hari ini. Minta siswa membuka ulang QR Presensi hari ini di HP-nya.",
    };
  }

  const periodMs = QR_ROTATION_SECONDS * 1000;
  const nowSlot = getQrSlot(nowMs, QR_ROTATION_SECONDS);

  if (params.slot > nowSlot) {
    return {
      ok: false,
      code: "INVALID_SIG",
      message: "Token QR siswa belum berlaku atau tidak valid.",
    };
  }

  if (params.slot < nowSlot - 1) {
    return {
      ok: false,
      code: "EXPIRED_QR",
      message:
        "QR Siswa sudah kedaluwarsa (berganti tiap 10 detik). Tolak tangkapan layar, minta siswa tunjukkan QR aktif langsung dari aplikasinya.",
    };
  }

  if (params.slot === nowSlot - 1) {
    const slotEndMs = (params.slot + 1) * periodMs;
    if (nowMs - slotEndMs > graceMs) {
      return {
        ok: false,
        code: "EXPIRED_QR",
        message:
          "QR Siswa sudah kedaluwarsa (berganti tiap 10 detik). Tolak tangkapan layar, minta siswa tunjukkan QR aktif langsung dari aplikasinya.",
      };
    }
  }

  const expected = signStudentQrSlot(
    params.student,
    params.dateIso,
    params.slot,
    QR_ROTATION_SECONDS,
    params.serverSecret,
  );
  const expectedSig = expected.token.split(".")[4] ?? "";
  if (!safeEqualStrings(expectedSig, params.sig.toLowerCase())) {
    return {
      ok: false,
      code: "INVALID_SIG",
      message: "Tanda tangan QR siswa tidak valid atau sesi login siswa telah berubah.",
    };
  }

  return { ok: true, slot: params.slot };
}

export function verifyStudentQrPin(params: {
  student: StudentQrIdentity;
  pin: string;
  nowMs?: number;
  graceWindowMs?: number;
  serverSecret?: string;
}): QrVerifyResult {
  const nowMs = params.nowMs ?? Date.now();
  const graceMs = params.graceWindowMs ?? QR_GRACE_WINDOW_MS;
  const today = todayIsoDate(new Date(nowMs));
  const periodMs = QR_ROTATION_SECONDS * 1000;
  const nowSlot = getQrSlot(nowMs, QR_ROTATION_SECONDS);

  const cur = signStudentQrSlot(
    params.student,
    today,
    nowSlot,
    QR_ROTATION_SECONDS,
    params.serverSecret,
  );
  if (safeEqualStrings(cur.pin, params.pin)) {
    return { ok: true, slot: nowSlot };
  }

  const prevSlot = nowSlot - 1;
  const prevEndMs = (prevSlot + 1) * periodMs;
  if (nowMs - prevEndMs <= graceMs) {
    const prevDate = todayIsoDate(new Date(prevSlot * periodMs));
    if (prevDate === today) {
      const prev = signStudentQrSlot(
        params.student,
        prevDate,
        prevSlot,
        QR_ROTATION_SECONDS,
        params.serverSecret,
      );
      if (safeEqualStrings(prev.pin, params.pin)) {
        return { ok: true, slot: prevSlot };
      }
    }
  }

  return {
    ok: false,
    code: "EXPIRED_QR",
    message:
      "Kode 6-digit siswa salah atau sudah kedaluwarsa (berganti tiap 10 detik). Minta kode terbaru dari layar HP siswa.",
  };
}
