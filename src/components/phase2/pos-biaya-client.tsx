"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createFeeCategoryAction,
  deleteFeeCategoryAction,
  updateFeeCategoryAction,
} from "@/actions/finance";
import type { FeeCategory, School } from "@/db/schema";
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

export type FeeCategoryRow = FeeCategory & { schoolName: string };

export type CoaOption = { code: string; label: string };

export function PosBiayaClient({
  items,
  schools,
  coaOptions,
}: {
  items: FeeCategoryRow[];
  schools: Pick<School, "id" | "name">[];
  coaOptions: CoaOption[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [name, setName] = React.useState("");
  const [defaultAmount, setDefaultAmount] = React.useState("450000");
  const [coaCode, setCoaCode] = React.useState(coaOptions[0]?.code ?? "NONE");
  const selectCoaOptions = React.useMemo(
    () => [{ code: "NONE", label: "-- Tanpa Akun CoA --" }, ...coaOptions],
    [coaOptions],
  );
  const [billingType, setBillingType] = React.useState<"BULANAN" | "BEBAS">(
    "BULANAN",
  );

  const [editing, setEditing] = React.useState<FeeCategoryRow | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editAmount, setEditAmount] = React.useState("");
  const [editCoa, setEditCoa] = React.useState("NONE");
  const [editType, setEditType] = React.useState<"BULANAN" | "BEBAS">("BULANAN");
  const [isPending, startTransition] = React.useTransition();

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createFeeCategoryAction({
        schoolId,
        name,
        defaultAmount,
        coaCode: coaCode === "NONE" ? "" : coaCode,
        billingType,
      });
      if (res.ok) {
        toast.success(res.message);
        setName("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const openEdit = (row: FeeCategoryRow) => {
    setEditing(row);
    setEditName(row.name);
    setEditAmount(String(row.defaultAmount));
    setEditCoa(row.coaCode ?? "NONE");
    setEditType(row.billingType);
  };

  const onUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await updateFeeCategoryAction(editing.id, {
        schoolId: editing.schoolId,
        name: editName,
        defaultAmount: editAmount,
        coaCode: editCoa === "NONE" ? "" : editCoa,
        billingType: editType,
      });
      if (res.ok) {
        toast.success(res.message);
        setEditing(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteFeeCategoryAction(id);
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
        eyebrow="ADMINISTRASI PEMBAYARAN · KOMPONEN TARIF"
        title="Master Pos Biaya"
        description="Atur jenis tagihan sekolah (bulanan/bebas) dan tautkan dengan kode akun pendapatan akuntansi."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-4">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <Plus className="size-4 text-primary" aria-hidden="true" />
              Tambah Pos Biaya
            </CardTitle>
            <CardDescription className="text-xs">
              Bulanan: tagihan rutin tiap bulan. Bebas: sekali bayar / dapat
              dicicil.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onCreate} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="pb-sch" className="text-xs">Lembaga / Sekolah *</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger id="pb-sch"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pb-n" className="text-xs">Nama Pembayaran *</Label>
                <Input id="pb-n" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: SPP Bulanan" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pb-amt" className="text-xs">Nominal Default (Rp) *</Label>
                <Input id="pb-amt" type="number" min={0} required value={defaultAmount} onChange={(e) => setDefaultAmount(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pb-coa" className="text-xs">Link Akun Akuntansi (CoA)</Label>
                <Select value={coaCode} onValueChange={setCoaCode}>
                  <SelectTrigger id="pb-coa" className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {selectCoaOptions.map((c) => (
                      <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pb-t" className="text-xs">Tipe Tagihan *</Label>
                <Select value={billingType} onValueChange={(v) => setBillingType(v as "BULANAN" | "BEBAS")}>
                  <SelectTrigger id="pb-t"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BULANAN">Bulanan (SPP/Catering)</SelectItem>
                    <SelectItem value="BEBAS">Bebas (Gedung/Seragam)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={isPending} className="w-full gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Pos Biaya
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow lg:col-span-8">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">Nama Tagihan</TableHead>
                <TableHead className="text-xs">Lembaga</TableHead>
                <TableHead className="text-xs">Akun (CoA)</TableHead>
                <TableHead className="text-xs">Nominal</TableHead>
                <TableHead className="text-xs">Tipe</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-xs font-medium">{row.name}</TableCell>
                  <TableCell className="text-xs">{row.schoolName}</TableCell>
                  <TableCell>
                    {row.coaCode ? (
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {row.coaCode}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-medium">
                    {formatIdr(row.defaultAmount)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.billingType === "BULANAN" ? "default" : "secondary"} className="text-[10px]">
                      {row.billingType}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button type="button" variant="outline" size="icon-sm" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="outline" size="icon-sm" disabled={isPending} aria-label={`Hapus ${row.name}`} onClick={() => onDelete(row.id)} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                    Belum ada data pos biaya.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Pos Biaya</DialogTitle>
          </DialogHeader>
          <form onSubmit={onUpdate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ep-n" className="text-xs">Nama Pembayaran *</Label>
              <Input id="ep-n" required value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-a" className="text-xs">Nominal Default (Rp) *</Label>
              <Input id="ep-a" type="number" min={0} required value={editAmount} onChange={(e) => setEditAmount(e.target.value)} className="font-mono text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-c" className="text-xs">Link Akun Akuntansi</Label>
              <Select value={editCoa} onValueChange={setEditCoa}>
                <SelectTrigger id="ep-c"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {selectCoaOptions.map((c) => (
                    <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-t" className="text-xs">Tipe Tagihan</Label>
              <Select value={editType} onValueChange={(v) => setEditType(v as "BULANAN" | "BEBAS")}>
                <SelectTrigger id="ep-t"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="BULANAN">Bulanan</SelectItem>
                  <SelectItem value="BEBAS">Bebas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
