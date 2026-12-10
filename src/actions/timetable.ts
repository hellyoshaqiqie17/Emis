"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type TimetableResult = { ok: boolean; message: string };

// ==================== 1. JADWAL PELAJARAN MANUAL ====================

const scheduleSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  teacherId: z.coerce.number().int().positive(),
  roomId: z.preprocess(
    (v) => (v === "" || v === "NONE" || !v ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  timeSlotId: z.coerce.number().int().positive(),
});

export async function createScheduleAction(input: unknown): Promise<TimetableResult> {
  const current = await requireUser();
  // Viewing /akademik/jadwal is open to TEACHERS (PO decision DEF-034), but mutating schedules stays ACADEMIC-only
  if (!canAccess(current, "/akademik/generate-jadwal-otomatis")) {
    return { ok: false, message: "Tidak ada izin mengubah jadwal." };
  }
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data jadwal tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(current, d.schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  try {
    // Verify all foreign keys belong to target school & slot is valid teaching slot (DEF-014)
    const [[activeAy], [classroom], [subject], [teacher], [slot], roomRows] = await Promise.all([
      db
        .select()
        .from(schema.academicYears)
        .where(and(eq(schema.academicYears.schoolId, d.schoolId), eq(schema.academicYears.isActive, true)))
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
      db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.id, d.teacherId), eq(schema.users.schoolId, d.schoolId)))
        .limit(1),
      db
        .select()
        .from(schema.timeSlots)
        .where(and(eq(schema.timeSlots.id, d.timeSlotId), eq(schema.timeSlots.schoolId, d.schoolId)))
        .limit(1),
      d.roomId
        ? db
            .select({ id: schema.rooms.id })
            .from(schema.rooms)
            .where(and(eq(schema.rooms.id, d.roomId), eq(schema.rooms.schoolId, d.schoolId)))
            .limit(1)
        : Promise.resolve([]),
    ]);

    if (!activeAy) return { ok: false, message: "Tahun ajaran aktif belum diset untuk sekolah ini." };
    if (!classroom) return { ok: false, message: "Kelas bukan milik unit sekolah ini." };
    if (!subject) return { ok: false, message: "Mata pelajaran bukan milik unit sekolah ini." };
    if (!teacher) return { ok: false, message: "Guru bukan milik unit sekolah ini." };
    if (!slot || slot.isBreak) return { ok: false, message: "Slot waktu tidak valid atau merupakan jam istirahat." };
    if (slot.dayOfWeek !== d.dayOfWeek) {
      return { ok: false, message: "Slot waktu tidak sesuai dengan hari yang dipilih." };
    }
    if (d.roomId && roomRows.length === 0) {
      return { ok: false, message: "Ruangan bukan milik unit sekolah ini." };
    }

    const res = await db.transaction(async (tx) => {
      const existingAtSlot = await tx
        .select()
        .from(schema.schedules)
        .where(
          and(
            eq(schema.schedules.schoolId, d.schoolId),
            eq(schema.schedules.academicYearId, activeAy.id),
            eq(schema.schedules.dayOfWeek, d.dayOfWeek),
            eq(schema.schedules.timeSlotId, d.timeSlotId),
          ),
        );

      if (existingAtSlot.some((s) => s.classroomId === d.classroomId)) {
        return { ok: false, message: "Bentrok: Kelas tersebut sudah memiliki jadwal di jam ini." };
      }
      if (existingAtSlot.some((s) => s.teacherId === d.teacherId)) {
        return { ok: false, message: "Bentrok: Guru tersebut sudah mengajar di kelas lain pada jam ini." };
      }
      if (d.roomId && existingAtSlot.some((s) => s.roomId === d.roomId)) {
        return { ok: false, message: "Bentrok: Ruangan sedang digunakan kelas lain pada jam ini." };
      }

      const [created] = await tx
        .insert(schema.schedules)
        .values({
          ...d,
          academicYearId: activeAy.id,
        })
        .returning();
      return { ok: true, id: created.id, message: "Jadwal pelajaran ditambahkan." };
    });

    if (!res.ok) return res;

    await recordAudit({
      userId: current.id,
      schoolId: d.schoolId,
      action: "CREATE_SCHEDULE",
      entity: "schedules",
      entityId: res.id,
    });
    revalidatePath("/akademik/jadwal");
    return { ok: true, message: res.message };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteScheduleAction(id: number): Promise<TimetableResult> {
  const current = await requireUser();
  // Mutating schedules remains restricted to ACADEMIC staff even though TEACHERS can view /akademik/jadwal
  if (!canAccess(current, "/akademik/generate-jadwal-otomatis")) {
    return { ok: false, message: "Tidak ada izin." };
  }
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID jadwal tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.schedules)
      .where(eq(schema.schedules.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Jadwal tidak ditemukan." };
    if (!canWriteSchool(current, target.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    await db.delete(schema.schedules).where(eq(schema.schedules.id, id));
    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: "DELETE_SCHEDULE",
      entity: "schedules",
      entityId: id,
    });
    revalidatePath("/akademik/jadwal");
    return { ok: true, message: "Jadwal dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. SMART AUTO-TIMETABLING ENGINE ====================

function splitWeeklyHours(totalJp: number): number[] {
  const blocks: number[] = [];
  let rem = totalJp;
  while (rem > 0) {
    if (rem >= 3 || rem === 2) {
      blocks.push(2);
      rem -= 2;
    } else {
      blocks.push(1);
      rem -= 1;
    }
  }
  return blocks;
}

export async function autoGenerateScheduleAction(schoolId: number): Promise<TimetableResult> {
  const current = await requireUser();
  if (!canAccess(current, "/akademik/generate-jadwal-otomatis")) {
    return { ok: false, message: "Tidak ada izin menjalankan generator jadwal." };
  }
  const sidCheck = positiveIntId.safeParse(schoolId);
  if (!sidCheck.success || !canWriteSchool(current, sidCheck.data)) {
    return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
  }

  try {
    const [activeAy] = await db
      .select()
      .from(schema.academicYears)
      .where(and(eq(schema.academicYears.schoolId, schoolId), eq(schema.academicYears.isActive, true)))
      .limit(1);

    if (!activeAy) {
      return { ok: false, message: "Gagal: Tahun Ajaran Aktif belum dipilih untuk lembaga ini." };
    }

    const slots = await db
      .select()
      .from(schema.timeSlots)
      .where(and(eq(schema.timeSlots.schoolId, schoolId), eq(schema.timeSlots.isBreak, false)))
      .orderBy(asc(schema.timeSlots.dayOfWeek), asc(schema.timeSlots.slotNumber));

    if (slots.length === 0) {
      return { ok: false, message: "Gagal: Master Jam Pelajaran (Slot Waktu) masih kosong." };
    }

    const assignments = await db
      .select()
      .from(schema.teachingAssignments)
      .where(
        and(
          eq(schema.teachingAssignments.schoolId, schoolId),
          eq(schema.teachingAssignments.academicYearId, activeAy.id),
        ),
      );

    if (assignments.length === 0) {
      return { ok: false, message: "Gagal: Belum ada Beban Mengajar Guru untuk tahun ajaran aktif." };
    }

    const schoolClasses = await db
      .select()
      .from(schema.classrooms)
      .where(eq(schema.classrooms.schoolId, schoolId));
    const classRoomMap = new Map(schoolClasses.map((c) => [c.id, c.roomId]));

    const slotsByDay = new Map<number, typeof slots>();
    for (const s of slots) {
      const arr = slotsByDay.get(s.dayOfWeek) ?? [];
      arr.push(s);
      slotsByDay.set(s.dayOfWeek, arr);
    }
    const availableDays = Array.from(slotsByDay.keys()).sort((a, b) => a - b);

    const teacherBusy = new Set<string>();
    const classBusy = new Set<string>();
    const roomBusy = new Set<string>();
    const generated: Array<typeof schema.schedules.$inferInsert> = [];

    const ordered = [...assignments].sort((a, b) => b.weeklyHours - a.weeklyHours);
    let totalRequested = 0;

    for (const a of ordered) {
      totalRequested += a.weeklyHours;
      const blocks = splitWeeklyHours(a.weeklyHours);
      const roomId = classRoomMap.get(a.classroomId) ?? null;
      const usedDaysForSubjectInClass = new Set<number>();

      for (const blockLen of blocks) {
        let placed = false;

        const dayOrder = [
          ...availableDays.filter((d) => !usedDaysForSubjectInClass.has(d)),
          ...availableDays.filter((d) => usedDaysForSubjectInClass.has(d)),
        ];

        for (const day of dayOrder) {
          const daySlots = slotsByDay.get(day) ?? [];
          for (let i = 0; i <= daySlots.length - blockLen; i++) {
            const candidateSlice = daySlots.slice(i, i + blockLen);
            // Enforce true contiguity without spanning across break slots (DEF-025)
            const trulyContiguous = candidateSlice.every(
              (sl, idx) => idx === 0 || sl.slotNumber === candidateSlice[idx - 1].slotNumber + 1,
            );
            if (!trulyContiguous) continue;

            const free = candidateSlice.every((sl) => {
              if (teacherBusy.has(`${a.teacherId}:${sl.id}`)) return false;
              if (classBusy.has(`${a.classroomId}:${sl.id}`)) return false;
              if (roomId && roomBusy.has(`${roomId}:${sl.id}`)) return false;
              return true;
            });

            if (free) {
              for (const sl of candidateSlice) {
                teacherBusy.add(`${a.teacherId}:${sl.id}`);
                classBusy.add(`${a.classroomId}:${sl.id}`);
                if (roomId) roomBusy.add(`${roomId}:${sl.id}`);
                generated.push({
                  schoolId,
                  academicYearId: activeAy.id,
                  classroomId: a.classroomId,
                  subjectId: a.subjectId,
                  teacherId: a.teacherId,
                  roomId,
                  dayOfWeek: day,
                  timeSlotId: sl.id,
                });
              }
              usedDaysForSubjectInClass.add(day);
              placed = true;
              break;
            }
          }
          if (placed) break;
        }

        if (!placed) {
          let remaining = blockLen;
          for (const day of availableDays) {
            for (const sl of slotsByDay.get(day) ?? []) {
              if (remaining === 0) break;
              if (teacherBusy.has(`${a.teacherId}:${sl.id}`)) continue;
              if (classBusy.has(`${a.classroomId}:${sl.id}`)) continue;
              if (roomId && roomBusy.has(`${roomId}:${sl.id}`)) continue;

              teacherBusy.add(`${a.teacherId}:${sl.id}`);
              classBusy.add(`${a.classroomId}:${sl.id}`);
              if (roomId) roomBusy.add(`${roomId}:${sl.id}`);
              generated.push({
                schoolId,
                academicYearId: activeAy.id,
                classroomId: a.classroomId,
                subjectId: a.subjectId,
                teacherId: a.teacherId,
                roomId,
                dayOfWeek: day,
                timeSlotId: sl.id,
              });
              remaining--;
            }
            if (remaining === 0) break;
          }
        }
      }
    }

    // Atomic replace inside db.transaction() so schedule is never half-wiped
    await db.transaction(async (tx) => {
      await tx
        .delete(schema.schedules)
        .where(
          and(
            eq(schema.schedules.schoolId, schoolId),
            eq(schema.schedules.academicYearId, activeAy.id),
          ),
        );
      if (generated.length > 0) {
        await tx.insert(schema.schedules).values(generated);
      }
    });

    await recordAudit({
      userId: current.id,
      schoolId,
      action: "AUTO_GENERATE_SCHEDULE",
      entity: "schedules",
      entityId: schoolId,
      meta: { placed: generated.length, requested: totalRequested },
    });

    revalidatePath("/akademik/jadwal");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    revalidatePath("/akademik/monitoring");

    const unplaced = totalRequested - generated.length;
    return {
      ok: true,
      message:
        unplaced === 0
          ? `Sukses! ${generated.length}/${totalRequested} JP jadwal berhasil disusun tanpa bentrok.`
          : `Selesai sebagian: ${generated.length}/${totalRequested} JP ditempatkan (${unplaced} JP tidak kebagian slot kosong; tambah slot waktu).`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. JAM OPERASIONAL ====================

const opRuleSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  gradeScope: z.string().trim().min(1).max(32),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  openTime: z.string().regex(/^\d{2}:\d{2}$/),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/),
  scanInStart: z.string().regex(/^\d{2}:\d{2}$/),
  scanInEnd: z.string().regex(/^\d{2}:\d{2}$/),
  lateToleranceMin: z.coerce.number().int().min(0).max(180),
  scanOutStart: z.string().regex(/^\d{2}:\d{2}$/),
  scanOutEnd: z.string().regex(/^\d{2}:\d{2}$/),
});

export async function upsertOperationalRuleAction(input: unknown): Promise<TimetableResult> {
  const current = await requireUser();
  if (!canAccess(current, "/pengaturan/jam-operasional")) {
    return { ok: false, message: "Tidak ada izin mengubah jam operasional." };
  }
  const parsed = opRuleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Format jam tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(current, d.schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  try {
    const [existing] = await db
      .select()
      .from(schema.operationalRules)
      .where(
        and(
          eq(schema.operationalRules.schoolId, d.schoolId),
          eq(schema.operationalRules.gradeScope, d.gradeScope),
          eq(schema.operationalRules.dayOfWeek, d.dayOfWeek),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(schema.operationalRules)
        .set({
          openTime: d.openTime,
          closeTime: d.closeTime,
          scanInStart: d.scanInStart,
          scanInEnd: d.scanInEnd,
          lateToleranceMin: d.lateToleranceMin,
          scanOutStart: d.scanOutStart,
          scanOutEnd: d.scanOutEnd,
        })
        .where(eq(schema.operationalRules.id, existing.id));
    } else {
      await db.insert(schema.operationalRules).values(d);
    }

    await recordAudit({
      userId: current.id,
      schoolId: d.schoolId,
      action: "UPSERT_OPERATIONAL_RULE",
      entity: "operational_rules",
      meta: { gradeScope: d.gradeScope, dayOfWeek: d.dayOfWeek },
    });

    revalidatePath("/pengaturan/jam-operasional");
    return { ok: true, message: "Aturan jam operasional & toleransi scan diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. KALENDER PENDIDIKAN & HARI LIBUR ====================

const holidaySchema = z.object({
  schoolId: z.preprocess(
    (v) => (v === "" || v === "ALL" || !v ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
  title: z.string().trim().min(2, "Nama agenda libur minimal 2 karakter.").max(160),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isNational: z.boolean().default(false),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
});

export async function createHolidayAction(input: unknown): Promise<TimetableResult> {
  const current = await requireUser();
  if (!canAccess(current, "/harilibur")) {
    return { ok: false, message: "Tidak ada izin mengelola kalender libur." };
  }
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data agenda tidak valid." };
  }
  const d = parsed.data;
  if (d.endDate < d.startDate) {
    return { ok: false, message: "Tanggal selesai libur tidak boleh sebelum tanggal mulai." };
  }

  // Restrict global/national holidays (schoolId=null) to global foundation roles (DEF-012)
  const wantsGlobal = d.isNational || d.schoolId === null;
  if (wantsGlobal && !isGlobalRole(current.role)) {
    return {
      ok: false,
      message: "Hanya admin tingkat Yayasan yang dapat membuat hari libur nasional/global.",
    };
  }

  const schoolId = d.isNational ? null : (isGlobalRole(current.role) ? d.schoolId : current.schoolId);
  if (!isGlobalRole(current.role) && schoolId === null) {
    return { ok: false, message: "Akun Anda belum terikat ke unit sekolah." };
  }
  if (schoolId !== null && !canWriteSchool(current, schoolId)) {
    return { ok: false, message: "Di luar cakupan lembaga Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.holidays)
      .values({
        schoolId,
        title: d.title,
        startDate: d.startDate,
        endDate: d.endDate,
        isNational: isGlobalRole(current.role) ? d.isNational : false,
        notes: d.notes || null,
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId,
      action: "CREATE_HOLIDAY",
      entity: "holidays",
      entityId: created.id,
    });
    revalidatePath("/harilibur");
    return { ok: true, message: `Agenda libur "${d.title}" disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function generateSundayHolidaysAction(year: number): Promise<TimetableResult> {
  const current = await requireUser();
  if (!canAccess(current, "/harilibur")) {
    return { ok: false, message: "Tidak ada izin." };
  }
  // Global holiday generator restricted to global roles (DEF-012)
  if (!isGlobalRole(current.role)) {
    return {
      ok: false,
      message: "Hanya admin tingkat Yayasan yang dapat men-generate hari libur global.",
    };
  }
  const yr = z.coerce.number().int().min(2020).max(2100).safeParse(year);
  if (!yr.success) return { ok: false, message: "Tahun kalender tidak valid (2020-2100)." };

  try {
    const existing = await db
      .select({ startDate: schema.holidays.startDate })
      .from(schema.holidays)
      .where(eq(schema.holidays.title, "Libur Hari Minggu"));
    const seen = new Set(existing.map((e) => e.startDate));

    const toInsert: Array<typeof schema.holidays.$inferInsert> = [];
    const d = new Date(Date.UTC(yr.data, 0, 1));
    while (d.getUTCFullYear() === yr.data) {
      if (d.getUTCDay() === 0) {
        const iso = d.toISOString().slice(0, 10);
        if (!seen.has(iso)) {
          toInsert.push({
            schoolId: null,
            title: "Libur Hari Minggu",
            startDate: iso,
            endDate: iso,
            isNational: true,
          });
        }
      }
      d.setUTCDate(d.getUTCDate() + 1);
    }

    if (toInsert.length > 0) {
      await db.insert(schema.holidays).values(toInsert);
    }

    await recordAudit({
      userId: current.id,
      action: "GENERATE_SUNDAY_HOLIDAYS",
      entity: "holidays",
      meta: { year: yr.data, inserted: toInsert.length },
    });
    revalidatePath("/harilibur");
    return { ok: true, message: `${toInsert.length} tanggal Hari Minggu tahun ${yr.data} ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteHolidayAction(id: number): Promise<TimetableResult> {
  const current = await requireUser();
  if (!canAccess(current, "/harilibur")) {
    return { ok: false, message: "Tidak ada izin." };
  }
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID libur tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.holidays)
      .where(eq(schema.holidays.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Agenda tidak ditemukan." };
    // Block unit staff from deleting global/national holidays (DEF-012)
    if (target.schoolId === null && !isGlobalRole(current.role)) {
      return { ok: false, message: "Hanya admin tingkat Yayasan yang dapat menghapus hari libur nasional/global." };
    }
    if (target.schoolId !== null && !canWriteSchool(current, target.schoolId)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    await db.delete(schema.holidays).where(eq(schema.holidays.id, id));
    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: "DELETE_HOLIDAY",
      entity: "holidays",
      entityId: id,
    });
    revalidatePath("/harilibur");
    return { ok: true, message: "Agenda libur dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
