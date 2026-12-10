"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { ChartOfAccount, School } from "@/db/schema";
import {
  computeCashFlow,
  filterJournalsByScopeAndDate,
  scopeAccountsForUnit,
  type CashFlowItem,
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

function FlowSection({
  title,
  items,
  subtotal,
}: {
  title: string;
  items: CashFlowItem[];
  subtotal: number;
}) {
  return (
    <div className="space-y-2">
      <h3 className="font-display text-xs font-semibold tracking-wider text-[#047857] uppercase dark:text-[#34D399]">
        {title}
      </h3>
      <div className="divide-y divide-border/60 border-y border-border/70">
        {items.length === 0 ? (
          <div className="py-3 text-xs text-muted-foreground">
            Tidak ada mutasi kas pada kategori aktivitas ini.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.journalNo} className="flex items-center justify-between gap-4 py-2.5 text-xs">
              <div>
                <div className="font-medium text-foreground">{item.description}</div>
                <div className="font-mono text-[11px] text-muted-foreground">
                  {item.entryDate} · {item.journalNo} · {item.counterAccountName}
                </div>
              </div>
              <span
                className={
                  item.amount >= 0
                    ? "shrink-0 font-mono font-semibold tabular-nums text-[#047857] dark:text-[#34D399]"
                    : "shrink-0 font-mono font-semibold tabular-nums text-destructive"
                }
              >
                {item.amount >= 0 ? `+${formatIdr(item.amount)}` : formatIdr(item.amount)}
              </span>
            </div>
          ))
        )}
      </div>
      <div className="flex items-center justify-between px-1 text-xs font-semibold">
        <span>Arus Kas Bersih {title}</span>
        <span className="font-mono tabular-nums">{formatIdr(subtotal)}</span>
      </div>
    </div>
  );
}

export function CashFlowClient({
  schools,
  accounts,
  journals,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
}) {
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [fromDate, setFromDate] = React.useState(
    () => `${todayIsoDate().slice(0, 4)}-01-01`,
  );
  const [toDate, setToDate] = React.useState(() => todayIsoDate());

  const flow = React.useMemo(() => {
    const scopedAccounts = scopeAccountsForUnit(accounts, unitFilter);
    const scoped = filterJournalsByScopeAndDate(journals, unitFilter);
    return computeCashFlow(scopedAccounts, scoped, fromDate, toDate);
  }, [accounts, journals, unitFilter, fromDate, toDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Laporan Arus Kas"
        description="Analisis pergerakan kas masuk dan keluar berdasarkan aktivitas operasional, investasi, dan pendanaan."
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

      <div className="space-y-6 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow">
        <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs font-semibold">
          <span>SALDO KAS &amp; BANK AWAL PERIODE</span>
          <span className="font-mono tabular-nums">{formatIdr(flow.openingCash)}</span>
        </div>

        <FlowSection
          title="I. AKTIVITAS OPERASIONAL"
          items={flow.operating}
          subtotal={flow.netOperating}
        />
        <FlowSection
          title="II. AKTIVITAS INVESTASI"
          items={flow.investing}
          subtotal={flow.netInvesting}
        />
        <FlowSection
          title="III. AKTIVITAS PENDANAAN"
          items={flow.financing}
          subtotal={flow.netFinancing}
        />

        <div className="flex items-center justify-between rounded-xl border border-border bg-[#E6F7F0] px-4 py-3 text-sm font-bold text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]">
          <span>SALDO KAS &amp; BANK AKHIR PERIODE</span>
          <span className="font-mono tabular-nums">{formatIdr(flow.endingCash)}</span>
        </div>
      </div>
    </div>
  );
}
