"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { ChartOfAccount, School } from "@/db/schema";
import {
  computeIncomeStatement,
  filterJournalsByScopeAndDate,
  type JournalWithLines,
} from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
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

export function IncomeStatementClient({
  schools,
  accounts,
  journals,
  foundationName,
  chairmanName,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
  foundationName: string;
  chairmanName: string;
}) {
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [fromDate, setFromDate] = React.useState("2026-01-01");
  const [toDate, setToDate] = React.useState("2026-12-31");

  const statement = React.useMemo(() => {
    const scoped = filterJournalsByScopeAndDate(journals, unitFilter);
    return computeIncomeStatement(accounts, scoped, fromDate, toDate);
  }, [accounts, journals, unitFilter, fromDate, toDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Laporan Laba Rugi"
        description="Ikhtisar pendapatan, beban operasional, dan surplus atau defisit bersih yayasan per periode."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 rounded-lg text-xs print:hidden"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Cetak Laporan
          </Button>
        }
      />

      <div className="grid gap-4 rounded-xl border border-border/80 bg-card p-5 ag-card-shadow sm:grid-cols-3 print:hidden">
        <div className="space-y-1.5">
          <Label className="text-xs">Filter Unit Lembaga</Label>
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Unit / Konsolidasi Yayasan</SelectItem>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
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

      <div className="rounded-xl border border-border/80 bg-card p-6 ag-card-shadow">
        <div className="border-b border-border/70 pb-4 text-center">
          <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {foundationName}
          </div>
          <h2 className="mt-1 font-display text-lg font-semibold text-foreground">
            LAPORAN AKTIVITAS / LABA RUGI
          </h2>
          <p className="font-mono text-xs text-muted-foreground">
            Periode {fromDate} s.d. {toDate}
          </p>
        </div>

        <div className="mt-6 space-y-6">
          <div>
            <h3 className="font-display text-xs font-semibold tracking-wider text-[#047857] uppercase dark:text-[#34D399]">
              I. PENDAPATAN (REVENUE)
            </h3>
            <div className="mt-2 divide-y divide-border/60 border-y border-border/70">
              {statement.revenues.map((row) => (
                <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                  <span>
                    <span className="mr-2 font-mono text-muted-foreground">{row.code}</span>
                    {row.name}
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatIdr(row.amount)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between px-1 text-xs font-semibold">
              <span>TOTAL PENDAPATAN</span>
              <span className="font-mono tabular-nums">{formatIdr(statement.totalRevenue)}</span>
            </div>
          </div>

          <div>
            <h3 className="font-display text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              II. BEBAN &amp; BIAYA (EXPENSES)
            </h3>
            <div className="mt-2 divide-y divide-border/60 border-y border-border/70">
              {statement.expenses.map((row) => (
                <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                  <span>
                    <span className="mr-2 font-mono text-muted-foreground">{row.code}</span>
                    {row.name}
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatIdr(row.amount)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between px-1 text-xs font-semibold">
              <span>TOTAL BEBAN &amp; BIAYA</span>
              <span className="font-mono tabular-nums">{formatIdr(statement.totalExpense)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3">
            <span className="font-display text-sm font-semibold">
              SURPLUS / (DEFISIT) BERSIH
            </span>
            <span
              className={
                statement.netSurplus >= 0
                  ? "font-display text-base font-bold tabular-nums text-[#047857] dark:text-[#34D399]"
                  : "font-display text-base font-bold tabular-nums text-destructive"
              }
            >
              {formatIdr(statement.netSurplus)}
            </span>
          </div>

          <div className="flex justify-end pt-4 text-right text-xs">
            <div>
              <div className="text-muted-foreground">Mengetahui, Pimpinan Yayasan</div>
              <div className="mt-10 font-semibold text-foreground">{chairmanName}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
