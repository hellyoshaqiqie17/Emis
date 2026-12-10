"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import {
  generateDailyQrSecret,
  generateQrSessionCode,
  QR_ROTATION_SECONDS,
} from "@/lib/qr-attendance";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type QrActionResult<T = undefined> = {
  ok: boolean;
  message: string;
  data?: T;
};

const createSessionSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  classroomId: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.literal("ALL"), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null)),
  title: z.string().trim().max(120).optional().or(z.literal("")),
  mode: z.enum(schema.QR_SESSION_MODES).default("AUTO"),
  lateAfterTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam harus HH:mm (contoh 07:15)")
    .optional()
    .or(z.literal("")),
  enforceSchedule: z.boolean().default(false),
  preventMultiAccountDevice: z.boolean().default(true),
  requireGps: z.boolean().default(false),
});

export async function createQrSessionAction(
  input: unknown,
): Promise<QrActionResult<{ sessionId: number; sessionCode: string }>> {
  const operator = await requireUser();
  if (!canAccess(operator, "/akademik/absensi/qr")) {
    return { ok: false, message: "Anda tidak memiliki izin membuat sesi QR absensi." };
  }

  const parsed = createSessionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data sesi QR tidak valid.",
    };
  }
  const d = parsed.data;

  if (!canWriteSchool(operator, d.schoolId)) {
    return { ok: false, message: "Unit lembaga di luar cakupan akses Anda." };
  }

  try {
    const [school] = await db
      .select({ id: schema.schools.id, name: schema.schools.name })
      .from(schema.schools)
      .where(eq(schema.schools.id, d.schoolId))
      .limit(1);
    if (!school) {
      return { ok: false, message: "Lembaga tidak ditemukan." };
    }

    let classroomName: string | null = null;
    if (d.classroomId !== null) {
      const [cls] = await db
        .select({
          id: schema.classrooms.id,
          name: schema.classrooms.name,
          schoolId: schema.classrooms.schoolId,
        })
        .from(schema.classrooms)
        .where(
          and(
            eq(schema.classrooms.id, d.classroomId),
            eq(schema.classrooms.schoolId, d.schoolId),
          ),
        )
        .limit(1);
      if (!cls) {
        return { ok: false, message: "Kelas tidak ditemukan pada lembaga tersebut." };
      }
      classroomName = cls.name;
    }

    const today = todayIsoDate();
    const sessionCode = generateQrSessionCode(today);
    const dailySecret = generateDailyQrSecret();
    const defaultTitle = classroomName
      ? `Presensi Harian Kelas ${classroomName}`
      : `Presensi Harian ${school.name}`;
    const title = d.title && d.title.length > 0 ? d.title : defaultTitle;

    const [created] = await db
      .insert(schema.qrAttendanceSessions)
      .values({
        schoolId: d.schoolId,
        classroomId: d.classroomId,
        createdByUserId: operator.id,
        date: today,
        sessionCode,
        title,
        mode: d.mode,
        dailySecret,
        rotationSeconds: QR_ROTATION_SECONDS,
        lateAfterTime: d.lateAfterTime ? d.lateAfterTime : null,
        enforceSchedule: d.enforceSchedule,
        preventMultiAccountDevice: d.preventMultiAccountDevice,
        requireGps: d.requireGps,
        status: "ACTIVE",
      })
      .returning({
        id: schema.qrAttendanceSessions.id,
        sessionCode: schema.qrAttendanceSessions.sessionCode,
      });

    await recordAudit({
      userId: operator.id,
      schoolId: d.schoolId,
      action: "CREATE_QR_ATTENDANCE_SESSION",
      entity: "qr_attendance_sessions",
      entityId: created.id,
      meta: {
        date: today,
        sessionCode: created.sessionCode,
        classroomId: d.classroomId,
        mode: d.mode,
        rotationSeconds: QR_ROTATION_SECONDS,
      },
    });

    revalidatePath("/akademik/absensi/qr");
    return {
      ok: true,
      message: `Sesi QR harian "${title}" aktif (rotasi setiap ${QR_ROTATION_SECONDS} detik).`,
      data: { sessionId: created.id, sessionCode: created.sessionCode },
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function rotateQrSessionSecretAction(
  sessionIdRaw: number,
): Promise<QrActionResult> {
  const operator = await requireUser();
  if (!canAccess(operator, "/akademik/absensi/qr")) {
    return { ok: false, message: "Akses ditolak." };
  }
  const parsedId = positiveIntId.safeParse(sessionIdRaw);
  if (!parsedId.success) return { ok: false, message: "ID sesi tidak valid." };
  const sessionId = parsedId.data;

  try {
    const [session] = await db
      .select()
      .from(schema.qrAttendanceSessions)
      .where(eq(schema.qrAttendanceSessions.id, sessionId))
      .limit(1);
    if (!session) return { ok: false, message: "Sesi QR tidak ditemukan." };
    if (!canWriteSchool(operator, session.schoolId)) {
      return { ok: false, message: "Sesi berada di luar cakupan lembaga Anda." };
    }
    if (session.date !== todayIsoDate()) {
      return {
        ok: false,
        message: "Sesi tanggal lampau tidak dapat diputar. Buat sesi QR baru untuk hari ini.",
      };
    }

    const newSecret = generateDailyQrSecret();
    await db
      .update(schema.qrAttendanceSessions)
      .set({
        dailySecret: newSecret,
        status: "ACTIVE",
        updatedAt: new Date(),
      })
      .where(eq(schema.qrAttendanceSessions.id, sessionId));

    await recordAudit({
      userId: operator.id,
      schoolId: session.schoolId,
      action: "ROTATE_QR_SESSION_SECRET",
      entity: "qr_attendance_sessions",
      entityId: sessionId,
      meta: { sessionCode: session.sessionCode },
    });

    revalidatePath("/akademik/absensi/qr");
    return {
      ok: true,
      message: "Kunci kriptografi QR diperbarui. Semua QR sebelumnya otomatis tidak berlaku.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateQrSessionStatusAction(
  sessionIdRaw: number,
  nextStatus: "ACTIVE" | "PAUSED" | "CLOSED",
): Promise<QrActionResult> {
  const operator = await requireUser();
  if (!canAccess(operator, "/akademik/absensi/qr")) {
    return { ok: false, message: "Akses ditolak." };
  }
  const parsedId = positiveIntId.safeParse(sessionIdRaw);
  if (!parsedId.success) return { ok: false, message: "ID sesi tidak valid." };
  const sessionId = parsedId.data;
  if (!schema.QR_SESSION_STATUSES.includes(nextStatus)) {
    return { ok: false, message: "Status sesi tidak valid." };
  }

  try {
    const [session] = await db
      .select()
      .from(schema.qrAttendanceSessions)
      .where(eq(schema.qrAttendanceSessions.id, sessionId))
      .limit(1);
    if (!session) return { ok: false, message: "Sesi QR tidak ditemukan." };
    if (!canWriteSchool(operator, session.schoolId)) {
      return { ok: false, message: "Sesi berada di luar cakupan lembaga Anda." };
    }
    if (nextStatus === "ACTIVE" && session.date !== todayIsoDate()) {
      return {
        ok: false,
        message: "Sesi dari hari sebelumnya tidak dapat diaktifkan kembali. Buat sesi baru hari ini.",
      };
    }

    await db
      .update(schema.qrAttendanceSessions)
      .set({
        status: nextStatus,
        closedAt: nextStatus === "CLOSED" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(schema.qrAttendanceSessions.id, sessionId));

    await recordAudit({
      userId: operator.id,
      schoolId: session.schoolId,
      action: `QR_SESSION_${nextStatus}`,
      entity: "qr_attendance_sessions",
      entityId: sessionId,
      meta: { sessionCode: session.sessionCode, status: nextStatus },
    });

    revalidatePath("/akademik/absensi/qr");
    const labelMap = {
      ACTIVE: "Sesi QR diaktifkan kembali.",
      PAUSED: "Sesi QR dijeda sementara. Siswa tidak dapat scan hingga diaktifkan kembali.",
      CLOSED: "Sesi QR ditutup permanen.",
    };
    return { ok: true, message: labelMap[nextStatus] };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
