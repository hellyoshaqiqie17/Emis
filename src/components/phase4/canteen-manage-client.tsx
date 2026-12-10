"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, Loader2, Plus, Power, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCanteenProductAction,
  createCanteenStandAction,
  deleteCanteenProductAction,
  settleCanteenStandAction,
  toggleCanteenStandAction,
  updateCanteenProductStockAction,
} from "@/actions/canteen";
import type { CanteenProduct, CanteenStand, School } from "@/db/schema";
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

export type StandRow = CanteenStand & { schoolName: string };
export type ProductRow = CanteenProduct & { standName: string; schoolName: string };
export type SaleSummaryRow = {
  id: number;
  receiptNo: string;
  standName: string;
  buyerName: string;
  paymentMethod: string;
  totalAmount: number;
  commissionAmount: number;
  netStandAmount: number;
  soldAtLabel: string;
};

export function CanteenManageClient({
  schools,
  stands,
  products,
  sales,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  stands: StandRow[];
  products: ProductRow[];
  sales: SaleSummaryRow[];
}) {
  const router = useRouter();
  const [standOpen, setStandOpen] = React.useState(false);
  const [prodOpen, setProdOpen] = React.useState(false);
  const [settleStand, setSettleStand] = React.useState<StandRow | null>(null);
  const [settleAmount, setSettleAmount] = React.useState("");
  const [settleNotes, setSettleNotes] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const [standName, setStandName] = React.useState("");
  const [ownerName, setOwnerName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [commissionPct, setCommissionPct] = React.useState("10");

  const unitStands = React.useMemo(
    () => stands.filter((s) => String(s.schoolId) === schoolId),
    [stands, schoolId],
  );
  const [prodStandId, setProdStandId] = React.useState(
    unitStands[0] ? String(unitStands[0].id) : "",
  );
  const [sku, setSku] = React.useState("");
  const [prodName, setProdName] = React.useState("");
  const [category, setCategory] = React.useState<"MAKANAN" | "MINUMAN" | "SNACK" | "ATK">("MAKANAN");
  const [price, setPrice] = React.useState("");
  const [stock, setStock] = React.useState("25");

  React.useEffect(() => {
    setProdStandId(unitStands[0] ? String(unitStands[0].id) : "");
  }, [unitStands]);

  const totalRevenue = React.useMemo(
    () => sales.reduce((s, row) => s + row.totalAmount, 0),
    [sales],
  );
  const totalCommission = React.useMemo(
    () => sales.reduce((s, row) => s + row.commissionAmount, 0),
    [sales],
  );
  const totalStandBalance = React.useMemo(
    () => stands.reduce((s, st) => s + st.balance, 0),
    [stands],
  );

  const onCreateStand = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCanteenStandAction({
        schoolId: Number(schoolId),
        name: standName,
        ownerName,
        phone,
        commissionPct: Number(commissionPct) || 10,
      });
      if (res.ok) {
        toast.success(res.message);
        setStandOpen(false);
        setStandName("");
        setOwnerName("");
        setPhone("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCanteenProductAction({
        schoolId: Number(schoolId),
        standId: Number(prodStandId),
        sku,
        name: prodName,
        category,
        price: Number(price),
        stock: Number(stock) || 0,
      });
      if (res.ok) {
        toast.success(res.message);
        setProdOpen(false);
        setSku("");
        setProdName("");
        setPrice("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onSettle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleStand) return;
    startTransition(async () => {
      const res = await settleCanteenStandAction({
        standId: settleStand.id,
        amount: Number(settleAmount),
        notes: settleNotes,
      });
      if (res.ok) {
        toast.success(res.message);
        setSettleStand(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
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
        eyebrow="Bisnis & Koperasi"
        title="Manajemen Dana Kantin"
        description="Kelola mitra stand kantin, katalog menu, bagi hasil komisi, dan pencairan dana penjualan."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
              <Link href="/kantin/masuk">
                <ShoppingBag className="size-3.5" aria-hidden="true" />
                Buka POS Kantin
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStandOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Stand Baru
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setProdOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Tambah Menu
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Total Omzet Kantin</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {formatIdr(totalRevenue)}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Hak Komisi Yayasan</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#047857] dark:text-[#34D399]">
            {formatIdr(totalCommission)}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Saldo Stand Belum Dicairkan</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {formatIdr(totalStandBalance)}
          </div>
        </div>
      </div>

      {/* Stands Table */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="border-b border-border/70 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold">Mitra Stand &amp; Bagi Hasil</h2>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">Stand / Pengelola</TableHead>
                <TableHead className="text-xs">Unit</TableHead>
                <TableHead className="text-xs">Komisi</TableHead>
                <TableHead className="text-right text-xs">Saldo Hak Stand</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stands.map((st) => (
                <TableRow key={st.id}>
                  <TableCell>
                    <div className="font-medium">{st.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {st.ownerName} {st.phone ? `(${st.phone})` : ""}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{st.schoolName}</TableCell>
                  <TableCell className="font-mono text-xs">{st.commissionPct}%</TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatIdr(st.balance)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={
                        st.isActive
                          ? "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                          : "bg-muted text-muted-foreground"
                      }
                    >
                      {st.isActive ? "AKTIF" : "NONAKTIF"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending || st.balance <= 0}
                        onClick={() => {
                          setSettleStand(st);
                          setSettleAmount(String(st.balance));
                          setSettleNotes("");
                        }}
                        className="h-8 gap-1 px-2.5 text-xs"
                      >
                        <Banknote className="size-3.5" aria-hidden="true" />
                        Cairkan
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending}
                        onClick={() => runAction(() => toggleCanteenStandAction(st.id))}
                        aria-label="Ubah status stand"
                      >
                        <Power className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Product Catalog */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="border-b border-border/70 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold">Katalog Menu &amp; Stok</h2>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">SKU</TableHead>
                <TableHead className="text-xs">Nama Menu</TableHead>
                <TableHead className="text-xs">Stand</TableHead>
                <TableHead className="text-xs">Kategori</TableHead>
                <TableHead className="text-right text-xs">Harga</TableHead>
                <TableHead className="text-right text-xs">Stok</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                  <TableCell className="font-medium text-foreground">{p.name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.standName}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">{p.category}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatIdr(p.price)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {p.stock}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          runAction(() => updateCanteenProductStockAction(p.id, p.stock + 10))
                        }
                        className="h-7 px-2 text-[11px]"
                      >
                        +10 Stok
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPending}
                        onClick={() => runAction(() => deleteCanteenProductAction(p.id))}
                        aria-label="Hapus menu"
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

      {/* Recent Sales */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="border-b border-border/70 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold">Transaksi POS Terbaru</h2>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">No. Struk</TableHead>
                <TableHead className="text-xs">Pembeli &amp; Stand</TableHead>
                <TableHead className="text-xs">Metode</TableHead>
                <TableHead className="text-right text-xs">Total</TableHead>
                <TableHead className="text-right text-xs">Komisi</TableHead>
                <TableHead className="text-right text-xs">Waktu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs font-semibold">{s.receiptNo}</TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium">{s.buyerName}</div>
                    <div className="text-[11px] text-muted-foreground">{s.standName}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {s.paymentMethod}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                    {formatIdr(s.totalAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                    {formatIdr(s.commissionAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-[11px] text-muted-foreground">
                    {s.soldAtLabel}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Dialogs */}
      <Dialog open={standOpen} onOpenChange={setStandOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base">Tambah Stand Kantin</DialogTitle>
            <DialogDescription className="text-xs">
              Daftarkan mitra stand beserta persentase komisi bagi hasil yayasan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreateStand} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs">Unit Lembaga</Label>
              <Select value={schoolId} onValueChange={setSchoolId}>
                <SelectTrigger className="h-9 text-xs">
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
              <Label className="text-xs">Nama Stand</Label>
              <Input
                value={standName}
                onChange={(e) => setStandName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Nama Pengelola</Label>
                <Input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">No. HP / WA</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Komisi Yayasan (%)</Label>
              <Input
                type="number"
                min={0}
                max={50}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setStandOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Stand
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={prodOpen} onOpenChange={setProdOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base">Tambah Menu Kantin</DialogTitle>
            <DialogDescription className="text-xs">
              Menu akan langsung muncul pada kasir POS Kantin.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreateProduct} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Unit Lembaga</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger className="h-9 text-xs">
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
                <Label className="text-xs">Stand Pemilik</Label>
                <Select value={prodStandId} onValueChange={setProdStandId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih stand" />
                  </SelectTrigger>
                  <SelectContent>
                    {unitStands.map((st) => (
                      <SelectItem key={st.id} value={String(st.id)}>
                        {st.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">SKU</Label>
                <Input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="KNT-07"
                  required
                  className="h-9 font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Nama Menu</Label>
                <Input
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Kategori</Label>
                <Select
                  value={category}
                  onValueChange={(v) =>
                    setCategory(v as "MAKANAN" | "MINUMAN" | "SNACK" | "ATK")
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MAKANAN">Makanan</SelectItem>
                    <SelectItem value="MINUMAN">Minuman</SelectItem>
                    <SelectItem value="SNACK">Snack</SelectItem>
                    <SelectItem value="ATK">ATK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Harga (Rp)</Label>
                <Input
                  type="number"
                  min={500}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Stok Awal</Label>
                <Input
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setProdOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending || !prodStandId}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Menu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(settleStand)}
        onOpenChange={(open) => {
          if (!open) setSettleStand(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Cairkan Dana Stand
            </DialogTitle>
            <DialogDescription className="text-xs">
              {settleStand?.name} (Saldo tersedia {formatIdr(settleStand?.balance ?? 0)})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSettle} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs">Nominal Pencairan (Rp)</Label>
              <Input
                type="number"
                min={1}
                max={settleStand?.balance ?? undefined}
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                required
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Catatan</Label>
              <Input
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
                placeholder="Pencairan hasil jual mingguan"
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setSettleStand(null)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Proses Pencairan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
