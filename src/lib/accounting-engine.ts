import { asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { JournalLineWithAccount, JournalWithLines } from "./accounting-math";
import { getScopedSchools } from "./phase1-queries";
import { resolveQuerySchoolId } from "./scope-guard";
import type { CurrentUser } from "./session";

export * from "./accounting-math";

export async function getScopedAccountingData(
  user: CurrentUser,
  activeScope: number | null,
  schoolFilter?: number | null,
) {
  const { global, schoolId: scopeSchoolId } = resolveQuerySchoolId(
    user,
    activeScope,
  );
  const effectiveSchoolId =
    schoolFilter && (global || schoolFilter === scopeSchoolId)
      ? schoolFilter
      : scopeSchoolId;

  const [schools, rawAccounts, rawJournals] = await Promise.all([
    getScopedSchools(user, activeScope),
    // Unit scope sees shared foundation CoA + own unit CoA; global sees all
    effectiveSchoolId
      ? db
          .select()
          .from(schema.chartOfAccounts)
          .where(
            or(
              eq(schema.chartOfAccounts.schoolId, effectiveSchoolId),
              isNull(schema.chartOfAccounts.schoolId),
            ),
          )
          .orderBy(asc(schema.chartOfAccounts.code))
      : global
        ? db
            .select()
            .from(schema.chartOfAccounts)
            .orderBy(asc(schema.chartOfAccounts.code))
        : Promise.resolve([]),
    // Unit-level financial reports MUST include ONLY that unit's journals (never foundation global journals) (DEF-021)
    effectiveSchoolId
      ? db
          .select()
          .from(schema.accountingJournals)
          .where(eq(schema.accountingJournals.schoolId, effectiveSchoolId))
          .orderBy(
            desc(schema.accountingJournals.entryDate),
            desc(schema.accountingJournals.id),
          )
          .limit(500)
      : global
        ? db
            .select()
            .from(schema.accountingJournals)
            .orderBy(
              desc(schema.accountingJournals.entryDate),
              desc(schema.accountingJournals.id),
            )
            .limit(500)
        : Promise.resolve([]),
  ]);

  // For single-unit views, zero out foundation-level opening balances (schoolId === null)
  // so unit Neraca is not contaminated by Foundation Rp 60M balances (DEF-021).
  const accounts = effectiveSchoolId
    ? rawAccounts.map((acc) =>
        acc.schoolId === null ? { ...acc, openingBalance: 0 } : acc,
      )
    : rawAccounts;

  const journalIds = rawJournals.map((j) => j.id);
  const rawLines =
    journalIds.length > 0
      ? await db
          .select()
          .from(schema.accountingJournalLines)
          .where(inArray(schema.accountingJournalLines.journalId, journalIds))
          .orderBy(asc(schema.accountingJournalLines.id))
      : [];

  const coaMap = new Map(accounts.map((a) => [a.id, a]));
  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));

  const linesByJournal = new Map<number, JournalLineWithAccount[]>();
  for (const line of rawLines) {
    const coa = coaMap.get(line.accountId);
    const enriched: JournalLineWithAccount = {
      ...line,
      accountCode: coa?.code ?? "-",
      accountName: coa?.name ?? "-",
      accountType: coa?.accountType ?? "ASET",
    };
    const arr = linesByJournal.get(line.journalId) ?? [];
    arr.push(enriched);
    linesByJournal.set(line.journalId, arr);
  }

  const journals: JournalWithLines[] = rawJournals.map((j) => ({
    ...j,
    schoolName: j.schoolId ? (schoolMap.get(j.schoolId) ?? "Unit") : "Yayasan (Global)",
    lines: linesByJournal.get(j.id) ?? [],
  }));

  return { schools, accounts, journals, effectiveSchoolId };
}

/**
 * SQL-aggregated daily summary across ALL journals (no row truncation) for
 * Balance Sheet / Trial Balance / Income Statement views. Produces compact
 * daily summary journals compatible with `computeBalanceSheet` while keeping
 * Assets === Passiva 100% exact across tens of thousands of ledger rows.
 */
export async function getScopedAccountingSummary(
  user: CurrentUser,
  activeScope: number | null,
  schoolFilter?: number | null,
) {
  const { global, schoolId: scopeSchoolId } = resolveQuerySchoolId(
    user,
    activeScope,
  );
  const effectiveSchoolId =
    schoolFilter && (global || schoolFilter === scopeSchoolId)
      ? schoolFilter
      : scopeSchoolId;
  const canQuery = Boolean(effectiveSchoolId || global);

  const [schools, rawAccounts, aggRows] = await Promise.all([
    getScopedSchools(user, activeScope),
    effectiveSchoolId
      ? db
          .select()
          .from(schema.chartOfAccounts)
          .where(
            or(
              eq(schema.chartOfAccounts.schoolId, effectiveSchoolId),
              isNull(schema.chartOfAccounts.schoolId),
            ),
          )
          .orderBy(asc(schema.chartOfAccounts.code))
      : global
        ? db
            .select()
            .from(schema.chartOfAccounts)
            .orderBy(asc(schema.chartOfAccounts.code))
        : Promise.resolve([]),
    canQuery
      ? db
          .select({
            schoolId: schema.accountingJournals.schoolId,
            entryDate: schema.accountingJournals.entryDate,
            accountId: schema.accountingJournalLines.accountId,
            debit: sql<number>`coalesce(sum(${schema.accountingJournalLines.debit}), 0)::double precision`,
            credit: sql<number>`coalesce(sum(${schema.accountingJournalLines.credit}), 0)::double precision`,
          })
          .from(schema.accountingJournalLines)
          .innerJoin(
            schema.accountingJournals,
            eq(schema.accountingJournalLines.journalId, schema.accountingJournals.id),
          )
          .where(
            effectiveSchoolId
              ? eq(schema.accountingJournals.schoolId, effectiveSchoolId)
              : undefined,
          )
          .groupBy(
            schema.accountingJournals.schoolId,
            schema.accountingJournals.entryDate,
            schema.accountingJournalLines.accountId,
          )
          .orderBy(desc(schema.accountingJournals.entryDate))
      : Promise.resolve([]),
  ]);

  const accounts = effectiveSchoolId
    ? rawAccounts.map((acc) =>
        acc.schoolId === null ? { ...acc, openingBalance: 0 } : acc,
      )
    : rawAccounts;

  const coaMap = new Map(accounts.map((a) => [a.id, a]));
  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));

  const bucketMap = new Map<string, JournalWithLines>();
  let syntheticId = 1;
  let syntheticLineId = 1;
  const now = new Date();

  for (const row of aggRows) {
    const key = `${row.schoolId ?? "GLOBAL"}|${row.entryDate}`;
    let entry = bucketMap.get(key);
    if (!entry) {
      entry = {
        id: syntheticId++,
        schoolId: row.schoolId,
        journalNo: `AGG-${row.entryDate}-${row.schoolId ?? 0}`,
        entryDate: row.entryDate,
        description: `Ringkasan Jurnal ${row.entryDate}`,
        reference: null,
        sourceType: "MANUAL",
        totalAmount: 0,
        isReversed: false,
        reversedJournalId: null,
        createdBy: null,
        createdAt: now,
        schoolName: row.schoolId
          ? (schoolMap.get(row.schoolId) ?? "Unit")
          : "Yayasan (Global)",
        lines: [],
      };
      bucketMap.set(key, entry);
    }

    const coa = coaMap.get(row.accountId);
    const debit = Math.round(Number(row.debit ?? 0));
    const credit = Math.round(Number(row.credit ?? 0));
    entry.totalAmount += debit;
    entry.lines.push({
      id: syntheticLineId++,
      journalId: entry.id,
      accountId: row.accountId,
      debit,
      credit,
      memo: null,
      accountCode: coa?.code ?? "-",
      accountName: coa?.name ?? "-",
      accountType: coa?.accountType ?? "ASET",
    });
  }

  return {
    schools,
    accounts,
    journals: Array.from(bucketMap.values()),
    effectiveSchoolId,
  };
}
