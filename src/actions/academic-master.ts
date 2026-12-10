"use server";

import { and, count, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { minutesToTime, timeToMinutes } from "@/lib/phase1-constants";
import { canPerform, type PermissionAction } from "@/lib/nav";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type Phase1Result = { ok: boolean; message: string };

async function guardRoute(route: string, action: PermissionAction = "UPDATE") {
  const user = await requireUser();
  if (!canPerform(user, route, action)) {
    const label =
      action === "DELETE"
        ? "menghapus data (DELETE)"
        : action === "UPDATE"
          ? "menambah atau mengubah data (UPDATE)"
          : "mengakses modul ini (VIEW)";
    return { user: null, error: `Role Anda tidak memiliki izin untuk ${label} pada modul ini.` };
  }
  return { user, error: null };
}

async function guardModule(
  route: string,
  schoolId: number,
  action: PermissionAction = "UPDATE",
) {
  const { user, error } = await guardRoute(route, action);
  if (!user) return { user: null, error };
  if (!canWriteSchool(user, schoolId)) {
    return { user: null, error: "Lembaga di luar cakupan akses Anda." };
  }
  return { user, error: null };
}

// ==================== 1. TAHUN AJARAN ====================

const aySchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z
    .string()
    .trim()
    .regex(/^\d{4}\/\d{4}$/, "Format tahun ajaran harus YYYY/YYYY (mis. 2026/2027)."),
  semester: z.enum(schema.SEMESTERS),
});

export async function createAcademicYearAction(input: unknown): Promise<Phase1Result> {
  const { user: authUser, error: routeErr } = await guardRoute("/master/tahun-ajaran");
  if (!authUser) return { ok: false, message: routeErr! };

  const parsed = aySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  if (!canWriteSchool(authUser, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.academicYears)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        semester: parsed.data.semester,
        isActive: false,
      })
      .returning();

    await recordAudit({
      userId: authUser.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_ACADEMIC_YEAR",
      entity: "academic_years",
      entityId: created.id,
      meta: { name: created.name, semester: created.semester },
    });

    revalidatePath("/master/tahun-ajaran");
    return { ok: true, message: `Tahun ajaran ${created.name} (${created.semester}) ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateAcademicYearAction(
  id: number,
  input: unknown,
): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tahun-ajaran");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID tahun ajaran tidak valid." };
  }

  const parsed = aySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data tahun ajaran tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.academicYears)
      .where(eq(schema.academicYears.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Tahun ajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db
      .update(schema.academicYears)
      .set({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        semester: parsed.data.semester,
      })
      .where(eq(schema.academicYears.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "UPDATE_ACADEMIC_YEAR",
      entity: "academic_years",
      entityId: id,
      meta: { name: parsed.data.name, semester: parsed.data.semester },
    });

    revalidatePath("/master/tahun-ajaran");
    revalidatePath("/master/tugas-mengajar");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    return {
      ok: true,
      message: `Tahun ajaran ${parsed.data.name} (${parsed.data.semester}) berhasil diperbarui.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deactivateAcademicYearAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tahun-ajaran");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID tahun ajaran tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.academicYears)
      .where(eq(schema.academicYears.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Tahun ajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db
      .update(schema.academicYears)
      .set({ isActive: false })
      .where(eq(schema.academicYears.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DEACTIVATE_ACADEMIC_YEAR",
      entity: "academic_years",
      entityId: id,
      meta: { schoolId: target.schoolId, name: target.name },
    });

    revalidatePath("/master/tahun-ajaran");
    revalidatePath("/master/tugas-mengajar");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    return {
      ok: true,
      message: `Tahun ajaran ${target.name} (${target.semester}) dinonaktifkan.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function activateAcademicYearAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tahun-ajaran");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID tahun ajaran tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.academicYears)
      .where(eq(schema.academicYears.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Tahun ajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.academicYears)
        .set({ isActive: false })
        .where(eq(schema.academicYears.schoolId, target.schoolId));

      await tx
        .update(schema.academicYears)
        .set({ isActive: true })
        .where(eq(schema.academicYears.id, id));
    });

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "ACTIVATE_ACADEMIC_YEAR",
      entity: "academic_years",
      entityId: id,
      meta: { schoolId: target.schoolId, name: target.name },
    });

    revalidatePath("/master/tahun-ajaran");
    revalidatePath("/master/tugas-mengajar");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    return { ok: true, message: `Tahun ajaran ${target.name} (${target.semester}) diaktifkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteAcademicYearAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tahun-ajaran", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID tahun ajaran tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.academicYears)
      .where(eq(schema.academicYears.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Tahun ajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }
    if (target.isActive) {
      return {
        ok: false,
        message: "Nonaktifkan tahun ajaran ini terlebih dahulu sebelum menghapusnya.",
      };
    }

    await db.delete(schema.academicYears).where(eq(schema.academicYears.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_ACADEMIC_YEAR",
      entity: "academic_years",
      entityId: id,
    });
    revalidatePath("/master/tahun-ajaran");
    return { ok: true, message: "Tahun ajaran dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. RUANGAN ====================

const roomSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Nama ruangan minimal 2 karakter.").max(120),
  code: z.string().trim().max(32).optional().or(z.literal("")),
  capacity: z.coerce.number().int().min(1).max(500).default(32),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function createRoomAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/ruangan");
  if (!user) return { ok: false, message: error! };

  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data ruangan tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.rooms)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        code: parsed.data.code || null,
        capacity: parsed.data.capacity,
        description: parsed.data.description || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_ROOM",
      entity: "rooms",
      entityId: created.id,
    });

    revalidatePath("/master/ruangan");
    revalidatePath("/master/kelas");
    return { ok: true, message: `Ruangan "${created.name}" berhasil disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateRoomAction(id: number, input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/ruangan");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID ruangan tidak valid." };

  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const [target] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, id)).limit(1);
    if (!target) return { ok: false, message: "Ruangan tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db
      .update(schema.rooms)
      .set({
        name: parsed.data.name,
        code: parsed.data.code || null,
        capacity: parsed.data.capacity,
        description: parsed.data.description || null,
      })
      .where(eq(schema.rooms.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "UPDATE_ROOM",
      entity: "rooms",
      entityId: id,
    });

    revalidatePath("/master/ruangan");
    revalidatePath("/master/kelas");
    return { ok: true, message: `Ruangan "${parsed.data.name}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteRoomAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/ruangan", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID ruangan tidak valid." };

  try {
    const [target] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, id)).limit(1);
    if (!target) return { ok: false, message: "Ruangan tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.rooms).where(eq(schema.rooms.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_ROOM",
      entity: "rooms",
      entityId: id,
    });
    revalidatePath("/master/ruangan");
    return { ok: true, message: `Ruangan "${target.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. ROMBEL / KELAS ====================

const classroomSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1, "Nama kelas wajib diisi.").max(64),
  gradeLevel: z.string().trim().min(1, "Tingkat kelas wajib dipilih.").max(24),
  homeroomTeacherId: z.preprocess(
    (v) => (v === "" || v === "NONE" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
  roomId: z.preprocess(
    (v) => (v === "" || v === "NONE" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
});

async function validateClassroomRefs(
  schoolId: number,
  homeroomTeacherId: number | null,
  roomId: number | null,
): Promise<string | null> {
  if (homeroomTeacherId !== null) {
    const [teacher] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(eq(schema.users.id, homeroomTeacherId), eq(schema.users.schoolId, schoolId)),
      )
      .limit(1);
    if (!teacher) return "Wali kelas bukan milik unit sekolah ini.";
  }
  if (roomId !== null) {
    const [room] = await db
      .select({ id: schema.rooms.id })
      .from(schema.rooms)
      .where(and(eq(schema.rooms.id, roomId), eq(schema.rooms.schoolId, schoolId)))
      .limit(1);
    if (!room) return "Ruangan bukan milik unit sekolah ini.";
  }
  return null;
}

export async function createClassroomAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/kelas");
  if (!user) return { ok: false, message: error! };

  const parsed = classroomSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data kelas tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const refErr = await validateClassroomRefs(
      parsed.data.schoolId,
      parsed.data.homeroomTeacherId,
      parsed.data.roomId,
    );
    if (refErr) return { ok: false, message: refErr };

    const [created] = await db
      .insert(schema.classrooms)
      .values(parsed.data)
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_CLASSROOM",
      entity: "classrooms",
      entityId: created.id,
      meta: { name: created.name },
    });

    revalidatePath("/master/kelas");
    revalidatePath("/dashboard");
    return { ok: true, message: `Rombel "${created.name}" berhasil ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateClassroomAction(id: number, input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/kelas");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kelas tidak valid." };

  const parsed = classroomSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.classrooms)
      .where(eq(schema.classrooms.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Kelas tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const refErr = await validateClassroomRefs(
      target.schoolId,
      parsed.data.homeroomTeacherId,
      parsed.data.roomId,
    );
    if (refErr) return { ok: false, message: refErr };

    await db
      .update(schema.classrooms)
      .set({
        name: parsed.data.name,
        gradeLevel: parsed.data.gradeLevel,
        homeroomTeacherId: parsed.data.homeroomTeacherId,
        roomId: parsed.data.roomId,
      })
      .where(eq(schema.classrooms.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "UPDATE_CLASSROOM",
      entity: "classrooms",
      entityId: id,
    });

    revalidatePath("/master/kelas");
    return { ok: true, message: `Rombel "${parsed.data.name}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteClassroomAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/kelas", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kelas tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.classrooms)
      .where(eq(schema.classrooms.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Kelas tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.classrooms).where(eq(schema.classrooms.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_CLASSROOM",
      entity: "classrooms",
      entityId: id,
    });
    revalidatePath("/master/kelas");
    revalidatePath("/dashboard");
    return { ok: true, message: `Rombel "${target.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. MATA PELAJARAN ====================

const subjectSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  code: z.string().trim().min(1, "Kode mapel wajib diisi.").max(24),
  name: z.string().trim().min(2, "Nama mata pelajaran wajib diisi.").max(140),
  groupName: z.string().trim().min(1).max(64).default("Umum"),
});

export async function createSubjectAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/matapelajaran");
  if (!user) return { ok: false, message: error! };

  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data mapel tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.subjects)
      .values({
        schoolId: parsed.data.schoolId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        groupName: parsed.data.groupName,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_SUBJECT",
      entity: "subjects",
      entityId: created.id,
    });

    revalidatePath("/master/matapelajaran");
    return { ok: true, message: `Mata pelajaran "${created.name}" disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateSubjectAction(id: number, input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/matapelajaran");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID mapel tidak valid." };

  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Mata pelajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db
      .update(schema.subjects)
      .set({
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        groupName: parsed.data.groupName,
      })
      .where(eq(schema.subjects.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "UPDATE_SUBJECT",
      entity: "subjects",
      entityId: id,
    });

    revalidatePath("/master/matapelajaran");
    return { ok: true, message: `Mata pelajaran "${parsed.data.name}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteSubjectAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/matapelajaran", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID mapel tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Mata pelajaran tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.subjects).where(eq(schema.subjects.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_SUBJECT",
      entity: "subjects",
      entityId: id,
    });
    revalidatePath("/master/matapelajaran");
    return { ok: true, message: `Mata pelajaran "${target.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const csvSubjectRowSchema = z.object({
  nama_mapel: z.string().trim().min(2).max(140),
  kode_mapel: z.string().trim().min(1).max(24),
  kelompok: z.string().trim().max(64).optional(),
});

export async function importSubjectsCsvAction(
  schoolId: number,
  rows: Array<{ nama_mapel: string; kode_mapel: string; kelompok?: string }>,
): Promise<Phase1Result> {
  const sidCheck = positiveIntId.safeParse(schoolId);
  if (!sidCheck.success) return { ok: false, message: "ID lembaga tidak valid." };
  const { user, error } = await guardModule("/master/matapelajaran", sidCheck.data);
  if (!user) return { ok: false, message: error! };
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, message: "Data CSV kosong." };
  }
  if (rows.length > 500) {
    return { ok: false, message: "Maksimal 500 mata pelajaran per impor CSV." };
  }

  const validRows: Array<{
    schoolId: number;
    name: string;
    code: string;
    groupName: string;
  }> = [];
  for (const r of rows) {
    const p = csvSubjectRowSchema.safeParse(r);
    if (p.success) {
      validRows.push({
        schoolId: sidCheck.data,
        name: p.data.nama_mapel,
        code: p.data.kode_mapel.toUpperCase(),
        groupName: p.data.kelompok || "Umum",
      });
    }
  }

  if (validRows.length === 0) {
    return { ok: false, message: "Tidak ada baris valid (kolom wajib: nama_mapel, kode_mapel, kelompok)." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(schema.subjects).values(validRows);
    });
    await recordAudit({
      userId: user.id,
      schoolId: sidCheck.data,
      action: "IMPORT_SUBJECTS_CSV",
      entity: "subjects",
      meta: { count: validRows.length },
    });
    revalidatePath("/master/matapelajaran");
    return { ok: true, message: `${validRows.length} mata pelajaran berhasil diimpor.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 5. JAM BELAJAR (SLOT WAKTU) ====================

const slotSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  slotNumber: z.coerce.number().int().min(1).max(20),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  isBreak: z.boolean().default(false),
});

const generateSlotsSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  jpDurationMin: z.coerce.number().int().min(15).max(120),
  totalJp: z.coerce.number().int().min(1).max(15),
  break1After: z.preprocess(
    (v) => (v === "" || !v ? null : Number(v)),
    z.number().int().min(1).max(14).nullable(),
  ),
  break1Min: z.preprocess((v) => (v === "" || !v ? 15 : Number(v)), z.number().int().min(5).max(90)),
  break2After: z.preprocess(
    (v) => (v === "" || !v ? null : Number(v)),
    z.number().int().min(1).max(14).nullable(),
  ),
  break2Min: z.preprocess((v) => (v === "" || !v ? 15 : Number(v)), z.number().int().min(5).max(90)),
});

export async function createTimeSlotAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/jam-pelajaran");
  if (!user) return { ok: false, message: error! };

  const parsed = slotSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data slot tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }
  if (timeToMinutes(parsed.data.endTime) <= timeToMinutes(parsed.data.startTime)) {
    return { ok: false, message: "Jam selesai harus lebih besar dari jam mulai." };
  }

  try {
    const [created] = await db.insert(schema.timeSlots).values(parsed.data).returning();
    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_TIME_SLOT",
      entity: "time_slots",
      entityId: created.id,
    });
    revalidatePath("/master/jam-pelajaran");
    return { ok: true, message: "Slot waktu berhasil ditambahkan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function generateTimeSlotsAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/jam-pelajaran");
  if (!user) return { ok: false, message: error! };

  const parsed = generateSlotsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Parameter generator tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    // Protect active schedules from being wiped when regenerating time slots (DEF-025)
    const existingSlots = await db
      .select({ id: schema.timeSlots.id })
      .from(schema.timeSlots)
      .where(and(eq(schema.timeSlots.schoolId, d.schoolId), eq(schema.timeSlots.dayOfWeek, d.dayOfWeek)));

    if (existingSlots.length > 0) {
      const [{ usedCount }] = await db
        .select({ usedCount: count() })
        .from(schema.schedules)
        .where(
          inArray(
            schema.schedules.timeSlotId,
            existingSlots.map((s) => s.id),
          ),
        );
      if (usedCount > 0) {
        return {
          ok: false,
          message: `Tidak dapat menimpa slot waktu: masih terdapat ${usedCount} jadwal pelajaran yang memakai slot hari tersebut. Hapus jadwal terlebih dahulu.`,
        };
      }
    }

    let cursor = timeToMinutes(d.startTime);
    let slotNo = 1;
    const rows: Array<typeof schema.timeSlots.$inferInsert> = [];

    for (let jp = 1; jp <= d.totalJp; jp++) {
      const start = minutesToTime(cursor);
      cursor += d.jpDurationMin;
      const end = minutesToTime(cursor);
      rows.push({
        schoolId: d.schoolId,
        dayOfWeek: d.dayOfWeek,
        slotNumber: slotNo++,
        startTime: start,
        endTime: end,
        isBreak: false,
      });

      if (d.break1After === jp) {
        const bStart = minutesToTime(cursor);
        cursor += d.break1Min;
        rows.push({
          schoolId: d.schoolId,
          dayOfWeek: d.dayOfWeek,
          slotNumber: slotNo++,
          startTime: bStart,
          endTime: minutesToTime(cursor),
          isBreak: true,
        });
      }
      if (d.break2After === jp) {
        const bStart = minutesToTime(cursor);
        cursor += d.break2Min;
        rows.push({
          schoolId: d.schoolId,
          dayOfWeek: d.dayOfWeek,
          slotNumber: slotNo++,
          startTime: bStart,
          endTime: minutesToTime(cursor),
          isBreak: true,
        });
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(schema.timeSlots)
        .where(and(eq(schema.timeSlots.schoolId, d.schoolId), eq(schema.timeSlots.dayOfWeek, d.dayOfWeek)));
      await tx.insert(schema.timeSlots).values(rows);
    });

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "GENERATE_TIME_SLOTS",
      entity: "time_slots",
      meta: { dayOfWeek: d.dayOfWeek, count: rows.length },
    });

    revalidatePath("/master/jam-pelajaran");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    return { ok: true, message: `${rows.length} slot waktu berhasil di-generate.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteTimeSlotAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/jam-pelajaran", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID slot tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.timeSlots)
      .where(eq(schema.timeSlots.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Slot tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const [{ usedCount }] = await db
      .select({ usedCount: count() })
      .from(schema.schedules)
      .where(eq(schema.schedules.timeSlotId, id));
    if (usedCount > 0) {
      return {
        ok: false,
        message: "Slot waktu sedang digunakan oleh jadwal aktif dan tidak dapat dihapus.",
      };
    }

    await db.delete(schema.timeSlots).where(eq(schema.timeSlots.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_TIME_SLOT",
      entity: "time_slots",
      entityId: id,
    });
    revalidatePath("/master/jam-pelajaran");
    return { ok: true, message: "Slot waktu dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 6. BEBAN MENGAJAR GURU ====================

const assignmentSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  teacherId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive(),
  weeklyHours: z.coerce.number().int().min(1).max(30),
});

export async function createTeachingAssignmentAction(input: unknown): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tugas-mengajar");
  if (!user) return { ok: false, message: error! };

  const parsed = assignmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data penugasan tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    // Verify teacher, subject, classroom all belong to target school (DEF-014)
    const [[teacher], [subject], [classroom], [activeAy]] = await Promise.all([
      db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.id, d.teacherId), eq(schema.users.schoolId, d.schoolId)))
        .limit(1),
      db
        .select({ id: schema.subjects.id })
        .from(schema.subjects)
        .where(and(eq(schema.subjects.id, d.subjectId), eq(schema.subjects.schoolId, d.schoolId)))
        .limit(1),
      db
        .select({ id: schema.classrooms.id })
        .from(schema.classrooms)
        .where(and(eq(schema.classrooms.id, d.classroomId), eq(schema.classrooms.schoolId, d.schoolId)))
        .limit(1),
      db
        .select()
        .from(schema.academicYears)
        .where(and(eq(schema.academicYears.schoolId, d.schoolId), eq(schema.academicYears.isActive, true)))
        .limit(1),
    ]);

    if (!teacher) return { ok: false, message: "Guru tidak terdaftar pada unit sekolah ini." };
    if (!subject) return { ok: false, message: "Mata pelajaran bukan milik unit sekolah ini." };
    if (!classroom) return { ok: false, message: "Rombel/kelas bukan milik unit sekolah ini." };
    if (!activeAy) {
      return {
        ok: false,
        message: "Aktifkan Tahun Ajaran terlebih dahulu di menu Master Data > Tahun Pelajaran.",
      };
    }

    const [created] = await db
      .insert(schema.teachingAssignments)
      .values({
        ...d,
        academicYearId: activeAy.id,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "CREATE_TEACHING_ASSIGNMENT",
      entity: "teaching_assignments",
      entityId: created.id,
    });

    revalidatePath("/master/tugas-mengajar");
    revalidatePath("/akademik/generate-jadwal-otomatis");
    return { ok: true, message: "Beban mengajar guru berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteTeachingAssignmentAction(id: number): Promise<Phase1Result> {
  const { user, error } = await guardRoute("/master/tugas-mengajar", "DELETE");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID penugasan tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.teachingAssignments)
      .where(eq(schema.teachingAssignments.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Penugasan tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.teachingAssignments).where(eq(schema.teachingAssignments.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_TEACHING_ASSIGNMENT",
      entity: "teaching_assignments",
      entityId: id,
    });
    revalidatePath("/master/tugas-mengajar");
    return { ok: true, message: "Penugasan dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
