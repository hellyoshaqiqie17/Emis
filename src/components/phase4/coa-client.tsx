"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCoaAccountAction,
  deleteCoaAccountAction,
  toggleCoaAccountAction,
} from "@/actions/accounting";
import type { AccountBalanceRow } from "@/lib/accounting-math";
import { formatIdr } from "@/lib/format";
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

export function CoaClient({ accounts }: { accounts: AccountBalanceRow[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("ALL");
  const [isPending, startTransition] = React.useTransition();

  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [accountType, setAccountType] = React.useState<
    "ASET" | "KEWAJIBAN" | "MODAL" | "PENDAPATAN" | "BEBAN"
  >("ASET");
  const [normalBalance, setNormalBalance] = React.useState<"DEBIT" | "KREDIT">("DEBIT");
  const [reportGroup, setReportGroup] = React.useState<"NERACA" | "LABA_RUGI">("NERACA");
  const [openingBalance, setOpeningBalance] = React.useState("0");

  const onTypeChange = (
    v: "ASET" | "KEWAJIBAN" | "MODAL" | "PENDAPATAN" | "BEBAN",
  ) => {
    setAccountType(v);
    if (v === "ASET" || v === "BEBAN") {
      setNormalBalance("DEBIT");
    } else {
      setNormalBalance("KREDIT");
    }
    if (v === "PENDAPATAN" || v === "BEBAN") {
      setReportGroup("LABA_RUGI");
    } else {
      setReportGroup("NERACA");
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (typeFilter !== "ALL" && a.accountType !== typeFilter) return false;
      if (q && !a.code.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [accounts, search, typeFilter]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCoaAccountAction({
        code,
        name,
        accountType,
        normalBalance,
        reportGroup,
        openingBalance: Number(openingBalance) || 0,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setCode("");
      setName("");
      setOpeningBalance("0");
      router.refresh();
    });
  };

  const runAction = (fn: () => Promise<{ ok: boolean; message: string }>) => {
    startTransition(async () => {
      const res = await fn();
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
        title="Master Akun (CoA)"
        description="Kelola daftar perkiraan standar akuntansi yayasan beserta posisi normal, klasifikasi laporan, dan saldo awal."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Tambah Akun
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 w-48 text-xs">
            <SelectValue placeholder="Filter kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Kategori</SelectItem>
            <SelectItem value="ASET">ASET</SelectItem>
            <SelectItem value="KEWAJIBAN">KEWAJIBAN</SelectItem>
            <SelectItem value="MODAL">MODAL</SelectItem>
            <SelectItem value="PENDAPATAN">PENDAPATAN</SelectItem>
            <SelectItem value="BEBAN">BEBAN</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Cari kode atau nama akun..."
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
                <TableHead className="text-xs">Kode</TableHead>
                <TableHead className="text-xs">Nama Akun</TableHead>
                <TableHead className="text-xs">Kategori</TableHead>
                <TableHead className="text-xs">Posisi Normal</TableHead>
                <TableHead className="text-xs">Laporan</TableHead>
                <TableHead className="text-right text-xs">Saldo Awal</TableHead>
                <TableHead className="text-right text-xs">Saldo Berjalan</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((acc) => (
                <TableRow key={acc.id}>
                  <TableCell className="font-mono text-xs font-semibold">
                    {acc.code}
                  </TableCell>
                  <TableCell>
                    <div className="text-xs font-medium text-foreground">{acc.name}</div>
                    {!acc.isActive && (
                      <Badge variant="outline" className="mt-0.5 text-[10px]">
                        NONAKTIF
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {acc.accountType}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {acc.normalBalance}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {acc.reportGroup}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatIdr(acc.openingBalance)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatIdr(acc.closingBalance)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending}
                        onClick={() => runAction(() => toggleCoaAccountAction(acc.id))}
                        aria-label={acc.isActive ? "Nonaktifkan akun" : "Aktifkan akun"}
                      >
                        <Power className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending}
                        onClick={() => runAction(() => deleteCoaAccountAction(acc.id))}
                        aria-label="Hapus akun"
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Tambah Akun Perkiraan (CoA)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Gunakan format kode berjenjang seperti 1-103, 4-107, atau 5-103.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Kode Akun</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="5-103"
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Nama Akun</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Beban Alat Tulis Kantor"
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Kategori</Label>
                <Select
                  value={accountType}
                  onValueChange={(v) =>
                    onTypeChange(
                      v as "ASET" | "KEWAJIBAN" | "MODAL" | "PENDAPATAN" | "BEBAN",
                    )
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ASET">ASET</SelectItem>
                    <SelectItem value="KEWAJIBAN">KEWAJIBAN</SelectItem>
                    <SelectItem value="MODAL">MODAL</SelectItem>
                    <SelectItem value="PENDAPATAN">PENDAPATAN</SelectItem>
                    <SelectItem value="BEBAN">BEBAN</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Posisi Normal</Label>
                <Select
                  value={normalBalance}
                  onValueChange={(v) => setNormalBalance(v as "DEBIT" | "KREDIT")}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DEBIT">DEBIT</SelectItem>
                    <SelectItem value="KREDIT">KREDIT</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Laporan</Label>
                <Select
                  value={reportGroup}
                  onValueChange={(v) => setReportGroup(v as "NERACA" | "LABA_RUGI")}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NERACA">NERACA</SelectItem>
                    <SelectItem value="LABA_RUGI">LABA_RUGI</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Saldo Awal (Rp)</Label>
              <Input
                type="number"
                min={0}
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Akun
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
