"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  jakartaTimeParts,
  timeToMinutes,
  todayIsoDate,
} from "@/lib/phase1-constants";
import type { Role } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateUniqueRef, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type OpsResult = { ok: boolean; message: string };

const TEACHER_ROLES = new Set<Role>(["GURU", "USTADZ", "WALI_KELAS"]);
const KIOSK_COOLDOWN_MS = 15 * 60 * 1000;

function expandDateRange(startIso: string, endIso: string, maxDays = 31): string[] {
  const dates: string[] = [];
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return dates;
  }
  const cur = new Date(start);
  while (cur <= end && dates.length < maxDays) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

// ==================== 1. KIOSK RFID PRESENSI ====================

export type KioskScanResult = {
  ok: boolean;
  message: string;
  scanType?: "MASUK" | "PULANG";
  status?: "HADIR" | "TERLAMBAT";
  person?: {
    name: string;
    role: string;
    schoolName: string;
    detail: string;
    time: string;
  };
};

export async function scanRfidKioskAction(
  uidRaw: string,
  options?: { enforceSchedule?: boolean },
): Promise<KioskScanResult> {
  const operator = await requireUser();
  if (
    !canAccess(operator, "/kiosk") &&
    !canAccess(operator, "/akademik/absensi/qr")
  ) {
    return { ok: false, message: "Akses Presensi RFID ditolak." };
  }
  const enforceSchedule = options?.enforceSchedule ?? false;

  const uid = typeof uidRaw === "string" ? uidRaw.trim() : "";
  if (!uid || uid.length > 64) {
    return { ok: false, message: "UID Kartu RFID kosong atau tidak valid." };
  }

  try {
    const [person] = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.rfid, uid), eq(schema.users.isActive, true)))
      .limit(1);

    if (!person || !person.schoolId) {
      return { ok: false, message: `Kartu RFID "${uid}" tidak terdaftar atau nonaktif.` };
    }

    if (!canWriteSchool(operator, person.schoolId)) {
      return { ok: false, message: "Kartu terdaftar pada lembaga lain di luar cakupan operator." };
    }

    const [school] = await db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, person.schoolId))
      .limit(1);

    if (!school) return { ok: false, message: "Sekolah tidak ditemukan." };

    let detail: string = person.role;
    let gradeScope = "GLOBAL";
    if (person.role === "SISWA") {
      const [sp] = await db
        .select({ classroomId: schema.studentProfiles.classroomId, nis: schema.studentProfiles.nis })
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.userId, person.id))
        .limit(1);
      if (sp?.classroomId) {
        const [cls] = await db
          .select({ name: schema.classrooms.name, gradeLevel: schema.classrooms.gradeLevel })
          .from(schema.classrooms)
          .where(eq(schema.classrooms.id, sp.classroomId))
          .limit(1);
        detail = cls ? `Kelas ${cls.name} · NIS ${sp.nis}` : `NIS ${sp.nis}`;
        if (cls?.gradeLevel) gradeScope = cls.gradeLevel;
      }
    } else {
      const [st] = await db
        .select({ positionTitle: schema.staffProfiles.positionTitle })
        .from(schema.staffProfiles)
        .where(eq(schema.staffProfiles.userId, person.id))
        .limit(1);
      if (st) detail = st.positionTitle;
    }

    const now = new Date();
    const today = todayIsoDate(now);
    const jkt = jakartaTimeParts(now);

    // Resolve operational rule (grade-specific fallback to GLOBAL) using Jakarta dayOfWeek (DEF-025)
    const rules = await db
      .select()
      .from(schema.operationalRules)
      .where(
        and(
          eq(schema.operationalRules.schoolId, school.id),
          eq(schema.operationalRules.dayOfWeek, jkt.dayOfWeekId),
        ),
      );
    const rule =
      rules.find((r) => r.gradeScope === gradeScope) ??
      rules.find((r) => r.gradeScope === "GLOBAL");

    const openTime = rule?.openTime ?? school.openTime;
    const tolerance = rule?.lateToleranceMin ?? 15;
    const cutoffMin = timeToMinutes(openTime) + tolerance;

    const [todayRec] = await db
      .select()
      .from(schema.attendances)
      .where(
        and(
          eq(schema.attendances.schoolId, school.id),
          eq(schema.attendances.userId, person.id),
          eq(schema.attendances.date, today),
        ),
      )
      .limit(1);

    // Handle check-in (including upgrading a pre-marked ALPA record) (DEF-025)
    if (!todayRec || (todayRec.status === "ALPA" && !todayRec.checkInTime)) {
      if (enforceSchedule && rule) {
        const scanInStart = timeToMinutes(rule.scanInStart);
        const scanInEnd = timeToMinutes(rule.scanInEnd);
        if (jkt.totalMin < scanInStart) {
          return {
            ok: false,
            message: `Belum masuk jam presensi masuk (dibuka pukul ${rule.scanInStart} WIB).`,
          };
        }
        if (jkt.totalMin > scanInEnd) {
          return {
            ok: false,
            message: `Batas waktu scan masuk (${rule.scanInEnd} WIB) telah berakhir. Gunakan Input Presensi Manual.`,
          };
        }
      }

      const status: "HADIR" | "TERLAMBAT" =
        enforceSchedule && jkt.totalMin > cutoffMin ? "TERLAMBAT" : "HADIR";

      if (todayRec) {
        await db
          .update(schema.attendances)
          .set({
            checkInTime: now,
            status,
            source: "KIOSK_RFID",
          })
          .where(eq(schema.attendances.id, todayRec.id));
      } else {
        await db.insert(schema.attendances).values({
          schoolId: school.id,
          userId: person.id,
          date: today,
          checkInTime: now,
          status,
          source: "KIOSK_RFID",
        });
      }

      revalidatePath("/kiosk");
      revalidatePath("/akademik/absensi/qr");
      revalidatePath("/dashboard");
      revalidatePath("/akademik/absensi/input");
      revalidatePath("/laporan/absensi");
      revalidatePath("/laporan/siswa/detail");
      revalidatePath("/area-siswa/belajar");
      revalidatePath("/area-siswa/absensi-qr");
      revalidatePath("/orangtua/dashboard");

      return {
        ok: true,
        message:
          status === "HADIR"
            ? "Presensi Masuk Berhasil (Tepat Waktu)"
            : "Presensi Masuk Tercatat (Terlambat)",
        scanType: "MASUK",
        status,
        person: {
          name: person.name,
          role: person.role,
          schoolName: school.name,
          detail,
          time: jkt.hhmm,
        },
      };
    }

    if (todayRec.status === "IZIN" || todayRec.status === "SAKIT") {
      return {
        ok: false,
        message: `${person.name} sudah tercatat ${todayRec.status} hari ini.`,
      };
    }

    if (todayRec.checkOutTime) {
      return {
        ok: false,
        message: `${person.name} sudah melakukan presensi masuk dan pulang hari ini.`,
      };
    }

    // Enforce 15-minute cooldown between check-in and check-out (DEF-025)
    if (todayRec.checkInTime && now.getTime() - todayRec.checkInTime.getTime() < KIOSK_COOLDOWN_MS) {
      return {
        ok: false,
        message: "Kartu baru saja dipindai (< 15 menit). Tunggu jeda sebelum presensi pulang.",
      };
    }

    if (enforceSchedule && rule) {
      const scanOutStart = timeToMinutes(rule.scanOutStart);
      const scanOutEnd = timeToMinutes(rule.scanOutEnd);
      if (jkt.totalMin < scanOutStart) {
        return {
          ok: false,
          message: `Belum masuk jam presensi pulang (dibuka pukul ${rule.scanOutStart} WIB).`,
        };
      }
      if (jkt.totalMin > scanOutEnd) {
        return {
          ok: false,
          message: `Jam presensi pulang (${rule.scanOutEnd} WIB) telah berakhir.`,
        };
      }
    }

    await db
      .update(schema.attendances)
      .set({ checkOutTime: now })
      .where(eq(schema.attendances.id, todayRec.id));

    revalidatePath("/kiosk");
    revalidatePath("/akademik/absensi/qr");
    revalidatePath("/akademik/absensi/input");
    revalidatePath("/laporan/absensi");
    revalidatePath("/laporan/siswa/detail");
    revalidatePath("/area-siswa/belajar");
    revalidatePath("/area-siswa/absensi-qr");
    revalidatePath("/orangtua/dashboard");
    return {
      ok: true,
      message: "Presensi Pulang Tercatat",
      scanType: "PULANG",
      status: todayRec.status === "TERLAMBAT" ? "TERLAMBAT" : "HADIR",
      person: {
        name: person.name,
        role: person.role,
        schoolName: school.name,
        detail,
        time: jkt.hhmm,
      },
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. INPUT PRESENSI MANUAL ====================

const manualAttendanceSchema = z.object({
  userId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(schema.ATTENDANCE_STATUSES),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export async function recordManualAttendanceAction(input: unknown): Promise<OpsResult> {
  const operator = await requireUser();
  if (
    !canAccess(operator, "/akademik/absensi/input") &&
    !canAccess(operator, "/akademik/absensi/qr")
  ) {
    return { ok: false, message: "Tidak ada izin input presensi." };
  }
  const parsed = manualAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data presensi tidak valid." };
  }
  const d = parsed.data;

  try {
    const [targetUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, d.userId))
      .limit(1);
    if (!targetUser || !targetUser.schoolId) {
      return { ok: false, message: "Pengguna tidak memiliki unit lembaga." };
    }
    if (!canWriteSchool(operator, targetUser.schoolId)) {
      return { ok: false, message: "Pengguna di luar cakupan lembaga Anda." };
    }

    const [existing] = await db
      .select()
      .from(schema.attendances)
      .where(
        and(
          eq(schema.attendances.schoolId, targetUser.schoolId),
          eq(schema.attendances.userId, d.userId),
          eq(schema.attendances.date, d.date),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(schema.attendances)
        .set({
          status: d.status,
          source: "MANUAL",
          notes: d.notes || null,
        })
        .where(eq(schema.attendances.id, existing.id));
    } else {
      await db.insert(schema.attendances).values({
        schoolId: targetUser.schoolId,
        userId: d.userId,
        date: d.date,
        checkInTime: d.status === "HADIR" || d.status === "TERLAMBAT" ? new Date() : null,
        status: d.status,
        source: "MANUAL",
        notes: d.notes || null,
      });
    }

    await recordAudit({
      userId: operator.id,
      schoolId: targetUser.schoolId,
      action: "RECORD_MANUAL_ATTENDANCE",
      entity: "attendances",
      entityId: targetUser.id,
      meta: { date: d.date, status: d.status },
    });

    revalidatePath("/akademik/absensi/input");
    revalidatePath("/akademik/absensi/qr");
    revalidatePath("/laporan/absensi");
    revalidatePath("/laporan/siswa/detail");
    revalidatePath("/area-siswa/belajar");
    revalidatePath("/area-siswa/absensi-qr");
    revalidatePath("/orangtua/dashboard");
    revalidatePath("/dashboard");
    return { ok: true, message: `Status presensi "${targetUser.name}" disimpan sebagai ${d.status}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. PENGAJUAN & VALIDASI IZIN PTK ====================

const leaveSchema = z.object({
  type: z.enum(schema.LEAVE_TYPES),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(5, "Keterangan alasan minimal 5 karakter.").max(500),
  attachmentName: z.string().trim().max(160).optional().or(z.literal("")),
});

export async function submitLeaveRequestAction(input: unknown): Promise<OpsResult> {
  const current = await requireUser();
  if (!canAccess(current, "/kalender")) {
    return { ok: false, message: "Pengajuan izin PTK hanya tersedia untuk guru & staf." };
  }
  if (!current.schoolId) {
    return { ok: false, message: "Pengajuan izin memerlukan akun terikat unit sekolah." };
  }
  const parsed = leaveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data izin tidak valid." };
  }
  if (parsed.data.endDate < parsed.data.startDate) {
    return { ok: false, message: "Tanggal selesai izin tidak boleh sebelum tanggal mulai." };
  }
  const dates = expandDateRange(parsed.data.startDate, parsed.data.endDate, 32);
  if (dates.length === 0 || dates.length > 30) {
    return { ok: false, message: "Durasi pengajuan izin maksimal 30 hari kalender." };
  }

  try {
    const [created] = await db
      .insert(schema.leaveRequests)
      .values({
        schoolId: current.schoolId,
        userId: current.id,
        type: parsed.data.type,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        reason: parsed.data.reason,
        attachmentName: parsed.data.attachmentName || null,
        status: "PENDING",
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: current.schoolId,
      action: "SUBMIT_LEAVE_REQUEST",
      entity: "leave_requests",
      entityId: created.id,
    });

    revalidatePath("/kalender");
    revalidatePath("/akademik/absensi/monitoring-izin");
    return { ok: true, message: "Pengajuan izin/sakit berhasil dikirim untuk validasi pimpinan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const leaveDecisionSchema = z.enum(["APPROVED", "REJECTED"]);

export async function reviewLeaveRequestAction(
  id: number,
  decision: "APPROVED" | "REJECTED",
): Promise<OpsResult> {
  const operator = await requireUser();
  if (!canAccess(operator, "/akademik/absensi/monitoring-izin")) {
    return { ok: false, message: "Tidak ada izin memvalidasi pengajuan." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID pengajuan tidak valid." };
  }
  const decParsed = leaveDecisionSchema.safeParse(decision);
  if (!decParsed.success) {
    return { ok: false, message: "Keputusan validasi tidak valid." };
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [req] = await tx
        .select()
        .from(schema.leaveRequests)
        .where(eq(schema.leaveRequests.id, id))
        .limit(1);
      if (!req) return { ok: false as const, message: "Pengajuan tidak ditemukan." };
      if (!canWriteSchool(operator, req.schoolId)) {
        return { ok: false as const, message: "Di luar cakupan lembaga Anda." };
      }
      if (req.userId === operator.id) {
        return { ok: false as const, message: "Anda tidak dapat memvalidasi pengajuan izin sendiri." };
      }
      if (req.status !== "PENDING") {
        return { ok: false as const, message: `Pengajuan sudah berstatus ${req.status}.` };
      }

      const [updated] = await tx
        .update(schema.leaveRequests)
        .set({
          status: decParsed.data,
          reviewedBy: operator.id,
          reviewedAt: new Date(),
        })
        .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.status, "PENDING")))
        .returning();

      if (!updated) {
        return { ok: false as const, message: "Pengajuan sudah diproses oleh petugas lain." };
      }

      if (decParsed.data === "APPROVED") {
        const attStatus = req.type === "SAKIT" ? "SAKIT" : "IZIN";
        const allDates = expandDateRange(req.startDate, req.endDate, 31);
        for (const dt of allDates) {
          await tx
            .insert(schema.attendances)
            .values({
              schoolId: req.schoolId,
              userId: req.userId,
              date: dt,
              status: attStatus,
              source: "MANUAL",
              notes: req.reason,
            })
            .onConflictDoNothing();
        }
      }

      return { ok: true as const, schoolId: req.schoolId };
    });

    if (!result.ok) return result;

    await recordAudit({
      userId: operator.id,
      schoolId: result.schoolId,
      action: `LEAVE_${decParsed.data}`,
      entity: "leave_requests",
      entityId: id,
    });

    revalidatePath("/akademik/absensi/monitoring-izin");
    revalidatePath("/kalender");
    revalidatePath("/laporan/absensi");
    return {
      ok: true,
      message: `Pengajuan ${decParsed.data === "APPROVED" ? "disetujui" : "ditolak"}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. LIVE KBM & JURNAL MENGAJAR ====================

const journalSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  scheduleId: z.preprocess((v) => (!v ? null : Number(v)), z.number().int().positive().nullable()),
  teacherId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  topic: z.string().trim().min(3, "Materi ajar minimal 3 karakter.").max(300),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function startTeachingJournalAction(input: unknown): Promise<OpsResult> {
  const current = await requireUser();
  const isMonitor = canAccess(current, "/akademik/monitoring");
  const isTeacher = TEACHER_ROLES.has(current.role);
  if (!isMonitor && !isTeacher) {
    return { ok: false, message: "Tidak ada izin mencatat jurnal KBM." };
  }
  const parsed = journalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data jurnal tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(current, d.schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  // Teachers cannot spoof another teacher's journal (DEF-011)
  const effectiveTeacherId = isTeacher && !isMonitor ? current.id : d.teacherId;

  try {
    // Verify teacher, classroom, subject, and optional schedule belong to school (DEF-014)
    const [[teacher], [classroom], [subject], schedRows] = await Promise.all([
      db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.id, effectiveTeacherId), eq(schema.users.schoolId, d.schoolId)))
        .limit(1),
      db
        .select({ id: schema.classrooms.id })
        .from(schema.classrooms)
        .where(and(eq(schema.classrooms.id, d.classroomId), eq(schema.classrooms.schoolId, d.schoolId)))
        .limit(1),
      db
        .select({ id: schema.subjects.id })
        .from(schema.subjects)
        .where(and(eq(schema.subjects.id, d.subjectId), eq(schema.subjects.schoolId, d.schoolId)))
        .limit(1),
      d.scheduleId
        ? db
            .select({ id: schema.schedules.id })
            .from(schema.schedules)
            .where(and(eq(schema.schedules.id, d.scheduleId), eq(schema.schedules.schoolId, d.schoolId)))
            .limit(1)
        : Promise.resolve([]),
    ]);

    if (!teacher) return { ok: false, message: "Guru tidak terdaftar pada unit sekolah ini." };
    if (!classroom) return { ok: false, message: "Kelas bukan milik unit sekolah ini." };
    if (!subject) return { ok: false, message: "Mata pelajaran bukan milik unit sekolah ini." };
    if (d.scheduleId && schedRows.length === 0) {
      return { ok: false, message: "Jadwal bukan milik unit sekolah ini." };
    }

    const [created] = await db
      .insert(schema.teachingJournals)
      .values({
        schoolId: d.schoolId,
        scheduleId: d.scheduleId,
        teacherId: effectiveTeacherId,
        classroomId: d.classroomId,
        subjectId: d.subjectId,
        topic: d.topic,
        date: todayIsoDate(),
        notes: d.notes || null,
        status: "BERLANGSUNG",
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: d.schoolId,
      action: "START_TEACHING_JOURNAL",
      entity: "teaching_journals",
      entityId: created.id,
    });

    revalidatePath("/akademik/monitoring");
    revalidatePath("/yayasan/monitoring-kbm");
    revalidatePath("/laporan/rekap-jurnal");
    revalidatePath("/laporan/smart-kinerja-guru");
    revalidatePath("/dashboard");
    return { ok: true, message: "Sesi KBM & Jurnal Mengajar dimulai." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function finishTeachingJournalAction(id: number): Promise<OpsResult> {
  const current = await requireUser();
  const isMonitor = canAccess(current, "/akademik/monitoring");
  const isTeacher = TEACHER_ROLES.has(current.role);
  // Enforce RBAC before DB query (DEF-011)
  if (!isMonitor && !isTeacher) {
    return { ok: false, message: "Tidak ada izin menyelesaikan jurnal KBM." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID jurnal tidak valid." };
  }

  try {
    const [j] = await db
      .select()
      .from(schema.teachingJournals)
      .where(eq(schema.teachingJournals.id, id))
      .limit(1);
    if (!j) return { ok: false, message: "Jurnal tidak ditemukan." };
    if (!canWriteSchool(current, j.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }
    if (!isMonitor && j.teacherId !== current.id) {
      return { ok: false, message: "Anda hanya dapat menyelesaikan sesi KBM milik sendiri." };
    }

    await db
      .update(schema.teachingJournals)
      .set({ status: "SELESAI", checkOutAt: new Date() })
      .where(eq(schema.teachingJournals.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: j.schoolId,
      action: "FINISH_TEACHING_JOURNAL",
      entity: "teaching_journals",
      entityId: id,
    });

    revalidatePath("/akademik/monitoring");
    revalidatePath("/yayasan/monitoring-kbm");
    revalidatePath("/laporan/rekap-jurnal");
    revalidatePath("/laporan/smart-kinerja-guru");
    return { ok: true, message: "Sesi KBM diselesaikan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 5. KEAMANAN SATPAM & BUKU TAMU ====================

const guestSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  visitorName: z.string().trim().min(2, "Nama tamu wajib diisi.").max(120),
  institution: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  purpose: z.string().trim().min(3, "Tujuan kunjungan wajib diisi.").max(300),
  hostPerson: z.string().trim().max(120).optional().or(z.literal("")),
});

export async function createGuestAction(input: unknown): Promise<OpsResult & { qrCode?: string }> {
  const operator = await requireUser();
  if (!canAccess(operator, "/satpam/monitor")) {
    return { ok: false, message: "Tidak ada akses buku tamu satpam." };
  }
  const parsed = guestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tamu tidak valid." };
  }
  if (!canWriteSchool(operator, parsed.data.schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  try {
    const qrCode = generateUniqueRef("PASS");
    const [created] = await db
      .insert(schema.guestLogs)
      .values({
        schoolId: parsed.data.schoolId,
        visitorName: parsed.data.visitorName,
        institution: parsed.data.institution || null,
        phone: parsed.data.phone || null,
        purpose: parsed.data.purpose,
        hostPerson: parsed.data.hostPerson || null,
        qrCode,
        status: "INSIDE",
      })
      .returning();

    await recordAudit({
      userId: operator.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_GUEST_LOG",
      entity: "guest_logs",
      entityId: created.id,
    });

    revalidatePath("/satpam/monitor");
    revalidatePath("/satpam/monitor-qr");
    revalidatePath("/pimpinan/tamu");
    return { ok: true, message: `Tamu dicatat dengan Pass QR: ${qrCode}`, qrCode };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function scanGuestQrAction(qrCodeRaw: string): Promise<OpsResult> {
  const operator = await requireUser();
  if (!canAccess(operator, "/satpam/monitor-qr")) {
    return { ok: false, message: "Tidak ada akses scanner gerbang." };
  }
  const code = typeof qrCodeRaw === "string" ? qrCodeRaw.trim().toUpperCase() : "";
  if (!code || code.length > 64) return { ok: false, message: "Kode QR kosong atau tidak valid." };

  try {
    const [guest] = await db
      .select()
      .from(schema.guestLogs)
      .where(eq(schema.guestLogs.qrCode, code))
      .limit(1);

    if (!guest) return { ok: false, message: `Pass QR "${code}" tidak dikenali.` };
    if (!canWriteSchool(operator, guest.schoolId)) {
      return { ok: false, message: "Pass QR milik unit lembaga lain." };
    }

    if (guest.status === "CHECKED_OUT") {
      return { ok: false, message: `Pass "${code}" (${guest.visitorName}) sudah check-out sebelumnya.` };
    }

    await db
      .update(schema.guestLogs)
      .set({ status: "CHECKED_OUT", checkOutAt: new Date() })
      .where(and(eq(schema.guestLogs.id, guest.id), eq(schema.guestLogs.status, "INSIDE")));

    await recordAudit({
      userId: operator.id,
      schoolId: guest.schoolId,
      action: "SCAN_GUEST_CHECKOUT",
      entity: "guest_logs",
      entityId: guest.id,
    });

    revalidatePath("/satpam/monitor");
    revalidatePath("/satpam/monitor-qr");
    revalidatePath("/pimpinan/tamu");
    return { ok: true, message: `Verifikasi QR berhasil: ${guest.visitorName} tercatat Check-Out.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function checkoutGuestAction(id: number): Promise<OpsResult> {
  const operator = await requireUser();
  // Enforce Satpam / Front Desk RBAC before DB query (DEF-011)
  if (!canAccess(operator, "/satpam/monitor")) {
    return { ok: false, message: "Tidak ada izin melakukan check-out tamu." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID tamu tidak valid." };
  }

  try {
    const [guest] = await db
      .select()
      .from(schema.guestLogs)
      .where(eq(schema.guestLogs.id, id))
      .limit(1);
    if (!guest) return { ok: false, message: "Data tamu tidak ditemukan." };
    if (!canWriteSchool(operator, guest.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    await db
      .update(schema.guestLogs)
      .set({ status: "CHECKED_OUT", checkOutAt: new Date() })
      .where(and(eq(schema.guestLogs.id, id), eq(schema.guestLogs.status, "INSIDE")));

    await recordAudit({
      userId: operator.id,
      schoolId: guest.schoolId,
      action: "CHECKOUT_GUEST",
      entity: "guest_logs",
      entityId: id,
    });

    revalidatePath("/satpam/monitor");
    revalidatePath("/satpam/monitor-qr");
    revalidatePath("/pimpinan/tamu");
    return { ok: true, message: `Tamu "${guest.visitorName}" telah check-out.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 6. SMART KALENDER MEMO ====================

const memoSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  content: z.string().trim().min(2, "Catatan agenda minimal 2 karakter.").max(400),
});

export async function createMemoAction(input: unknown): Promise<OpsResult> {
  const current = await requireUser();
  if (!canAccess(current, "/kalender")) {
    return { ok: false, message: "Tidak ada izin menambah catatan kalender." };
  }
  const parsed = memoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Catatan tidak valid." };
  }

  try {
    await db.insert(schema.calendarMemos).values({
      userId: current.id,
      schoolId: current.schoolId,
      date: parsed.data.date,
      content: parsed.data.content,
    });

    revalidatePath("/kalender");
    return { ok: true, message: "Agenda kalender disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteMemoAction(id: number): Promise<OpsResult> {
  const current = await requireUser();
  if (!canAccess(current, "/kalender")) {
    return { ok: false, message: "Tidak ada izin menghapus catatan kalender." };
  }
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID catatan tidak valid." };

  try {
    await db
      .delete(schema.calendarMemos)
      .where(and(eq(schema.calendarMemos.id, id), eq(schema.calendarMemos.userId, current.id)));
    revalidatePath("/kalender");
    return { ok: true, message: "Agenda dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
