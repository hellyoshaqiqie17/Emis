"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Archive, Boxes, Loader2, Plus, RotateCcw, Wrench } from "lucide-react";
import { toast } from "sonner";
import {
  createAssetAction,
  toggleAssetDeleteAction,
  updateAssetConditionAction,
} from "@/actions/library-assets";
import type { Asset, AssetCategory, School } from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import {
  ASSET_CONDITION_LABEL,
  ASSET_CONDITIONS,
  type AssetCondition,
  FUNDING_SOURCES,
} from "@/lib/phase5-helpers";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function AssetsInventoryClient({
  schools,
  categories,
  assets,
}: {
  schools: School[];
  categories: AssetCategory[];
  assets: Asset[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [viewTab, setViewTab] = React.useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const [search, setSearch] = React.useState("");
  const [condFilter, setCondFilter] = React.useState("ALL");

  const [open, setOpen] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [inventoryNo, setInventoryNo] = React.useState("");
  const [name, setName] = React.useState("");
  const [fundingSource, setFundingSource] =
    React.useState<(typeof FUNDING_SOURCES)[number]>("YAYASAN");
  const [location, setLocation] = React.useState("");
  const [condition, setCondition] = React.useState<AssetCondition>("BAIK");
  const [quantity, setQuantity] = React.useState("1");
  const [unitPrice, setUnitPrice] = React.useState("0");
  const [acquiredDate, setAcquiredDate] = React.useState(todayIsoDate());

  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const activeAssets = React.useMemo(() => assets.filter((a) => !a.isDeleted), [assets]);
  const archivedAssets = React.useMemo(() => assets.filter((a) => a.isDeleted), [assets]);

  const kpi = React.useMemo(() => {
    const totalUnits = activeAssets.reduce((s, a) => s + a.quantity, 0);
    const valuation = activeAssets.reduce((s, a) => s + a.quantity * a.unitPrice, 0);
    const damagedOrService = activeAssets.filter((a) => a.condition !== "BAIK").length;
    return { items: activeAssets.length, totalUnits, valuation, damagedOrService };
  }, [activeAssets]);

  const filtered = React.useMemo(() => {
    const base = viewTab === "ACTIVE" ? activeAssets : archivedAssets;
    const q = search.trim().toLowerCase();
    return base.filter((a) => {
      if (condFilter !== "ALL" && a.condition !== condFilter) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.inventoryNo.toLowerCase().includes(q) &&
        !a.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [viewTab, activeAssets, archivedAssets, condFilter, search]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAssetAction({
        schoolId: Number(schoolId),
        categoryId: categoryId !== "NONE" ? Number(categoryId) : null,
        inventoryNo,
        name,
        fundingSource,
        location,
        condition,
        quantity: Number(quantity) || 1,
        unitPrice: Number(unitPrice) || 0,
        acquiredDate,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setInventoryNo("");
      setName("");
      setLocation("");
      setQuantity("1");
      setUnitPrice("0");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sarana Prasarana"
        title="Inventaris Aset"
        description="Registrasi barang inventaris sekolah, lokasi ruangan, sumber dana, kondisi fisik, serta arsip penghapusan aset."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Aset
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Jenis Aset Aktif
              <Boxes className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {kpi.items} <span className="text-sm font-normal text-muted-foreground">({kpi.totalUnits} unit)</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Valuasi Aset
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{formatIdr(kpi.valuation)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Butuh Perbaikan / Servis
              <Wrench className="h-4 w-4 text-amber-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {kpi.damagedOrService}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Arsip / Dihapus Sementara
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{archivedAssets.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              value={viewTab}
              onValueChange={(v) => setViewTab(v as "ACTIVE" | "ARCHIVED")}
            >
              <TabsList>
                <TabsTrigger value="ACTIVE">Aset Aktif ({activeAssets.length})</TabsTrigger>
                <TabsTrigger value="ARCHIVED">Arsip ({archivedAssets.length})</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                placeholder="Cari nomor inventaris, barang, lokasi..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="sm:w-64"
              />
              <Select value={condFilter} onValueChange={setCondFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue placeholder="Filter kondisi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Kondisi</SelectItem>
                  {ASSET_CONDITIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {ASSET_CONDITION_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No. Inventaris</TableHead>
                  <TableHead>Nama Barang & Kategori</TableHead>
                  <TableHead>Lokasi & Sumber</TableHead>
                  <TableHead className="text-right">Qty & Nilai</TableHead>
                  <TableHead>Kondisi</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada data aset pada tab ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <div className="font-mono text-xs">{a.inventoryNo}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatShortDate(a.acquiredDate)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{a.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {a.categoryId ? catMap.get(a.categoryId) ?? "Umum" : "Umum"} -{" "}
                          {schoolMap.get(a.schoolId) ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{a.location}</div>
                        <Badge variant="outline" className="mt-1 text-[10px]">
                          {a.fundingSource}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        <div className="font-medium">{a.quantity} unit</div>
                        <div className="text-muted-foreground">
                          {formatIdr(a.quantity * a.unitPrice)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={a.condition}
                          disabled={isPending || a.isDeleted}
                          onValueChange={(val) =>
                            startTransition(async () => {
                              const r = await updateAssetConditionAction(
                                a.id,
                                val as AssetCondition,
                              );
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-36 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ASSET_CONDITIONS.map((c) => (
                              <SelectItem key={c} value={c}>
                                {ASSET_CONDITION_LABEL[c]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const r = await toggleAssetDeleteAction(a.id);
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          {a.isDeleted ? (
                            <>
                              <RotateCcw className="mr-1 h-3.5 w-3.5" />
                              Pulihkan
                            </>
                          ) : (
                            <>
                              <Archive className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
                              Arsipkan
                            </>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrasi Aset Inventaris</DialogTitle>
            <DialogDescription>
              Kosongkan nomor inventaris jika ingin sistem membuat kode otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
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
                <Label>Kategori Aset</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Umum</SelectItem>
                    {categories
                      .filter((c) => c.schoolId === Number(schoolId))
                      .map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Barang / Aset</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>No. Inventaris (Opsional)</Label>
                <Input
                  value={inventoryNo}
                  onChange={(e) => setInventoryNo(e.target.value)}
                  placeholder="Otomatis: INV-YYYY-..."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Lokasi Ruangan</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Contoh: Lab Komputer 1"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Sumber Pendanaan</Label>
                <Select
                  value={fundingSource}
                  onValueChange={(v) =>
                    setFundingSource(v as (typeof FUNDING_SOURCES)[number])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FUNDING_SOURCES.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
              <div className="space-y-1.5">
                <Label>Harga Satuan (Rp)</Label>
                <Input
                  type="number"
                  min={0}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Kondisi Awal</Label>
                <Select
                  value={condition}
                  onValueChange={(v) => setCondition(v as AssetCondition)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ASSET_CONDITIONS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Tgl Perolehan</Label>
                <Input
                  type="date"
                  value={acquiredDate}
                  onChange={(e) => setAcquiredDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Aset
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
