"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { ChartOfAccount, School } from "@/db/schema";
import {
  filterJournalsByScopeAndDate,
  scopeAccountsForUnit,
  type JournalWithLines,
} from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function LedgerClient({
  schools,
  accounts,
  journals,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
}) {
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [accountId, setAccountId] = React.useState(
    accounts[0] ? String(accounts[0].id) : "",
  );
  const [fromDate, setFromDate] = React.useState(
    () => `${todayIsoDate().slice(0, 4)}-01-01`,
  );
  const [toDate, setToDate] = React.useState(() => todayIsoDate());

  const scopedAccounts = React.useMemo(
    () => scopeAccountsForUnit(accounts, unitFilter),
    [accounts, unitFilter],
  );
  const activeAccount = scopedAccounts.find((a) => String(a.id) === accountId);

  const ledgerData = React.useMemo(() => {
    if (!activeAccount) {
      return { opening: 0, entries: [], totalDebit: 0, totalCredit: 0, closing: 0 };
    }
    const unitJournals = filterJournalsByScopeAndDate(journals, unitFilter);
    let opening = activeAccount.openingBalance;
    const matched: Array<{
      id: number;
      entryDate: string;
      journalNo: string;
      description: string;
      debit: number;
      credit: number;
      running: number;
    }> = [];

    const chronological = [...unitJournals].sort((a, b) =>
      a.entryDate === b.entryDate ? a.id - b.id : a.entryDate.localeCompare(b.entryDate),
    );

    const sign = (debit: number, credit: number) =>
      activeAccount.normalBalance === "DEBIT" ? debit - credit : credit - debit;

    for (const j of chronological) {
      for (const line of j.lines) {
        if (line.accountId !== activeAccount.id) continue;
        if (fromDate && j.entryDate < fromDate) {
          opening += sign(line.debit, line.credit);
        } else if (!toDate || j.entryDate <= toDate) {
          matched.push({
            id: line.id,
            entryDate: j.entryDate,
            journalNo: j.journalNo,
            description: line.memo || j.description,
            debit: line.debit,
            credit: line.credit,
            running: 0,
          });
        }
      }
    }

    let running = opening;
    let totalDebit = 0;
    let totalCredit = 0;
    for (const row of matched) {
      totalDebit += row.debit;
      totalCredit += row.credit;
      running += sign(row.debit, row.credit);
      row.running = running;
    }

    return {
      opening,
      entries: matched,
      totalDebit,
      totalCredit,
      closing: running,
    };
  }, [activeAccount, journals, unitFilter, fromDate, toDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Buku Besar (Ledger)"
        description="Telusuri mutasi debit, kredit, dan saldo berjalan untuk setiap akun perkiraan pada periode tertentu."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 rounded-lg text-xs print:hidden"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Cetak Buku Besar
          </Button>
        }
      />

      <div className="grid gap-4 rounded-xl border border-border/80 bg-card p-5 ag-card-shadow sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="space-y-1.5">
          <Label className="text-xs">Unit Lembaga</Label>
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Unit / Yayasan</SelectItem>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Pilih Akun Perkiraan</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((acc) => (
                <SelectItem key={acc.id} value={String(acc.id)}>
                  {acc.code} - {acc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Dari Tanggal</Label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9 font-mono text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Sampai Tanggal</Label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 font-mono text-xs"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Saldo Awal Periode</div>
          <div className="mt-1 font-display text-lg font-semibold tabular-nums">
            {formatIdr(ledgerData.opening)}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Total Mutasi Debit</div>
          <div className="mt-1 font-display text-lg font-semibold tabular-nums">
            {formatIdr(ledgerData.totalDebit)}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Total Mutasi Kredit</div>
          <div className="mt-1 font-display text-lg font-semibold tabular-nums">
            {formatIdr(ledgerData.totalCredit)}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Saldo Akhir</div>
          <div className="mt-1 font-display text-lg font-semibold tabular-nums text-[#047857] dark:text-[#34D399]">
            {formatIdr(ledgerData.closing)}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">Tanggal</TableHead>
                <TableHead className="text-xs">No. Jurnal</TableHead>
                <TableHead className="text-xs">Uraian Mutasi</TableHead>
                <TableHead className="text-right text-xs">Debit</TableHead>
                <TableHead className="text-right text-xs">Kredit</TableHead>
                <TableHead className="text-right text-xs">Saldo Berjalan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ledgerData.entries.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada mutasi jurnal pada akun dan rentang tanggal ini.
                  </TableCell>
                </TableRow>
              ) : (
                ledgerData.entries.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.entryDate}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {row.journalNo}
                    </TableCell>
                    <TableCell className="text-xs">{row.description}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {row.debit > 0 ? formatIdr(row.debit) : "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {row.credit > 0 ? formatIdr(row.credit) : "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatIdr(row.running)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
