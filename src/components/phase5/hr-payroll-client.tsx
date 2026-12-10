"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  CheckCircle2,
  Loader2,
  Printer,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  deletePayrollDraftAction,
  generateMonthlyPayrollAction,
  markPayrollPaidAction,
} from "@/actions/hr-payroll";
import type { HrPayroll, School } from "@/db/schema";
import { formatIdr } from "@/lib/format";
import { MONTH_NAMES_ID } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

type StaffRow = {
  staffProfileId: number;
  userId: number;
  schoolId: number;
  nip: string | null;
  positionTitle: string;
  employmentStatus: string;
  name: string;
  role: string;
};

export function HrPayrollClient({
  periodMonth,
  periodYear,
  schools,
  payrolls,
  staffRows,
}: {
  periodMonth: number;
  periodYear: number;
  schools: School[];
  payrolls: HrPayroll[];
  staffRows: StaffRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [month, setMonth] = React.useState(String(periodMonth));
  const [year, setYear] = React.useState(String(periodYear));
  const [slipItem, setSlipItem] = React.useState<HrPayroll | null>(null);

  const staffMap = React.useMemo(
    () => new Map(staffRows.map((s) => [s.staffProfileId, s])),
    [staffRows],
  );
  const schoolMap = React.useMemo(
    () => new Map(schools.map((s) => [s.id, s.name])),
    [schools],
  );

  const scopedPayrolls = React.useMemo(
    () => payrolls.filter((p) => !schoolId || p.schoolId === Number(schoolId)),
    [payrolls, schoolId],
  );

  const kpi = React.useMemo(() => {
    const totalBudget = scopedPayrolls.reduce((s, p) => s + p.takeHomePay, 0);
    const paidCount = scopedPayrolls.filter((p) => p.status === "DIBAYAR").length;
    const draftCount = scopedPayrolls.filter((p) => p.status === "DRAFT").length;
    return { totalBudget, paidCount, draftCount, staffCount: scopedPayrolls.length };
  }, [scopedPayrolls]);

  const navigatePeriod = (m: string, y: string) => {
    setMonth(m);
    setYear(y);
    router.push(`/hr/payroll?month=${m}&year=${y}`);
  };

  const onGenerate = () => {
    startTransition(async () => {
      const res = await generateMonthlyPayrollAction({
        schoolId: Number(schoolId),
        periodMonth: Number(month),
        periodYear: Number(year),
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        router.refresh();
      }
    });
  };

  const monthName = MONTH_NAMES_ID[Math.max(0, Number(month) - 1)] ?? month;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Human Resources (HRD)"
        title="Penggajian (Payroll)"
        description="Kalkulasi gaji pokok, tunjangan jabatan, honor jam tatap muka (JTM), potongan alpa, dan cetak slip gaji PTK."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={month} onValueChange={(m) => navigatePeriod(m, year)}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTH_NAMES_ID.map((label, idx) => (
                  <SelectItem key={idx + 1} value={String(idx + 1)}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={year} onValueChange={(y) => navigatePeriod(month, y)}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[periodYear - 1, periodYear, periodYear + 1].map((yr) => (
                  <SelectItem key={yr} value={String(yr)}>
                    {yr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button onClick={onGenerate} disabled={isPending}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Calculator className="mr-1.5 h-4 w-4" />
              )}
              Hitung Gaji Otomatis
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Total Belanja Gaji ({monthName})
              <Wallet className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{formatIdr(kpi.totalBudget)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Jumlah PTK Terproses
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.staffCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Sudah Dibayarkan
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {kpi.paidCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Menunggu Pembayaran (Draft)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.draftCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama PTK & Jabatan</TableHead>
                  <TableHead className="text-right">JTM / Hadir</TableHead>
                  <TableHead className="text-right">Gapok + Tunj</TableHead>
                  <TableHead className="text-right">Honor JTM</TableHead>
                  <TableHead className="text-right">Potongan</TableHead>
                  <TableHead className="text-right">Take-Home Pay</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scopedPayrolls.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada data gaji untuk periode {monthName} {year}. Klik &quot;Hitung Gaji Otomatis&quot; untuk memproses.
                    </TableCell>
                  </TableRow>
                ) : (
                  scopedPayrolls.map((p) => {
                    const st = staffMap.get(p.staffProfileId);
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="font-medium">{st?.name ?? `PTK #${p.staffProfileId}`}</div>
                          <div className="text-xs text-muted-foreground">
                            {st?.positionTitle ?? "-"} ({st?.role ?? "-"})
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          <div>{p.jtmCount} JTM</div>
                          <div className="text-muted-foreground">
                            {p.presentDays}H / {p.absentDays}A
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {formatIdr(p.baseSalary + p.allowance)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {formatIdr(p.jtmHonor)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-destructive">
                          {p.deductions > 0 ? `-${formatIdr(p.deductions)}` : "Rp 0"}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatIdr(p.takeHomePay)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={p.status === "DIBAYAR" ? "default" : "secondary"}>
                            {p.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSlipItem(p)}
                            >
                              <Printer className="mr-1 h-3.5 w-3.5" />
                              Slip Gaji
                            </Button>
                            {p.status === "DRAFT" && (
                              <>
                                <Button
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await markPayrollPaidAction(p.id);
                                      if (res.ok) toast.success(res.message);
                                      else toast.error(res.message);
                                      router.refresh();
                                    })
                                  }
                                >
                                  Bayar
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="text-destructive"
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await deletePayrollDraftAction(p.id);
                                      if (res.ok) toast.success(res.message);
                                      else toast.error(res.message);
                                      router.refresh();
                                    })
                                  }
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(slipItem)} onOpenChange={(o) => !o && setSlipItem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Slip Gaji PTK</DialogTitle>
            <DialogDescription>
              Periode {monthName} {year}
            </DialogDescription>
          </DialogHeader>
          {slipItem && (() => {
            const st = staffMap.get(slipItem.staffProfileId);
            return (
              <div className="space-y-3 rounded-lg border border-border bg-white p-5 text-slate-900">
                <div className="border-b border-slate-300 pb-2 text-center">
                  <div className="text-sm font-bold uppercase">
                    {schoolMap.get(slipItem.schoolId) ?? "SMART CENDEKIA"}
                  </div>
                  <div className="text-xs text-slate-500">
                    SLIP PENERIMAAN GAJI ({monthName.toUpperCase()} {year})
                  </div>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Nama PTK</span>
                    <span className="font-semibold">{st?.name ?? "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Jabatan / NIP</span>
                    <span>{st?.positionTitle ?? "-"} / {st?.nip ?? "-"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Beban Mengajar</span>
                    <span>{slipItem.jtmCount} JTM</span>
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-slate-200 pt-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span>Gaji Pokok</span>
                    <span>{formatIdr(slipItem.baseSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tunjangan Jabatan</span>
                    <span>{formatIdr(slipItem.allowance)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Honor JTM ({slipItem.jtmCount} jam)</span>
                    <span>{formatIdr(slipItem.jtmHonor)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600">
                    <span>Potongan Alpa ({slipItem.absentDays} hari)</span>
                    <span>-{formatIdr(slipItem.deductions)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold">
                    <span>Total Diterima</span>
                    <span>{formatIdr(slipItem.takeHomePay)}</span>
                  </div>
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSlipItem(null)}>
              Tutup
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="mr-1.5 h-4 w-4" />
              Cetak Slip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
