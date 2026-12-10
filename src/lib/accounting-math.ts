import type {
  AccountingJournal,
  AccountingJournalLine,
  ChartOfAccount,
} from "@/db/schema";

export type JournalLineWithAccount = AccountingJournalLine & {
  accountCode: string;
  accountName: string;
  accountType: ChartOfAccount["accountType"];
};

export type JournalWithLines = AccountingJournal & {
  schoolName: string;
  lines: JournalLineWithAccount[];
};

export type AccountBalanceRow = ChartOfAccount & {
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
};

export type CashFlowItem = {
  journalNo: string;
  entryDate: string;
  description: string;
  counterAccountName: string;
  amount: number;
};

export type MonthlyMatrixRow = {
  accountId: number;
  code: string;
  name: string;
  accountType: ChartOfAccount["accountType"];
  months: number[];
  ytdTotal: number;
};

function isWithinDate(
  entryDate: string,
  fromDate?: string,
  toDate?: string,
): boolean {
  if (fromDate && entryDate < fromDate) return false;
  if (toDate && entryDate > toDate) return false;
  return true;
}

export function scopeAccountsForUnit(
  accounts: ChartOfAccount[],
  unitFilter?: string,
): ChartOfAccount[] {
  if (!unitFilter || unitFilter === "ALL") return accounts;
  const target = Number(unitFilter);
  if (!Number.isInteger(target) || target <= 0) return accounts;
  return accounts
    .filter((a) => a.schoolId === null || a.schoolId === target)
    .map((a) => (a.schoolId === null ? { ...a, openingBalance: 0 } : a));
}

export function filterJournalsByScopeAndDate(
  journals: JournalWithLines[],
  unitFilter?: string,
  fromDate?: string,
  toDate?: string,
): JournalWithLines[] {
  return journals.filter((j) => {
    if (unitFilter && unitFilter !== "ALL") {
      const target = Number(unitFilter);
      // Strict unit filter: never leak foundation global journals (schoolId === null) into unit filter (DEF-021)
      if (j.schoolId !== target) return false;
    }
    return isWithinDate(j.entryDate, fromDate, toDate);
  });
}

export function computePeriodLines(
  journals: JournalWithLines[],
  fromDate?: string,
  toDate?: string,
): JournalLineWithAccount[] {
  const out: JournalLineWithAccount[] = [];
  for (const j of journals) {
    if (isWithinDate(j.entryDate, fromDate, toDate)) {
      out.push(...j.lines);
    }
  }
  return out;
}

export function computeAccountBalances(
  accounts: ChartOfAccount[],
  journals: JournalWithLines[],
  fromDate?: string,
  toDate?: string,
): AccountBalanceRow[] {
  // Roll forward entries prior to fromDate into opening balance so Buku Besar / Neraca closing balances stay exact (DEF-021)
  const priorSums = new Map<number, { debit: number; credit: number }>();
  const periodSums = new Map<number, { debit: number; credit: number }>();

  for (const j of journals) {
    if (toDate && j.entryDate > toDate) continue;
    const targetMap = fromDate && j.entryDate < fromDate ? priorSums : periodSums;
    for (const line of j.lines) {
      const cur = targetMap.get(line.accountId) ?? { debit: 0, credit: 0 };
      cur.debit += line.debit;
      cur.credit += line.credit;
      targetMap.set(line.accountId, cur);
    }
  }

  return accounts.map((acc) => {
    const prior = priorSums.get(acc.id) ?? { debit: 0, credit: 0 };
    const period = periodSums.get(acc.id) ?? { debit: 0, credit: 0 };
    const totalDebit = prior.debit + period.debit;
    const totalCredit = prior.credit + period.credit;
    const closing =
      acc.normalBalance === "DEBIT"
        ? acc.openingBalance + totalDebit - totalCredit
        : acc.openingBalance + totalCredit - totalDebit;
    return {
      ...acc,
      periodDebit: period.debit,
      periodCredit: period.credit,
      closingBalance: closing,
    };
  });
}

export function computeIncomeStatement(
  accounts: ChartOfAccount[],
  journals: JournalWithLines[],
  fromDate?: string,
  toDate?: string,
) {
  const lines = computePeriodLines(journals, fromDate, toDate);
  const netByAccount = new Map<number, number>();
  for (const l of lines) {
    const cur = netByAccount.get(l.accountId) ?? 0;
    if (l.accountType === "PENDAPATAN") {
      netByAccount.set(l.accountId, cur + (l.credit - l.debit));
    } else if (l.accountType === "BEBAN") {
      netByAccount.set(l.accountId, cur + (l.debit - l.credit));
    }
  }

  // Include inactive accounts if they have non-zero historical activity so Balance Sheet never breaks (DEF-021)
  const revenues = accounts
    .filter((a) => a.accountType === "PENDAPATAN" && (a.isActive || (netByAccount.get(a.id) ?? 0) !== 0))
    .map((a) => ({ ...a, amount: netByAccount.get(a.id) ?? 0 }));
  const expenses = accounts
    .filter((a) => a.accountType === "BEBAN" && (a.isActive || (netByAccount.get(a.id) ?? 0) !== 0))
    .map((a) => ({ ...a, amount: netByAccount.get(a.id) ?? 0 }));

  const totalRevenue = revenues.reduce((s, r) => s + r.amount, 0);
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
  return {
    revenues,
    expenses,
    totalRevenue,
    totalExpense,
    netSurplus: totalRevenue - totalExpense,
  };
}

export function computeBalanceSheet(
  accounts: ChartOfAccount[],
  journals: JournalWithLines[],
  asOfDate?: string,
) {
  const balances = computeAccountBalances(accounts, journals, undefined, asOfDate);
  const income = computeIncomeStatement(accounts, journals, undefined, asOfDate);

  // Include any account with non-zero closing balance even if deactivated so Assets === Passiva always holds (DEF-021)
  const assets = balances.filter(
    (a) => a.accountType === "ASET" && (a.isActive || a.closingBalance !== 0),
  );
  const liabilities = balances.filter(
    (a) => a.accountType === "KEWAJIBAN" && (a.isActive || a.closingBalance !== 0),
  );
  const equities = balances.filter(
    (a) => a.accountType === "MODAL" && (a.isActive || a.closingBalance !== 0),
  );

  const totalAssets = assets.reduce((s, a) => s + a.closingBalance, 0);
  const totalLiabilities = liabilities.reduce((s, l) => s + l.closingBalance, 0);
  const totalBaseEquity = equities.reduce((s, e) => s + e.closingBalance, 0);
  const totalEquityWithSurplus = totalBaseEquity + income.netSurplus;
  const totalPassiva = totalLiabilities + totalEquityWithSurplus;

  return {
    assets,
    liabilities,
    equities,
    currentSurplus: income.netSurplus,
    totalAssets,
    totalLiabilities,
    totalEquityWithSurplus,
    totalPassiva,
    isBalanced: totalAssets === totalPassiva,
  };
}

export function isCashAccount(
  acc: Pick<ChartOfAccount, "accountType" | "code" | "name">,
) {
  return (
    acc.accountType === "ASET" &&
    (acc.code.startsWith("1-10") || /kas|bank/i.test(acc.name))
  );
}

export function computeCashFlow(
  accounts: ChartOfAccount[],
  journals: JournalWithLines[],
  fromDate: string,
  toDate: string,
) {
  const cashAccounts = accounts.filter(isCashAccount);
  const cashIds = new Set(cashAccounts.map((c) => c.id));

  let openingCash = cashAccounts.reduce((s, c) => s + c.openingBalance, 0);
  const operating: CashFlowItem[] = [];
  const investing: CashFlowItem[] = [];
  const financing: CashFlowItem[] = [];

  for (const j of journals) {
    let cashDelta = 0;
    const counterNames: string[] = [];
    const counterTypes = new Set<ChartOfAccount["accountType"]>();

    for (const line of j.lines) {
      if (cashIds.has(line.accountId)) {
        cashDelta += line.debit - line.credit;
      } else {
        counterNames.push(`${line.accountCode} ${line.accountName}`);
        counterTypes.add(line.accountType);
      }
    }
    if (cashDelta === 0) continue;

    if (fromDate && j.entryDate < fromDate) {
      openingCash += cashDelta;
      continue;
    }
    if (toDate && j.entryDate > toDate) continue;

    const item: CashFlowItem = {
      journalNo: j.journalNo,
      entryDate: j.entryDate,
      description: j.description,
      counterAccountName: counterNames.join(", ") || "Mutasi Antar Kas",
      amount: cashDelta,
    };

    if (counterTypes.has("MODAL")) {
      financing.push(item);
    } else if (
      counterTypes.has("ASET") &&
      !counterTypes.has("PENDAPATAN") &&
      !counterTypes.has("BEBAN")
    ) {
      investing.push(item);
    } else {
      operating.push(item);
    }
  }

  const netOperating = operating.reduce((s, i) => s + i.amount, 0);
  const netInvesting = investing.reduce((s, i) => s + i.amount, 0);
  const netFinancing = financing.reduce((s, i) => s + i.amount, 0);

  return {
    openingCash,
    operating,
    investing,
    financing,
    netOperating,
    netInvesting,
    netFinancing,
    endingCash: openingCash + netOperating + netInvesting + netFinancing,
  };
}

export function computeMonthlyRealization(
  accounts: ChartOfAccount[],
  journals: JournalWithLines[],
  year: string,
): MonthlyMatrixRow[] {
  const targetAccounts = accounts.filter(
    (a) =>
      a.isActive &&
      (a.accountType === "PENDAPATAN" || a.accountType === "BEBAN"),
  );
  const grid = new Map<number, number[]>();
  for (const acc of targetAccounts) {
    grid.set(acc.id, Array(12).fill(0));
  }

  for (const j of journals) {
    if (!j.entryDate.startsWith(`${year}-`)) continue;
    const monthIdx = Number.parseInt(j.entryDate.slice(5, 7), 10) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;

    for (const line of j.lines) {
      const arr = grid.get(line.accountId);
      if (!arr) continue;
      if (line.accountType === "PENDAPATAN") {
        arr[monthIdx] += line.credit - line.debit;
      } else {
        arr[monthIdx] += line.debit - line.credit;
      }
    }
  }

  return targetAccounts.map((acc) => {
    const months = grid.get(acc.id) ?? Array(12).fill(0);
    return {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      months,
      ytdTotal: months.reduce((s, v) => s + v, 0),
    };
  });
}
