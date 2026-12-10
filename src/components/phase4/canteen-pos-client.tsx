"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Printer,
  ShoppingCart,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { checkoutCanteenSaleAction } from "@/actions/canteen";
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

export type PosStudent = {
  profileId: number;
  schoolId: number;
  name: string;
  nis: string;
  rfid: string | null;
  savingsBalance: number;
};

type CartItem = {
  productId: number;
  name: string;
  price: number;
  maxStock: number;
  qty: number;
};

export function CanteenPosClient({
  schools,
  stands,
  products,
  students,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  stands: Pick<CanteenStand, "id" | "schoolId" | "name" | "isActive">[];
  products: CanteenProduct[];
  students: PosStudent[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    stands[0] ? String(stands[0].schoolId) : schools[0] ? String(schools[0].id) : "",
  );
  const [standFilter, setStandFilter] = React.useState("ALL");
  const [catFilter, setCatFilter] = React.useState("ALL");
  const [search, setSearch] = React.useState("");
  const [cart, setCart] = React.useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = React.useState<"TUNAI" | "QRIS" | "TABUNGAN">("TUNAI");
  const [studentQuery, setStudentQuery] = React.useState("");
  const [selectedStudentId, setSelectedStudentId] = React.useState("");
  const [buyerName, setBuyerName] = React.useState("Pembeli Umum");
  const [receiptInfo, setReceiptInfo] = React.useState<{
    receiptNo: string;
    total: number;
    method: string;
    buyer: string;
    items: CartItem[];
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const unitStands = React.useMemo(
    () => stands.filter((s) => s.isActive && String(s.schoolId) === schoolId),
    [stands, schoolId],
  );
  const unitStudents = React.useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (String(st.schoolId) !== schoolId) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        (st.rfid ?? "").toLowerCase().includes(q)
      );
    });
  }, [students, schoolId, studentQuery]);

  React.useEffect(() => {
    setStandFilter("ALL");
    setCart([]);
    setSelectedStudentId(unitStudents[0] ? String(unitStudents[0].profileId) : "");
  }, [schoolId]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (unitStudents.length > 0 && !unitStudents.some((s) => String(s.profileId) === selectedStudentId)) {
      setSelectedStudentId(String(unitStudents[0].profileId));
    }
  }, [unitStudents, selectedStudentId]);

  const filteredProducts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive || String(p.schoolId) !== schoolId) return false;
      if (standFilter !== "ALL" && String(p.standId) !== standFilter) return false;
      if (catFilter !== "ALL" && p.category !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, schoolId, standFilter, catFilter, search]);

  const standMap = React.useMemo(
    () => new Map(stands.map((s) => [s.id, s.name])),
    [stands],
  );

  const selectedStudent = unitStudents.find(
    (s) => String(s.profileId) === selectedStudentId,
  );

  const addToCart = (prod: CanteenProduct) => {
    if (prod.stock <= 0) {
      toast.error(`Stok ${prod.name} habis.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === prod.id);
      if (existing) {
        if (existing.qty >= prod.stock) {
          toast.error(`Stok maksimal ${prod.name} adalah ${prod.stock}.`);
          return prev;
        }
        return prev.map((c) =>
          c.productId === prod.id ? { ...c, qty: c.qty + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          price: prod.price,
          maxStock: prod.stock,
          qty: 1,
        },
      ];
    });
  };

  const adjustQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId
            ? { ...c, qty: Math.min(c.maxStock, c.qty + delta) }
            : c,
        )
        .filter((c) => c.qty > 0),
    );
  };

  const totalAmount = React.useMemo(
    () => cart.reduce((s, item) => s + item.price * item.qty, 0),
    [cart],
  );

  const onCheckout = () => {
    startTransition(async () => {
      const res = await checkoutCanteenSaleAction({
        schoolId: Number(schoolId),
        paymentMethod,
        studentProfileId:
          paymentMethod === "TABUNGAN" && selectedStudent
            ? selectedStudent.profileId
            : null,
        buyerName:
          paymentMethod === "TABUNGAN" && selectedStudent
            ? selectedStudent.name
            : buyerName,
        items: cart.map((c) => ({ productId: c.productId, qty: c.qty })),
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setReceiptInfo({
        receiptNo: res.receiptNo ?? "POS-OK",
        total: totalAmount,
        method: paymentMethod,
        buyer:
          paymentMethod === "TABUNGAN" && selectedStudent
            ? selectedStudent.name
            : buyerName,
        items: [...cart],
      });
      setCart([]);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bisnis & Koperasi"
        title="Sistem POS Kantin"
        description="Kasir penjualan kantin cepat dengan dukungan Tunai, QRIS, maupun potong saldo Tabungan / kartu RFID siswa."
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
            <Link href="/keuangan/manajemen-kantin">
              <Store className="size-3.5" aria-hidden="true" />
              Kelola Stand &amp; Menu
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Catalog Grid */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/80 bg-card p-4 ag-card-shadow">
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue placeholder="Pilih unit" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={standFilter} onValueChange={setStandFilter}>
              <SelectTrigger className="h-9 w-44 text-xs">
                <SelectValue placeholder="Semua stand" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Stand</SelectItem>
                {unitStands.map((st) => (
                  <SelectItem key={st.id} value={String(st.id)}>
                    {st.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={catFilter} onValueChange={setCatFilter}>
              <SelectTrigger className="h-9 w-36 text-xs">
                <SelectValue placeholder="Kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Menu</SelectItem>
                <SelectItem value="MAKANAN">Makanan</SelectItem>
                <SelectItem value="MINUMAN">Minuman</SelectItem>
                <SelectItem value="SNACK">Snack</SelectItem>
                <SelectItem value="ATK">ATK</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="Cari menu atau SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 flex-1 min-w-40 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground sm:col-span-3">
                Tidak ada menu tersedia pada filter unit/stand ini.
              </div>
            ) : (
              filteredProducts.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  disabled={prod.stock <= 0}
                  onClick={() => addToCart(prod)}
                  className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 text-left transition-colors hover:border-primary/60 disabled:opacity-50 kobra-card"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {prod.category}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Stok {prod.stock}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-sm font-semibold text-foreground">
                      {prod.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {standMap.get(prod.standId) ?? "-"}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5">
                    <span className="font-mono text-sm font-bold text-[#047857] dark:text-[#34D399] tabular-nums">
                      {formatIdr(prod.price)}
                    </span>
                    <span className="text-[11px] font-medium text-primary">+ Tambah</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-5 ag-card-shadow lg:col-span-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="size-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold">Keranjang Belanja</h2>
              </div>
              {cart.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCart([])}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  Kosongkan
                </Button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                Klik menu di samping untuk menambahkan pesanan.
              </div>
            ) : (
              <div className="space-y-2.5">
                {cart.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">{item.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {formatIdr(item.price)} x {item.qty}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        onClick={() => adjustQty(item.productId, -1)}
                        aria-label="Kurangi jumlah"
                        className="size-7"
                      >
                        <Minus className="size-3" />
                      </Button>
                      <span className="w-6 text-center font-mono text-xs tabular-nums">
                        {item.qty}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        onClick={() => adjustQty(item.productId, 1)}
                        aria-label="Tambah jumlah"
                        className="size-7"
                      >
                        <Plus className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => adjustQty(item.productId, -item.qty)}
                        aria-label="Hapus item"
                        className="size-7 text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 border-t border-border/70 pt-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Metode Pembayaran</Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["TUNAI", "QRIS", "TABUNGAN"] as const).map((m) => (
                    <Button
                      key={m}
                      type="button"
                      size="sm"
                      variant={paymentMethod === m ? "default" : "outline"}
                      onClick={() => setPaymentMethod(m)}
                      className="h-8 text-[11px]"
                    >
                      {m}
                    </Button>
                  ))}
                </div>
              </div>

              {paymentMethod === "TABUNGAN" ? (
                <div className="space-y-2 rounded-lg border border-border/80 bg-muted/30 p-3">
                  <Label className="text-xs">Cari Siswa / Scan Kartu RFID</Label>
                  <Input
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Ketik nama, NIS, atau tempel kartu RFID..."
                    className="h-8 bg-card font-mono text-xs"
                  />
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger className="h-8 bg-card text-xs">
                      <SelectValue placeholder="Pilih siswa" />
                    </SelectTrigger>
                    <SelectContent>
                      {unitStudents.map((st) => (
                        <SelectItem key={st.profileId} value={String(st.profileId)}>
                          {st.name} (Saldo {formatIdr(st.savingsBalance)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedStudent && (
                    <div className="text-[11px] font-medium text-[#047857] dark:text-[#34D399]">
                      Saldo Tabungan: {formatIdr(selectedStudent.savingsBalance)}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Pembeli</Label>
                  <Input
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 space-y-3 border-t border-border/70 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Total Tagihan</span>
              <span className="font-display text-xl font-bold tabular-nums">
                {formatIdr(totalAmount)}
              </span>
            </div>
            <Button
              type="button"
              size="lg"
              disabled={
                isPending ||
                cart.length === 0 ||
                (paymentMethod === "TABUNGAN" && !selectedStudent)
              }
              onClick={onCheckout}
              className="h-11 w-full gap-2 rounded-xl text-sm"
            >
              {isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              )}
              Proses Pembayaran POS
            </Button>
          </div>
        </div>
      </div>

      {/* Thermal Receipt Dialog */}
      <Dialog
        open={Boolean(receiptInfo)}
        onOpenChange={(open) => {
          if (!open) setReceiptInfo(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Struk Transaksi Kantin
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {receiptInfo?.receiptNo} · {receiptInfo?.method}
            </DialogDescription>
          </DialogHeader>
          {receiptInfo && (
            <div className="space-y-3 rounded-xl border border-border/80 bg-muted/30 p-4 font-mono text-xs">
              <div className="flex justify-between">
                <span>Pembeli</span>
                <span className="font-semibold">{receiptInfo.buyer}</span>
              </div>
              <div className="divide-y divide-border/70 border-y border-border/70 py-2">
                {receiptInfo.items.map((it) => (
                  <div key={it.productId} className="flex justify-between py-1">
                    <span>
                      {it.name} x{it.qty}
                    </span>
                    <span>{formatIdr(it.price * it.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatIdr(receiptInfo.total)}</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
              Cetak
            </Button>
            <Button type="button" size="sm" onClick={() => setReceiptInfo(null)}>
              Selesai
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
