"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  activateAcademicYearAction,
  createAcademicYearAction,
  deactivateAcademicYearAction,
  deleteAcademicYearAction,
  updateAcademicYearAction,
} from "@/actions/academic-master";
import type { AcademicYear, School } from "@/db/schema";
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

export type AcademicYearRow = AcademicYear & { schoolName: string };

export function AcademicYearsClient({
  items,
  schools,
}: {
  items: AcademicYearRow[];
  schools: Pick<School, "id" | "name" | "level">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AcademicYearRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AcademicYearRow | null>(null);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [name, setName] = React.useState("2026/2027");
  const [semester, setSemester] = React.useState<"GANJIL" | "GENAP">("GANJIL");
  const [isPending, startTransition] = React.useTransition();

  const openCreate = () => {
    setEditing(null);
    setSchoolId(schools[0] ? String(schools[0].id) : "");
    setName("2026/2027");
    setSemester("GANJIL");
    setOpen(true);
  };

  const openEdit = (row: AcademicYearRow) => {
    setEditing(row);
    setSchoolId(String(row.schoolId));
    setName(row.name);
    setSemester(row.semester === "GENAP" ? "GENAP" : "GANJIL");
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = editing
        ? await updateAcademicYearAction(editing.id, { schoolId, name, semester })
        : await createAcademicYearAction({ schoolId, name, semester });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setEditing(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onActivate = (id: number) => {
    startTransition(async () => {
      const res = await activateAcademicYearAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDeactivate = (id: number) => {
    startTransition(async () => {
      const res = await deactivateAcademicYearAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onConfirmDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteAcademicYearAction(deleteTarget.id);
      if (res.ok) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="DATA INSTITUSI · KALENDER AKADEMIK"
        title="Manajemen Tahun Ajaran"
        description="Kelola periode tahun pelajaran dan semester aktif di masing-masing lembaga."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={openCreate}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Baru
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Lembaga / Sekolah</TableHead>
              <TableHead className="text-xs">Tahun Ajaran</TableHead>
              <TableHead className="text-xs">Semester</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="text-xs font-medium">
                  {row.schoolName}
                </TableCell>
                <TableCell className="font-mono text-xs">{row.name}</TableCell>
                <TableCell className="text-xs">
                  {row.semester === "GANJIL"
                    ? "Semester Ganjil"
                    : "Semester Genap"}
                </TableCell>
                <TableCell>
                  {row.isActive ? (
                    <Badge className="gap-1 bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                      Aktif
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Tidak Aktif
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    {row.isActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => onDeactivate(row.id)}
                        className="h-7 gap-1 px-2.5 text-xs"
                        title="Nonaktifkan tahun ajaran ini"
                      >
                        <Power className="size-3" aria-hidden="true" />
                        Nonaktifkan
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => onActivate(row.id)}
                        className="h-7 gap-1 px-2.5 text-xs text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                        title="Aktifkan tahun ajaran ini"
                      >
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Aktifkan
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending}
                      aria-label={`Edit tahun ajaran ${row.name}`}
                      title={`Edit ${row.name}`}
                      onClick={() => openEdit(row)}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending || row.isActive}
                      aria-label={`Hapus tahun ajaran ${row.name}`}
                      title={
                        row.isActive
                          ? "Nonaktifkan terlebih dahulu sebelum menghapus"
                          : `Hapus ${row.name}`
                      }
                      onClick={() => setDeleteTarget(row)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data tahun ajaran.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Tahun Ajaran (${editing.name})` : "Tambah Tahun Ajaran Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editing
                ? "Perbarui unit sekolah, periode tahun ajaran, atau semester."
                : "Tahun ajaran baru otomatis berstatus Tidak Aktif sampai Anda mengaktifkannya."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ay-school" className="text-xs">
                Sekolah / Lembaga *
              </Label>
              <Select value={schoolId} onValueChange={setSchoolId}>
                <SelectTrigger id="ay-school" className="w-full">
                  <SelectValue placeholder="-- Pilih Sekolah --" />
                </SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name} ({s.level})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ay-name" className="text-xs">
                Nama Tahun Ajaran * (YYYY/YYYY)
              </Label>
              <Input
                id="ay-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="2026/2027"
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ay-sem" className="text-xs">
                Semester *
              </Label>
              <Select
                value={semester}
                onValueChange={(v) => setSemester(v as "GANJIL" | "GENAP")}
              >
                <SelectTrigger id="ay-sem" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GANJIL">Semester Ganjil</SelectItem>
                  <SelectItem value="GENAP">Semester Genap</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                {editing ? "Simpan Perubahan" : "Simpan Data"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Tahun Ajaran?</DialogTitle>
            <DialogDescription className="text-xs">
              Anda yakin ingin menghapus tahun ajaran{" "}
              <strong className="text-foreground">
                {deleteTarget?.name} ({deleteTarget?.semester})
              </strong>{" "}
              milik {deleteTarget?.schoolName}?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={onConfirmDelete}
              className="gap-1.5"
            >
              {isPending && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              Ya, Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
