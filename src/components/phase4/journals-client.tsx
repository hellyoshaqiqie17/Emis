"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createManualJournalAction,
  deleteJournalAction,
} from "@/actions/accounting";
import type { ChartOfAccount, School } from "@/db/schema";
import type { JournalWithLines } from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

type DraftLine = {
  accountId: string;
  debit: string;
  credit: string;
};

export function JournalsClient({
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
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const activeAccounts = React.useMemo(
    () => accounts.filter((a) => a.isActive),
    [accounts],
  );
  const [schoolScope, setSchoolScope] = React.useState(
    isGlobalUser ? "GLOBAL" : schools[0] ? String(schools[0].id) : "",
  );
  const [entryDate, setEntryDate] = React.useState(todayIsoDate());
  const [description, setDescription] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [lines, setLines] = React.useState<DraftLine[]>([
    { accountId: activeAccounts[0] ? String(activeAccounts[0].id) : "", debit: "100000", credit: "0" },
    { accountId: activeAccounts[1] ? String(activeAccounts[1].id) : "", debit: "0", credit: "100000" },
  ]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return journals.filter((j) => {
      if (unitFilter !== "ALL" && String(j.schoolId ?? "") !== unitFilter) {
        return false;
      }
      if (
        q &&
        !j.journalNo.toLowerCase().includes(q) &&
        !j.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [journals, unitFilter, search]);

  const totals = React.useMemo(() => {
    const debit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const credit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    return { debit, credit, balanced: debit > 0 && debit === credit };
  }, [lines]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createManualJournalAction({
        schoolId: schoolScope === "GLOBAL" ? null : Number(schoolScope),
        entryDate,
        description,
        reference,
        lines: lines.map((l) => ({
          accountId: Number(l.accountId),
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
        })),
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setDescription("");
      setReference("");
      router.refresh();
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteJournalAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart Accounting"
        title="Jurnal Umum"
        description="Daftar entri jurnal berpasangan (Debit = Kredit) lintas operasional kas maupun penyesuaian manual."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
              <Link href="/keuangan/akuntansi/coa">
                <BookOpen className="size-3.5" aria-hidden="true" />
                Master Akun
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Tambah Jurnal
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Select value={unitFilter} onValueChange={setUnitFilter}>
          <SelectTrigger className="h-9 w-52 text-xs">
            <SelectValue placeholder="Filter unit" />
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
        <Input
          placeholder="Cari nomor atau uraian jurnal..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-xs text-xs"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">Tanggal</TableHead>
                <TableHead className="text-xs">No. Transaksi</TableHead>
                <TableHead className="text-xs">Deskripsi &amp; Rincian Akun</TableHead>
                <TableHead className="text-xs">Referensi</TableHead>
                <TableHead className="text-right text-xs">Total Nominal</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada entri jurnal yang cocok dengan filter.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((j) => (
                  <TableRow key={j.id} className="align-top">
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {j.entryDate}
                    </TableCell>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold text-foreground">
                        {j.journalNo}
                      </div>
                      <Badge variant="outline" className="mt-1 text-[10px]">
                        {j.sourceType}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold text-foreground">
                        {j.description}
                      </div>
                      <div className="mt-2 space-y-1 border-l-2 border-border pl-2.5">
                        {j.lines.map((l) => (
                          <div
                            key={l.id}
                            className="flex items-center justify-between gap-4 text-[11px]"
                          >
                            <span className={l.credit > 0 ? "pl-4 text-muted-foreground" : "text-foreground"}>
                              <span className="font-mono">{l.accountCode}</span> {l.accountName}
                            </span>
                            <span className="shrink-0 font-mono tabular-nums">
                              {l.debit > 0 ? `D ${formatIdr(l.debit)}` : `K ${formatIdr(l.credit)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{j.reference ?? "-"}</div>
                      <div className="text-[11px]">{j.schoolName}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatIdr(j.totalAmount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending}
                        onClick={() => onDelete(j.id)}
                        aria-label="Hapus jurnal"
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Buat Jurnal Umum Manual
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pastikan jumlah total Debit sama dengan total Kredit sebelum memposting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Tanggal</Label>
                <Input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Unit Lembaga</Label>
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
              <div className="space-y-1.5">
                <Label className="text-xs">Referensi (Opsional)</Label>
                <Input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="ADJ-01"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Deskripsi Jurnal</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Penyesuaian biaya akhir bulan"
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-border/80 bg-muted/30 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Baris Akun Debit / Kredit</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { accountId: activeAccounts[0] ? String(activeAccounts[0].id) : "", debit: "0", credit: "0" },
                    ])
                  }
                  className="h-7 gap-1 px-2 text-xs"
                >
                  <Plus className="size-3" aria-hidden="true" />
                  Baris
                </Button>
              </div>
              {lines.map((line, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Select
                      value={line.accountId}
                      onValueChange={(v) =>
                        setLines((prev) =>
                          prev.map((row, idx) => (idx === i ? { ...row, accountId: v } : row)),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 bg-card text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {activeAccounts.map((acc) => (
                          <SelectItem key={acc.id} value={String(acc.id)}>
                            {acc.code} - {acc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    value={line.debit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, debit: e.target.value } : row)),
                      )
                    }
                    placeholder="Debit"
                    className="h-8 bg-card font-mono text-xs sm:col-span-3"
                  />
                  <Input
                    type="number"
                    min={0}
                    value={line.credit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, credit: e.target.value } : row)),
                      )
                    }
                    placeholder="Kredit"
                    className="h-8 bg-card font-mono text-xs sm:col-span-3"
                  />
                </div>
              ))}
              <div className="flex justify-between border-t border-border/70 pt-2 font-mono text-xs">
                <span>
                  Debit: {formatIdr(totals.debit)} | Kredit: {formatIdr(totals.credit)}
                </span>
                <span
                  className={
                    totals.balanced
                      ? "font-semibold text-[#047857] dark:text-[#34D399]"
                      : "font-semibold text-destructive"
                  }
                >
                  {totals.balanced ? "SEIMBANG" : "BELUM SEIMBANG"}
                </span>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending || !totals.balanced}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Posting Jurnal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
