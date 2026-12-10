"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  BK_CASE_STATUSES,
  BK_CATEGORIES,
  formatLetterNumber,
  LETTER_HEADER_LAYOUTS,
  LETTER_STATUSES_IN,
  LETTER_STATUSES_OUT,
  PAPER_FORMATS,
} from "@/lib/phase5-helpers";
import { canWriteSchool } from "@/lib/scope-guard";
import { isSafeHttpUrl, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type ActionResult = { ok: boolean; message: string };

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

function revalidateBkPaths() {
  revalidatePath("/kesiswaan/bk");
  revalidatePath("/kesiswaan/bk/create");
  revalidatePath("/kesiswaan/bk/master");
}

function revalidateEofficePaths() {
  revalidatePath("/e-office/surat-masuk");
  revalidatePath("/e-office/surat-keluar");
  revalidatePath("/e-office/template");
  revalidatePath("/e-office/kategori");
  revalidatePath("/e-office/settings/format");
}

// ==================== BIMBINGAN KONSELING (BK) ====================

const bkRuleSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(3, "Nama pelanggaran / aturan minimal 3 karakter.").max(200),
  category: z.enum(BK_CATEGORIES).default("RINGAN"),
  points: z.coerce.number().int().min(1).max(200),
});

export async function createBkRuleAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk/master");
  if (!user) return { ok: false, message: error! };
  const parsed = bkRuleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data aturan BK tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.bkRules)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        category: parsed.data.category,
        points: parsed.data.points,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_BK_RULE",
      entity: "bk_rules",
      entityId: created.id,
    });
    revalidateBkPaths();
    return { ok: true, message: "Aturan tata tertib BK ditambahkan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleBkRuleAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk/master");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID aturan BK tidak valid." };

  try {
    const [rule] = await db
      .select()
      .from(schema.bkRules)
      .where(eq(schema.bkRules.id, id))
      .limit(1);
    if (!rule) return { ok: false, message: "Aturan BK tidak ditemukan." };
    if (!canWriteSchool(user, rule.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.bkRules)
      .set({ isActive: !rule.isActive })
      .where(eq(schema.bkRules.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: rule.schoolId,
      action: "TOGGLE_BK_RULE",
      entity: "bk_rules",
      entityId: id,
    });
    revalidateBkPaths();
    return {
      ok: true,
      message: !rule.isActive ? "Aturan BK diaktifkan." : "Aturan BK dinonaktifkan.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteBkRuleAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk/master");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID aturan BK tidak valid." };

  try {
    const [rule] = await db
      .select()
      .from(schema.bkRules)
      .where(eq(schema.bkRules.id, id))
      .limit(1);
    if (!rule) return { ok: false, message: "Aturan BK tidak ditemukan." };
    if (!canWriteSchool(user, rule.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.bkRules).where(eq(schema.bkRules.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: rule.schoolId,
      action: "DELETE_BK_RULE",
      entity: "bk_rules",
      entityId: id,
    });
    revalidateBkPaths();
    return { ok: true, message: "Aturan BK dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const bkCaseSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  studentProfileId: z.coerce.number().int().positive(),
  ruleId: z.coerce.number().int().positive().optional().nullable(),
  occurredAt: z.string().trim().min(10, "Waktu kejadian wajib diisi.").max(24),
  points: z.coerce.number().int().min(0).max(200).optional(),
  chronology: z.string().trim().min(5, "Kronologi singkat minimal 5 karakter.").max(1000),
  followUp: z.string().trim().max(500).optional(),
  status: z.enum(BK_CASE_STATUSES).default("TERCATAT"),
});

export async function createBkCaseAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk/create");
  if (!user) return { ok: false, message: error! };
  const parsed = bkCaseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data kasus BK tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [student] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, parsed.data.studentProfileId))
      .limit(1);
    if (!student || student.schoolId !== parsed.data.schoolId) {
      return { ok: false, message: "Siswa tidak ditemukan pada unit sekolah ini." };
    }

    let points = parsed.data.points ?? 5;
    if (parsed.data.ruleId) {
      // Verify rule belongs to target school (DEF-014)
      const [rule] = await db
        .select()
        .from(schema.bkRules)
        .where(
          and(
            eq(schema.bkRules.id, parsed.data.ruleId),
            eq(schema.bkRules.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!rule) {
        return { ok: false, message: "Aturan tata tertib BK bukan milik unit sekolah ini." };
      }
      if (!parsed.data.points || parsed.data.points <= 0) {
        points = rule.points;
      }
    }

    const [created] = await db
      .insert(schema.bkCases)
      .values({
        schoolId: parsed.data.schoolId,
        studentProfileId: parsed.data.studentProfileId,
        ruleId: parsed.data.ruleId ?? null,
        occurredAt: parsed.data.occurredAt,
        points,
        chronology: parsed.data.chronology,
        followUp: parsed.data.followUp || null,
        status: parsed.data.status,
        recordedBy: user.id,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_BK_CASE",
      entity: "bk_cases",
      entityId: created.id,
      meta: { studentProfileId: created.studentProfileId, points },
    });
    revalidateBkPaths();
    return { ok: true, message: "Catatan kasus konseling siswa berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const bkCaseUpdateSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(BK_CASE_STATUSES),
  followUp: z.string().trim().max(500).optional(),
});

export async function updateBkCaseAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk");
  if (!user) return { ok: false, message: error! };
  const parsed = bkCaseUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pembaruan kasus tidak valid." };
  }

  try {
    const [bkCase] = await db
      .select()
      .from(schema.bkCases)
      .where(eq(schema.bkCases.id, parsed.data.id))
      .limit(1);
    if (!bkCase) return { ok: false, message: "Kasus BK tidak ditemukan." };
    if (!canWriteSchool(user, bkCase.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.bkCases)
      .set({
        status: parsed.data.status,
        followUp: parsed.data.followUp ?? bkCase.followUp,
      })
      .where(eq(schema.bkCases.id, bkCase.id));

    await recordAudit({
      userId: user.id,
      schoolId: bkCase.schoolId,
      action: "UPDATE_BK_CASE",
      entity: "bk_cases",
      entityId: bkCase.id,
      meta: { status: parsed.data.status },
    });
    revalidateBkPaths();
    return { ok: true, message: "Tindak lanjut kasus BK berhasil diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteBkCaseAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/kesiswaan/bk");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kasus tidak valid." };

  try {
    const [bkCase] = await db
      .select()
      .from(schema.bkCases)
      .where(eq(schema.bkCases.id, id))
      .limit(1);
    if (!bkCase) return { ok: false, message: "Kasus BK tidak ditemukan." };
    if (!canWriteSchool(user, bkCase.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.bkCases).where(eq(schema.bkCases.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: bkCase.schoolId,
      action: "DELETE_BK_CASE",
      entity: "bk_cases",
      entityId: id,
    });
    revalidateBkPaths();
    return { ok: true, message: "Catatan kasus BK dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== E-OFFICE: KATEGORI & TEMPLAT ====================

const letterCatSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  code: z.string().trim().min(1, "Kode kategori wajib diisi.").max(24),
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter.").max(120),
  description: z.string().trim().max(300).optional(),
});

export async function createLetterCategoryAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/e-office/kategori");
  if (!user) return { ok: false, message: error! };
  const parsed = letterCatSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Kategori surat tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.letterCategories)
      .values({
        schoolId: parsed.data.schoolId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LETTER_CATEGORY",
      entity: "letter_categories",
      entityId: created.id,
    });
    revalidateEofficePaths();
    return { ok: true, message: `Kategori surat "${created.name}" (${created.code}) ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLetterCategoryAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/e-office/kategori");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kategori tidak valid." };

  try {
    const [cat] = await db
      .select()
      .from(schema.letterCategories)
      .where(eq(schema.letterCategories.id, id))
      .limit(1);
    if (!cat) return { ok: false, message: "Kategori surat tidak ditemukan." };
    if (!canWriteSchool(user, cat.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.letterCategories).where(eq(schema.letterCategories.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: cat.schoolId,
      action: "DELETE_LETTER_CATEGORY",
      entity: "letter_categories",
      entityId: id,
    });
    revalidateEofficePaths();
    return { ok: true, message: `Kategori surat "${cat.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const templateSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2, "Nama templat wajib diisi.").max(140),
  paperFormat: z.enum(PAPER_FORMATS).default("A4"),
  bodyHtml: z.string().trim().min(10, "Isi templat minimal 10 karakter.").max(6000),
});

export async function upsertLetterTemplateAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/e-office/template");
  if (!user) return { ok: false, message: error! };
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Templat surat tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const assertCat = async (sid: number) => {
      if (!parsed.data.categoryId) return null;
      const [cat] = await db
        .select({ id: schema.letterCategories.id })
        .from(schema.letterCategories)
        .where(
          and(
            eq(schema.letterCategories.id, parsed.data.categoryId),
            eq(schema.letterCategories.schoolId, sid),
          ),
        )
        .limit(1);
      return cat ? null : "Kategori surat bukan milik unit sekolah ini.";
    };

    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.letterTemplates)
        .where(eq(schema.letterTemplates.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Templat tidak ditemukan." };
      if (!canWriteSchool(user, existing.schoolId)) {
        return { ok: false, message: "Templat berada di luar unit sekolah Anda." };
      }
      const catErr = await assertCat(existing.schoolId);
      if (catErr) return { ok: false, message: catErr };

      await db
        .update(schema.letterTemplates)
        .set({
          categoryId: parsed.data.categoryId ?? null,
          name: parsed.data.name,
          paperFormat: parsed.data.paperFormat,
          bodyHtml: parsed.data.bodyHtml,
        })
        .where(eq(schema.letterTemplates.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: existing.schoolId,
        action: "UPDATE_LETTER_TEMPLATE",
        entity: "letter_templates",
        entityId: existing.id,
      });
      revalidateEofficePaths();
      return { ok: true, message: `Templat "${parsed.data.name}" diperbarui.` };
    }

    const catErr = await assertCat(parsed.data.schoolId);
    if (catErr) return { ok: false, message: catErr };

    const [created] = await db
      .insert(schema.letterTemplates)
      .values({
        schoolId: parsed.data.schoolId,
        categoryId: parsed.data.categoryId ?? null,
        name: parsed.data.name,
        paperFormat: parsed.data.paperFormat,
        bodyHtml: parsed.data.bodyHtml,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LETTER_TEMPLATE",
      entity: "letter_templates",
      entityId: created.id,
    });
    revalidateEofficePaths();
    return { ok: true, message: `Templat "${created.name}" disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLetterTemplateAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/e-office/template");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID templat tidak valid." };

  try {
    const [tpl] = await db
      .select()
      .from(schema.letterTemplates)
      .where(eq(schema.letterTemplates.id, id))
      .limit(1);
    if (!tpl) return { ok: false, message: "Templat tidak ditemukan." };
    if (!canWriteSchool(user, tpl.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.letterTemplates).where(eq(schema.letterTemplates.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: tpl.schoolId,
      action: "DELETE_LETTER_TEMPLATE",
      entity: "letter_templates",
      entityId: id,
    });
    revalidateEofficePaths();
    return { ok: true, message: `Templat "${tpl.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== E-OFFICE: SURAT MASUK & KELUAR (MONOTONIC SEQUENCE) ====================

const letterSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  direction: z.enum(["IN", "OUT"]),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  letterNo: z.string().trim().max(64).optional(),
  letterDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  senderOrRecipient: z.string().trim().min(2, "Pengirim / tujuan wajib diisi.").max(180),
  subject: z.string().trim().min(3, "Perihal surat minimal 3 karakter.").max(240),
  signerName: z.string().trim().max(120).optional(),
  dispositionNote: z.string().trim().max(500).optional(),
  attachmentUrl: z.string().trim().max(400).optional(),
  status: z.string().trim().optional(),
});

export async function createLetterAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = letterSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data surat tidak valid." };
  }
  const route =
    parsed.data.direction === "IN" ? "/e-office/surat-masuk" : "/e-office/surat-keluar";
  if (!canAccess(user, route)) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola modul persuratan." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  if (parsed.data.attachmentUrl && !isSafeHttpUrl(parsed.data.attachmentUrl)) {
    return { ok: false, message: "URL lampiran surat hanya mendukung protokol http:// atau https://." };
  }

  try {
    const res = await db.transaction(async (tx) => {
      let catCode = "UMM";
      if (parsed.data.categoryId) {
        const [cat] = await tx
          .select()
          .from(schema.letterCategories)
          .where(
            and(
              eq(schema.letterCategories.id, parsed.data.categoryId),
              eq(schema.letterCategories.schoolId, parsed.data.schoolId),
            ),
          )
          .limit(1);
        if (!cat) {
          throw new TxAbortError("Kategori surat bukan milik unit sekolah ini.");
        }
        catCode = cat.code;
      }

      let letterNo = (parsed.data.letterNo ?? "").trim();
      if (!letterNo) {
        if (parsed.data.direction === "IN") {
          throw new TxAbortError("Nomor surat masuk wajib diisi sesuai dokumen asal.");
        }
        const [school] = await tx
          .select()
          .from(schema.schools)
          .where(eq(schema.schools.id, parsed.data.schoolId))
          .limit(1);
        if (!school) throw new TxAbortError("Unit sekolah tidak ditemukan.");

        // Ensure format row exists then atomically increment monotonic sequence (DEF-020)
        await tx
          .insert(schema.letterFormatSettings)
          .values({
            schoolId: parsed.data.schoolId,
            numberPattern: "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}",
            headerLayout: "LOGO_KIRI",
            headerTitle: school.name,
            lastLetterSeq: 0,
          })
          .onConflictDoNothing();

        const [seqRow] = await tx
          .update(schema.letterFormatSettings)
          .set({
            lastLetterSeq: sql`GREATEST(${schema.letterFormatSettings.lastLetterSeq}, (SELECT COUNT(*)::int FROM letters WHERE school_id = ${parsed.data.schoolId} AND direction = 'OUT')) + 1`,
            updatedAt: new Date(),
          })
          .where(eq(schema.letterFormatSettings.schoolId, parsed.data.schoolId))
          .returning();

        letterNo = formatLetterNumber(
          seqRow?.numberPattern ?? "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}",
          {
            seq: seqRow?.lastLetterSeq ?? 1,
            catCode,
            unitCode: school.level,
            dateIso: parsed.data.letterDate,
          },
        );
      }

      const validStatuses: readonly string[] =
        parsed.data.direction === "IN" ? LETTER_STATUSES_IN : LETTER_STATUSES_OUT;
      const fallbackStatus = parsed.data.direction === "IN" ? "DITERIMA" : "DRAFT";
      const status =
        parsed.data.status && validStatuses.includes(parsed.data.status)
          ? parsed.data.status
          : fallbackStatus;

      const [created] = await tx
        .insert(schema.letters)
        .values({
          schoolId: parsed.data.schoolId,
          direction: parsed.data.direction,
          categoryId: parsed.data.categoryId ?? null,
          letterNo,
          letterDate: parsed.data.letterDate,
          senderOrRecipient: parsed.data.senderOrRecipient,
          subject: parsed.data.subject,
          signerName: parsed.data.signerName || null,
          dispositionNote: parsed.data.dispositionNote || null,
          attachmentUrl: parsed.data.attachmentUrl || null,
          status,
        })
        .returning();

      return { id: created.id, letterNo };
    });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: parsed.data.direction === "IN" ? "CREATE_INCOMING_LETTER" : "CREATE_OUTGOING_LETTER",
      entity: "letters",
      entityId: res.id,
      meta: { letterNo: res.letterNo },
    });
    revalidateEofficePaths();
    return { ok: true, message: `Surat ${res.letterNo} berhasil dicatat.` };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateLetterStatusAction(
  id: number,
  status: string,
  dispositionNote?: string,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID surat tidak valid." };
  if (typeof status !== "string" || status.length > 32) {
    return { ok: false, message: "Status surat tidak valid." };
  }
  if (dispositionNote !== undefined && dispositionNote.length > 500) {
    return { ok: false, message: "Catatan disposisi maksimal 500 karakter." };
  }

  try {
    const [letter] = await db
      .select()
      .from(schema.letters)
      .where(eq(schema.letters.id, id))
      .limit(1);
    if (!letter) return { ok: false, message: "Dokumen surat tidak ditemukan." };
    const route =
      letter.direction === "IN" ? "/e-office/surat-masuk" : "/e-office/surat-keluar";
    if (!canAccess(user, route) || !canWriteSchool(user, letter.schoolId)) {
      return { ok: false, message: "Anda tidak memiliki izin mengubah status surat ini." };
    }

    const valid: readonly string[] =
      letter.direction === "IN" ? LETTER_STATUSES_IN : LETTER_STATUSES_OUT;
    if (!valid.includes(status)) {
      return { ok: false, message: "Status surat tidak valid." };
    }

    await db
      .update(schema.letters)
      .set({
        status,
        dispositionNote:
          dispositionNote !== undefined ? dispositionNote.trim() : letter.dispositionNote,
      })
      .where(eq(schema.letters.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: letter.schoolId,
      action: "UPDATE_LETTER_STATUS",
      entity: "letters",
      entityId: id,
      meta: { status },
    });
    revalidateEofficePaths();
    return { ok: true, message: `Status surat ${letter.letterNo} diubah ke ${status}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLetterAction(id: number): Promise<ActionResult> {
  const user = await requireUser();
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID surat tidak valid." };

  try {
    const [letter] = await db
      .select()
      .from(schema.letters)
      .where(eq(schema.letters.id, id))
      .limit(1);
    if (!letter) return { ok: false, message: "Dokumen surat tidak ditemukan." };
    const route =
      letter.direction === "IN" ? "/e-office/surat-masuk" : "/e-office/surat-keluar";
    if (!canAccess(user, route) || !canWriteSchool(user, letter.schoolId)) {
      return { ok: false, message: "Anda tidak memiliki izin menghapus surat ini." };
    }

    await db.delete(schema.letters).where(eq(schema.letters.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: letter.schoolId,
      action: "DELETE_LETTER",
      entity: "letters",
      entityId: id,
      meta: { letterNo: letter.letterNo },
    });
    revalidateEofficePaths();
    return { ok: true, message: `Arsip surat ${letter.letterNo} dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const formatSettingsSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  numberPattern: z.string().trim().min(5, "Pola penomoran wajib diisi.").max(80),
  headerLayout: z.enum([
    LETTER_HEADER_LAYOUTS[0].value,
    LETTER_HEADER_LAYOUTS[1].value,
    LETTER_HEADER_LAYOUTS[2].value,
    LETTER_HEADER_LAYOUTS[3].value,
  ]),
  headerTitle: z.string().trim().min(3, "Judul kop surat wajib diisi.").max(180),
  headerSubtitle: z.string().trim().max(240).optional(),
  footerNote: z.string().trim().max(240).optional(),
});

export async function saveLetterFormatSettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/e-office/settings/format");
  if (!user) return { ok: false, message: error! };
  const parsed = formatSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Pengaturan kop surat tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    await db
      .insert(schema.letterFormatSettings)
      .values({
        schoolId: parsed.data.schoolId,
        numberPattern: parsed.data.numberPattern,
        headerLayout: parsed.data.headerLayout,
        headerTitle: parsed.data.headerTitle,
        headerSubtitle: parsed.data.headerSubtitle || null,
        footerNote: parsed.data.footerNote || null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.letterFormatSettings.schoolId,
        set: {
          numberPattern: parsed.data.numberPattern,
          headerLayout: parsed.data.headerLayout,
          headerTitle: parsed.data.headerTitle,
          headerSubtitle: parsed.data.headerSubtitle || null,
          footerNote: parsed.data.footerNote || null,
          updatedAt: new Date(),
        },
      });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_LETTER_FORMAT_SETTINGS",
      entity: "letter_format_settings",
      entityId: parsed.data.schoolId,
      meta: { headerLayout: parsed.data.headerLayout },
    });
    revalidateEofficePaths();
    return { ok: true, message: "Format penomoran dan desain kop surat unit berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
