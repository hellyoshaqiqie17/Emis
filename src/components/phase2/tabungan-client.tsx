"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Loader2, PiggyBank } from "lucide-react";
import { toast } from "sonner";
import { processSavingsAction } from "@/actions/finance";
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
import { Textarea } from "@/components/ui/textarea";

export type SavingsStudentRow = {
  profileId: number;
  name: string;
  nis: string;
  schoolName: string;
  classroomName: string | null;
  savingsBalance: number;
};

export type SavingsTxRow = {
  id: number;
  studentName: string;
  type: "SETOR" | "TARIK";
  amount: number;
  balanceAfter: number;
  notes: string | null;
  timeLabel: string;
};

export function TabunganClient({
  students,
  transactions,
}: {
  students: SavingsStudentRow[];
  transactions: SavingsTxRow[];
}) {
  const router = useRouter();
  const [studentProfileId, setStudentProfileId] = React.useState(
    students[0] ? String(students[0].profileId) : "",
  );
  const [type, setType] = React.useState<"SETOR" | "TARIK">("SETOR");
  const [amount, setAmount] = React.useState("50000");
  const [notes, setNotes] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await processSavingsAction({
        studentProfileId,
        type,
        amount,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setNotes("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MANAJEMEN KEUANGAN · TABUNGAN SISWA"
        title="Tabungan Siswa"
        description="Kelola simpanan dan penarikan uang saku siswa (dapat digunakan langsung di Kasir SPP & POS Kantin)."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-4">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <PiggyBank className="size-4 text-primary" aria-hidden="true" />
              Transaksi Cepat
            </CardTitle>
            <CardDescription className="text-xs">
              Input setor tunai atau penarikan saldo tabungan nasabah.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tb-st" className="text-xs">Nasabah (Siswa) *</Label>
                <Select value={studentProfileId} onValueChange={setStudentProfileId}>
                  <SelectTrigger id="tb-st"><SelectValue placeholder="-- Pilih Siswa --" /></SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s.profileId} value={String(s.profileId)}>
                        {s.name} ({formatIdr(s.savingsBalance)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Jenis Transaksi *</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={type === "SETOR" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setType("SETOR")}
                    className="gap-1.5 text-xs"
                  >
                    <ArrowDownLeft className="size-3.5" aria-hidden="true" />
                    Menabung (Setor)
                  </Button>
                  <Button
                    type="button"
                    variant={type === "TARIK" ? "destructive" : "outline"}
                    size="sm"
                    onClick={() => setType("TARIK")}
                    className="gap-1.5 text-xs"
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    Penarikan
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tb-amt" className="text-xs">Nominal (Rp) *</Label>
                <Input
                  id="tb-amt"
                  type="number"
                  min={100}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tb-not" className="text-xs">Keterangan (Opsional)</Label>
                <Textarea id="tb-not" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Uang saku bulanan / penarikan jajan" />
              </div>

              <Button type="submit" disabled={isPending || !studentProfileId} className="w-full gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Proses Transaksi
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Nasabah</TableHead>
                  <TableHead className="text-xs">Kelas &amp; Lembaga</TableHead>
                  <TableHead className="text-right text-xs">Saldo Total</TableHead>
                  <TableHead className="text-right text-xs">Pilih</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => (
                  <TableRow key={s.profileId}>
                    <TableCell>
                      <div className="text-xs font-medium">{s.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        NIS {s.nis}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {s.classroomName ?? "—"} · {s.schoolName}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatIdr(s.savingsBalance)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setStudentProfileId(String(s.profileId))}
                      >
                        Transaksi
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {students.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                      Belum ada nasabah siswa aktif.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <Card className="gap-3 py-5 ag-card-shadow">
            <CardHeader className="px-5 pb-0">
              <CardTitle className="font-display text-sm font-semibold">
                Mutasi Tabungan Terbaru
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <div className="space-y-2">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-medium">{tx.studentName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {tx.notes ?? "Transaksi tabungan"} · {tx.timeLabel}
                      </div>
                    </div>
                    <div className="text-right">
                      <Badge
                        variant={tx.type === "SETOR" ? "default" : "destructive"}
                        className="font-mono text-[10px]"
                      >
                        {tx.type === "SETOR" ? "+" : "-"} {formatIdr(tx.amount)}
                      </Badge>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        Saldo: {formatIdr(tx.balanceAfter)}
                      </div>
                    </div>
                  </div>
                ))}
                {transactions.length === 0 && (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Belum ada mutasi tabungan.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
