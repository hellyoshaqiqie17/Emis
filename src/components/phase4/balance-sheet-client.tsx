"use client";

import * as React from "react";
import { CheckCircle2, Printer } from "lucide-react";
import type { ChartOfAccount, School } from "@/db/schema";
import {
  computeBalanceSheet,
  filterJournalsByScopeAndDate,
  scopeAccountsForUnit,
  type JournalWithLines,
} from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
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

export function BalanceSheetClient({
  schools,
  accounts,
  journals,
  foundationName,
  defaultAsOfDate,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
  foundationName: string;
  defaultAsOfDate?: string;
}) {
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [asOfDate, setAsOfDate] = React.useState(
    () => defaultAsOfDate || todayIsoDate(),
  );

  const sheet = React.useMemo(() => {
    const scopedAccounts = scopeAccountsForUnit(accounts, unitFilter);
    const scoped = filterJournalsByScopeAndDate(journals, unitFilter);
    return computeBalanceSheet(scopedAccounts, scoped, asOfDate);
  }, [accounts, journals, unitFilter, asOfDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Laporan Neraca"
        description="Posisi keuangan Aktiva, Kewajiban, dan Ekuitas yayasan per tanggal yang dipilih."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 rounded-lg text-xs print:hidden"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Cetak Neraca
          </Button>
        }
      />

      <div className="grid gap-4 rounded-xl border border-border/80 bg-card p-5 ag-card-shadow sm:grid-cols-2 print:hidden">
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs">Filter Unit Lembaga</Label>
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="h-9 w-full text-xs">
              <SelectValue placeholder="Semua Unit / Konsolidasi Yayasan" />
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
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs">Per Tanggal</Label>
          <Input
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
            className="h-9 w-full font-mono text-xs"
          />
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card p-6 ag-card-shadow">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-muted-foreground uppercase">
              {foundationName}
            </div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              POSISI KEUANGAN (NERACA)
            </h2>
            <p className="font-mono text-xs text-muted-foreground tabular-nums">
              Per {asOfDate}
            </p>
          </div>
          <Badge
            variant="secondary"
            className={
              sheet.isBalanced
                ? "shrink-0 gap-1.5 bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                : "shrink-0 bg-destructive/15 text-destructive"
            }
          >
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {sheet.isBalanced
              ? "NERACA SEIMBANG (AKTIVA = PASIVA)"
              : "TIDAK SEIMBANG"}
          </Badge>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <h3 className="font-display text-xs font-semibold tracking-wider text-[#047857] uppercase dark:text-[#34D399]">
              AKTIVA (ASSETS)
            </h3>
            <div className="divide-y divide-border/60 border-y border-border/70">
              {sheet.assets.map((row) => (
                <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                  <span>
                    <span className="mr-2 font-mono text-muted-foreground">{row.code}</span>
                    {row.name}
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatIdr(row.closingBalance)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3 text-xs font-bold">
              <span>TOTAL AKTIVA</span>
              <span className="font-mono tabular-nums">{formatIdr(sheet.totalAssets)}</span>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <h3 className="font-display text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                KEWAJIBAN (LIABILITIES)
              </h3>
              <div className="mt-2 divide-y divide-border/60 border-y border-border/70">
                {sheet.liabilities.map((row) => (
                  <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span>
                      <span className="mr-2 font-mono text-muted-foreground">{row.code}</span>
                      {row.name}
                    </span>
                    <span className="font-mono font-medium tabular-nums">
                      {formatIdr(row.closingBalance)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between px-1 text-xs font-semibold">
                <span>TOTAL KEWAJIBAN</span>
                <span className="font-mono tabular-nums">
                  {formatIdr(sheet.totalLiabilities)}
                </span>
              </div>
            </div>

            <div>
              <h3 className="font-display text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                EKUITAS / ASET NETO (EQUITY)
              </h3>
              <div className="mt-2 divide-y divide-border/60 border-y border-border/70">
                {sheet.equities.map((row) => (
                  <div key={row.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span>
                      <span className="mr-2 font-mono text-muted-foreground">{row.code}</span>
                      {row.name}
                    </span>
                    <span className="font-mono font-medium tabular-nums">
                      {formatIdr(row.closingBalance)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between py-2.5 text-xs">
                  <span className="font-medium text-foreground">
                    Surplus / (Defisit) Periode Berjalan
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatIdr(sheet.currentSurplus)}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3 text-xs font-bold">
                <span>TOTAL PASIVA (KEWAJIBAN + EKUITAS)</span>
                <span className="font-mono tabular-nums">{formatIdr(sheet.totalPassiva)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
