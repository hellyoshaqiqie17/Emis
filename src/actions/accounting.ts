"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateUniqueRef, positiveIntId, safePgError } from "@/lib/security";
import { requireUser, type CurrentUser } from "@/lib/session";

export type AccountingResult = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardAccountingRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul akuntansi." };
  }
  return { user, error: null };
}

function checkAccountingScope(user: CurrentUser, schoolId: number | null): string | null {
  if (schoolId !== null) {
    if (!canWriteSchool(user, schoolId)) {
      return "Lembaga di luar cakupan akses Anda.";
    }
    return null;
  }
  if (!isGlobalRole(user.role)) {
    return "Hanya admin/bendahara tingkat Yayasan yang dapat mengakses data global Yayasan.";
  }
  return null;
}

function revalidateAccountingPaths() {
  const routes = [
    "/keuangan/akuntansi/coa",
    "/keuangan/akuntansi/kas",
    "/keuangan/akuntansi/journals",
    "/keuangan/akuntansi/ledger",
    "/keuangan/akuntansi/laporan/laba-rugi",
    "/keuangan/akuntansi/laporan/neraca",
    "/keuangan/akuntansi/laporan/arus-kas",
    "/keuangan/akuntansi/laporan/realisasi-perbulan",
    "/keuangan/dashboard",
  ];
  for (const r of routes) {
    revalidatePath(r);
  }
}

async function assertAccountsUsableForScope(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  accountIds: number[],
  targetSchoolId: number | null,
  user: CurrentUser,
): Promise<void> {
  const uniqueIds = [...new Set(accountIds)];
  const found = await tx
    .select()
    .from(schema.chartOfAccounts)
    .where(inArray(schema.chartOfAccounts.id, uniqueIds));

  if (found.length !== uniqueIds.length) {
    throw new TxAbortError("Salah satu akun CoA tidak ditemukan.");
  }

  for (const acc of found) {
    if (!acc.isActive) {
      throw new TxAbortError(`Akun ${acc.code} (${acc.name}) sedang nonaktif dan tidak dapat dipakai jurnal.`);
    }
    // Unit journals may use global CoA (schoolId=null) or their own unit CoA; never another school's CoA (DEF-005)
    if (acc.schoolId !== null) {
      if (targetSchoolId !== null && acc.schoolId !== targetSchoolId) {
        throw new TxAbortError(`Akun ${acc.code} milik unit sekolah lain.`);
      }
      if (targetSchoolId === null && !isGlobalRole(user.role)) {
        throw new TxAbortError(`Akun ${acc.code} berada di luar cakupan akses Anda.`);
      }
    }
  }
}

// ==================== 1. CHART OF ACCOUNTS (CoA) ====================

const coaSchema = z.object({
  code: z.string().trim().min(3, "Kode akun minimal 3 karakter.").max(32),
  name: z.string().trim().min(3, "Nama akun minimal 3 karakter.").max(120),
  accountType: z.enum(schema.COA_ACCOUNT_TYPES),
  normalBalance: z.enum(["DEBIT", "KREDIT"]),
  reportGroup: z.enum(["NERACA", "LABA_RUGI"]),
  openingBalance: z.coerce.number().int().min(0).max(100_000_000_000).default(0),
});

export async function createCoaAccountAction(
  input: unknown,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/coa");
  if (!user) return { ok: false, message: error! };

  const parsed = coaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data akun CoA tidak valid.",
    };
  }

  const targetSchoolId = isGlobalRole(user.role) ? null : user.schoolId;
  if (!isGlobalRole(user.role) && !targetSchoolId) {
    return { ok: false, message: "Akun Anda belum terikat ke unit sekolah." };
  }

  try {
    // Check uniqueness within the same tenant scope (supports multi-tenant CoA codes) (DEF-021)
    const [dup] = await db
      .select({ id: schema.chartOfAccounts.id })
      .from(schema.chartOfAccounts)
      .where(
        and(
          eq(schema.chartOfAccounts.code, parsed.data.code),
          targetSchoolId !== null
            ? eq(schema.chartOfAccounts.schoolId, targetSchoolId)
            : isNull(schema.chartOfAccounts.schoolId),
        ),
      )
      .limit(1);
    if (dup) {
      return { ok: false, message: `Kode akun ${parsed.data.code} sudah terdaftar pada cakupan ini.` };
    }

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [created] = await db
      .insert(schema.chartOfAccounts)
      .values({
        foundationId: foundation.id,
        schoolId: targetSchoolId,
        code: parsed.data.code,
        name: parsed.data.name,
        accountType: parsed.data.accountType,
        normalBalance: parsed.data.normalBalance,
        reportGroup: parsed.data.reportGroup,
        openingBalance: parsed.data.openingBalance,
        level: 2,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: targetSchoolId,
      action: "CREATE_COA_ACCOUNT",
      entity: "chart_of_accounts",
      entityId: created.id,
      meta: { code: created.code, name: created.name },
    });

    revalidateAccountingPaths();
    return { ok: true, message: `Akun ${created.code} (${created.name}) ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCoaAccountAction(
  id: number,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/coa");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID akun tidak valid." };

  try {
    const [acc] = await db
      .select()
      .from(schema.chartOfAccounts)
      .where(eq(schema.chartOfAccounts.id, id))
      .limit(1);
    if (!acc) return { ok: false, message: "Akun tidak ditemukan." };

    // Enforce tenant ownership on CoA toggle (DEF-005)
    const scopeErr = checkAccountingScope(user, acc.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    const nextActive = !acc.isActive;
    // Block deactivating an account with opening balance or journal history (DEF-021)
    if (!nextActive) {
      if (acc.openingBalance !== 0) {
        return {
          ok: false,
          message: `Akun ${acc.code} memiliki saldo awal dan tidak dapat dinonaktifkan.`,
        };
      }
      const [usedLine] = await db
        .select({ id: schema.accountingJournalLines.id })
        .from(schema.accountingJournalLines)
        .where(eq(schema.accountingJournalLines.accountId, id))
        .limit(1);
      if (usedLine) {
        return {
          ok: false,
          message: `Akun ${acc.code} sudah memiliki riwayat jurnal transaksi dan tidak dapat dinonaktifkan.`,
        };
      }
    }

    await db
      .update(schema.chartOfAccounts)
      .set({ isActive: nextActive })
      .where(eq(schema.chartOfAccounts.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: acc.schoolId,
      action: "TOGGLE_COA_ACCOUNT",
      entity: "chart_of_accounts",
      entityId: id,
      meta: { code: acc.code, isActive: nextActive },
    });

    revalidateAccountingPaths();
    return {
      ok: true,
      message: nextActive ? "Akun diaktifkan." : "Akun dinonaktifkan.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCoaAccountAction(
  id: number,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/coa");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID akun tidak valid." };

  try {
    const [acc] = await db
      .select()
      .from(schema.chartOfAccounts)
      .where(eq(schema.chartOfAccounts.id, id))
      .limit(1);
    if (!acc) return { ok: false, message: "Akun tidak ditemukan." };

    // Enforce tenant ownership on CoA delete (DEF-005)
    const scopeErr = checkAccountingScope(user, acc.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    if (acc.openingBalance !== 0) {
      return {
        ok: false,
        message: "Akun dengan saldo awal tidak nol tidak dapat dihapus.",
      };
    }

    const [usedLine] = await db
      .select({ id: schema.accountingJournalLines.id })
      .from(schema.accountingJournalLines)
      .where(eq(schema.accountingJournalLines.accountId, id))
      .limit(1);
    if (usedLine) {
      return {
        ok: false,
        message: "Akun memiliki riwayat jurnal transaksi dan tidak dapat dihapus.",
      };
    }

    await db.delete(schema.chartOfAccounts).where(eq(schema.chartOfAccounts.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: acc.schoolId,
      action: "DELETE_COA_ACCOUNT",
      entity: "chart_of_accounts",
      entityId: id,
      meta: { code: acc.code },
    });

    revalidateAccountingPaths();
    return { ok: true, message: "Akun CoA dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. BUKU KAS (IN / OUT -> JURNAL OTOMATIS) ====================

const cashTxSchema = z.object({
  schoolId: z.coerce.number().int().positive().nullable().optional(),
  mode: z.enum(["IN", "OUT"]),
  entryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  cashAccountId: z.coerce.number().int().positive(),
  counterAccountId: z.coerce.number().int().positive(),
  amount: z.coerce.number().int().positive("Nominal harus lebih dari Rp 0.").max(100_000_000_000),
  description: z.string().trim().min(3, "Keterangan transaksi minimal 3 karakter.").max(200),
  reference: z.string().trim().max(64).optional(),
});

export async function createCashTransactionAction(
  input: unknown,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/kas");
  if (!user) return { ok: false, message: error! };

  const parsed = cashTxSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data transaksi kas tidak valid.",
    };
  }
  const d = parsed.data;
  const targetSchoolId = isGlobalRole(user.role) ? (d.schoolId ?? null) : user.schoolId;
  const scopeErr = checkAccountingScope(user, targetSchoolId);
  if (scopeErr) return { ok: false, message: scopeErr };

  if (d.cashAccountId === d.counterAccountId) {
    return {
      ok: false,
      message: "Akun Kas/Bank dan akun lawan tidak boleh sama.",
    };
  }

  try {
    const created = await db.transaction(async (tx) => {
      // Verify both accounts exist, are active, and belong to accessible tenant scope (DEF-005)
      await assertAccountsUsableForScope(
        tx,
        [d.cashAccountId, d.counterAccountId],
        targetSchoolId,
        user,
      );

      const journalNo = generateUniqueRef(d.mode === "IN" ? "KM" : "KK");
      const debitAccountId = d.mode === "IN" ? d.cashAccountId : d.counterAccountId;
      const creditAccountId = d.mode === "IN" ? d.counterAccountId : d.cashAccountId;

      const [j] = await tx
        .insert(schema.accountingJournals)
        .values({
          schoolId: targetSchoolId,
          journalNo,
          entryDate: d.entryDate,
          description: d.description,
          reference: d.reference || null,
          sourceType: d.mode === "IN" ? "CASH_IN" : "CASH_OUT",
          totalAmount: d.amount,
          createdBy: user.id,
        })
        .returning();

      await tx.insert(schema.accountingJournalLines).values([
        {
          journalId: j.id,
          accountId: debitAccountId,
          debit: d.amount,
          credit: 0,
          memo: d.description,
        },
        {
          journalId: j.id,
          accountId: creditAccountId,
          debit: 0,
          credit: d.amount,
          memo: d.description,
        },
      ]);

      return j;
    });

    await recordAudit({
      userId: user.id,
      schoolId: targetSchoolId,
      action: "CREATE_CASH_TRANSACTION",
      entity: "accounting_journals",
      entityId: created.id,
      meta: { journalNo: created.journalNo, mode: d.mode, amount: d.amount },
    });

    revalidateAccountingPaths();
    return {
      ok: true,
      message: `Transaksi kas (${created.journalNo}) berhasil dicatat ke Jurnal Umum.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. JURNAL UMUM MANUAL (DOUBLE-ENTRY) ====================

const journalLineInputSchema = z.object({
  accountId: z.coerce.number().int().positive(),
  debit: z.coerce.number().int().min(0).max(100_000_000_000).default(0),
  credit: z.coerce.number().int().min(0).max(100_000_000_000).default(0),
  memo: z.string().trim().max(120).optional(),
});

const manualJournalSchema = z.object({
  schoolId: z.coerce.number().int().positive().nullable().optional(),
  entryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  description: z.string().trim().min(3, "Deskripsi jurnal minimal 3 karakter.").max(200),
  reference: z.string().trim().max(64).optional(),
  lines: z.array(journalLineInputSchema).min(2, "Jurnal minimal memiliki 2 baris akun.").max(50),
});

export async function createManualJournalAction(
  input: unknown,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/journals");
  if (!user) return { ok: false, message: error! };

  const parsed = manualJournalSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data jurnal tidak valid.",
    };
  }
  const d = parsed.data;
  const targetSchoolId = isGlobalRole(user.role) ? (d.schoolId ?? null) : user.schoolId;
  const scopeErr = checkAccountingScope(user, targetSchoolId);
  if (scopeErr) return { ok: false, message: scopeErr };

  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of d.lines) {
    if (line.debit > 0 && line.credit > 0) {
      return { ok: false, message: "Satu baris hanya boleh mengisi Debit atau Kredit." };
    }
    if (line.debit === 0 && line.credit === 0) {
      return { ok: false, message: "Setiap baris harus memiliki nominal Debit atau Kredit." };
    }
    totalDebit += line.debit;
    totalCredit += line.credit;
  }
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    return {
      ok: false,
      message: `Jurnal tidak seimbang (Debit ${totalDebit} vs Kredit ${totalCredit}).`,
    };
  }

  try {
    const created = await db.transaction(async (tx) => {
      await assertAccountsUsableForScope(
        tx,
        d.lines.map((l) => l.accountId),
        targetSchoolId,
        user,
      );

      const journalNo = generateUniqueRef("JRN");
      const [j] = await tx
        .insert(schema.accountingJournals)
        .values({
          schoolId: targetSchoolId,
          journalNo,
          entryDate: d.entryDate,
          description: d.description,
          reference: d.reference || null,
          sourceType: "MANUAL",
          totalAmount: totalDebit,
          createdBy: user.id,
        })
        .returning();

      await tx.insert(schema.accountingJournalLines).values(
        d.lines.map((l) => ({
          journalId: j.id,
          accountId: l.accountId,
          debit: l.debit,
          credit: l.credit,
          memo: l.memo || d.description,
        })),
      );
      return j;
    });

    await recordAudit({
      userId: user.id,
      schoolId: targetSchoolId,
      action: "CREATE_MANUAL_JOURNAL",
      entity: "accounting_journals",
      entityId: created.id,
      meta: { journalNo: created.journalNo, totalAmount: totalDebit },
    });

    revalidateAccountingPaths();
    return { ok: true, message: `Jurnal ${created.journalNo} berhasil diposting.` };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

/**
 * Reverses a manual/cash journal with a balanced counter-journal instead of hard deleting,
 * preserving full accounting audit trail and preventing deletion of system-posted journals (DEF-021).
 */
export async function deleteJournalAction(
  id: number,
): Promise<AccountingResult> {
  const { user, error } = await guardAccountingRoute("/keuangan/akuntansi/journals");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID jurnal tidak valid." };

  try {
    const res = await db.transaction(async (tx) => {
      const [j] = await tx
        .select()
        .from(schema.accountingJournals)
        .where(eq(schema.accountingJournals.id, id))
        .limit(1);
      if (!j) throw new TxAbortError("Jurnal tidak ditemukan.");

      const scopeErr = checkAccountingScope(user, j.schoolId);
      if (scopeErr) throw new TxAbortError(scopeErr);

      if (
        j.sourceType === "PAYROLL" ||
        j.sourceType === "CANTEEN" ||
        j.sourceType === "PAYMENT" ||
        j.sourceType === "REVERSAL"
      ) {
        throw new TxAbortError(
          `Jurnal sistem (${j.sourceType}) tidak dapat dihapus atau dibalik dari menu ini.`,
        );
      }

      if (j.isReversed) {
        throw new TxAbortError(`Jurnal ${j.journalNo} sudah pernah dibalik (reversed).`);
      }

      // Atomically mark original journal as reversed
      const [marked] = await tx
        .update(schema.accountingJournals)
        .set({ isReversed: true })
        .where(
          and(
            eq(schema.accountingJournals.id, id),
            eq(schema.accountingJournals.isReversed, false),
          ),
        )
        .returning();
      if (!marked) throw new TxAbortError("Jurnal sudah dibalik oleh petugas lain.");

      const origLines = await tx
        .select()
        .from(schema.accountingJournalLines)
        .where(eq(schema.accountingJournalLines.journalId, id));

      const revNo = generateUniqueRef("REV");
      const [revJournal] = await tx
        .insert(schema.accountingJournals)
        .values({
          schoolId: j.schoolId,
          journalNo: revNo,
          entryDate: j.entryDate,
          description: `Jurnal Pembalik atas ${j.journalNo}: ${j.description}`,
          reference: j.journalNo,
          sourceType: "REVERSAL",
          totalAmount: j.totalAmount,
          isReversed: true,
          reversedJournalId: j.id,
          createdBy: user.id,
        })
        .returning();

      if (origLines.length > 0) {
        await tx.insert(schema.accountingJournalLines).values(
          origLines.map((l) => ({
            journalId: revJournal.id,
            accountId: l.accountId,
            debit: l.credit,
            credit: l.debit,
            memo: `Pembalik ${j.journalNo}`,
          })),
        );
      }

      return { schoolId: j.schoolId, origNo: j.journalNo, revNo, revId: revJournal.id };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "REVERSE_JOURNAL",
      entity: "accounting_journals",
      entityId: id,
      meta: { originalJournalNo: res.origNo, reversalJournalNo: res.revNo, reversalId: res.revId },
    });

    revalidateAccountingPaths();
    return {
      ok: true,
      message: `Jurnal ${res.origNo} dibalik dengan jurnal pembalik ${res.revNo} (jejak audit terjaga).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function getTotalJournalLinesCount(): Promise<number> {
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(schema.accountingJournalLines);
  return total;
}
