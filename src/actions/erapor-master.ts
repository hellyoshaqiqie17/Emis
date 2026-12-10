"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type EraporMasterResult = { ok: boolean; message: string };

async function guardRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul ini." };
  }
  return { user, error: null };
}

// ==================== 1. KONFIGURASI KKTP / KKM E-RAPOR ====================

const kkmSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  gradeLevel: z.string().trim().min(1, "Tingkat kelas wajib diisi.").max(24),
  kkmScore: z.coerce.number().int().min(1).max(100),
  weightDaily: z.coerce.number().int().min(0).max(100),
  weightMidterm: z.coerce.number().int().min(0).max(100),
  weightFinal: z.coerce.number().int().min(0).max(100),
});

export async function saveEraporKkmAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/admin/erapor/kkm");
  if (!user) return { ok: false, message: error! };

  const parsed = kkmSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data KKTP tidak valid.",
    };
  }
  const { weightDaily, weightMidterm, weightFinal } = parsed.data;
  if (weightDaily + weightMidterm + weightFinal !== 100) {
    return {
      ok: false,
      message: `Total bobot nilai harus 100% (saat ini ${weightDaily + weightMidterm + weightFinal}%).`,
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const [subject] = await db
      .select()
      .from(schema.subjects)
      .where(
        and(
          eq(schema.subjects.id, parsed.data.subjectId),
          eq(schema.subjects.schoolId, parsed.data.schoolId),
        ),
      )
      .limit(1);
    if (!subject) {
      return { ok: false, message: "Mata pelajaran tidak ditemukan pada unit ini." };
    }

    const [existing] = await db
      .select()
      .from(schema.eraporKkms)
      .where(
        and(
          eq(schema.eraporKkms.schoolId, parsed.data.schoolId),
          eq(schema.eraporKkms.subjectId, parsed.data.subjectId),
          eq(schema.eraporKkms.gradeLevel, parsed.data.gradeLevel),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(schema.eraporKkms)
        .set({
          kkmScore: parsed.data.kkmScore,
          weightDaily,
          weightMidterm,
          weightFinal,
          updatedAt: new Date(),
        })
        .where(eq(schema.eraporKkms.id, existing.id));
    } else {
      await db.insert(schema.eraporKkms).values({
        schoolId: parsed.data.schoolId,
        subjectId: parsed.data.subjectId,
        gradeLevel: parsed.data.gradeLevel,
        kkmScore: parsed.data.kkmScore,
        weightDaily,
        weightMidterm,
        weightFinal,
      });
    }

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_ERAPOR_KKM",
      entity: "erapor_kkms",
      meta: {
        subjectId: parsed.data.subjectId,
        gradeLevel: parsed.data.gradeLevel,
        kkmScore: parsed.data.kkmScore,
      },
    });

    revalidatePath("/admin/erapor/kkm");
    return {
      ok: true,
      message: `Konfigurasi KKTP ${subject.name} (Tingkat ${parsed.data.gradeLevel}) disimpan.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteEraporKkmAction(
  id: number,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/admin/erapor/kkm");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID KKTP tidak valid." };

  try {
    const [row] = await db
      .select()
      .from(schema.eraporKkms)
      .where(eq(schema.eraporKkms.id, id))
      .limit(1);
    if (!row) return { ok: false, message: "Data KKTP tidak ditemukan." };
    if (!canWriteSchool(user, row.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.eraporKkms).where(eq(schema.eraporKkms.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: row.schoolId,
      action: "DELETE_ERAPOR_KKM",
      entity: "erapor_kkms",
      entityId: id,
    });

    revalidatePath("/admin/erapor/kkm");
    return { ok: true, message: "Konfigurasi KKTP dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. PENGATURAN E-RAPOR PER UNIT ====================

const eraporSettingSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  academicYearId: z.coerce.number().int().positive().nullable().optional(),
  activeSemester: z.enum(schema.SEMESTERS),
  periodStart: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  periodEnd: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  reportIssueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  issueCity: z.string().trim().min(2, "Kota penerbitan wajib diisi.").max(80),
  principalNote: z.string().trim().max(400).optional(),
});

export async function saveEraporSettingsAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/admin/erapor/setting");
  if (!user) return { ok: false, message: error! };

  const parsed = eraporSettingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Pengaturan E-Rapor tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }
  if (parsed.data.periodEnd < parsed.data.periodStart) {
    return { ok: false, message: "Tanggal akhir periode tidak boleh sebelum tanggal mulai." };
  }

  try {
    if (parsed.data.academicYearId) {
      const [ay] = await db
        .select({ id: schema.academicYears.id })
        .from(schema.academicYears)
        .where(
          and(
            eq(schema.academicYears.id, parsed.data.academicYearId),
            eq(schema.academicYears.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!ay) return { ok: false, message: "Tahun ajaran bukan milik unit sekolah ini." };
    }

    await db
      .insert(schema.eraporSettings)
      .values({
        schoolId: parsed.data.schoolId,
        academicYearId: parsed.data.academicYearId ?? null,
        activeSemester: parsed.data.activeSemester,
        periodStart: parsed.data.periodStart,
        periodEnd: parsed.data.periodEnd,
        reportIssueDate: parsed.data.reportIssueDate,
        issueCity: parsed.data.issueCity,
        principalNote: parsed.data.principalNote || null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.eraporSettings.schoolId,
        set: {
          academicYearId: parsed.data.academicYearId ?? null,
          activeSemester: parsed.data.activeSemester,
          periodStart: parsed.data.periodStart,
          periodEnd: parsed.data.periodEnd,
          reportIssueDate: parsed.data.reportIssueDate,
          issueCity: parsed.data.issueCity,
          principalNote: parsed.data.principalNote || null,
          updatedAt: new Date(),
        },
      });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_ERAPOR_SETTINGS",
      entity: "erapor_settings",
      entityId: parsed.data.schoolId,
      meta: { semester: parsed.data.activeSemester, city: parsed.data.issueCity },
    });

    revalidatePath("/admin/erapor/setting");
    return { ok: true, message: "Pengaturan E-Rapor unit berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. FORMAT RAPOR PESANTREN (DINIYAH) ====================

const boardingSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  foundationTitle: z.string().trim().min(3, "Nama yayasan wajib diisi.").max(140),
  madrasahName: z.string().trim().min(3, "Nama madrasah wajib diisi.").max(140),
  nsm: z.string().trim().max(32).optional(),
  address: z.string().trim().max(240).optional(),
  contact: z.string().trim().max(100).optional(),
  headmasterName: z.string().trim().max(120).optional(),
  headmasterNip: z.string().trim().max(32).optional(),
  arabicTitle: z.string().trim().min(2).max(100),
  labelNumber: z.string().trim().min(1).max(60),
  labelWord: z.string().trim().min(1).max(60),
  labelTotal: z.string().trim().min(1).max(60),
  labelAverage: z.string().trim().min(1).max(60),
});

export async function saveBoardingReportSettingsAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/pesantren/pengaturan-rapor");
  if (!user) return { ok: false, message: error! };

  const parsed = boardingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Format rapor pesantren tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    await db
      .insert(schema.boardingReportSettings)
      .values({
        schoolId: parsed.data.schoolId,
        foundationTitle: parsed.data.foundationTitle,
        madrasahName: parsed.data.madrasahName,
        nsm: parsed.data.nsm || null,
        address: parsed.data.address || null,
        contact: parsed.data.contact || null,
        headmasterName: parsed.data.headmasterName || null,
        headmasterNip: parsed.data.headmasterNip || null,
        arabicTitle: parsed.data.arabicTitle,
        labelNumber: parsed.data.labelNumber,
        labelWord: parsed.data.labelWord,
        labelTotal: parsed.data.labelTotal,
        labelAverage: parsed.data.labelAverage,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.boardingReportSettings.schoolId,
        set: {
          foundationTitle: parsed.data.foundationTitle,
          madrasahName: parsed.data.madrasahName,
          nsm: parsed.data.nsm || null,
          address: parsed.data.address || null,
          contact: parsed.data.contact || null,
          headmasterName: parsed.data.headmasterName || null,
          headmasterNip: parsed.data.headmasterNip || null,
          arabicTitle: parsed.data.arabicTitle,
          labelNumber: parsed.data.labelNumber,
          labelWord: parsed.data.labelWord,
          labelTotal: parsed.data.labelTotal,
          labelAverage: parsed.data.labelAverage,
          updatedAt: new Date(),
        },
      });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_BOARDING_REPORT_SETTINGS",
      entity: "boarding_report_settings",
      entityId: parsed.data.schoolId,
    });

    revalidatePath("/pesantren/pengaturan-rapor");
    return { ok: true, message: "Format rapor kepesantrenan berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. WALI MURID (LINK ORANG TUA <-> SISWA) ====================

const guardianLinkSchema = z.object({
  studentProfileId: z.coerce.number().int().positive(),
  guardianUserId: z.coerce.number().int().positive(),
  relationship: z.enum(["AYAH", "IBU", "WALI"]).default("WALI"),
  isPrimary: z.boolean().default(true),
});

export async function linkStudentGuardianAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/admin/erapor/wali-murid");
  if (!user) return { ok: false, message: error! };

  const parsed = guardianLinkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data tautan wali murid tidak valid.",
    };
  }

  try {
    const [student] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, parsed.data.studentProfileId))
      .limit(1);
    if (!student) return { ok: false, message: "Data siswa tidak ditemukan." };
    if (!canWriteSchool(user, student.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const [guardian] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, parsed.data.guardianUserId))
      .limit(1);
    if (!guardian || guardian.role !== "ORANG_TUA") {
      return { ok: false, message: "Pilih akun pengguna dengan peran Orang Tua / Wali." };
    }
    if (guardian.schoolId !== student.schoolId) {
      return { ok: false, message: "Akun wali berasal dari unit sekolah berbeda." };
    }

    const [created] = await db
      .insert(schema.studentGuardians)
      .values({
        schoolId: student.schoolId,
        studentProfileId: student.id,
        guardianUserId: guardian.id,
        relationship: parsed.data.relationship,
        isPrimary: parsed.data.isPrimary,
      })
      .onConflictDoNothing()
      .returning();

    if (!created) {
      return {
        ok: false,
        message: `Akun ${guardian.name} sudah terhubung dengan siswa ini.`,
      };
    }

    await recordAudit({
      userId: user.id,
      schoolId: student.schoolId,
      action: "LINK_STUDENT_GUARDIAN",
      entity: "student_guardians",
      entityId: created.id,
      meta: { studentProfileId: student.id, guardianUserId: guardian.id },
    });

    revalidatePath("/admin/erapor/wali-murid");
    revalidatePath("/orangtua/dashboard");
    return {
      ok: true,
      message: `Akun wali ${guardian.name} terhubung sebagai ${parsed.data.relationship}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function unlinkStudentGuardianAction(
  id: number,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/admin/erapor/wali-murid");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID relasi wali tidak valid." };

  try {
    const [link] = await db
      .select()
      .from(schema.studentGuardians)
      .where(eq(schema.studentGuardians.id, id))
      .limit(1);
    if (!link) return { ok: false, message: "Relasi wali tidak ditemukan." };
    if (!canWriteSchool(user, link.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.studentGuardians).where(eq(schema.studentGuardians.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: link.schoolId,
      action: "UNLINK_STUDENT_GUARDIAN",
      entity: "student_guardians",
      entityId: id,
    });

    revalidatePath("/admin/erapor/wali-murid");
    revalidatePath("/orangtua/dashboard");
    return { ok: true, message: "Tautan wali murid dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 5. MANAJEMEN YAYASAN ====================

const foundationSchema = z.object({
  id: z.coerce.number().int().positive(),
  name: z.string().trim().min(3, "Nama yayasan minimal 3 karakter.").max(140),
  shortName: z.string().trim().min(2, "Nama singkat minimal 2 karakter.").max(60),
  systemName: z.string().trim().min(3, "Nama sistem minimal 3 karakter.").max(80),
  chairmanName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(32).optional(),
  email: z.string().trim().email("Format email tidak valid.").or(z.literal("")).optional(),
  address: z.string().trim().max(260).optional(),
  tagline: z.string().trim().max(300).optional(),
});

export async function updateFoundationAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const user = await requireUser();
  if (!canAccess(user, "/master/yayasan") || !isGlobalRole(user.role)) {
    return {
      ok: false,
      message: "Hanya pimpinan yayasan yang berwenang mengubah profil yayasan.",
    };
  }

  const parsed = foundationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data yayasan tidak valid.",
    };
  }

  try {
    await db
      .update(schema.foundations)
      .set({
        name: parsed.data.name,
        shortName: parsed.data.shortName,
        systemName: parsed.data.systemName,
        chairmanName: parsed.data.chairmanName || null,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        address: parsed.data.address || null,
        tagline: parsed.data.tagline || null,
      })
      .where(eq(schema.foundations.id, parsed.data.id));

    await recordAudit({
      userId: user.id,
      action: "UPDATE_FOUNDATION",
      entity: "foundations",
      entityId: parsed.data.id,
      meta: { name: parsed.data.name, shortName: parsed.data.shortName },
    });

    revalidatePath("/master/yayasan");
    revalidatePath("/");
    revalidatePath("/dashboard");
    return { ok: true, message: "Profil yayasan berhasil diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 6. DATA SISWA PER KELAS ====================

const enrollmentSchema = z.object({
  studentProfileId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive().nullable(),
});

export async function assignStudentClassroomAction(
  input: unknown,
): Promise<EraporMasterResult> {
  const { user, error } = await guardRoute("/master/rombel-siswa");
  if (!user) return { ok: false, message: error! };

  const parsed = enrollmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Data penempatan kelas tidak valid." };
  }

  try {
    const [student] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, parsed.data.studentProfileId))
      .limit(1);
    if (!student) return { ok: false, message: "Data siswa tidak ditemukan." };
    if (!canWriteSchool(user, student.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    if (parsed.data.classroomId !== null) {
      const [cls] = await db
        .select()
        .from(schema.classrooms)
        .where(
          and(
            eq(schema.classrooms.id, parsed.data.classroomId),
            eq(schema.classrooms.schoolId, student.schoolId),
          ),
        )
        .limit(1);
      if (!cls) {
        return { ok: false, message: "Kelas tujuan bukan milik unit siswa tersebut." };
      }
    }

    await db
      .update(schema.studentProfiles)
      .set({ classroomId: parsed.data.classroomId })
      .where(eq(schema.studentProfiles.id, student.id));

    await recordAudit({
      userId: user.id,
      schoolId: student.schoolId,
      action: "ASSIGN_STUDENT_CLASSROOM",
      entity: "student_profiles",
      entityId: student.id,
      meta: { classroomId: parsed.data.classroomId },
    });

    revalidatePath("/master/rombel-siswa");
    revalidatePath("/master/siswa");
    revalidatePath("/kesiswaan/penaikan-kelas");
    return {
      ok: true,
      message:
        parsed.data.classroomId === null
          ? "Siswa dilepaskan dari rombel."
          : "Penempatan kelas siswa diperbarui.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
