"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  assignStudentTarifAction,
  createTarifCategoryAction,
  deleteTarifCategoryAction,
  upsertSmartTarifMatrixAction,
} from "@/actions/finance";
import type {
  FeeCategory,
  School,
  SmartTarifMatrixRow,
  TarifCategory,
} from "@/db/schema";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export type StudentTarifOption = {
  profileId: number;
  name: string;
  nis: string;
  schoolId: number;
  tarifCategoryId: number | null;
};

export function SmartTarifClient({
  schools,
  feeCategories,
  tarifCategories,
  matrix,
  students,
}: {
  schools: Pick<School, "id" | "name">[];
  feeCategories: FeeCategory[];
  tarifCategories: TarifCategory[];
  matrix: SmartTarifMatrixRow[];
  students: StudentTarifOption[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [catName, setCatName] = React.useState("");
  const [catDesc, setCatDesc] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const unitFees = React.useMemo(
    () => feeCategories.filter((f) => String(f.schoolId) === schoolId),
    [feeCategories, schoolId],
  );
  const unitCats = React.useMemo(
    () => tarifCategories.filter((t) => String(t.schoolId) === schoolId),
    [tarifCategories, schoolId],
  );
  const unitStudents = React.useMemo(
    () => students.filter((s) => String(s.schoolId) === schoolId),
    [students, schoolId],
  );

  // Matrix state keyed by `${feeId}:${catId}`
  const [draftAmounts, setDraftAmounts] = React.useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {};
      for (const m of matrix) {
        init[`${m.feeCategoryId}:${m.tarifCategoryId}`] = String(m.amount);
      }
      return init;
    },
  );

  const getVal = (feeId: number, catId: number, fallback: number) => {
    const key = `${feeId}:${catId}`;
    return draftAmounts[key] ?? String(fallback);
  };

  const onCreateCat = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createTarifCategoryAction({
        schoolId,
        name: catName,
        description: catDesc,
      });
      if (res.ok) {
        toast.success(res.message);
        setCatName("");
        setCatDesc("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDeleteCat = (id: number) => {
    startTransition(async () => {
      const res = await deleteTarifCategoryAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onSaveMatrix = () => {
    const entries: Array<{
      feeCategoryId: number;
      tarifCategoryId: number;
      amount: number;
    }> = [];
    for (const f of unitFees) {
      for (const c of unitCats) {
        const raw = Number(getVal(f.id, c.id, f.defaultAmount));
        entries.push({
          feeCategoryId: f.id,
          tarifCategoryId: c.id,
          amount: Number.isFinite(raw) ? raw : f.defaultAmount,
        });
      }
    }
    startTransition(async () => {
      const res = await upsertSmartTarifMatrixAction({
        schoolId: Number(schoolId),
        entries,
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onAssignStudent = (profileId: number, val: string) => {
    startTransition(async () => {
      const res = await assignStudentTarifAction(
        profileId,
        val === "DEFAULT" ? null : Number(val),
      );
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
        eyebrow="SMART BILLING ENGINE · TARIF BERJENJANG"
        title="Setting Tarif Cerdas"
        description="Atur nominal tagihan berbeda secara otomatis berdasarkan kategori siswa (Reguler, Anak Guru, Beasiswa)."
        actions={
          <div className="w-56">
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger aria-label="Pilih lembaga" className="h-9 text-xs">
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
        }
      />

      <Tabs defaultValue="kategori">
        <TabsList>
          <TabsTrigger value="kategori">1. Master Kategori Siswa</TabsTrigger>
          <TabsTrigger value="matriks">2. Setting Matriks Tarif</TabsTrigger>
          <TabsTrigger value="siswa">3. Penetapan Kategori Siswa</TabsTrigger>
        </TabsList>

        <TabsContent value="kategori">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="gap-4 py-5 ag-card-shadow lg:col-span-4">
              <CardHeader className="px-5 pb-0">
                <CardTitle className="flex items-center gap-2 font-display text-base">
                  <Plus className="size-4 text-primary" aria-hidden="true" />
                  Tambah Kategori Baru
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5">
                <form onSubmit={onCreateCat} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-cn" className="text-xs">Nama Kategori *</Label>
                    <Input id="st-cn" required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Contoh: Anak Guru / Beasiswa" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-cd" className="text-xs">Keterangan (Opsional)</Label>
                    <Textarea id="st-cd" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} />
                  </div>
                  <Button type="submit" disabled={isPending} className="w-full gap-1.5">
                    {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                    Simpan Kategori
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow lg:col-span-8">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Nama Kategori</TableHead>
                    <TableHead className="text-xs">Keterangan</TableHead>
                    <TableHead className="text-right text-xs">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unitCats.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="text-xs font-medium">{c.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {c.description ?? "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={isPending}
                          aria-label={`Hapus ${c.name}`}
                          onClick={() => onDeleteCat(c.id)}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {unitCats.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="py-10 text-center text-xs text-muted-foreground">
                        Belum ada kategori siswa pada lembaga ini.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="matriks">
          <Card className="gap-4 py-5 ag-card-shadow">
            <CardHeader className="flex flex-row items-center justify-between px-5 pb-0">
              <div>
                <CardTitle className="font-display text-base">
                  Matriks Tarif Otomatis
                </CardTitle>
                <CardDescription className="text-xs">
                  Isi nominal (Rp) untuk setiap kombinasi Pos Biaya &amp; Kategori Siswa.
                </CardDescription>
              </div>
              {unitFees.length > 0 && unitCats.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={onSaveMatrix}
                  className="gap-1.5"
                >
                  {isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-3.5" aria-hidden="true" />
                  )}
                  Simpan Matriks Tarif
                </Button>
              )}
            </CardHeader>
            <CardContent className="px-5">
              {unitFees.length === 0 || unitCats.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  Anda harus memiliki minimal 1 Pos Biaya dan 1 Kategori Siswa
                  pada unit sekolah ini untuk membentuk Matriks Tarif Otomatis.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border/70">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs">Pos Biaya</TableHead>
                        {unitCats.map((c) => (
                          <TableHead key={c.id} className="text-xs">
                            {c.name}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unitFees.map((f) => (
                        <TableRow key={f.id}>
                          <TableCell>
                            <div className="text-xs font-medium">{f.name}</div>
                            <Badge variant="outline" className="mt-0.5 text-[10px]">
                              {f.billingType}
                            </Badge>
                          </TableCell>
                          {unitCats.map((c) => {
                            const key = `${f.id}:${c.id}`;
                            return (
                              <TableCell key={c.id}>
                                <Input
                                  type="number"
                                  min={0}
                                  aria-label={`${f.name} untuk ${c.name}`}
                                  value={getVal(f.id, c.id, f.defaultAmount)}
                                  onChange={(e) =>
                                    setDraftAmounts((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                  className="h-8 w-32 font-mono text-xs"
                                />
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="siswa">
          <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Siswa</TableHead>
                  <TableHead className="text-xs">NIS</TableHead>
                  <TableHead className="text-xs">Kategori Tarif Aktif</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unitStudents.map((st) => (
                  <TableRow key={st.profileId}>
                    <TableCell className="text-xs font-medium">{st.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {st.nis}
                    </TableCell>
                    <TableCell className="w-64">
                      <Select
                        value={
                          st.tarifCategoryId
                            ? String(st.tarifCategoryId)
                            : "DEFAULT"
                        }
                        onValueChange={(v) => onAssignStudent(st.profileId, v)}
                        disabled={isPending}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DEFAULT">
                            -- Standar (Tarif Default Pos) --
                          </SelectItem>
                          {unitCats.map((c) => (
                            <SelectItem key={c.id} value={String(c.id)}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
                {unitStudents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-10 text-center text-xs text-muted-foreground">
                      Belum ada siswa pada lembaga ini.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
