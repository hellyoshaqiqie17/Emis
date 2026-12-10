"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { createCashTransactionAction } from "@/actions/accounting";
import type { ChartOfAccount, School } from "@/db/schema";
import { isCashAccount, type JournalWithLines } from "@/lib/accounting-math";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function CashBookClient({
  schools,
  accounts,
  journals,
  isGlobalUser,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  accounts: ChartOfAccount[];
  journals: JournalWithLines[];
  isGlobalUser: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"OUT" | "IN">("OUT");
  const [schoolScope, setSchoolScope] = React.useState(
    isGlobalUser ? "GLOBAL" : schools[0] ? String(schools[0].id) : "",
  );
  const [entryDate, setEntryDate] = React.useState(todayIsoDate());
  const cashAccounts = React.useMemo(
    () => accounts.filter((a) => a.isActive && isCashAccount(a)),
    [accounts],
  );
  const counterAccounts = React.useMemo(
    () => accounts.filter((a) => a.isActive && !isCashAccount(a)),
    [accounts],
  );

  const [cashAccountId, setCashAccountId] = React.useState(
    cashAccounts[0] ? String(cashAccounts[0].id) : "",
  );
  const [counterAccountId, setCounterAccountId] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const filteredCounter = React.useMemo(() => {
    const preferred =
      mode === "OUT"
        ? counterAccounts.filter((a) => a.accountType === "BEBAN" || a.accountType === "ASET" || a.accountType === "KEWAJIBAN")
        : counterAccounts.filter((a) => a.accountType === "PENDAPATAN" || a.accountType === "MODAL" || a.accountType === "KEWAJIBAN");
    return preferred.length > 0 ? preferred : counterAccounts;
  }, [counterAccounts, mode]);

  React.useEffect(() => {
    setCounterAccountId(filteredCounter[0] ? String(filteredCounter[0].id) : "");
  }, [filteredCounter]);

  const cashJournals = React.useMemo(
    () =>
      journals.filter(
        (j) =>
          j.sourceType === "CASH_IN" ||
          j.sourceType === "CASH_OUT" ||
          j.sourceType === "CANTEEN",
      ),
    [journals],
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCashTransactionAction({
        schoolId: schoolScope === "GLOBAL" ? null : Number(schoolScope),
        mode,
        entryDate,
        cashAccountId: Number(cashAccountId),
        counterAccountId: Number(counterAccountId),
        amount: Number(amount),
        description,
        reference,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setAmount("");
      setDescription("");
      setReference("");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Transaksi Kas Operasional"
        description="Catat pemasukan maupun pengeluaran kas dan bank dengan pembuatan jurnal akuntansi otomatis."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={onSubmit}
          className="space-y-4 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-5"
        >
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={mode === "OUT" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("OUT")}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
              PENGELUARAN
            </Button>
            <Button
              type="button"
              variant={mode === "IN" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("IN")}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <ArrowDownLeft className="size-3.5" aria-hidden="true" />
              PEMASUKAN
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal Transaksi</Label>
              <Input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Cakupan Lembaga</Label>
              <Select value={schoolScope} onValueChange={setSchoolScope}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isGlobalUser && <SelectItem value="GLOBAL">Yayasan (Global)</SelectItem>}
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">
              {mode === "OUT" ? "Sumber Dana (Kas / Bank)" : "Masuk Ke (Kas / Bank)"}
            </Label>
            <Select value={cashAccountId} onValueChange={setCashAccountId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih kas/bank" />
              </SelectTrigger>
              <SelectContent>
                {cashAccounts.map((acc) => (
                  <SelectItem key={acc.id} value={String(acc.id)}>
                    {acc.code} - {acc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">
              {mode === "OUT" ? "Akun Beban / Tujuan" : "Akun Pendapatan / Sumber"}
            </Label>
            <Select value={counterAccountId} onValueChange={setCounterAccountId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih akun lawan" />
              </SelectTrigger>
              <SelectContent>
                {filteredCounter.map((acc) => (
                  <SelectItem key={acc.id} value={String(acc.id)}>
                    {acc.code} - {acc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Nominal (Rp)</Label>
              <Input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500000"
                required
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">No. Referensi (Opsional)</Label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="KW-001"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Keterangan Transaksi</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Pembayaran tagihan listrik bulanan"
              required
              className="h-9 text-xs"
            />
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={isPending || !cashAccountId || !counterAccountId}
            className="h-10 w-full gap-1.5 rounded-lg text-xs"
          >
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" aria-hidden="true" />
            )}
            {mode === "OUT" ? "SIMPAN PENGELUARAN" : "SIMPAN PEMASUKAN"}
          </Button>
        </form>

        <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow lg:col-span-7">
          <div className="border-b border-border/70 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Riwayat Buku Kas (In / Out)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Tanggal / No</TableHead>
                  <TableHead className="text-xs">Keterangan</TableHead>
                  <TableHead className="text-xs">Jenis</TableHead>
                  <TableHead className="text-right text-xs">Nominal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cashJournals.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Belum ada transaksi buku kas tercatat.
                    </TableCell>
                  </TableRow>
                ) : (
                  cashJournals.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell className="font-mono text-[11px]">
                        <div className="font-semibold text-foreground">{j.journalNo}</div>
                        <div className="text-muted-foreground">{j.entryDate}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium text-foreground">{j.description}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {j.schoolName} {j.reference ? `· Ref: ${j.reference}` : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={
                            j.sourceType === "CASH_OUT"
                              ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                          }
                        >
                          {j.sourceType === "CASH_OUT" ? "KELUAR" : "MASUK"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                        {formatIdr(j.totalAmount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
}
