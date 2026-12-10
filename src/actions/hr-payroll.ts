"use server";

import { and, eq, isNull, like, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type PayrollResult = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

function revalidatePayrollPaths() {
  revalidatePath("/hr/payroll");
  revalidatePath("/hr/salary-settings");
  revalidatePath("/keuangan/akuntansi/journals");
  revalidatePath("/keuangan/akuntansi/ledger");
  revalidatePath("/keuangan/akuntansi/laporan/laba-rugi");
  revalidatePath("/keuangan/akuntansi/laporan/neraca");
}

const salarySettingSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  roleKey: z.string().trim().min(2).max(40),
  roleLabel: z.string().trim().min(2).max(100),
  baseSalary: z.coerce.number().int().min(0).max(100_000_000),
  positionAllowance: z.coerce.number().int().min(0).max(50_000_000),
  honorPerJtm: z.coerce.number().int().min(0).max(5_000_000),
  absencePenaltyPerDay: z.coerce.number().int().min(0).max(5_000_000),
});

export async function saveSalarySettingAction(
  input: unknown,
): Promise<PayrollResult> {
  const user = await requireUser();
  if (!canAccess(user, "/hr/salary-settings")) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola komponen gaji." };
  }
  const parsed = salarySettingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Komponen gaji tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    await db
      .insert(schema.hrSalarySettings)
      .values({
        schoolId: parsed.data.schoolId,
        roleKey: parsed.data.roleKey,
        roleLabel: parsed.data.roleLabel,
        baseSalary: parsed.data.baseSalary,
        positionAllowance: parsed.data.positionAllowance,
        honorPerJtm: parsed.data.honorPerJtm,
        absencePenaltyPerDay: parsed.data.absencePenaltyPerDay,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.hrSalarySettings.schoolId, schema.hrSalarySettings.roleKey],
        set: {
          roleLabel: parsed.data.roleLabel,
          baseSalary: parsed.data.baseSalary,
          positionAllowance: parsed.data.positionAllowance,
          honorPerJtm: parsed.data.honorPerJtm,
          absencePenaltyPerDay: parsed.data.absencePenaltyPerDay,
          updatedAt: new Date(),
        },
      });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_SALARY_SETTING",
      entity: "hr_salary_settings",
      entityId: `${parsed.data.schoolId}:${parsed.data.roleKey}`,
      meta: parsed.data,
    });
    revalidatePayrollPaths();
    return {
      ok: true,
      message: `Komponen gaji untuk jabatan "${parsed.data.roleLabel}" disimpan.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const generateSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2020).max(2100),
});

export async function generateMonthlyPayrollAction(
  input: unknown,
): Promise<PayrollResult> {
  const user = await requireUser();
  if (!canAccess(user, "/hr/payroll")) {
    return { ok: false, message: "Anda tidak memiliki izin memproses penggajian." };
  }
  const parsed = generateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Parameter periode penggajian tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  const monthPrefix = `${parsed.data.periodYear}-${String(parsed.data.periodMonth).padStart(2, "0")}-%`;

  try {
    const counts = await db.transaction(async (tx) => {
      const [activeAy] = await tx
        .select({ id: schema.academicYears.id })
        .from(schema.academicYears)
        .where(
          and(
            eq(schema.academicYears.schoolId, parsed.data.schoolId),
            eq(schema.academicYears.isActive, true),
          ),
        )
        .limit(1);

      const [staffRows, settings, assignments, monthAttendances, existingPayrolls] =
        await Promise.all([
          tx
            .select({
              staffProfileId: schema.staffProfiles.id,
              userId: schema.staffProfiles.userId,
              role: schema.users.role,
              name: schema.users.name,
            })
            .from(schema.staffProfiles)
            .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
            .where(
              and(
                eq(schema.staffProfiles.schoolId, parsed.data.schoolId),
                eq(schema.users.isActive, true),
              ),
            ),
          tx
            .select()
            .from(schema.hrSalarySettings)
            .where(eq(schema.hrSalarySettings.schoolId, parsed.data.schoolId)),
          // Filter JTM by active academic year so prior years don't inflate honor (DEF-025)
          activeAy
            ? tx
                .select()
                .from(schema.teachingAssignments)
                .where(
                  and(
                    eq(schema.teachingAssignments.schoolId, parsed.data.schoolId),
                    eq(schema.teachingAssignments.academicYearId, activeAy.id),
                  ),
                )
            : Promise.resolve([]),
          tx
            .select({
              userId: schema.attendances.userId,
              status: schema.attendances.status,
            })
            .from(schema.attendances)
            .where(
              and(
                eq(schema.attendances.schoolId, parsed.data.schoolId),
                like(schema.attendances.date, monthPrefix),
              ),
            ),
          tx
            .select()
            .from(schema.hrPayrolls)
            .where(
              and(
                eq(schema.hrPayrolls.schoolId, parsed.data.schoolId),
                eq(schema.hrPayrolls.periodMonth, parsed.data.periodMonth),
                eq(schema.hrPayrolls.periodYear, parsed.data.periodYear),
              ),
            ),
        ]);

      if (staffRows.length === 0) {
        throw new TxAbortError("Belum ada data profil PTK aktif pada unit sekolah ini.");
      }

      const existingMap = new Map(existingPayrolls.map((p) => [p.staffProfileId, p]));
      let createdCount = 0;
      let updatedCount = 0;
      let skippedPaid = 0;

      for (const st of staffRows) {
        const existing = existingMap.get(st.staffProfileId);
        if (existing && existing.status === "DIBAYAR") {
          skippedPaid += 1;
          continue;
        }

        const cfg =
          settings.find((c) => c.roleKey === st.role) ??
          settings.find((c) => c.roleKey === "GURU") ??
          settings[0];

        const jtmCount = assignments
          .filter((t) => t.teacherId === st.userId)
          .reduce((acc, r) => acc + r.weeklyHours, 0);

        const staffAtt = monthAttendances.filter((a) => a.userId === st.userId);
        const presentDays = staffAtt.filter(
          (a) => a.status === "HADIR" || a.status === "TERLAMBAT",
        ).length;
        const absentDays = staffAtt.filter((a) => a.status === "ALPA").length;

        const baseSalary = cfg?.baseSalary ?? 2800000;
        const allowance = cfg?.positionAllowance ?? 450000;
        const honorPerJtm = cfg?.honorPerJtm ?? 35000;
        const penaltyPerDay = cfg?.absencePenaltyPerDay ?? 50000;

        const jtmHonor = jtmCount * honorPerJtm;
        const deductions = absentDays * penaltyPerDay;
        const takeHomePay = Math.max(0, baseSalary + allowance + jtmHonor - deductions);

        // Atomic upsert backed by unique(schoolId, staffProfileId, periodYear, periodMonth) (DEF-020)
        const [upserted] = await tx
          .insert(schema.hrPayrolls)
          .values({
            schoolId: parsed.data.schoolId,
            staffProfileId: st.staffProfileId,
            periodMonth: parsed.data.periodMonth,
            periodYear: parsed.data.periodYear,
            jtmCount,
            presentDays,
            absentDays,
            baseSalary,
            allowance,
            jtmHonor,
            deductions,
            takeHomePay,
            status: "DRAFT",
            paidAt: null,
          })
          .onConflictDoUpdate({
            target: [
              schema.hrPayrolls.schoolId,
              schema.hrPayrolls.staffProfileId,
              schema.hrPayrolls.periodYear,
              schema.hrPayrolls.periodMonth,
            ],
            set: {
              jtmCount,
              presentDays,
              absentDays,
              baseSalary,
              allowance,
              jtmHonor,
              deductions,
              takeHomePay,
            },
            setWhere: eq(schema.hrPayrolls.status, "DRAFT"),
          })
          .returning({ id: schema.hrPayrolls.id });

        if (!upserted) {
          skippedPaid += 1;
        } else if (existing) {
          updatedCount += 1;
        } else {
          createdCount += 1;
        }
      }

      return { createdCount, updatedCount, skippedPaid };
    });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "GENERATE_MONTHLY_PAYROLL",
      entity: "hr_payrolls",
      entityId: `${parsed.data.schoolId}:${parsed.data.periodYear}-${parsed.data.periodMonth}`,
      meta: counts,
    });
    revalidatePayrollPaths();
    return {
      ok: true,
      message: `Payroll periode ${parsed.data.periodMonth}/${parsed.data.periodYear} dihitung (${counts.createdCount} baru, ${counts.updatedCount} diperbarui, ${counts.skippedPaid} sudah dibayar).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function markPayrollPaidAction(id: number): Promise<PayrollResult> {
  const user = await requireUser();
  if (!canAccess(user, "/hr/payroll")) {
    return { ok: false, message: "Anda tidak memiliki izin mengesahkan pembayaran gaji." };
  }
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID slip gaji tidak valid." };

  try {
    const res = await db.transaction(async (tx) => {
      const [payroll] = await tx
        .select()
        .from(schema.hrPayrolls)
        .where(eq(schema.hrPayrolls.id, id))
        .limit(1);
      if (!payroll) throw new TxAbortError("Data slip gaji tidak ditemukan.");
      if (!canWriteSchool(user, payroll.schoolId)) {
        throw new TxAbortError("Slip gaji berada di luar unit sekolah Anda.");
      }

      // Atomically transition DRAFT -> DIBAYAR so concurrent calls never double-pay/double-journal (DEF-020)
      const [claimed] = await tx
        .update(schema.hrPayrolls)
        .set({ status: "DIBAYAR", paidAt: new Date() })
        .where(and(eq(schema.hrPayrolls.id, id), eq(schema.hrPayrolls.status, "DRAFT")))
        .returning();

      if (!claimed) {
        throw new TxAbortError("Slip gaji ini sudah dibayarkan sebelumnya.");
      }

      const [staffRow] = await tx
        .select({ name: schema.users.name })
        .from(schema.staffProfiles)
        .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
        .where(eq(schema.staffProfiles.id, claimed.staffProfileId))
        .limit(1);

      if (claimed.takeHomePay > 0) {
        // Strictly select scoped & active CoA 5-101 and 1-102; fail/rollback if missing (DEF-020)
        const coas = await tx
          .select()
          .from(schema.chartOfAccounts)
          .where(
            and(
              eq(schema.chartOfAccounts.isActive, true),
              or(
                eq(schema.chartOfAccounts.schoolId, claimed.schoolId),
                isNull(schema.chartOfAccounts.schoolId),
              ),
            ),
          );
        const pick = (code: string) =>
          coas.find((c) => c.schoolId === claimed.schoolId && c.code === code) ??
          coas.find((c) => c.schoolId === null && c.code === code);

        const coaExpense = pick("5-101");
        const coaBank = pick("1-102") ?? pick("1-101");
        if (!coaExpense || !coaBank) {
          throw new TxAbortError(
            "Akun CoA Beban Gaji (5-101) atau Bank/Kas (1-102/1-101) tidak aktif/ditemukan. Pengesahan dibatalkan.",
          );
        }

        const descText = `Pembayaran Gaji PTK ${staffRow?.name ?? `#${claimed.staffProfileId}`} (${claimed.periodMonth}/${claimed.periodYear})`;
        const [journal] = await tx
          .insert(schema.accountingJournals)
          .values({
            schoolId: claimed.schoolId,
            journalNo: `PAY-${claimed.periodYear}${String(claimed.periodMonth).padStart(2, "0")}-${claimed.id}`,
            entryDate: todayIsoDate(),
            description: descText,
            reference: `HR-${claimed.id}`,
            sourceType: "PAYROLL",
            totalAmount: claimed.takeHomePay,
            createdBy: user.id,
          })
          .returning();

        await tx.insert(schema.accountingJournalLines).values([
          {
            journalId: journal.id,
            accountId: coaExpense.id,
            debit: claimed.takeHomePay,
            credit: 0,
            memo: descText,
          },
          {
            journalId: journal.id,
            accountId: coaBank.id,
            debit: 0,
            credit: claimed.takeHomePay,
            memo: descText,
          },
        ]);
      }

      return {
        schoolId: claimed.schoolId,
        takeHomePay: claimed.takeHomePay,
        staffName: staffRow?.name ?? "PTK",
      };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "MARK_PAYROLL_PAID",
      entity: "hr_payrolls",
      entityId: id,
      meta: { takeHomePay: res.takeHomePay },
    });
    revalidatePayrollPaths();
    return {
      ok: true,
      message: `Gaji ${res.staffName} ditandai DIBAYAR & dijurnal ke akuntansi.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function deletePayrollDraftAction(id: number): Promise<PayrollResult> {
  const user = await requireUser();
  if (!canAccess(user, "/hr/payroll")) {
    return { ok: false, message: "Anda tidak memiliki izin menghapus draf gaji." };
  }
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID slip gaji tidak valid." };

  try {
    const [payroll] = await db
      .select()
      .from(schema.hrPayrolls)
      .where(eq(schema.hrPayrolls.id, id))
      .limit(1);
    if (!payroll) return { ok: false, message: "Data gaji tidak ditemukan." };
    if (!canWriteSchool(user, payroll.schoolId)) {
      return { ok: false, message: "Data berada di luar unit sekolah Anda." };
    }

    const deleted = await db
      .delete(schema.hrPayrolls)
      .where(and(eq(schema.hrPayrolls.id, id), eq(schema.hrPayrolls.status, "DRAFT")))
      .returning({ id: schema.hrPayrolls.id });

    if (deleted.length === 0) {
      return { ok: false, message: "Gaji yang sudah dibayar tidak dapat dihapus." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: payroll.schoolId,
      action: "DELETE_PAYROLL_DRAFT",
      entity: "hr_payrolls",
      entityId: id,
    });
    revalidatePayrollPaths();
    return { ok: true, message: "Draf slip gaji dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
