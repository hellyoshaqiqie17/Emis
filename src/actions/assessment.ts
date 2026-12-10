"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { jakartaTimeParts, todayIsoDate } from "@/lib/phase1-constants";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";
import { gradeCbtPgQuestions } from "@/lib/student-portal-helpers";

export type Phase3Result = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul ini." };
  }
  return { user, error: null };
}

function generateExamToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let token = "";
  for (let i = 0; i < 6; i++) {
    token += chars[Math.floor(Math.random() * chars.length)];
  }
  return token;
}

function formatNowStamp(): string {
  const now = new Date();
  const datePart = todayIsoDate(now);
  const timePart = jakartaTimeParts(now).hhmm;
  return `${datePart} ${timePart}`;
}

// ==================== 1. BANK SOAL CBT ====================

const bankSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  teacherId: z.coerce.number().int().positive().nullable().optional(),
  code: z.string().trim().min(2, "Kode paket minimal 2 karakter.").max(32),
  title: z.string().trim().min(3, "Judul paket minimal 3 karakter.").max(140),
  gradeLevel: z.string().trim().min(1, "Tingkat kelas wajib diisi.").max(24),
  description: z.string().trim().max(300).optional(),
});

export async function createQuestionBankAction(
  input: unknown,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/bank-soal");
  if (!user) return { ok: false, message: error! };

  const parsed = bankSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data bank soal tidak valid.",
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
      return { ok: false, message: "Mata pelajaran tidak sesuai dengan lembaga." };
    }

    if (parsed.data.teacherId) {
      const [teacher] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(
          and(
            eq(schema.users.id, parsed.data.teacherId),
            eq(schema.users.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!teacher) {
        return { ok: false, message: "Guru penyusun bukan milik unit sekolah ini." };
      }
    }

    const [created] = await db
      .insert(schema.cbtQuestionBanks)
      .values({
        schoolId: parsed.data.schoolId,
        subjectId: parsed.data.subjectId,
        teacherId: parsed.data.teacherId ?? user.id,
        code: parsed.data.code.toUpperCase(),
        title: parsed.data.title,
        gradeLevel: parsed.data.gradeLevel,
        description: parsed.data.description || null,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_CBT_BANK",
      entity: "cbt_question_banks",
      entityId: created.id,
      meta: { code: created.code, title: created.title },
    });

    revalidatePath("/admin/cbt/bank-soal");
    revalidatePath("/admin/cbt/jadwal");
    return { ok: true, message: `Bank soal "${created.title}" berhasil dibuat.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleQuestionBankAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/bank-soal");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID bank soal tidak valid." };

  try {
    const [bank] = await db
      .select()
      .from(schema.cbtQuestionBanks)
      .where(eq(schema.cbtQuestionBanks.id, id))
      .limit(1);
    if (!bank) return { ok: false, message: "Bank soal tidak ditemukan." };
    if (!canWriteSchool(user, bank.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const nextActive = !bank.isActive;
    await db
      .update(schema.cbtQuestionBanks)
      .set({ isActive: nextActive })
      .where(eq(schema.cbtQuestionBanks.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: bank.schoolId,
      action: "TOGGLE_CBT_BANK",
      entity: "cbt_question_banks",
      entityId: id,
      meta: { isActive: nextActive },
    });

    revalidatePath("/admin/cbt/bank-soal");
    revalidatePath("/admin/cbt/jadwal");
    return {
      ok: true,
      message: nextActive ? "Bank soal diaktifkan." : "Bank soal dinonaktifkan.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteQuestionBankAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/bank-soal");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID bank soal tidak valid." };

  try {
    const [bank] = await db
      .select()
      .from(schema.cbtQuestionBanks)
      .where(eq(schema.cbtQuestionBanks.id, id))
      .limit(1);
    if (!bank) return { ok: false, message: "Bank soal tidak ditemukan." };
    if (!canWriteSchool(user, bank.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.cbtQuestionBanks).where(eq(schema.cbtQuestionBanks.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: bank.schoolId,
      action: "DELETE_CBT_BANK",
      entity: "cbt_question_banks",
      entityId: id,
      meta: { code: bank.code },
    });

    revalidatePath("/admin/cbt/bank-soal");
    revalidatePath("/admin/cbt/jadwal");
    return { ok: true, message: `Bank soal "${bank.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const questionSchema = z.object({
  bankId: z.coerce.number().int().positive(),
  questionType: z.enum(["PG", "ESSAY"]).default("PG"),
  prompt: z.string().trim().min(5, "Teks pertanyaan minimal 5 karakter.").max(3000),
  optionA: z.string().trim().max(500).optional(),
  optionB: z.string().trim().max(500).optional(),
  optionC: z.string().trim().max(500).optional(),
  optionD: z.string().trim().max(500).optional(),
  correctAnswer: z.enum(["A", "B", "C", "D", "ESSAY"]).default("A"),
  weight: z.coerce.number().int().min(1).max(100).default(10),
});

export async function createCbtQuestionAction(
  input: unknown,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/bank-soal");
  if (!user) return { ok: false, message: error! };

  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data butir soal tidak valid.",
    };
  }

  if (parsed.data.questionType === "PG" && (!parsed.data.optionA || !parsed.data.optionB)) {
    return {
      ok: false,
      message: "Soal pilihan ganda wajib mengisi minimal Pilihan A dan B.",
    };
  }

  try {
    const [bank] = await db
      .select()
      .from(schema.cbtQuestionBanks)
      .where(eq(schema.cbtQuestionBanks.id, parsed.data.bankId))
      .limit(1);
    if (!bank) return { ok: false, message: "Bank soal tidak ditemukan." };
    if (!canWriteSchool(user, bank.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const existing = await db
      .select({ sortOrder: schema.cbtQuestions.sortOrder })
      .from(schema.cbtQuestions)
      .where(eq(schema.cbtQuestions.bankId, bank.id));
    const maxOrder = existing.reduce((m, q) => Math.max(m, q.sortOrder), 0);

    const [created] = await db
      .insert(schema.cbtQuestions)
      .values({
        bankId: bank.id,
        questionType: parsed.data.questionType,
        prompt: parsed.data.prompt,
        optionA: parsed.data.questionType === "PG" ? (parsed.data.optionA ?? "") : null,
        optionB: parsed.data.questionType === "PG" ? (parsed.data.optionB ?? "") : null,
        optionC: parsed.data.questionType === "PG" ? (parsed.data.optionC ?? "") : null,
        optionD: parsed.data.questionType === "PG" ? (parsed.data.optionD ?? "") : null,
        correctAnswer: parsed.data.questionType === "ESSAY" ? "ESSAY" : parsed.data.correctAnswer,
        weight: parsed.data.weight,
        sortOrder: maxOrder + 1,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: bank.schoolId,
      action: "CREATE_CBT_QUESTION",
      entity: "cbt_questions",
      entityId: created.id,
      meta: { bankId: bank.id },
    });

    revalidatePath("/admin/cbt/bank-soal");
    return { ok: true, message: "Butir soal ditambahkan ke paket." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCbtQuestionAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/bank-soal");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID soal tidak valid." };

  try {
    const [q] = await db
      .select()
      .from(schema.cbtQuestions)
      .where(eq(schema.cbtQuestions.id, id))
      .limit(1);
    if (!q) return { ok: false, message: "Butir soal tidak ditemukan." };

    const [bank] = await db
      .select()
      .from(schema.cbtQuestionBanks)
      .where(eq(schema.cbtQuestionBanks.id, q.bankId))
      .limit(1);
    if (!bank) return { ok: false, message: "Bank soal induk tidak ditemukan." };
    if (!canWriteSchool(user, bank.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.cbtQuestions).where(eq(schema.cbtQuestions.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: bank.schoolId,
      action: "DELETE_CBT_QUESTION",
      entity: "cbt_questions",
      entityId: id,
    });
    revalidatePath("/admin/cbt/bank-soal");
    return { ok: true, message: "Butir soal dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. JADWAL & SESI UJIAN CBT ====================

const examSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  bankId: z.coerce.number().int().positive(),
  classroomId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(3, "Judul ujian minimal 3 karakter.").max(140),
  examType: z.enum(["HARIAN", "UTS", "UAS", "TRYOUT", "SELEKSI"]).default("UTS"),
  token: z.string().trim().max(12).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(360).default(60),
  passingScore: z.coerce.number().int().min(10).max(100).default(75),
  startAt: z.string().trim().min(10, "Waktu mulai wajib diisi.").max(24),
  endAt: z.string().trim().min(10, "Waktu selesai wajib diisi.").max(24),
  showResultsToStudents: z.boolean().default(false),
});

export async function createCbtExamAction(input: unknown): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/jadwal");
  if (!user) return { ok: false, message: error! };

  const parsed = examSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data jadwal ujian tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }
  if (parsed.data.endAt < parsed.data.startAt) {
    return { ok: false, message: "Waktu selesai ujian tidak boleh sebelum waktu mulai." };
  }

  try {
    const [bank] = await db
      .select()
      .from(schema.cbtQuestionBanks)
      .where(
        and(
          eq(schema.cbtQuestionBanks.id, parsed.data.bankId),
          eq(schema.cbtQuestionBanks.schoolId, parsed.data.schoolId),
        ),
      )
      .limit(1);
    if (!bank) {
      return { ok: false, message: "Bank soal tidak sesuai dengan unit sekolah." };
    }

    if (parsed.data.classroomId) {
      const [cls] = await db
        .select()
        .from(schema.classrooms)
        .where(
          and(
            eq(schema.classrooms.id, parsed.data.classroomId),
            eq(schema.classrooms.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!cls) {
        return { ok: false, message: "Kelas target tidak sesuai dengan lembaga." };
      }
    }

    const token = (parsed.data.token || generateExamToken()).toUpperCase();
    const [created] = await db
      .insert(schema.cbtExams)
      .values({
        schoolId: parsed.data.schoolId,
        bankId: parsed.data.bankId,
        classroomId: parsed.data.classroomId ?? null,
        title: parsed.data.title,
        examType: parsed.data.examType,
        token,
        durationMinutes: parsed.data.durationMinutes,
        passingScore: parsed.data.passingScore,
        startAt: parsed.data.startAt,
        endAt: parsed.data.endAt,
        status: "TERJADWAL",
        showResultsToStudents: parsed.data.showResultsToStudents,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_CBT_EXAM",
      entity: "cbt_exams",
      entityId: created.id,
      meta: {
        title: created.title,
        token: created.token,
        showResultsToStudents: created.showResultsToStudents,
      },
    });

    revalidatePath("/admin/cbt/jadwal");
    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    return {
      ok: true,
      message: `Ujian "${created.title}" dijadwalkan (Token: ${created.token}).`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const examStatusSchema = z.enum(["DRAFT", "TERJADWAL", "BERLANGSUNG", "SELESAI"]);

export async function updateCbtExamStatusAction(
  id: number,
  status: "DRAFT" | "TERJADWAL" | "BERLANGSUNG" | "SELESAI",
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/jadwal");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID ujian tidak valid." };
  const parsedStatus = examStatusSchema.safeParse(status);
  if (!parsedStatus.success) return { ok: false, message: "Status ujian tidak valid." };

  try {
    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, id))
      .limit(1);
    if (!exam) return { ok: false, message: "Jadwal ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }
    if (exam.status === "SELESAI" && parsedStatus.data === "DRAFT") {
      return { ok: false, message: "Ujian yang sudah SELESAI tidak dapat dikembalikan ke DRAFT." };
    }

    await db
      .update(schema.cbtExams)
      .set({ status: parsedStatus.data })
      .where(eq(schema.cbtExams.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "UPDATE_CBT_EXAM_STATUS",
      entity: "cbt_exams",
      entityId: id,
      meta: { previousStatus: exam.status, status: parsedStatus.data },
    });

    revalidatePath("/admin/cbt/jadwal");
    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${id}`);
    return { ok: true, message: `Status ujian diubah ke ${parsedStatus.data}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleExamResultVisibilityAction(
  id: number,
  showResultsToStudents: boolean,
): Promise<Phase3Result> {
  const user = await requireUser();
  if (
    !canAccess(user, "/admin/cbt/jadwal") &&
    !canAccess(user, "/admin/cbt/hasil")
  ) {
    return { ok: false, message: "Anda tidak memiliki izin mengubah visibilitas hasil ujian." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID ujian tidak valid." };
  }

  try {
    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, id))
      .limit(1);
    if (!exam) return { ok: false, message: "Jadwal ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const nextShow = Boolean(showResultsToStudents);
    await db
      .update(schema.cbtExams)
      .set({ showResultsToStudents: nextShow })
      .where(eq(schema.cbtExams.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "TOGGLE_CBT_RESULT_VISIBILITY",
      entity: "cbt_exams",
      entityId: id,
      meta: { title: exam.title, showResultsToStudents: nextShow },
    });

    revalidatePath("/admin/cbt/jadwal");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${id}`);
    return {
      ok: true,
      message: nextShow
        ? `Nilai "${exam.title}" kini ditampilkan di Portal Siswa.`
        : `Nilai "${exam.title}" disembunyikan dari Portal Siswa.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCbtExamAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/jadwal");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID ujian tidak valid." };

  try {
    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, id))
      .limit(1);
    if (!exam) return { ok: false, message: "Jadwal ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.cbtExams).where(eq(schema.cbtExams.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "DELETE_CBT_EXAM",
      entity: "cbt_exams",
      entityId: id,
      meta: { title: exam.title },
    });

    revalidatePath("/admin/cbt/jadwal");
    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    return { ok: true, message: `Jadwal "${exam.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. MONITORING & HASIL UJIAN CBT ====================

const attemptStartSchema = z.object({
  examId: z.coerce.number().int().positive(),
  studentUserId: z.coerce.number().int().positive(),
  participantType: z.enum(["SISWA", "CALON_SISWA"]).default("SISWA"),
});

export async function createCbtAttemptAction(
  input: unknown,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/monitoring");
  if (!user) return { ok: false, message: error! };

  const parsed = attemptStartSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data sesi peserta tidak valid.",
    };
  }

  try {
    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, parsed.data.examId))
      .limit(1);
    if (!exam) return { ok: false, message: "Ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }
    if (exam.status !== "BERLANGSUNG") {
      return {
        ok: false,
        message: `Sesi peserta hanya dapat dimulai saat ujian berstatus BERLANGSUNG (saat ini ${exam.status}).`,
      };
    }

    const [student] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, parsed.data.studentUserId))
      .limit(1);
    if (!student || !student.isActive) {
      return { ok: false, message: "Akun peserta tidak ditemukan atau nonaktif." };
    }
    // Fail-closed school & role match for CBT attempts (DEF-025)
    if (student.schoolId !== exam.schoolId) {
      return { ok: false, message: "Peserta bukan bagian dari unit sekolah ini." };
    }
    if (student.role !== parsed.data.participantType) {
      return {
        ok: false,
        message: `Akun peserta tidak berstatus ${parsed.data.participantType}.`,
      };
    }
    if (exam.classroomId !== null && parsed.data.participantType === "SISWA") {
      const [prof] = await db
        .select({ classroomId: schema.studentProfiles.classroomId })
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.userId, student.id))
        .limit(1);
      if (!prof || prof.classroomId !== exam.classroomId) {
        return {
          ok: false,
          message: "Peserta bukan bagian dari rombel yang ditugaskan untuk ujian ini.",
        };
      }
    }

    const [created] = await db
      .insert(schema.cbtAttempts)
      .values({
        examId: exam.id,
        studentUserId: student.id,
        participantType: parsed.data.participantType,
        startedAt: formatNowStamp(),
        status: "MENGERJAKAN",
        cheatCount: 0,
        answersJson: {},
        score: 0,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "START_CBT_ATTEMPT",
      entity: "cbt_attempts",
      entityId: created.id,
      meta: { examId: exam.id, studentUserId: student.id },
    });

    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    return { ok: true, message: `Sesi ujian dimulai untuk ${student.name}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function flagAttemptCheatAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/monitoring");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID sesi tidak valid." };

  try {
    const [attempt] = await db
      .select()
      .from(schema.cbtAttempts)
      .where(eq(schema.cbtAttempts.id, id))
      .limit(1);
    if (!attempt) return { ok: false, message: "Sesi peserta tidak ditemukan." };

    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, attempt.examId))
      .limit(1);
    if (!exam) return { ok: false, message: "Ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const stamp = formatNowStamp();
    const [updated] = await db
      .update(schema.cbtAttempts)
      .set({
        cheatCount: sql`${schema.cbtAttempts.cheatCount} + 1`,
        cheatLog: sql`CASE WHEN ${schema.cbtAttempts.cheatLog} IS NULL OR ${schema.cbtAttempts.cheatLog} = '' THEN 'Pelanggaran fokus (' || ${stamp} || ')' ELSE ${schema.cbtAttempts.cheatLog} || '; Pelanggaran fokus (' || ${stamp} || ')' END`,
      })
      .where(
        and(
          eq(schema.cbtAttempts.id, id),
          eq(schema.cbtAttempts.status, "MENGERJAKAN"),
        ),
      )
      .returning({ cheatCount: schema.cbtAttempts.cheatCount });

    if (!updated) {
      return { ok: false, message: "Sesi ujian peserta sudah selesai." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "FLAG_CBT_CHEAT",
      entity: "cbt_attempts",
      entityId: id,
      meta: { cheatCount: updated.cheatCount },
    });

    revalidatePath("/admin/cbt/monitoring");
    return { ok: true, message: `Catatan pengawasan ditambahkan (${updated.cheatCount}x).` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function finishAttemptAction(
  id: number,
  manualScore?: number,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/monitoring");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID sesi tidak valid." };

  try {
    const res = await db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(schema.cbtAttempts)
        .where(eq(schema.cbtAttempts.id, id))
        .limit(1);
      if (!attempt) throw new TxAbortError("Sesi peserta tidak ditemukan.");
      if (attempt.status !== "MENGERJAKAN") {
        throw new TxAbortError("Sesi peserta ini sudah selesai sebelumnya.");
      }

      const [exam] = await tx
        .select()
        .from(schema.cbtExams)
        .where(eq(schema.cbtExams.id, attempt.examId))
        .limit(1);
      if (!exam) throw new TxAbortError("Ujian tidak ditemukan.");
      if (!canWriteSchool(user, exam.schoolId)) {
        throw new TxAbortError("Lembaga di luar cakupan akses Anda.");
      }

      let computedScore =
        typeof manualScore === "number" && Number.isFinite(manualScore)
          ? Math.max(0, Math.min(100, manualScore))
          : attempt.score;

      if (manualScore === undefined) {
        const questions = await tx
          .select()
          .from(schema.cbtQuestions)
          .where(eq(schema.cbtQuestions.bankId, exam.bankId));

        const graded = gradeCbtPgQuestions(questions, attempt.answersJson);
        if (graded.totalWeight > 0) {
          computedScore = graded.score;
        }
      }

      const [updated] = await tx
        .update(schema.cbtAttempts)
        .set({
          status: "SELESAI",
          finishedAt: formatNowStamp(),
          score: computedScore,
        })
        .where(
          and(
            eq(schema.cbtAttempts.id, id),
            eq(schema.cbtAttempts.status, "MENGERJAKAN"),
          ),
        )
        .returning({ id: schema.cbtAttempts.id });

      if (!updated) throw new TxAbortError("Sesi peserta sudah diselesaikan sebelumnya.");

      return { schoolId: exam.schoolId, computedScore };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "FINISH_CBT_ATTEMPT",
      entity: "cbt_attempts",
      entityId: id,
      meta: { score: res.computedScore },
    });

    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    return {
      ok: true,
      message: `Sesi peserta diselesaikan dengan skor akhir ${res.computedScore}.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateAttemptScoreAction(
  id: number,
  score: number,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/hasil");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID nilai tidak valid." };
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return { ok: false, message: "Nilai harus berada antara 0 sampai 100." };
  }

  try {
    const [attempt] = await db
      .select()
      .from(schema.cbtAttempts)
      .where(eq(schema.cbtAttempts.id, id))
      .limit(1);
    if (!attempt) return { ok: false, message: "Data nilai tidak ditemukan." };

    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, attempt.examId))
      .limit(1);
    if (!exam) return { ok: false, message: "Ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    const cleanScore = Math.round(score * 10) / 10;
    await db
      .update(schema.cbtAttempts)
      .set({ score: cleanScore, status: "SELESAI" })
      .where(eq(schema.cbtAttempts.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "UPDATE_CBT_SCORE",
      entity: "cbt_attempts",
      entityId: id,
      meta: { score: cleanScore },
    });

    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${exam.id}`);
    return { ok: true, message: `Nilai diperbarui menjadi ${cleanScore}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function resetAttemptAction(id: number): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/admin/cbt/monitoring");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID sesi tidak valid." };

  try {
    const [attempt] = await db
      .select()
      .from(schema.cbtAttempts)
      .where(eq(schema.cbtAttempts.id, id))
      .limit(1);
    if (!attempt) return { ok: false, message: "Sesi peserta tidak ditemukan." };

    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, attempt.examId))
      .limit(1);
    if (!exam) return { ok: false, message: "Ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
    }

    await db.delete(schema.cbtAttempts).where(eq(schema.cbtAttempts.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "RESET_CBT_ATTEMPT",
      entity: "cbt_attempts",
      entityId: id,
    });

    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${exam.id}`);
    return { ok: true, message: "Sesi peserta berhasil direset." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. KENAIKAN KELAS & KELULUSAN (TRANSACTIONAL) ====================

const promotionSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  sourceClassroomId: z.coerce.number().int().positive(),
  mode: z.enum(["NAIK_KELAS", "LULUSKAN"]),
  targetClassroomId: z.coerce.number().int().positive().nullable().optional(),
  graduationYear: z.coerce.number().int().min(2000).max(2100).optional(),
  studentProfileIds: z
    .array(z.coerce.number().int().positive())
    .min(1, "Pilih minimal satu siswa terlebih dahulu.")
    .max(500),
});

async function graduateBatch(
  schoolId: number,
  studentProfileIds: number[],
  graduationYear: number,
  sourceClassroomId?: number,
): Promise<number> {
  return db.transaction(async (tx) => {
    const whereParts = [
      eq(schema.studentProfiles.schoolId, schoolId),
      eq(schema.studentProfiles.status, "AKTIF"),
      inArray(schema.studentProfiles.id, studentProfileIds),
    ];
    if (sourceClassroomId !== undefined) {
      whereParts.push(eq(schema.studentProfiles.classroomId, sourceClassroomId));
    }

    const targets = await tx
      .select({
        profileId: schema.studentProfiles.id,
        userId: schema.studentProfiles.userId,
        nisn: schema.studentProfiles.nisn,
        gender: schema.studentProfiles.gender,
        whatsapp: schema.studentProfiles.guardianWhatsapp,
        fullName: schema.users.name,
      })
      .from(schema.studentProfiles)
      .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
      .where(and(...whereParts));

    if (targets.length === 0) return 0;

    const targetProfileIds = targets.map((t) => t.profileId);
    const targetUserIds = targets.map((t) => t.userId);

    await tx
      .update(schema.studentProfiles)
      .set({ status: "LULUS", classroomId: null })
      .where(
        and(
          eq(schema.studentProfiles.schoolId, schoolId),
          inArray(schema.studentProfiles.id, targetProfileIds),
        ),
      );

    // Deactivate graduated student login accounts and revoke active sessions (DEF-025)
    await tx
      .update(schema.users)
      .set({
        isActive: false,
        tokenVersion: sql`${schema.users.tokenVersion} + 1`,
      })
      .where(inArray(schema.users.id, targetUserIds));

    const existingAlumni = await tx
      .select({
        fullName: schema.alumni.fullName,
        nisn: schema.alumni.nisn,
        graduationYear: schema.alumni.graduationYear,
      })
      .from(schema.alumni)
      .where(eq(schema.alumni.schoolId, schoolId));

    const seenNisn = new Set(
      existingAlumni.filter((a) => a.nisn).map((a) => `${a.nisn}::${a.graduationYear}`),
    );
    const seenName = new Set(
      existingAlumni.filter((a) => !a.nisn).map((a) => `${a.fullName.toLowerCase()}::${a.graduationYear}`),
    );

    const newAlumni = targets
      .filter((t) => {
        if (t.nisn) return !seenNisn.has(`${t.nisn}::${graduationYear}`);
        return !seenName.has(`${t.fullName.toLowerCase()}::${graduationYear}`);
      })
      .map((t) => ({
        schoolId,
        fullName: t.fullName,
        nisn: t.nisn,
        gender: t.gender,
        phone: t.whatsapp,
        graduationYear,
        status: "LAINNYA" as const,
        institutionName: null,
        roleOrMajor: null,
      }));

    if (newAlumni.length > 0) {
      await tx.insert(schema.alumni).values(newAlumni);
    }
    return targets.length;
  });
}

export async function promoteStudentsAction(
  input: unknown,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/kesiswaan/penaikan-kelas");
  if (!user) return { ok: false, message: error! };

  const parsed = promotionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data kenaikan kelas tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    if (parsed.data.mode === "NAIK_KELAS") {
      if (!parsed.data.targetClassroomId) {
        return { ok: false, message: "Pilih kelas tujuan terlebih dahulu." };
      }
      if (parsed.data.targetClassroomId === parsed.data.sourceClassroomId) {
        return { ok: false, message: "Kelas tujuan harus berbeda dari kelas asal." };
      }

      const promoted = await db.transaction(async (tx) => {
        const [targetClass] = await tx
          .select()
          .from(schema.classrooms)
          .where(
            and(
              eq(schema.classrooms.id, parsed.data.targetClassroomId!),
              eq(schema.classrooms.schoolId, parsed.data.schoolId),
            ),
          )
          .limit(1);
        if (!targetClass) {
          throw new TxAbortError("Kelas tujuan tidak ditemukan pada unit ini.");
        }

        // Filter strictly by sourceClassroomId AND status=AKTIF (DEF-025)
        const updated = await tx
          .update(schema.studentProfiles)
          .set({ classroomId: targetClass.id, status: "AKTIF" })
          .where(
            and(
              eq(schema.studentProfiles.schoolId, parsed.data.schoolId),
              eq(schema.studentProfiles.classroomId, parsed.data.sourceClassroomId),
              eq(schema.studentProfiles.status, "AKTIF"),
              inArray(schema.studentProfiles.id, parsed.data.studentProfileIds),
            ),
          )
          .returning({ id: schema.studentProfiles.id });

        return { count: updated.length, targetClass };
      });

      if (promoted.count === 0) {
        return { ok: false, message: "Tidak ada siswa aktif pada kelas asal yang valid untuk dinaikkan." };
      }

      await recordAudit({
        userId: user.id,
        schoolId: parsed.data.schoolId,
        action: "PROMOTE_STUDENTS",
        entity: "student_profiles",
        meta: {
          sourceClassroomId: parsed.data.sourceClassroomId,
          targetClassroomId: promoted.targetClass.id,
          count: promoted.count,
        },
      });

      revalidatePath("/kesiswaan/penaikan-kelas");
      revalidatePath("/master/siswa");
      revalidatePath("/master/rombel-siswa");
      return {
        ok: true,
        message: `${promoted.count} siswa dipindahkan ke kelas ${promoted.targetClass.name}.`,
      };
    }

    const gradYear = parsed.data.graduationYear ?? new Date().getFullYear();
    const countGrad = await graduateBatch(
      parsed.data.schoolId,
      parsed.data.studentProfileIds,
      gradYear,
      parsed.data.sourceClassroomId,
    );
    if (countGrad === 0) {
      return { ok: false, message: "Tidak ada siswa aktif pada kelas asal untuk diluluskan." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "PROMOTE_GRADUATE_STUDENTS",
      entity: "student_profiles",
      meta: { graduationYear: gradYear, count: countGrad },
    });

    revalidatePath("/kesiswaan/penaikan-kelas");
    revalidatePath("/kesiswaan/kelulusan");
    revalidatePath("/master/siswa");
    revalidatePath("/master/alumni");
    revalidatePath("/master/rombel-siswa");
    return {
      ok: true,
      message: `${countGrad} siswa diluluskan, akun siswa dinonaktifkan, dan dicatat ke Data Alumni (${gradYear}).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

const graduationSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  graduationYear: z.coerce.number().int().min(2000).max(2100),
  studentProfileIds: z
    .array(z.coerce.number().int().positive())
    .min(1, "Pilih minimal satu siswa untuk diluluskan.")
    .max(500),
});

export async function graduateStudentsAction(
  input: unknown,
): Promise<Phase3Result> {
  const { user, error } = await guardRoute("/kesiswaan/kelulusan");
  if (!user) return { ok: false, message: error! };

  const parsed = graduationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data kelulusan tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    const countGrad = await graduateBatch(
      parsed.data.schoolId,
      parsed.data.studentProfileIds,
      parsed.data.graduationYear,
    );
    if (countGrad === 0) {
      return { ok: false, message: "Tidak ada siswa aktif yang valid untuk diluluskan." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "GRADUATE_STUDENTS",
      entity: "student_profiles",
      meta: { graduationYear: parsed.data.graduationYear, count: countGrad },
    });

    revalidatePath("/kesiswaan/kelulusan");
    revalidatePath("/kesiswaan/penaikan-kelas");
    revalidatePath("/master/siswa");
    revalidatePath("/master/alumni");
    revalidatePath("/master/rombel-siswa");
    return {
      ok: true,
      message: `${countGrad} siswa resmi berstatus LULUS, akun dinonaktifkan, dan masuk Data Alumni.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
