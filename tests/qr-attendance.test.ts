import assert from "node:assert/strict";
import test from "node:test";
import {
  groupAttendanceByMonth,
  isDateInRange,
  resolveAcademicYearFromDate,
  resolveRecapDateRange,
  summarizeAttendanceRows,
} from "../src/lib/attendance-recap";
import { canAccess } from "../src/lib/nav";
import { todayIsoDate } from "../src/lib/phase1-constants";
import {
  buildRotatingQrPayload,
  buildStudentRotatingQrPayload,
  generateDailyQrSecret,
  generateQrSessionCode,
  getQrSlot,
  hashDeviceToken,
  haversineMeters,
  parseQrScanInput,
  parseStudentQrInput,
  QR_GRACE_WINDOW_MS,
  QR_ROTATION_SECONDS,
  signQrSlot,
  signStudentQrSlot,
  signStudentStaticQr,
  verifyQrPin,
  verifyQrSlotToken,
  verifyStudentQrPin,
  verifyStudentQrToken,
  verifyStudentStaticQrPin,
  verifyStudentStaticQrToken,
} from "../src/lib/qr-attendance";

const TEST_SERVER_SECRET = "test-enterprise-auth-secret-minimum-32-chars-ok";

function makeSession(overrides?: Partial<{
  id: number;
  schoolId: number;
  date: string;
  sessionCode: string;
  dailySecret: string;
  rotationSeconds: number;
  status: string;
}>) {
  const date = overrides?.date ?? todayIsoDate();
  return {
    id: overrides?.id ?? 42,
    schoolId: overrides?.schoolId ?? 1,
    date,
    sessionCode: overrides?.sessionCode ?? generateQrSessionCode(date),
    dailySecret: overrides?.dailySecret ?? generateDailyQrSecret(),
    rotationSeconds: overrides?.rotationSeconds ?? QR_ROTATION_SECONDS,
    status: overrides?.status ?? "ACTIVE",
  };
}

test("Daily QR secrets and session codes are unique across days and sessions", () => {
  const s1 = generateDailyQrSecret();
  const s2 = generateDailyQrSecret();
  assert.equal(s1.length, 64);
  assert.equal(s2.length, 64);
  assert.notEqual(s1, s2);

  const c1 = generateQrSessionCode("2026-12-07");
  const c2 = generateQrSessionCode("2026-12-08");
  assert.ok(c1.startsWith("QRS-20261207-"));
  assert.ok(c2.startsWith("QRS-20261208-"));
  assert.notEqual(c1, c2);
});

test("QR rotates every 10 seconds with different signatures and 6-digit PINs", () => {
  const session = makeSession();
  const baseMs = Math.floor(Date.now() / 10_000) * 10_000 + 2_000;
  const payload = buildRotatingQrPayload(session, baseMs, TEST_SERVER_SECRET);

  assert.equal(payload.rotationSeconds, 10);
  assert.equal(payload.next.slot, payload.current.slot + 1);
  assert.equal(payload.current.expiresAtMs - payload.current.validFromMs, 10_000);
  assert.notEqual(payload.current.token, payload.next.token);
  assert.notEqual(payload.current.pin, payload.next.pin);

  const parsed = parseQrScanInput(payload.current.token);
  assert.ok(parsed && parsed.kind === "QR");
  assert.equal(parsed.sessionCode, session.sessionCode);
  assert.equal(parsed.slot, payload.current.slot);
});

test("Anti-screenshot enforcement: valid within slot + 3s grace, strictly rejected after grace", () => {
  const now = Date.now();
  const slotStartMs = Math.floor(now / 10_000) * 10_000;
  const session = makeSession({ date: todayIsoDate(new Date(slotStartMs)) });
  const slot = getQrSlot(slotStartMs, 10);
  const signed = signQrSlot(session, slot, TEST_SERVER_SECRET);
  const parsed = parseQrScanInput(signed.token);
  assert.ok(parsed && parsed.kind === "QR");

  // Inside active 10s window (+5s)
  const okInWindow = verifyQrSlotToken({
    session,
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs: slotStartMs + 5_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(okInWindow.ok, true);

  // Just rotated (+11.5s = 1.5s grace): still accepted for genuine in-flight camera decode
  const okInGrace = verifyQrSlotToken({
    session,
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs: slotStartMs + 10_000 + Math.floor(QR_GRACE_WINDOW_MS / 2),
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(okInGrace.ok, true);

  // Screenshot sent to friend (+14s = 4s past slot end): MUST BE REJECTED
  const rejectedExpired = verifyQrSlotToken({
    session,
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs: slotStartMs + 10_000 + QR_GRACE_WINDOW_MS + 1_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(rejectedExpired.ok, false);
  if (!rejectedExpired.ok) {
    assert.equal(rejectedExpired.code, "EXPIRED_QR");
  }

  // Screenshot 30 seconds later: MUST BE REJECTED
  const rejectedWayOld = verifyQrSlotToken({
    session,
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs: slotStartMs + 30_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(rejectedWayOld.ok, false);
  if (!rejectedWayOld.ok) {
    assert.equal(rejectedWayOld.code, "EXPIRED_QR");
  }
});

test("Rejects yesterday QR, rotated secret, tampered signature, paused/closed sessions", () => {
  const nowMs = Date.now();
  const today = todayIsoDate(new Date(nowMs));
  const session = makeSession({ date: today });
  const slot = getQrSlot(nowMs, 10);
  const signed = signQrSlot(session, slot, TEST_SERVER_SECRET);
  const parsed = parseQrScanInput(signed.token);
  assert.ok(parsed && parsed.kind === "QR");

  // 1. Yesterday's session rejected even with valid HMAC
  const yesterdaySession = makeSession({ date: "2020-01-01" });
  const ySigned = signQrSlot(yesterdaySession, slot, TEST_SERVER_SECRET);
  const yParsed = parseQrScanInput(ySigned.token);
  assert.ok(yParsed && yParsed.kind === "QR");
  const yRes = verifyQrSlotToken({
    session: yesterdaySession,
    slot: yParsed.slot,
    sig: yParsed.sig,
    nowMs,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(yRes.ok, false);
  if (!yRes.ok) assert.equal(yRes.code, "WRONG_DATE");

  // 2. Rotating dailySecret immediately invalidates old token
  const rotatedSession = { ...session, dailySecret: generateDailyQrSecret() };
  const rotRes = verifyQrSlotToken({
    session: rotatedSession,
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(rotRes.ok, false);
  if (!rotRes.ok) assert.equal(rotRes.code, "INVALID_SIG");

  // 3. Paused / Closed sessions rejected
  const pausedRes = verifyQrSlotToken({
    session: { ...session, status: "PAUSED" },
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(pausedRes.ok, false);
  if (!pausedRes.ok) assert.equal(pausedRes.code, "SESSION_PAUSED");

  const closedRes = verifyQrSlotToken({
    session: { ...session, status: "CLOSED" },
    slot: parsed.slot,
    sig: parsed.sig,
    nowMs,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(closedRes.ok, false);
  if (!closedRes.ok) assert.equal(closedRes.code, "SESSION_CLOSED");

  // 4. 6-digit rotating PIN matches current slot and expires after grace
  const pinOk = verifyQrPin({
    session,
    pin: signed.pin,
    nowMs,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(pinOk.ok, true);

  const pinExpired = verifyQrPin({
    session,
    pin: signed.pin,
    nowMs: signed.expiresAtMs + QR_GRACE_WINDOW_MS + 1_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(pinExpired.ok, false);
});

test("Device hashing and Haversine geofencing work deterministically", () => {
  const h1 = hashDeviceToken("device-alpha-12345678", 1, "2026-12-07", TEST_SERVER_SECRET);
  const h2 = hashDeviceToken("device-alpha-12345678", 1, "2026-12-07", TEST_SERVER_SECRET);
  const hNextDay = hashDeviceToken("device-alpha-12345678", 1, "2026-12-08", TEST_SERVER_SECRET);
  assert.ok(h1 && h1.length === 48);
  assert.equal(h1, h2);
  assert.notEqual(h1, hNextDay);

  assert.equal(haversineMeters(-6.2, 106.8, -6.2, 106.8), 0);
  const dist = haversineMeters(-6.2, 106.8, -6.201, 106.8);
  assert.ok(dist > 100 && dist < 120, `Expected ~111m, got ${dist}m`);
});

test("RBAC matrix allows Guru/Admin to generate QR and Siswa to scan QR without privilege escalation", () => {
  assert.equal(canAccess("SUPER_ADMIN", "/akademik/absensi/qr"), true);
  assert.equal(canAccess("ADMIN_LEMBAGA", "/akademik/absensi/qr"), true);
  assert.equal(canAccess("GURU", "/akademik/absensi/qr"), true);
  assert.equal(canAccess("WALI_KELAS", "/akademik/absensi/qr"), true);
  assert.equal(canAccess("SATPAM", "/akademik/absensi/qr"), true);
  assert.equal(canAccess("SISWA", "/akademik/absensi/qr"), false);
  assert.equal(canAccess("ORANG_TUA", "/akademik/absensi/qr"), false);

  assert.equal(canAccess("SISWA", "/area-siswa/absensi-qr"), true);
  assert.equal(canAccess("SUPER_ADMIN", "/area-siswa/absensi-qr"), true);
  assert.equal(canAccess("GURU", "/area-siswa/absensi-qr"), false);
  assert.equal(canAccess("ORANG_TUA", "/area-siswa/absensi-qr"), false);

  // Teachers & Wali Kelas can open integrated attendance recaps
  assert.equal(canAccess("GURU", "/laporan/absensi"), true);
  assert.equal(canAccess("WALI_KELAS", "/laporan/siswa/detail"), true);
  assert.equal(canAccess("SISWA", "/laporan/absensi"), false);
});

test("Student Personal QR (EMISSTU1) is unique per student, unique per day, rotates every 10s, and rejects screenshots", () => {
  const now = Date.now();
  const slotStartMs = Math.floor(now / 10_000) * 10_000;
  const today = todayIsoDate(new Date(slotStartMs));
  const studentA = { id: 9, schoolId: 3, tokenVersion: 1 };
  const studentB = { id: 10, schoolId: 3, tokenVersion: 1 };

  const payloadA = buildStudentRotatingQrPayload(studentA, slotStartMs + 2_000, TEST_SERVER_SECRET);
  const payloadB = buildStudentRotatingQrPayload(studentB, slotStartMs + 2_000, TEST_SERVER_SECRET);

  // Unique per student and rotates every 10 seconds
  assert.notEqual(payloadA.current.token, payloadB.current.token);
  assert.notEqual(payloadA.current.token, payloadA.next.token);
  assert.notEqual(payloadA.current.pin, payloadA.next.pin);
  assert.equal(payloadA.current.expiresAtMs - payloadA.current.validFromMs, 10_000);

  // Unique across days even for same slot number
  const nextDayToken = signStudentQrSlot(
    studentA,
    "2099-01-01",
    payloadA.current.slot,
    10,
    TEST_SERVER_SECRET,
  );
  assert.notEqual(payloadA.current.token, nextDayToken.token);

  const parsedA = parseStudentQrInput(payloadA.current.token);
  assert.ok(parsedA && parsedA.kind === "STUDENT_QR");
  assert.equal(parsedA.userId, 9);
  assert.equal(parsedA.dateIso, today);

  // Valid during slot (+4s) and within 3s grace (+11.5s)
  assert.equal(
    verifyStudentQrToken({
      student: studentA,
      dateIso: parsedA.dateIso,
      slot: parsedA.slot,
      sig: parsedA.sig,
      nowMs: slotStartMs + 4_000,
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    true,
  );
  assert.equal(
    verifyStudentQrToken({
      student: studentA,
      dateIso: parsedA.dateIso,
      slot: parsedA.slot,
      sig: parsedA.sig,
      nowMs: slotStartMs + 10_000 + Math.floor(QR_GRACE_WINDOW_MS / 2),
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    true,
  );

  // Rejected after grace (screenshot forwarded to friend -> EXPIRED_QR)
  const expired = verifyStudentQrToken({
    student: studentA,
    dateIso: parsedA.dateIso,
    slot: parsedA.slot,
    sig: parsedA.sig,
    nowMs: slotStartMs + 10_000 + QR_GRACE_WINDOW_MS + 1_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.code, "EXPIRED_QR");

  // Yesterday's QR rejected -> WRONG_DATE
  const parsedOld = parseStudentQrInput(nextDayToken.token);
  assert.ok(parsedOld && parsedOld.kind === "STUDENT_QR");
  const wrongDay = verifyStudentQrToken({
    student: studentA,
    dateIso: parsedOld.dateIso,
    slot: parsedOld.slot,
    sig: parsedOld.sig,
    nowMs: slotStartMs + 4_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(wrongDay.ok, false);
  if (!wrongDay.ok) assert.equal(wrongDay.code, "WRONG_DATE");

  // Revoked tokenVersion invalidates old QR -> INVALID_SIG
  const revoked = verifyStudentQrToken({
    student: { ...studentA, tokenVersion: 2 },
    dateIso: parsedA.dateIso,
    slot: parsedA.slot,
    sig: parsedA.sig,
    nowMs: slotStartMs + 4_000,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(revoked.ok, false);
  if (!revoked.ok) assert.equal(revoked.code, "INVALID_SIG");

  // 6-digit student PIN valid now, rejected after expiry
  assert.equal(
    verifyStudentQrPin({
      student: studentA,
      pin: payloadA.current.pin,
      nowMs: slotStartMs + 4_000,
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    true,
  );
  assert.equal(
    verifyStudentQrPin({
      student: studentA,
      pin: payloadA.current.pin,
      nowMs: payloadA.current.expiresAtMs + QR_GRACE_WINDOW_MS + 1_000,
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    false,
  );
});

test("Static printable Student QR (EMISSTU2) is deterministic, unique per student/school, never expires, and blocks forgery", () => {
  const studentA = { id: 9, schoolId: 3 };
  const studentB = { id: 10, schoolId: 3 };
  const studentAMoved = { id: 9, schoolId: 4 };

  const qrA1 = signStudentStaticQr(studentA, TEST_SERVER_SECRET);
  const qrA2 = signStudentStaticQr(studentA, TEST_SERVER_SECRET);
  const qrB = signStudentStaticQr(studentB, TEST_SERVER_SECRET);
  const qrMoved = signStudentStaticQr(studentAMoved, TEST_SERVER_SECRET);

  // Deterministic & permanent (identical every time so printed cards always work)
  assert.equal(qrA1.token, qrA2.token);
  assert.equal(qrA1.cardPin, qrA2.cardPin);
  assert.ok(qrA1.token.startsWith("EMISSTU2.9."));
  assert.match(qrA1.cardPin, /^\d{6}$/);

  // Unique per student and school
  assert.notEqual(qrA1.token, qrB.token);
  assert.notEqual(qrA1.token, qrMoved.token);

  // Parsed cleanly as STUDENT_STATIC_QR
  const parsed = parseStudentQrInput(qrA1.token);
  assert.ok(parsed && parsed.kind === "STUDENT_STATIC_QR");
  assert.equal(parsed.userId, 9);

  // Valid signature succeeds
  const okRes = verifyStudentStaticQrToken({
    student: studentA,
    sig: parsed.sig,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(okRes.ok, true);

  // Forged signature or wrong student ID rejected
  const wrongStudent = verifyStudentStaticQrToken({
    student: studentB,
    sig: parsed.sig,
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(wrongStudent.ok, false);
  if (!wrongStudent.ok) assert.equal(wrongStudent.code, "INVALID_SIG");

  const tampered = verifyStudentStaticQrToken({
    student: studentA,
    sig: "0".repeat(24),
    serverSecret: TEST_SERVER_SECRET,
  });
  assert.equal(tampered.ok, false);

  // Static 6-digit card PIN verifies cleanly and rejects wrong PIN
  assert.equal(
    verifyStudentStaticQrPin({
      student: studentA,
      pin: qrA1.cardPin,
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    true,
  );
  assert.equal(
    verifyStudentStaticQrPin({
      student: studentA,
      pin: qrA1.cardPin === "000000" ? "999999" : "000000",
      serverSecret: TEST_SERVER_SECRET,
    }).ok,
    false,
  );
});

test("Attendance Recap computes Monthly, Semester (Ganjil/Genap), and Annual (Academic & Calendar) accurately", () => {
  const dec = resolveAcademicYearFromDate("2026-12-07");
  assert.equal(dec.academicYear, "2026/2027");
  assert.equal(dec.semester, "GANJIL");
  assert.equal(dec.monthKey, "2026-12");

  const feb = resolveAcademicYearFromDate("2027-02-15");
  assert.equal(feb.academicYear, "2026/2027");
  assert.equal(feb.semester, "GENAP");

  const base = {
    dayIso: "2026-12-07",
    monthKey: "2028-02",
    academicYear: "2026/2027",
    semester: "GANJIL" as const,
    annualKind: "ACADEMIC" as const,
    calendarYear: 2026,
    customStart: "",
    customEnd: "",
  };

  // Leap year Feb 2028 -> 29 days
  const leapRange = resolveRecapDateRange({ ...base, mode: "BULANAN" });
  assert.equal(leapRange.startDate, "2028-02-01");
  assert.equal(leapRange.endDate, "2028-02-29");

  // Semester Ganjil 2026/2027 -> Jul 1 - Dec 31, 2026
  const semGanjil = resolveRecapDateRange({ ...base, mode: "SEMESTER", semester: "GANJIL" });
  assert.equal(semGanjil.startDate, "2026-07-01");
  assert.equal(semGanjil.endDate, "2026-12-31");

  // Semester Genap 2026/2027 -> Jan 1 - Jun 30, 2027
  const semGenap = resolveRecapDateRange({ ...base, mode: "SEMESTER", semester: "GENAP" });
  assert.equal(semGenap.startDate, "2027-01-01");
  assert.equal(semGenap.endDate, "2027-06-30");

  // Tahunan Tahun Ajaran 2026/2027 -> Jul 1, 2026 - Jun 30, 2027
  const annualAcad = resolveRecapDateRange({ ...base, mode: "TAHUNAN", annualKind: "ACADEMIC" });
  assert.equal(annualAcad.startDate, "2026-07-01");
  assert.equal(annualAcad.endDate, "2027-06-30");

  // Tahunan Kalender 2026 -> Jan 1 - Dec 31, 2026
  const annualCal = resolveRecapDateRange({ ...base, mode: "TAHUNAN", annualKind: "CALENDAR" });
  assert.equal(annualCal.startDate, "2026-01-01");
  assert.equal(annualCal.endDate, "2026-12-31");

  const sampleRows = [
    { date: "2026-08-10", status: "HADIR", source: "QR_DYNAMIC" },
    { date: "2026-12-01", status: "HADIR", source: "QR_DYNAMIC" },
    { date: "2026-12-02", status: "TERLAMBAT", source: "KIOSK_RFID" },
    { date: "2026-12-03", status: "ALPA", source: "MANUAL" },
    { date: "2027-02-10", status: "IZIN", source: "MANUAL" },
  ];

  const inGanjil = sampleRows.filter((r) => isDateInRange(r.date, semGanjil));
  assert.equal(inGanjil.length, 4);
  const ganjilSummary = summarizeAttendanceRows(inGanjil);
  assert.equal(ganjilSummary.hadir, 2);
  assert.equal(ganjilSummary.terlambat, 1);
  assert.equal(ganjilSummary.alpa, 1);
  assert.equal(ganjilSummary.qrCount, 2);
  assert.equal(ganjilSummary.rfidCount, 1);
  assert.equal(ganjilSummary.manualCount, 1);
  assert.equal(ganjilSummary.attendanceRatePct, 75);

  const inAnnualAcad = sampleRows.filter((r) => isDateInRange(r.date, annualAcad));
  assert.equal(inAnnualAcad.length, 5);
  const monthly = groupAttendanceByMonth(inAnnualAcad);
  assert.deepEqual(
    monthly.map((m) => m.monthKey),
    ["2027-02", "2026-12", "2026-08"],
  );
  assert.equal(monthly[1].total, 3);
  assert.equal(monthly[1].qrCount, 1);
});
