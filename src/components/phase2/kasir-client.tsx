"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  processBillPaymentAction,
  type PaymentActionResult,
} from "@/actions/finance";
import { formatIdr } from "@/lib/format";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

export type KasirBill = {
  id: number;
  title: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: "BELUM_LUNAS" | "CICILAN" | "LUNAS";
};

export type KasirStudent = {
  profileId: number;
  name: string;
  nis: string;
  rfid: string | null;
  schoolName: string;
  classroomName: string | null;
  savingsBalance: number;
  bills: KasirBill[];
};

export function KasirClient({
  students,
  recentPayments,
  foundationName = "Smart Cendekia",
}: {
  students: KasirStudent[];
  recentPayments: Array<{
    id: number;
    receiptNo: string;
    studentName: string;
    amountPaid: number;
    method: string;
    paidAtLabel: string;
  }>;
  foundationName?: string;
}) {
  const router = useRouter();
  const [keyword, setKeyword] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<number | null>(
    students[0]?.profileId ?? null,
  );
  const [payingBill, setPayingBill] = React.useState<KasirBill | null>(null);
  const [amountPaid, setAmountPaid] = React.useState("");
  const [method, setMethod] = React.useState<
    "TUNAI" | "TRANSFER" | "TABUNGAN" | "QRIS"
  >("TUNAI");
  const [notes, setNotes] = React.useState("");
  const [receipt, setReceipt] =
    React.useState<PaymentActionResult["receipt"] | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const matches = React.useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return students.slice(0, 8);
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.rfid ?? "").toLowerCase().includes(q),
    );
  }, [students, keyword]);

  const selected =
    students.find((s) => s.profileId === selectedId) ?? matches[0] ?? null;

  const openPay = (bill: KasirBill) => {
    const rem = Math.max(0, bill.amount - bill.paidAmount);
    setPayingBill(bill);
    setAmountPaid(String(rem));
    setMethod("TUNAI");
    setNotes("");
  };

  const onPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    startTransition(async () => {
      const res = await processBillPaymentAction({
        billId: payingBill.id,
        amountPaid,
        method,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setPayingBill(null);
        if (res.receipt) setReceipt(res.receipt);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ADMINISTRASI PEMBAYARAN · LOKET KASIR"
        title="Kasir Pembayaran"
        description="Tempelkan kartu RFID atau cari Nama/NIS siswa untuk memproses pembayaran SPP & tagihan."
      />

      {/* Search / RFID Bar */}
      <div className="rounded-2xl border border-border/80 bg-card p-5 ag-card-shadow">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              autoFocus
              type="search"
              aria-label="Scan RFID atau cari nama atau NIS siswa"
              placeholder="Scan kartu RFID atau ketik Nama / NIS siswa..."
              value={keyword}
              onChange={(e) => {
                const v = e.target.value;
                setKeyword(v);
                const exactRfid = students.find(
                  (s) => s.rfid && s.rfid.toLowerCase() === v.trim().toLowerCase(),
                );
                if (exactRfid) setSelectedId(exactRfid.profileId);
              }}
              className="h-11 pl-10 text-sm"
            />
          </div>
          <Badge variant="outline" className="gap-1.5 self-start font-mono text-[11px] md:self-center">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
            Mode Scan Aktif
          </Badge>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {matches.map((s) => {
            const active = selected?.profileId === s.profileId;
            return (
              <button
                key={s.profileId}
                type="button"
                onClick={() => setSelectedId(s.profileId)}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border/80 bg-background/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{s.name}</span>
                <span className="font-mono text-[10px] opacity-80">
                  {s.nis}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Student & Bills */}
      {selected ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="gap-4 py-5 ag-card-shadow lg:col-span-4">
            <CardHeader className="px-5 pb-0">
              <Badge variant="secondary" className="w-fit font-mono text-[10px]">
                {selected.schoolName}
              </Badge>
              <CardTitle className="mt-2 font-display text-lg">
                {selected.name}
              </CardTitle>
              <CardDescription className="font-mono text-xs">
                NIS {selected.nis} · {selected.classroomName ?? "Tanpa Kelas"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 border-t border-border/60 px-5 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <CreditCard className="size-3.5" aria-hidden="true" />
                  Kartu RFID
                </span>
                <span className="font-mono">{selected.rfid ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Saldo Tabungan</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatIdr(selected.savingsBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Total Tunggakan</span>
                <span className="font-mono font-semibold text-destructive">
                  {formatIdr(
                    selected.bills.reduce(
                      (a, b) => a + Math.max(0, b.amount - b.paidAmount),
                      0,
                    ),
                  )}
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow lg:col-span-8">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Tagihan</TableHead>
                  <TableHead className="text-xs">Jatuh Tempo</TableHead>
                  <TableHead className="text-right text-xs">Nominal</TableHead>
                  <TableHead className="text-right text-xs">Sisa</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-right text-xs">Bayar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selected.bills.map((b) => {
                  const rem = Math.max(0, b.amount - b.paidAmount);
                  return (
                    <TableRow key={b.id}>
                      <TableCell className="text-xs font-medium">{b.title}</TableCell>
                      <TableCell className="font-mono text-xs">{b.dueDate}</TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatIdr(b.amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold">
                        {formatIdr(rem)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            b.status === "LUNAS"
                              ? "default"
                              : b.status === "CICILAN"
                                ? "secondary"
                                : "destructive"
                          }
                          className="text-[10px]"
                        >
                          {b.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {b.status !== "LUNAS" ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openPay(b)}
                            className="h-7 gap-1 text-xs"
                          >
                            <Banknote className="size-3.5" aria-hidden="true" />
                            Bayar
                          </Button>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            Lunas
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {selected.bills.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                      Siswa ini belum memiliki tagihan aktif.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
          Siswa tidak ditemukan.
        </div>
      )}

      {/* Recent Payments History */}
      <Card className="gap-3 py-5 ag-card-shadow">
        <CardHeader className="px-5 pb-0">
          <CardTitle className="flex items-center gap-2 font-display text-sm font-semibold">
            <Receipt className="size-4 text-primary" aria-hidden="true" />
            Transaksi Kasir Terbaru
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5">
          <div className="overflow-hidden rounded-lg border border-border/70">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">No. Kwitansi</TableHead>
                  <TableHead className="text-xs">Siswa</TableHead>
                  <TableHead className="text-xs">Metode</TableHead>
                  <TableHead className="text-right text-xs">Nominal</TableHead>
                  <TableHead className="text-right text-xs">Waktu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPayments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.receiptNo}</TableCell>
                    <TableCell className="text-xs font-medium">{p.studentName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {p.method}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-medium">
                      {formatIdr(p.amountPaid)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-[11px] text-muted-foreground">
                      {p.paidAtLabel}
                    </TableCell>
                  </TableRow>
                ))}
                {recentPayments.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                      Belum ada transaksi kasir.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Payment Dialog */}
      <Dialog open={Boolean(payingBill)} onOpenChange={(o) => !o && setPayingBill(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Proses Pembayaran Tagihan</DialogTitle>
            <DialogDescription className="text-xs">
              {selected?.name} · {payingBill?.title}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onPay} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amt" className="text-xs">Nominal Bayar (Rp) *</Label>
              <Input
                id="pay-amt"
                type="number"
                min={1}
                max={payingBill ? payingBill.amount - payingBill.paidAmount : undefined}
                required
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-met" className="text-xs">Metode Pembayaran *</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
                <SelectTrigger id="pay-met"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TUNAI">Tunai (Loket)</SelectItem>
                  <SelectItem value="TRANSFER">Transfer Bank</SelectItem>
                  <SelectItem value="QRIS">QRIS</SelectItem>
                  <SelectItem value="TABUNGAN">
                    Potong Saldo Tabungan ({formatIdr(selected?.savingsBalance ?? 0)})
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-not" className="text-xs">Catatan (Opsional)</Label>
              <Input id="pay-not" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayingBill(null)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Pembayaran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Thermal Receipt Preview Dialog */}
      <Dialog open={Boolean(receipt)} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm">KWITANSI PEMBAYARAN</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {receipt?.receiptNo}
            </DialogDescription>
          </DialogHeader>
          {receipt && (
            <div className="space-y-2 rounded-xl border border-dashed border-border bg-muted/30 p-4 font-mono text-xs">
              <div className="text-center font-semibold uppercase">{foundationName}</div>
              <div className="border-t border-dashed border-border pt-2" />
              <div className="flex justify-between">
                <span>Siswa:</span>
                <span className="font-semibold">{receipt.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span>Tagihan:</span>
                <span>{receipt.billTitle}</span>
              </div>
              <div className="flex justify-between">
                <span>Metode:</span>
                <span>{receipt.method}</span>
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL:</span>
                <span>{formatIdr(receipt.amountPaid)}</span>
              </div>
              <div className="border-t border-dashed border-border pt-2 text-[10px] text-muted-foreground">
                <div>Kasir: {receipt.cashierName}</div>
                <div>Waktu: {receipt.paidAt}</div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReceipt(null)}>Tutup</Button>
            <Button type="button" onClick={() => window.print()} className="gap-1.5">
              <Printer className="size-3.5" aria-hidden="true" />
              Cetak Struk
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
