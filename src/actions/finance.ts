"use server";

import { and, count, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateUniqueRef, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type FinanceResult = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardFinanceRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul keuangan ini." };
  }
  return { user, error: null };
}

function revalidateFinancePages() {
  revalidatePath("/keuangan/dashboard");
  revalidatePath("/keuangan/pembayaran");
  revalidatePath("/keuangan/tagihan/buat");
  revalidatePath("/keuangan/verifikasi-online");
  revalidatePath("/keuangan/pos-biaya");
  revalidatePath("/keuangan/smart-tarif");
  revalidatePath("/pesantren/tabungan");
  revalidatePath("/keuangan/akuntansi/journals");
  revalidatePath("/keuangan/akuntansi/laporan/neraca");
  revalidatePath("/keuangan/akuntansi/laporan/laba-rugi");
  revalidatePath("/broadcast");
  revalidatePath("/dashboard");
}

// ==================== 1. MASTER POS BIAYA ====================

const feeSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Nama pos biaya minimal 2 karakter.").max(120),
  defaultAmount: z.coerce.number().int().min(0, "Nominal tidak boleh negatif.").max(10_000_000_000),
  coaCode: z.string().trim().max(32).optional().or(z.literal("")),
  billingType: z.enum(schema.BILLING_TYPES),
});

export async function createFeeCategoryAction(input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/pos-biaya");
  if (!user) return { ok: false, message: error! };

  const parsed = feeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pos biaya tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.feeCategories)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        defaultAmount: parsed.data.defaultAmount,
        coaCode: parsed.data.coaCode || null,
        billingType: parsed.data.billingType,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_FEE_CATEGORY",
      entity: "fee_categories",
      entityId: created.id,
      meta: { name: created.name, defaultAmount: created.defaultAmount },
    });

    revalidateFinancePages();
    return { ok: true, message: `Pos biaya "${created.name}" berhasil disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateFeeCategoryAction(id: number, input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/pos-biaya");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID pos biaya tidak valid." };

  const parsed = feeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.feeCategories)
      .where(eq(schema.feeCategories.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Pos biaya tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    await db
      .update(schema.feeCategories)
      .set({
        name: parsed.data.name,
        defaultAmount: parsed.data.defaultAmount,
        coaCode: parsed.data.coaCode || null,
        billingType: parsed.data.billingType,
      })
      .where(eq(schema.feeCategories.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "UPDATE_FEE_CATEGORY",
      entity: "fee_categories",
      entityId: id,
    });

    revalidateFinancePages();
    return { ok: true, message: `Pos biaya "${parsed.data.name}" diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteFeeCategoryAction(id: number): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/pos-biaya");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID pos biaya tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.feeCategories)
      .where(eq(schema.feeCategories.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Pos biaya tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    const [{ billCount }] = await db
      .select({ billCount: count() })
      .from(schema.studentBills)
      .where(eq(schema.studentBills.feeCategoryId, id));
    if (billCount > 0) {
      return {
        ok: false,
        message: `Tidak dapat menghapus: pos biaya sudah dipakai pada ${billCount} tagihan siswa.`,
      };
    }

    await db.delete(schema.feeCategories).where(eq(schema.feeCategories.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_FEE_CATEGORY",
      entity: "fee_categories",
      entityId: id,
    });
    revalidateFinancePages();
    return { ok: true, message: `Pos biaya "${target.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. SMART BILLING MATRIX ====================

const tarifCatSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter.").max(80),
  description: z.string().trim().max(400).optional().or(z.literal("")),
});

export async function createTarifCategoryAction(input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/smart-tarif");
  if (!user) return { ok: false, message: error! };

  const parsed = tarifCatSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.tarifCategories)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        description: parsed.data.description || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_TARIF_CATEGORY",
      entity: "tarif_categories",
      entityId: created.id,
    });

    revalidateFinancePages();
    return { ok: true, message: `Kategori tarif "${parsed.data.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteTarifCategoryAction(id: number): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/smart-tarif");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kategori tidak valid." };

  try {
    const [target] = await db
      .select()
      .from(schema.tarifCategories)
      .where(eq(schema.tarifCategories.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Kategori tidak ditemukan." };
    if (!canWriteSchool(user, target.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.studentProfiles)
        .set({ tarifCategoryId: null })
        .where(eq(schema.studentProfiles.tarifCategoryId, id));
      await tx.delete(schema.tarifCategories).where(eq(schema.tarifCategories.id, id));
    });

    await recordAudit({
      userId: user.id,
      schoolId: target.schoolId,
      action: "DELETE_TARIF_CATEGORY",
      entity: "tarif_categories",
      entityId: id,
    });
    revalidateFinancePages();
    return { ok: true, message: `Kategori "${target.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const smartTarifMatrixSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  entries: z
    .array(
      z.object({
        feeCategoryId: z.coerce.number().int().positive(),
        tarifCategoryId: z.coerce.number().int().positive(),
        amount: z.coerce.number().int().min(0).max(10_000_000_000),
      }),
    )
    .max(200),
});

export async function upsertSmartTarifMatrixAction(input: {
  schoolId: number;
  entries: Array<{ feeCategoryId: number; tarifCategoryId: number; amount: number }>;
}): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/smart-tarif");
  if (!user) return { ok: false, message: error! };

  const parsed = smartTarifMatrixSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data matriks tarif tidak valid." };
  }
  const { schoolId, entries } = parsed.data;
  if (!canWriteSchool(user, schoolId)) {
    return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
  }

  try {
    // Verify all feeCategoryIds and tarifCategoryIds belong to schoolId (DEF-014)
    const feeIds = [...new Set(entries.map((e) => e.feeCategoryId))];
    const tarifIds = [...new Set(entries.map((e) => e.tarifCategoryId))];
    const [validFees, validTarifs] = await Promise.all([
      feeIds.length > 0
        ? db
            .select({ id: schema.feeCategories.id })
            .from(schema.feeCategories)
            .where(and(eq(schema.feeCategories.schoolId, schoolId), inArray(schema.feeCategories.id, feeIds)))
        : Promise.resolve([]),
      tarifIds.length > 0
        ? db
            .select({ id: schema.tarifCategories.id })
            .from(schema.tarifCategories)
            .where(and(eq(schema.tarifCategories.schoolId, schoolId), inArray(schema.tarifCategories.id, tarifIds)))
        : Promise.resolve([]),
    ]);
    const validFeeSet = new Set(validFees.map((f) => f.id));
    const validTarifSet = new Set(validTarifs.map((t) => t.id));
    for (const e of entries) {
      if (!validFeeSet.has(e.feeCategoryId) || !validTarifSet.has(e.tarifCategoryId)) {
        return { ok: false, message: "Pos biaya atau kategori tarif bukan milik unit sekolah ini." };
      }
    }

    await db.transaction(async (tx) => {
      for (const e of entries) {
        await tx
          .insert(schema.smartTarifMatrix)
          .values({
            schoolId,
            feeCategoryId: e.feeCategoryId,
            tarifCategoryId: e.tarifCategoryId,
            amount: e.amount,
          })
          .onConflictDoUpdate({
            target: [
              schema.smartTarifMatrix.schoolId,
              schema.smartTarifMatrix.feeCategoryId,
              schema.smartTarifMatrix.tarifCategoryId,
            ],
            set: { amount: e.amount },
          });
      }
    });

    await recordAudit({
      userId: user.id,
      schoolId,
      action: "UPSERT_SMART_TARIF_MATRIX",
      entity: "smart_tarif_matrix",
      meta: { entriesCount: entries.length },
    });

    revalidateFinancePages();
    return { ok: true, message: "Matriks tarif cerdas berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function assignStudentTarifAction(
  studentProfileId: number,
  tarifCategoryId: number | null,
): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/smart-tarif");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(studentProfileId).success) {
    return { ok: false, message: "ID siswa tidak valid." };
  }
  if (tarifCategoryId !== null && !positiveIntId.safeParse(tarifCategoryId).success) {
    return { ok: false, message: "ID kategori tarif tidak valid." };
  }

  try {
    const [sp] = await db
      .select()
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.id, studentProfileId))
      .limit(1);
    if (!sp) return { ok: false, message: "Siswa tidak ditemukan." };
    if (!canWriteSchool(user, sp.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    if (tarifCategoryId !== null) {
      const [tc] = await db
        .select({ id: schema.tarifCategories.id })
        .from(schema.tarifCategories)
        .where(
          and(
            eq(schema.tarifCategories.id, tarifCategoryId),
            eq(schema.tarifCategories.schoolId, sp.schoolId),
          ),
        )
        .limit(1);
      if (!tc) return { ok: false, message: "Kategori tarif bukan milik unit sekolah siswa." };
    }

    await db
      .update(schema.studentProfiles)
      .set({ tarifCategoryId })
      .where(eq(schema.studentProfiles.id, studentProfileId));

    await recordAudit({
      userId: user.id,
      schoolId: sp.schoolId,
      action: "ASSIGN_STUDENT_TARIF",
      entity: "student_profiles",
      entityId: studentProfileId,
      meta: { tarifCategoryId },
    });

    revalidateFinancePages();
    return { ok: true, message: "Kategori tarif siswa diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. GENERATE TAGIHAN SISWA ====================

const generateBillsSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  feeCategoryId: z.coerce.number().int().positive("Pilih jenis tagihan."),
  targetType: z.enum(["CLASSROOM", "INDIVIDUAL"]),
  classroomId: z.string().optional(),
  studentProfileId: z.string().optional(),
  periodLabel: z.string().trim().min(2, "Periode tagihan wajib diisi (mis. 2026-11).").max(32),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal jatuh tempo tidak valid."),
});

export async function generateBillsAction(input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/tagihan/buat");
  if (!user) return { ok: false, message: error! };

  const parsed = generateBillsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Formulir tagihan tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
  }

  try {
    const [fee] = await db
      .select()
      .from(schema.feeCategories)
      .where(and(eq(schema.feeCategories.id, d.feeCategoryId), eq(schema.feeCategories.schoolId, d.schoolId)))
      .limit(1);
    if (!fee) return { ok: false, message: "Pos biaya tidak ditemukan pada sekolah ini." };

    const allSchoolStudents = await db
      .select()
      .from(schema.studentProfiles)
      .where(and(eq(schema.studentProfiles.schoolId, d.schoolId), eq(schema.studentProfiles.status, "AKTIF")));

    let targetStudents = allSchoolStudents;
    if (d.targetType === "INDIVIDUAL") {
      const spId = Number(d.studentProfileId);
      targetStudents = allSchoolStudents.filter((s) => s.id === spId);
    } else if (d.classroomId && d.classroomId !== "ALL") {
      const clsId = Number(d.classroomId);
      targetStudents = allSchoolStudents.filter((s) => s.classroomId === clsId);
    }

    if (targetStudents.length === 0) {
      return { ok: false, message: "Tidak ada siswa aktif yang memenuhi target tagihan." };
    }

    const matrixRows = await db
      .select()
      .from(schema.smartTarifMatrix)
      .where(
        and(
          eq(schema.smartTarifMatrix.schoolId, d.schoolId),
          eq(schema.smartTarifMatrix.feeCategoryId, fee.id),
        ),
      );
    const matrixMap = new Map(matrixRows.map((m) => [m.tarifCategoryId, m.amount]));

    const rowsToInsert: Array<typeof schema.studentBills.$inferInsert> = targetStudents.map((st) => {
      const baseAmount =
        st.tarifCategoryId && matrixMap.has(st.tarifCategoryId)
          ? matrixMap.get(st.tarifCategoryId)!
          : fee.defaultAmount;
      const finalAmount = Math.max(
        0,
        Math.round((baseAmount * (100 - (st.sppSubsidyPercent || 0))) / 100),
      );
      return {
        schoolId: d.schoolId,
        studentProfileId: st.id,
        feeCategoryId: fee.id,
        periodLabel: d.periodLabel,
        title: `${fee.name} (${d.periodLabel})`,
        amount: finalAmount,
        paidAmount: 0,
        dueDate: d.dueDate,
        status: finalAmount === 0 ? "LUNAS" : "BELUM_LUNAS",
      };
    });

    // Atomic batch insert with DB-level composite unique index anti-duplicate protection (DEF-020)
    const inserted = await db.transaction(async (tx) => {
      return tx
        .insert(schema.studentBills)
        .values(rowsToInsert)
        .onConflictDoNothing()
        .returning({ id: schema.studentBills.id });
    });

    const createdCount = inserted.length;
    const skippedDup = targetStudents.length - createdCount;

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "GENERATE_BILLS",
      entity: "student_bills",
      entityId: fee.id,
      meta: { schoolId: d.schoolId, period: d.periodLabel, createdCount, skippedDup },
    });

    revalidateFinancePages();
    return {
      ok: true,
      message: `${createdCount} tagihan berhasil dibuat${skippedDup > 0 ? ` (${skippedDup} siswa dilewati karena anti-duplikat)` : ""}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteBillAction(billId: number): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/tagihan/buat");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(billId).success) return { ok: false, message: "ID tagihan tidak valid." };

  try {
    const [bill] = await db
      .select()
      .from(schema.studentBills)
      .where(eq(schema.studentBills.id, billId))
      .limit(1);
    if (!bill) return { ok: false, message: "Tagihan tidak ditemukan." };
    if (!canWriteSchool(user, bill.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    const deleted = await db
      .delete(schema.studentBills)
      .where(and(eq(schema.studentBills.id, billId), eq(schema.studentBills.paidAmount, 0)))
      .returning({ id: schema.studentBills.id });

    if (deleted.length === 0) {
      return { ok: false, message: "Tagihan yang sudah memiliki pembayaran tidak bisa dihapus." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: bill.schoolId,
      action: "DELETE_BILL",
      entity: "student_bills",
      entityId: billId,
    });
    revalidateFinancePages();
    return { ok: true, message: "Tagihan dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. KASIR PEMBAYARAN (ATOMIC TRANSACTIONAL) ====================

const paymentSchema = z.object({
  billId: z.coerce.number().int().positive(),
  amountPaid: z.coerce.number().int().positive("Nominal bayar harus lebih dari 0.").max(10_000_000_000),
  method: z.enum(schema.PAYMENT_METHODS),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
  idempotencyKey: z.string().trim().min(4).max(64).optional(),
});

export type PaymentActionResult = FinanceResult & {
  receipt?: {
    receiptNo: string;
    studentName: string;
    billTitle: string;
    amountPaid: number;
    method: string;
    paidAt: string;
    cashierName: string;
  };
};

async function postPaymentJournalInTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    schoolId: number;
    amount: number;
    method: string;
    receiptNo: string;
    description: string;
    feeCoaCode: string | null;
    userId: number;
  },
) {
  const coas = await tx
    .select()
    .from(schema.chartOfAccounts)
    .where(
      and(
        eq(schema.chartOfAccounts.isActive, true),
        or(
          eq(schema.chartOfAccounts.schoolId, params.schoolId),
          isNull(schema.chartOfAccounts.schoolId),
        ),
      ),
    );
  const pickCoa = (code: string) =>
    coas.find((c) => c.schoolId === params.schoolId && c.code === code) ??
    coas.find((c) => c.schoolId === null && c.code === code);

  const debitCode =
    params.method === "TUNAI"
      ? "1-101"
      : params.method === "TABUNGAN"
        ? "2-101"
        : "1-102";
  const creditCode = params.feeCoaCode || "4-101";

  const debitAcc = pickCoa(debitCode) ?? coas.find((c) => c.accountType === "ASET");
  const creditAcc = pickCoa(creditCode) ?? coas.find((c) => c.accountType === "PENDAPATAN");
  if (!debitAcc || !creditAcc || debitAcc.id === creditAcc.id) return;

  const [j] = await tx
    .insert(schema.accountingJournals)
    .values({
      schoolId: params.schoolId,
      journalNo: generateUniqueRef("SPP"),
      entryDate: todayIsoDate(),
      description: params.description,
      reference: params.receiptNo,
      sourceType: "PAYMENT",
      totalAmount: params.amount,
      createdBy: params.userId,
    })
    .returning();

  await tx.insert(schema.accountingJournalLines).values([
    {
      journalId: j.id,
      accountId: debitAcc.id,
      debit: params.amount,
      credit: 0,
      memo: params.description,
    },
    {
      journalId: j.id,
      accountId: creditAcc.id,
      debit: 0,
      credit: params.amount,
      memo: params.description,
    },
  ]);
}

export async function processBillPaymentAction(input: unknown): Promise<PaymentActionResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/pembayaran");
  if (!user) return { ok: false, message: error! };

  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Nominal tidak valid." };
  }
  const d = parsed.data;

  try {
    const result = await db.transaction(async (tx) => {
      if (d.idempotencyKey) {
        const [existingTx] = await tx
          .select()
          .from(schema.paymentTransactions)
          .where(eq(schema.paymentTransactions.idempotencyKey, d.idempotencyKey))
          .limit(1);
        if (existingTx) {
          throw new TxAbortError(`Transaksi duplikat terdeteksi (${existingTx.receiptNo}).`);
        }
      }

      const [bill] = await tx
        .select()
        .from(schema.studentBills)
        .where(eq(schema.studentBills.id, d.billId))
        .limit(1);
      if (!bill) throw new TxAbortError("Tagihan tidak ditemukan.");
      if (!canWriteSchool(user, bill.schoolId)) {
        throw new TxAbortError("Sekolah berada di luar cakupan akses Anda.");
      }

      const [sp] = await tx
        .select({
          id: schema.studentProfiles.id,
          userId: schema.studentProfiles.userId,
          savingsBalance: schema.studentProfiles.savingsBalance,
          studentName: schema.users.name,
        })
        .from(schema.studentProfiles)
        .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
        .where(eq(schema.studentProfiles.id, bill.studentProfileId))
        .limit(1);
      if (!sp) throw new TxAbortError("Profil siswa tidak ditemukan.");

      // Atomic conditional bill update prevents concurrent overpayment / double-pay (DEF-008)
      const [updatedBill] = await tx
        .update(schema.studentBills)
        .set({
          paidAmount: sql`${schema.studentBills.paidAmount} + ${d.amountPaid}`,
          status: sql`CASE WHEN ${schema.studentBills.paidAmount} + ${d.amountPaid} >= ${schema.studentBills.amount} THEN 'LUNAS'::bill_status ELSE 'CICILAN'::bill_status END`,
        })
        .where(
          and(
            eq(schema.studentBills.id, bill.id),
            sql`${schema.studentBills.paidAmount} + ${d.amountPaid} <= ${schema.studentBills.amount}`,
          ),
        )
        .returning();

      if (!updatedBill) {
        const rem = Math.max(0, bill.amount - bill.paidAmount);
        throw new TxAbortError(
          rem <= 0
            ? "Tagihan ini sudah lunas."
            : `Nominal melebihi sisa tagihan (maks. Rp ${rem.toLocaleString("id-ID")}).`,
        );
      }

      if (d.method === "TABUNGAN") {
        // Atomic conditional savings debit prevents concurrent negative balance (DEF-008)
        const [updatedSp] = await tx
          .update(schema.studentProfiles)
          .set({
            savingsBalance: sql`${schema.studentProfiles.savingsBalance} - ${d.amountPaid}`,
          })
          .where(
            and(
              eq(schema.studentProfiles.id, sp.id),
              gte(schema.studentProfiles.savingsBalance, d.amountPaid),
            ),
          )
          .returning({ savingsBalance: schema.studentProfiles.savingsBalance });

        if (!updatedSp) {
          throw new TxAbortError(
            `Saldo tabungan siswa tidak mencukupi (tersedia Rp ${sp.savingsBalance.toLocaleString("id-ID")}).`,
          );
        }

        await tx.insert(schema.savingsTransactions).values({
          schoolId: bill.schoolId,
          studentProfileId: sp.id,
          type: "TARIK",
          amount: d.amountPaid,
          balanceAfter: updatedSp.savingsBalance,
          notes: `Potong tabungan untuk ${bill.title}`,
          operatorId: user.id,
        });
      }

      const receiptNo = generateUniqueRef("KW");
      const now = new Date();

      await tx.insert(schema.paymentTransactions).values({
        schoolId: bill.schoolId,
        billId: bill.id,
        studentProfileId: sp.id,
        receiptNo,
        idempotencyKey: d.idempotencyKey ?? null,
        amountPaid: d.amountPaid,
        method: d.method,
        cashierId: user.id,
        notes: d.notes || null,
        paidAt: now,
      });

      const [feeCat] = await tx
        .select({ coaCode: schema.feeCategories.coaCode })
        .from(schema.feeCategories)
        .where(eq(schema.feeCategories.id, bill.feeCategoryId))
        .limit(1);

      await postPaymentJournalInTx(tx, {
        schoolId: bill.schoolId,
        amount: d.amountPaid,
        method: d.method,
        receiptNo,
        description: `Pembayaran ${bill.title} - ${sp.studentName}`,
        feeCoaCode: feeCat?.coaCode ?? null,
        userId: user.id,
      });

      return {
        schoolId: bill.schoolId,
        billId: bill.id,
        billTitle: bill.title,
        studentName: sp.studentName,
        newStatus: updatedBill.status,
        receiptNo,
        now,
      };
    });

    await recordAudit({
      userId: user.id,
      schoolId: result.schoolId,
      action: "PAYMENT_RECEIVED",
      entity: "payment_transactions",
      entityId: result.billId,
      meta: { receiptNo: result.receiptNo, amountPaid: d.amountPaid, method: d.method },
    });

    revalidateFinancePages();
    return {
      ok: true,
      message: `Pembayaran ${result.receiptNo} berhasil (${result.newStatus}).`,
      receipt: {
        receiptNo: result.receiptNo,
        studentName: result.studentName,
        billTitle: result.billTitle,
        amountPaid: d.amountPaid,
        method: d.method,
        paidAt: result.now.toLocaleString("id-ID"),
        cashierName: user.name,
      },
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 5. VERIFIKASI PEMBAYARAN ONLINE ====================

const uploadProofSchema = z.object({
  billId: z.coerce.number().int().positive(),
  transferAmount: z.coerce.number().int().positive("Nominal transfer harus lebih dari 0.").max(10_000_000_000),
  bankName: z.string().trim().min(2).max(64),
  senderName: z.string().trim().min(2).max(120),
  proofRef: z.string().trim().min(3).max(120),
});

export async function submitOnlineVerificationAction(input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/verifikasi-online");
  if (!user) return { ok: false, message: error! };

  const parsed = uploadProofSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data bukti transfer tidak valid." };
  }
  const d = parsed.data;

  try {
    const [bill] = await db
      .select()
      .from(schema.studentBills)
      .where(eq(schema.studentBills.id, d.billId))
      .limit(1);
    if (!bill) return { ok: false, message: "Tagihan tidak ditemukan." };
    if (!canWriteSchool(user, bill.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }
    const remaining = bill.amount - bill.paidAmount;
    if (remaining <= 0 || bill.status === "LUNAS") {
      return { ok: false, message: "Tagihan ini sudah lunas." };
    }

    const [created] = await db
      .insert(schema.onlinePaymentVerifications)
      .values({
        schoolId: bill.schoolId,
        billId: bill.id,
        studentProfileId: bill.studentProfileId,
        transferAmount: d.transferAmount,
        bankName: d.bankName,
        senderName: d.senderName,
        proofRef: d.proofRef,
        status: "PENDING",
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: bill.schoolId,
      action: "SUBMIT_ONLINE_VERIFICATION",
      entity: "online_payment_verifications",
      entityId: created.id,
    });

    revalidateFinancePages();
    return { ok: true, message: "Bukti transfer masuk ke antrean verifikasi." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function approveVerificationAction(id: number): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/verifikasi-online");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID verifikasi tidak valid." };

  try {
    const res = await db.transaction(async (tx) => {
      const [v] = await tx
        .select()
        .from(schema.onlinePaymentVerifications)
        .where(eq(schema.onlinePaymentVerifications.id, id))
        .limit(1);
      if (!v) throw new TxAbortError("Antrean verifikasi tidak ditemukan.");
      if (!canWriteSchool(user, v.schoolId)) {
        throw new TxAbortError("Sekolah berada di luar cakupan akses Anda.");
      }

      // Atomically claim PENDING row so double-approve or approve-vs-reject cannot race (DEF-008)
      const [claimed] = await tx
        .update(schema.onlinePaymentVerifications)
        .set({ status: "APPROVED", reviewedBy: user.id, reviewedAt: new Date() })
        .where(
          and(
            eq(schema.onlinePaymentVerifications.id, id),
            eq(schema.onlinePaymentVerifications.status, "PENDING"),
          ),
        )
        .returning();
      if (!claimed) throw new TxAbortError("Transaksi sudah diproses sebelumnya.");

      const [bill] = await tx
        .select()
        .from(schema.studentBills)
        .where(eq(schema.studentBills.id, claimed.billId))
        .limit(1);
      if (!bill) throw new TxAbortError("Tagihan terkait tidak ditemukan.");

      const remaining = bill.amount - bill.paidAmount;
      if (remaining <= 0 || bill.status === "LUNAS") {
        throw new TxAbortError(
          "Tagihan terkait sudah lunas; persetujuan dibatalkan untuk mencegah kelebihan bayar.",
        );
      }

      const applied = Math.min(claimed.transferAmount, remaining);
      const [updatedBill] = await tx
        .update(schema.studentBills)
        .set({
          paidAmount: sql`${schema.studentBills.paidAmount} + ${applied}`,
          status: sql`CASE WHEN ${schema.studentBills.paidAmount} + ${applied} >= ${schema.studentBills.amount} THEN 'LUNAS'::bill_status ELSE 'CICILAN'::bill_status END`,
        })
        .where(
          and(
            eq(schema.studentBills.id, bill.id),
            sql`${schema.studentBills.paidAmount} + ${applied} <= ${schema.studentBills.amount}`,
          ),
        )
        .returning();
      if (!updatedBill) {
        throw new TxAbortError("Sisa tagihan berubah secara bersamaan; ulangi verifikasi.");
      }

      const receiptNo = generateUniqueRef("TRF");
      await tx.insert(schema.paymentTransactions).values({
        schoolId: claimed.schoolId,
        billId: bill.id,
        studentProfileId: claimed.studentProfileId,
        receiptNo,
        amountPaid: applied,
        method: "TRANSFER",
        cashierId: user.id,
        notes: `Verifikasi ${claimed.bankName} a.n ${claimed.senderName} (${claimed.proofRef})`,
      });

      const [feeCat] = await tx
        .select({ coaCode: schema.feeCategories.coaCode })
        .from(schema.feeCategories)
        .where(eq(schema.feeCategories.id, bill.feeCategoryId))
        .limit(1);

      await postPaymentJournalInTx(tx, {
        schoolId: claimed.schoolId,
        amount: applied,
        method: "TRANSFER",
        receiptNo,
        description: `Verifikasi Transfer ${bill.title} (${claimed.senderName})`,
        feeCoaCode: feeCat?.coaCode ?? null,
        userId: user.id,
      });

      return { schoolId: claimed.schoolId, receiptNo, applied };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "APPROVE_ONLINE_PAYMENT",
      entity: "online_payment_verifications",
      entityId: id,
      meta: { receiptNo: res.receiptNo, amount: res.applied },
    });

    revalidateFinancePages();
    return { ok: true, message: `Bukti transfer disetujui & tercatat (${res.receiptNo}).` };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function rejectVerificationAction(id: number, note: string): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/keuangan/verifikasi-online");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID verifikasi tidak valid." };

  const clean = typeof note === "string" ? note.trim() : "";
  if (clean.length < 4 || clean.length > 400) {
    return { ok: false, message: "Tulis alasan penolakan antara 4 hingga 400 karakter." };
  }

  try {
    const [v] = await db
      .select()
      .from(schema.onlinePaymentVerifications)
      .where(eq(schema.onlinePaymentVerifications.id, id))
      .limit(1);
    if (!v) return { ok: false, message: "Antrean verifikasi tidak ditemukan." };
    if (!canWriteSchool(user, v.schoolId)) {
      return { ok: false, message: "Sekolah berada di luar cakupan akses Anda." };
    }

    // Atomic PENDING guard so reject never overwrites an APPROVED verification (DEF-008)
    const [updated] = await db
      .update(schema.onlinePaymentVerifications)
      .set({
        status: "REJECTED",
        rejectionNote: clean,
        reviewedBy: user.id,
        reviewedAt: new Date(),
      })
      .where(
        and(
          eq(schema.onlinePaymentVerifications.id, id),
          eq(schema.onlinePaymentVerifications.status, "PENDING"),
        ),
      )
      .returning({ id: schema.onlinePaymentVerifications.id });

    if (!updated) {
      return { ok: false, message: "Transaksi sudah diproses sebelumnya." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: v.schoolId,
      action: "REJECT_ONLINE_PAYMENT",
      entity: "online_payment_verifications",
      entityId: id,
      meta: { reason: clean },
    });

    revalidateFinancePages();
    return { ok: true, message: "Bukti transfer ditolak & catatan dikirim." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 6. TABUNGAN SANTRI / SISWA (ATOMIC) ====================

const savingsSchema = z.object({
  studentProfileId: z.coerce.number().int().positive(),
  type: z.enum(schema.SAVINGS_TX_TYPES),
  amount: z.coerce.number().int().positive("Nominal transaksi harus lebih dari 0.").max(10_000_000_000),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export async function processSavingsAction(input: unknown): Promise<FinanceResult> {
  const { user, error } = await guardFinanceRoute("/pesantren/tabungan");
  if (!user) return { ok: false, message: error! };

  const parsed = savingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data transaksi tabungan tidak valid." };
  }
  const d = parsed.data;

  try {
    const res = await db.transaction(async (tx) => {
      const [sp] = await tx
        .select()
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.id, d.studentProfileId))
        .limit(1);
      if (!sp) throw new TxAbortError("Nasabah siswa tidak ditemukan.");
      if (!canWriteSchool(user, sp.schoolId)) {
        throw new TxAbortError("Sekolah berada di luar cakupan akses Anda.");
      }

      const [updatedSp] =
        d.type === "SETOR"
          ? await tx
              .update(schema.studentProfiles)
              .set({
                savingsBalance: sql`${schema.studentProfiles.savingsBalance} + ${d.amount}`,
              })
              .where(eq(schema.studentProfiles.id, sp.id))
              .returning({ savingsBalance: schema.studentProfiles.savingsBalance })
          : await tx
              .update(schema.studentProfiles)
              .set({
                savingsBalance: sql`${schema.studentProfiles.savingsBalance} - ${d.amount}`,
              })
              .where(
                and(
                  eq(schema.studentProfiles.id, sp.id),
                  gte(schema.studentProfiles.savingsBalance, d.amount),
                ),
              )
              .returning({ savingsBalance: schema.studentProfiles.savingsBalance });

      if (!updatedSp) {
        throw new TxAbortError(
          `Saldo tidak mencukupi untuk penarikan (Saldo saat ini: Rp ${sp.savingsBalance.toLocaleString("id-ID")}).`,
        );
      }

      await tx.insert(schema.savingsTransactions).values({
        schoolId: sp.schoolId,
        studentProfileId: sp.id,
        type: d.type,
        amount: d.amount,
        balanceAfter: updatedSp.savingsBalance,
        notes: d.notes || null,
        operatorId: user.id,
      });

      return { schoolId: sp.schoolId, spId: sp.id, nextBalance: updatedSp.savingsBalance };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: `SAVINGS_${d.type}`,
      entity: "savings_transactions",
      entityId: res.spId,
      meta: { amount: d.amount, balanceAfter: res.nextBalance },
    });

    revalidateFinancePages();
    return {
      ok: true,
      message: `${d.type === "SETOR" ? "Setoran" : "Penarikan"} berhasil. Saldo baru: Rp ${res.nextBalance.toLocaleString("id-ID")}.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}
