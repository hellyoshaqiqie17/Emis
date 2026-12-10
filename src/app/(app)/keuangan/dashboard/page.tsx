import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  CreditCard,
  FilePlus2,
  PiggyBank,
  Tags,
  TrendingUp,
} from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime, formatIdr } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function KeuanganDashboardPage() {
  const user = await requirePageAccess("/keuangan/dashboard");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const today = todayIsoDate();
  const monthPrefix = today.slice(0, 7); // YYYY-MM

  const [schools, bills, payments, students, pendingVerifs] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db.select().from(schema.studentBills).where(eq(schema.studentBills.schoolId, schoolId))
      : global
        ? db.select().from(schema.studentBills)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.paymentTransactions)
          .where(eq(schema.paymentTransactions.schoolId, schoolId))
          .orderBy(desc(schema.paymentTransactions.paidAt))
      : global
        ? db
            .select()
            .from(schema.paymentTransactions)
            .orderBy(desc(schema.paymentTransactions.paidAt))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            id: schema.studentProfiles.id,
            savingsBalance: schema.studentProfiles.savingsBalance,
            name: schema.users.name,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
      : global
        ? db
            .select({
              id: schema.studentProfiles.id,
              savingsBalance: schema.studentProfiles.savingsBalance,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.onlinePaymentVerifications)
          .where(eq(schema.onlinePaymentVerifications.schoolId, schoolId))
      : global
        ? db.select().from(schema.onlinePaymentVerifications)
        : Promise.resolve([]),
  ]);

  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const incomeToday = payments
    .filter((p) => toIso(p.paidAt) === today)
    .reduce((acc, p) => acc + p.amountPaid, 0);

  const incomeMonth = payments
    .filter((p) => toIso(p.paidAt).startsWith(monthPrefix))
    .reduce((acc, p) => acc + p.amountPaid, 0);

  const totalArrears = bills
    .filter((b) => b.status !== "LUNAS")
    .reduce((acc, b) => acc + Math.max(0, b.amount - b.paidAmount), 0);

  const totalSavings = students.reduce((acc, s) => acc + s.savingsBalance, 0);
  const pendingVerifCount = pendingVerifs.filter(
    (v) => v.status === "PENDING",
  ).length;

  // Last 7 days trend
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = toIso(d);
    const total = payments
      .filter((p) => toIso(p.paidAt) === iso)
      .reduce((acc, p) => acc + p.amountPaid, 0);
    return {
      iso,
      label: new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
      }).format(d),
      total,
    };
  });
  const maxTrend = Math.max(1, ...last7.map((d) => d.total));

  const studentNameMap = new Map(students.map((s) => [s.id, s.name]));
  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MANAJEMEN KEUANGAN · RINGKASAN ARUS KAS"
        title="Dasbor Keuangan"
        description="Ringkasan pemasukan loket, pemantauan tunggakan SPP, verifikasi transfer, dan simpanan tabungan siswa."
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
              <Link href="/keuangan/tagihan/buat">
                <FilePlus2 className="size-3.5" aria-hidden="true" />
                Buat Tagihan
              </Link>
            </Button>
            <Button asChild size="sm" className="h-9 gap-1.5 text-xs">
              <Link href="/keuangan/pembayaran">
                <Banknote className="size-3.5" aria-hidden="true" />
                Buka Kasir
              </Link>
            </Button>
          </>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-2 py-4 ag-card-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-5 pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pemasukan Hari Ini
            </CardTitle>
            <Banknote className="size-4 text-emerald-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold">
            {formatIdr(incomeToday)}
          </CardContent>
        </Card>

        <Card className="gap-2 py-4 ag-card-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-5 pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pemasukan Bulan Ini
            </CardTitle>
            <TrendingUp className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold">
            {formatIdr(incomeMonth)}
          </CardContent>
        </Card>

        <Card className="gap-2 py-4 ag-card-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-5 pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Tunggakan Siswa
            </CardTitle>
            <AlertCircle className="size-4 text-destructive" aria-hidden="true" />
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold text-destructive">
            {formatIdr(totalArrears)}
          </CardContent>
        </Card>

        <Card className="gap-2 py-4 ag-card-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-5 pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saldo Tabungan Siswa
            </CardTitle>
            <PiggyBank className="size-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold">
            {formatIdr(totalSavings)}
          </CardContent>
        </Card>
      </div>

      {/* 7-Day Trend + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-8">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="font-display text-sm font-semibold">
              Tren Pemasukan (7 Hari Terakhir)
            </CardTitle>
            <CardDescription className="text-xs">
              Akumulasi pembayaran masuk via Loket Kasir &amp; Verifikasi Online
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <div className="grid grid-cols-7 items-end gap-2 pt-4">
              {last7.map((d) => {
                const hPct =
                  d.total === 0 ? 4 : Math.max(12, Math.round((d.total / maxTrend) * 100));
                return (
                  <div key={d.iso} className="flex flex-col items-center gap-2">
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {d.total > 0 ? `${Math.round(d.total / 1000)}rb` : "0"}
                    </div>
                    <div className="flex h-32 w-full items-end justify-center rounded-lg bg-muted/40 p-1">
                      <div
                        className="w-full rounded-md bg-primary transition-all"
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      {d.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 py-5 ag-card-shadow lg:col-span-4">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="font-display text-sm font-semibold">
              Aksi Cepat Bendahara
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 px-5">
            <Button asChild variant="outline" className="w-full justify-start gap-2 text-xs">
              <Link href="/keuangan/pembayaran">
                <Banknote className="size-4 text-primary" aria-hidden="true" />
                Loket Kasir Pembayaran
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start gap-2 text-xs">
              <Link href="/keuangan/verifikasi-online">
                <CreditCard className="size-4 text-primary" aria-hidden="true" />
                Verifikasi Transfer ({pendingVerifCount} Pending)
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start gap-2 text-xs">
              <Link href="/keuangan/pos-biaya">
                <Tags className="size-4 text-primary" aria-hidden="true" />
                Master Pos Biaya
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start gap-2 text-xs">
              <Link href="/pesantren/tabungan">
                <PiggyBank className="size-4 text-primary" aria-hidden="true" />
                Tabungan Siswa
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Payments */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">No. Kwitansi</TableHead>
              <TableHead className="text-xs">Siswa</TableHead>
              <TableHead className="text-xs">Lembaga</TableHead>
              <TableHead className="text-xs">Metode</TableHead>
              <TableHead className="text-right text-xs">Nominal</TableHead>
              <TableHead className="text-right text-xs">Waktu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.slice(0, 10).map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.receiptNo}</TableCell>
                <TableCell className="text-xs font-medium">
                  {studentNameMap.get(p.studentProfileId) ?? "Siswa"}
                </TableCell>
                <TableCell className="text-xs">
                  {schoolNameMap.get(p.schoolId) ?? "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {p.method}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono text-xs font-medium">
                  {formatIdr(p.amountPaid)}
                </TableCell>
                <TableCell className="text-right font-mono text-[11px] text-muted-foreground">
                  {formatDateTime(p.paidAt)}
                </TableCell>
              </TableRow>
            ))}
            {payments.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                  Belum ada transaksi pembayaran tercatat.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
