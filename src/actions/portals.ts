"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  haversineDistanceKm,
  LMS_MATERIAL_TYPES,
} from "@/lib/phase6-helpers";
import type { Role } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { isSafeHttpUrl, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type PortalActionResult = { ok: boolean; message: string };

const TEACHER_ONLY_ROLES = new Set<Role>(["GURU", "USTADZ", "WALI_KELAS"]);

function revalidatePortalPaths() {
  revalidatePath("/guru/lms");
  revalidatePath("/area-siswa/belajar");
  revalidatePath("/orangtua/dashboard");
  revalidatePath("/portal-ppdb/dashboard");
  revalidatePath("/ppdb/manage");
  revalidatePath("/ppdb/manage/verifikasi");
}

// ==================== PORTAL PENGAJAR: MATERI & PENILAIAN TUGAS ====================

const materialSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(3, "Judul materi minimal 3 karakter.").max(180),
  materialType: z.enum(LMS_MATERIAL_TYPES).default("MODUL"),
  contentSummary: z.string().trim().min(5, "Ringkasan materi wajib diisi.").max(2000),
  resourceUrl: z.string().trim().max(400).optional(),
  dueDate: z.string().trim().max(10).optional(),
});

export async function createLmsMaterialAction(
  input: unknown,
): Promise<PortalActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/guru/lms")) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola materi LMS." };
  }

  const parsed = materialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data materi tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  if (parsed.data.resourceUrl && !isSafeHttpUrl(parsed.data.resourceUrl)) {
    return { ok: false, message: "Tautan materi hanya mendukung protokol http:// atau https://." };
  }

  try {
    // Verify subject & optional classroom belong to target school (DEF-014)
    const [subj] = await db
      .select({ id: schema.subjects.id })
      .from(schema.subjects)
      .where(
        and(
          eq(schema.subjects.id, parsed.data.subjectId),
          eq(schema.subjects.schoolId, parsed.data.schoolId),
        ),
      )
      .limit(1);
    if (!subj) {
      return { ok: false, message: "Mata pelajaran tidak valid untuk unit sekolah ini." };
    }

    if (parsed.data.classroomId) {
      const [cls] = await db
        .select({ id: schema.classrooms.id })
        .from(schema.classrooms)
        .where(
          and(
            eq(schema.classrooms.id, parsed.data.classroomId),
            eq(schema.classrooms.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!cls) {
        return { ok: false, message: "Rombel/kelas tidak valid untuk unit sekolah ini." };
      }
    }

    const [created] = await db
      .insert(schema.lmsMaterials)
      .values({
        schoolId: parsed.data.schoolId,
        subjectId: parsed.data.subjectId,
        classroomId: parsed.data.classroomId ?? null,
        teacherUserId: user.id,
        title: parsed.data.title,
        materialType: parsed.data.materialType,
        contentSummary: parsed.data.contentSummary,
        resourceUrl: parsed.data.resourceUrl || null,
        dueDate: parsed.data.dueDate || null,
        isPublished: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LMS_MATERIAL",
      entity: "lms_materials",
      entityId: created.id,
    });
    revalidatePortalPaths();
    return { ok: true, message: `Materi "${created.title}" diterbitkan ke Portal Siswa.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLmsMaterialAction(
  id: number,
): Promise<PortalActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/guru/lms")) {
    return { ok: false, message: "Anda tidak memiliki izin menghapus materi LMS." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID materi tidak valid." };
  }

  try {
    const [mat] = await db
      .select()
      .from(schema.lmsMaterials)
      .where(eq(schema.lmsMaterials.id, id))
      .limit(1);
    if (!mat) return { ok: false, message: "Materi tidak ditemukan." };
    if (!canWriteSchool(user, mat.schoolId)) {
      return { ok: false, message: "Materi berada di luar unit sekolah Anda." };
    }
    // Teachers may only delete their own materials; management/Super Admin can moderate (DEF-023)
    if (TEACHER_ONLY_ROLES.has(user.role) && mat.teacherUserId !== user.id) {
      return { ok: false, message: "Anda hanya dapat menghapus materi yang Anda buat sendiri." };
    }

    await db.delete(schema.lmsMaterials).where(eq(schema.lmsMaterials.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: mat.schoolId,
      action: "DELETE_LMS_MATERIAL",
      entity: "lms_materials",
      entityId: id,
    });
    revalidatePortalPaths();
    return { ok: true, message: `Materi "${mat.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const gradeSchema = z.object({
  submissionId: z.coerce.number().int().positive(),
  score: z.coerce.number().int().min(0).max(100),
  feedback: z.string().trim().max(500).optional(),
});

export async function gradeLmsSubmissionAction(
  input: unknown,
): Promise<PortalActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/guru/lms")) {
    return { ok: false, message: "Anda tidak memiliki izin menilai tugas LMS." };
  }

  const parsed = gradeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Nilai harus antara 0 sampai 100." };
  }

  try {
    const [sub] = await db
      .select()
      .from(schema.lmsSubmissions)
      .where(eq(schema.lmsSubmissions.id, parsed.data.submissionId))
      .limit(1);
    if (!sub) return { ok: false, message: "Pengumpulan tugas tidak ditemukan." };

    const [mat] = await db
      .select()
      .from(schema.lmsMaterials)
      .where(eq(schema.lmsMaterials.id, sub.materialId))
      .limit(1);
    if (!mat) return { ok: false, message: "Materi induk tugas tidak ditemukan." };
    if (!canWriteSchool(user, mat.schoolId)) {
      return { ok: false, message: "Data berada di luar unit sekolah Anda." };
    }
    // Teachers may only grade submissions for their own materials (DEF-023)
    if (TEACHER_ONLY_ROLES.has(user.role) && mat.teacherUserId !== user.id) {
      return { ok: false, message: "Anda hanya dapat menilai pengumpulan tugas dari materi Anda sendiri." };
    }

    await db
      .update(schema.lmsSubmissions)
      .set({
        score: parsed.data.score,
        feedback: parsed.data.feedback || null,
        status: "DINILAI",
      })
      .where(eq(schema.lmsSubmissions.id, sub.id));

    await recordAudit({
      userId: user.id,
      schoolId: mat.schoolId,
      action: "GRADE_LMS_SUBMISSION",
      entity: "lms_submissions",
      entityId: sub.id,
      meta: { score: parsed.data.score },
    });
    revalidatePortalPaths();
    return { ok: true, message: `Nilai ${parsed.data.score} berhasil disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PORTAL SISWA: KUMPUL TUGAS LMS ====================

const submitTaskSchema = z.object({
  materialId: z.coerce.number().int().positive(),
  studentProfileId: z.coerce.number().int().positive(),
  answerText: z.string().trim().min(5, "Jawaban minimal 5 karakter.").max(3000),
  attachmentUrl: z.string().trim().max(400).optional(),
});

export async function submitLmsAssignmentAction(
  input: unknown,
): Promise<PortalActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/area-siswa/belajar")) {
    return { ok: false, message: "Anda tidak memiliki izin mengakses Portal Siswa." };
  }

  const parsed = submitTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Jawaban tugas tidak valid." };
  }
  if (parsed.data.attachmentUrl && !isSafeHttpUrl(parsed.data.attachmentUrl)) {
    return { ok: false, message: "Tautan lampiran hanya mendukung protokol http:// atau https://." };
  }

  try {
    const [student] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, parsed.data.studentProfileId))
      .limit(1);
    if (!student) return { ok: false, message: "Profil siswa tidak ditemukan." };

    if (user.role !== "SISWA") {
      return {
        ok: false,
        message: "Hanya akun siswa bersangkutan yang dapat mengumpulkan tugas.",
      };
    }
    if (student.userId !== user.id) {
      return {
        ok: false,
        message: "Anda hanya dapat mengumpulkan tugas untuk akun sendiri.",
      };
    }

    // Verify material exists, is published, and matches student's school & classroom (DEF-023)
    const [mat] = await db
      .select()
      .from(schema.lmsMaterials)
      .where(eq(schema.lmsMaterials.id, parsed.data.materialId))
      .limit(1);
    if (!mat || !mat.isPublished) {
      return { ok: false, message: "Materi atau tugas tidak ditemukan / belum dipublikasikan." };
    }
    if (mat.schoolId !== student.schoolId) {
      return { ok: false, message: "Materi bukan milik unit sekolah siswa." };
    }
    if (mat.classroomId !== null && mat.classroomId !== student.classroomId) {
      return { ok: false, message: "Tugas ini hanya untuk rombel kelas tertentu." };
    }

    const [existing] = await db
      .select()
      .from(schema.lmsSubmissions)
      .where(
        and(
          eq(schema.lmsSubmissions.materialId, parsed.data.materialId),
          eq(schema.lmsSubmissions.studentProfileId, student.id),
        ),
      )
      .limit(1);

    if (existing) {
      if (existing.status === "DINILAI" && user.role === "SISWA") {
        return {
          ok: false,
          message: "Tugas sudah dinilai oleh pengajar dan tidak dapat diubah lagi.",
        };
      }
      await db
        .update(schema.lmsSubmissions)
        .set({
          answerText: parsed.data.answerText,
          attachmentUrl: parsed.data.attachmentUrl || null,
          submittedAt: new Date(),
        })
        .where(eq(schema.lmsSubmissions.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: student.schoolId,
        action: "UPDATE_LMS_ASSIGNMENT",
        entity: "lms_submissions",
        entityId: existing.id,
      });
      revalidatePortalPaths();
      return { ok: true, message: "Jawaban tugas diperbarui." };
    }

    const [created] = await db
      .insert(schema.lmsSubmissions)
      .values({
        materialId: parsed.data.materialId,
        studentProfileId: student.id,
        answerText: parsed.data.answerText,
        attachmentUrl: parsed.data.attachmentUrl || null,
        status: "DIKUMPULKAN",
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: student.schoolId,
      action: "SUBMIT_LMS_ASSIGNMENT",
      entity: "lms_submissions",
      entityId: created.id,
    });
    revalidatePortalPaths();
    return { ok: true, message: "Tugas berhasil dikumpulkan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PORTAL PPDB CALON SISWA: PERBARUI BERKAS ====================

const updateMyPpdbSchema = z.object({
  applicantId: z.coerce.number().int().positive(),
  originSchool: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(300),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  docKk: z.boolean().optional(),
  docAkta: z.boolean().optional(),
  docRapor: z.boolean().optional(),
  docPhoto: z.boolean().optional(),
});

export async function updateMyPpdbApplicationAction(
  input: unknown,
): Promise<PortalActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/portal-ppdb/dashboard")) {
    return { ok: false, message: "Anda tidak memiliki izin mengakses Portal PPDB." };
  }

  const parsed = updateMyPpdbSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data berkas PPDB tidak valid." };
  }

  try {
    const [app] = await db
      .select()
      .from(schema.ppdbApplicants)
      .where(eq(schema.ppdbApplicants.id, parsed.data.applicantId))
      .limit(1);
    if (!app) return { ok: false, message: "Data pendaftaran tidak ditemukan." };

    const isCandidate = user.role === "CALON_SISWA";
    if (isCandidate) {
      if (app.userId !== user.id) {
        return { ok: false, message: "Anda hanya dapat memperbarui formulir milik sendiri." };
      }
      // Lock applicant edits once verified or selected so coordinates/docs cannot be tampered (DEF-023)
      if (app.verificationStatus === "VERIFIED" || app.selectionStatus !== "MENUNGGU") {
        return {
          ok: false,
          message: "Formulir sudah diverifikasi atau diproses seleksi sehingga terkunci.",
        };
      }
    } else if (!canWriteSchool(user, app.schoolId)) {
      return { ok: false, message: "Data pendaftar berada di luar cakupan unit Anda." };
    }

    const [school] = await db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, app.schoolId))
      .limit(1);

    const nextLat = parsed.data.latitude ?? app.latitude;
    const nextLng = parsed.data.longitude ?? app.longitude;
    const distanceKm =
      school?.latitude != null &&
      school?.longitude != null &&
      nextLat != null &&
      nextLng != null
        ? haversineDistanceKm(school.latitude, school.longitude, nextLat, nextLng)
        : app.distanceKm;

    await db
      .update(schema.ppdbApplicants)
      .set({
        originSchool: parsed.data.originSchool,
        address: parsed.data.address,
        latitude: nextLat,
        longitude: nextLng,
        distanceKm,
        // Document verification flags are staff-authoritative; candidates cannot self-verify
        docKk: isCandidate ? app.docKk : (parsed.data.docKk ?? app.docKk),
        docAkta: isCandidate ? app.docAkta : (parsed.data.docAkta ?? app.docAkta),
        docRapor: isCandidate ? app.docRapor : (parsed.data.docRapor ?? app.docRapor),
        docPhoto: isCandidate ? app.docPhoto : (parsed.data.docPhoto ?? app.docPhoto),
      })
      .where(eq(schema.ppdbApplicants.id, app.id));

    await recordAudit({
      userId: user.id,
      schoolId: app.schoolId,
      action: "UPDATE_MY_PPDB_APP",
      entity: "ppdb_applicants",
      entityId: app.id,
    });
    revalidatePortalPaths();
    return {
      ok: true,
      message:
        distanceKm !== null
          ? `Formulir diperbarui (Jarak zonasi: ${distanceKm} km). Verifikasi berkas dilakukan panitia.`
          : "Formulir pendaftaran PPDB diperbarui.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
