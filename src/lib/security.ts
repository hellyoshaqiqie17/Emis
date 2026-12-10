import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";

export const MAX_SAFE_MONEY = 9_000_000_000_000_000;

export const positiveIntId = z.coerce.number().int().positive();
export const safeMoneySchema = z.coerce
  .number()
  .int("Nominal harus bilangan bulat.")
  .min(0, "Nominal tidak boleh negatif.")
  .max(MAX_SAFE_MONEY, "Nominal melampaui batas maksimum.");
export const positiveMoneySchema = z.coerce
  .number()
  .int("Nominal harus bilangan bulat.")
  .min(1, "Nominal harus lebih dari 0.")
  .max(MAX_SAFE_MONEY, "Nominal melampaui batas maksimum.");

const REDACT_KEY_RE =
  /pass|secret|token|cookie|auth|jwt|rfid|phone|whatsapp|credential|key/i;

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[redacted]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 240 ? value.slice(0, 240) + "..." : value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeMeta(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = REDACT_KEY_RE.test(k) ? "[REDACTED]" : sanitizeMeta(v, depth + 1);
  }
  return out;
}

export function newCorrelationId(): string {
  return crypto.randomBytes(6).toString("hex");
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, unknown>,
): string {
  const correlationId =
    (typeof meta?.correlationId === "string" && meta.correlationId) ||
    newCorrelationId();
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    correlationId,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
  return correlationId;
}

export function generateUniqueRef(prefix: string): string {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .replaceAll("-", "");
  const rand = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export function todayJakartaIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function generateTempPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

/**
 * Validates that a user-supplied URL uses strictly https: (or http: when allowed,
 * or relative /path when allowRelative is true). Blocks javascript:, data:, file:,
 * vbscript:, protocol-relative //, backslashes, and control characters.
 */
export function isSafeHttpUrl(
  raw: string | null | undefined,
  options?: { allowRelative?: boolean; allowHttp?: boolean },
): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return false;

  if (options?.allowRelative && trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === "https:") return true;
    if (options?.allowHttp && parsed.protocol === "http:") return true;
    return false;
  } catch {
    return false;
  }
}

export function sanitizeRelativeNextPath(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.includes("\\") || trimmed.includes("@")) {
    return null;
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }
  if (
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    decoded.includes("://")
  ) {
    return null;
  }
  if (!/^\/[a-zA-Z0-9/_-]+$/.test(trimmed.split("?")[0] ?? "")) {
    return null;
  }
  return trimmed;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA fc00::/7
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true; // link-local fe80::/10
  }
  if (lower.startsWith("ff")) return true; // multicast
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
  }
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateOrReservedIpv4(ip);
  if (kind === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

/**
 * SSRF guard for outbound WhatsApp/webhook URLs:
 * - Requires HTTPS, no embedded credentials, no private/localhost hostnames.
 * - Optional domain allowlist via WA_ALLOWED_HOSTS env (comma-separated).
 * - Resolves DNS and rejects any private, loopback, link-local, metadata, or reserved IP.
 */
export async function assertSafeExternalWebhookUrl(
  rawUrl: string,
): Promise<{ ok: true; url: URL } | { ok: false; message: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, message: "Format URL gateway tidak valid." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, message: "Endpoint gateway wajib menggunakan protokol HTTPS." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, message: "Endpoint gateway tidak boleh memuat kredensial pada URL." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { ok: false, message: "Host internal atau lokal tidak diizinkan untuk gateway eksternal." };
  }

  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      return { ok: false, message: "Alamat IP privat/loopback/metadata tidak diizinkan." };
    }
    return { ok: false, message: "Gunakan nama domain HTTPS publik, bukan alamat IP langsung." };
  }

  const allowEnv = process.env.WA_ALLOWED_HOSTS?.trim();
  if (allowEnv) {
    const allowed = allowEnv
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const match = allowed.some((dom) => host === dom || host.endsWith("." + dom));
    if (!match) {
      return { ok: false, message: "Domain gateway tidak termasuk dalam allowlist yang disetujui." };
    }
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { ok: false, message: "Domain gateway tidak dapat di-resolve." };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return {
          ok: false,
          message: "Domain gateway mengarah ke alamat jaringan internal yang diblokir.",
        };
      }
    }
  } catch {
    return { ok: false, message: "Gagal memverifikasi DNS domain gateway." };
  }

  return { ok: true, url: parsed };
}

/** Maps Postgres/Drizzle errors to safe user-facing Indonesian messages. */
export function safePgError(err: unknown, fallback = "Operasi gagal diproses. Silakan coba lagi."): string {
  const e = err as { code?: string; cause?: { code?: string; constraint?: string }; constraint?: string };
  const code = e?.cause?.code ?? e?.code;
  const constraint = e?.cause?.constraint ?? e?.constraint ?? "";

  if (code === "23505") {
    if (constraint.includes("custom_roles_code")) {
      return "Kode role sudah digunakan. Gunakan kode yang berbeda.";
    }
    if (constraint.includes("email")) return "Alamat email sudah terdaftar.";
    if (constraint.includes("username")) return "Username sudah digunakan.";
    if (constraint.includes("rfid")) return "UID kartu RFID sudah terdaftar pada akun lain.";
    if (constraint.includes("student_profiles_school_nis")) {
      return "NIS sudah terdaftar pada unit sekolah ini.";
    }
    if (constraint.includes("coa")) return "Kode akun (CoA) sudah digunakan pada unit ini.";
    if (constraint.includes("letter")) return "Nomor surat sudah terdaftar.";
    if (constraint.includes("student_bills")) return "Tagihan untuk siswa, pos biaya, dan periode ini sudah ada.";
    if (constraint.includes("hr_payrolls")) return "Slip payroll untuk pegawai dan periode ini sudah dibuat.";
    if (constraint.includes("attendances")) return "Presensi untuk pengguna pada tanggal ini sudah tercatat.";
    if (constraint.includes("idempotency")) return "Transaksi ini sudah pernah diproses sebelumnya.";
    return "Data duplikat terdeteksi dan ditolak untuk menjaga integritas.";
  }
  if (code === "23503") {
    return "Operasi ditolak karena data masih terhubung dengan catatan lain.";
  }
  if (code === "23514") {
    return "Nilai transaksi melanggar batasan integritas (saldo, stok, atau jumlah tidak valid).";
  }
  if (code === "22001") {
    return "Panjang teks melebihi batas kolom yang diizinkan.";
  }
  if (code === "22P02") {
    return "Format parameter atau tipe data tidak valid.";
  }
  if (code === "40001" || code === "40P01") {
    return "Terjadi konflik transaksi bersamaan. Silakan ulangi beberapa saat lagi.";
  }
  return fallback;
}

// In-memory sliding-window login brute-force protection
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 10;
const loginFailures = new Map<string, number[]>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = (loginFailures.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (prev.length >= LOGIN_MAX_FAILS) {
    const oldest = prev[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - oldest)) / 1000));
    loginFailures.set(key, prev);
    return { allowed: false, retryAfterSec };
  }
  loginFailures.set(key, prev);
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const prev = (loginFailures.get(key) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  prev.push(now);
  loginFailures.set(key, prev);
}

export function resetLoginRateLimit(key: string): void {
  loginFailures.delete(key);
}
