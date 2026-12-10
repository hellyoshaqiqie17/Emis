"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { ChartOfAccount, School } from "@/db/schema";
import {
  computeMonthlyRealization,
  filterJournalsByScopeAndDate,
  type JournalWithLines,
} from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function MonthlyRealizationClient({
  schools,
  accounts,
  journals,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
}) {
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [year, setYear] = React.useState("2026");

  const rows = React.useMemo(() => {
    const scoped = filterJournalsByScopeAndDate(journals, unitFilter);
    return computeMonthlyRealization(accounts, scoped, year);
  }, [accounts, journals, unitFilter, year]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Realisasi Anggaran Perbulan"
        description="Matriks realisasi pendapatan dan beban selama 12 bulan (Januari sampai Desember) beserta total akumulasi tahunan (YTD)."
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

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border/80 bg-card p-5 ag-card-shadow print:hidden">
        <div className="space-y-1.5">
          <Label className="text-xs">Unit Lembaga</Label>
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="h-9 w-56 text-xs">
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
          <Label className="text-xs">Tahun Anggaran</Label>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="h-9 w-36 font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2025">2025</SelectItem>
              <SelectItem value="2026">2026</SelectItem>
              <SelectItem value="2027">2027</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="min-w-48 text-xs">Keterangan Akun</TableHead>
                {MONTHS_SHORT.map((m) => (
                  <TableHead key={m} className="text-right font-mono text-[11px]">
                    {m}
                  </TableHead>
                ))}
                <TableHead className="text-right font-mono text-xs">TOTAL YTD</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.accountId}>
                  <TableCell>
                    <div className="text-xs font-medium text-foreground">
                      <span className="mr-1.5 font-mono text-muted-foreground">{r.code}</span>
                      {r.name}
                    </div>
                    <Badge variant="outline" className="mt-0.5 text-[9px]">
                      {r.accountType}
                    </Badge>
                  </TableCell>
                  {r.months.map((val, i) => (
                    <TableCell
                      key={i}
                      className="text-right font-mono text-[11px] text-muted-foreground tabular-nums"
                    >
                      {val !== 0 ? val.toLocaleString("id-ID") : "-"}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatIdr(r.ytdTotal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
