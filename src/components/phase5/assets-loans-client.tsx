"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  checkoutAssetLoanAction,
  returnAssetLoanAction,
} from "@/actions/library-assets";
import type { Asset, AssetLoan, School } from "@/db/schema";
import { formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { addDaysIso } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function AssetsLoansClient({
  schools,
  assets,
  loans,
}: {
  schools: School[];
  assets: Asset[];
  loans: AssetLoan[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [assetId, setAssetId] = React.useState("");
  const [borrowerName, setBorrowerName] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [loanDate, setLoanDate] = React.useState(todayIsoDate());
  const [expectedReturnDate, setExpectedReturnDate] = React.useState(
    addDaysIso(todayIsoDate(), 3),
  );
  const [purpose, setPurpose] = React.useState("");

  const assetMap = React.useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const activeQtyByAsset = React.useMemo(() => {
    const map = new Map<number, number>();
    for (const l of loans) {
      if (l.status === "DIPINJAM") {
        map.set(l.assetId, (map.get(l.assetId) ?? 0) + l.quantity);
      }
    }
    return map;
  }, [loans]);

  const availableAssets = React.useMemo(
    () =>
      assets
        .filter((a) => !a.isDeleted && a.schoolId === Number(schoolId))
        .map((a) => ({
          ...a,
          remaining: Math.max(0, a.quantity - (activeQtyByAsset.get(a.id) ?? 0)),
        }))
        .filter((a) => a.remaining > 0),
    [assets, schoolId, activeQtyByAsset],
  );

  const onCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await checkoutAssetLoanAction({
        schoolId: Number(schoolId),
        assetId: Number(assetId),
        borrowerName,
        quantity: Number(quantity) || 1,
        loanDate,
        expectedReturnDate,
        purpose,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setAssetId("");
      setBorrowerName("");
      setPurpose("");
      router.refresh();
    });
  };

  const onReturn = (id: number) => {
    startTransition(async () => {
      const res = await returnAssetLoanAction(id);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sarana Prasarana"
        title="Peminjaman Barang"
        description="Pantau peminjaman peralatan kelas, proyektor, audio, serta status pengembalian antar guru atau kegiatan."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Pinjam Barang
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Barang</TableHead>
                  <TableHead>Peminjam & Keperluan</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Tgl Pinjam</TableHead>
                  <TableHead>Rencana Kembali</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loans.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada riwayat peminjaman barang sarpras.
                    </TableCell>
                  </TableRow>
                ) : (
                  loans.map((l) => {
                    const asset = assetMap.get(l.assetId);
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="font-medium">{asset?.name ?? `Aset #${l.assetId}`}</div>
                          <div className="font-mono text-xs text-muted-foreground">
                            {asset?.inventoryNo ?? "-"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{l.borrowerName}</div>
                          <div className="text-xs text-muted-foreground">
                            {l.purpose ?? "Penggunaan kegiatan unit"}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {l.quantity} unit
                        </TableCell>
                        <TableCell className="text-xs">{formatShortDate(l.loanDate)}</TableCell>
                        <TableCell className="text-xs">
                          {formatShortDate(l.expectedReturnDate)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={l.status === "KEMBALI" ? "default" : "secondary"}>
                            {l.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {l.status === "DIPINJAM" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => onReturn(l.id)}
                            >
                              <RotateCcw className="mr-1 h-3.5 w-3.5" />
                              Kembalikan
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {l.returnedDate ? formatShortDate(l.returnedDate) : "-"}
                            </span>
                          )}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Form Peminjaman Barang Sarpras</DialogTitle>
            <DialogDescription>
              Hanya menampilkan barang dengan sisa unit tersedia untuk dipinjam.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCheckout} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Unit Sekolah</Label>
              <Select
                value={schoolId}
                onValueChange={(v) => {
                  setSchoolId(v);
                  setAssetId("");
                }}
              >
                <SelectTrigger>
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
            </div>

            <div className="space-y-1.5">
              <Label>Barang Inventaris</Label>
              <Select value={assetId} onValueChange={setAssetId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih barang" />
                </SelectTrigger>
                <SelectContent>
                  {availableAssets.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.name} (Tersedia: {a.remaining} unit)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Peminjam / Penanggung Jawab</Label>
                <Input
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jumlah Unit</Label>
                <Input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tanggal Pinjam</Label>
                <Input
                  type="date"
                  value={loanDate}
                  onChange={(e) => setLoanDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rencana Kembali</Label>
                <Input
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Keperluan / Kegiatan</Label>
              <Input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Contoh: Rapat Komite Aula Utama"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending || !assetId}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Catat Peminjaman
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
