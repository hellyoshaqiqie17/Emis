"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  createSubjectAction,
  deleteSubjectAction,
  importSubjectsCsvAction,
  updateSubjectAction,
} from "@/actions/academic-master";
import type { School, Subject } from "@/db/schema";
import { downloadCsv, parseCsvText } from "@/lib/csv";
import { SUBJECT_GROUPS } from "@/lib/phase1-constants";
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

export type SubjectRow = Subject & { schoolName: string };

export function SubjectsClient({
  items,
  schools,
}: {
  items: SubjectRow[];
  schools: Pick<School, "id" | "name" | "level">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SubjectRow | null>(null);

  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [groupName, setGroupName] = React.useState<string>("Umum");
  const [csvFile, setCsvFile] = React.useState<File | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const openNew = () => {
    setEditing(null);
    setSchoolId(schools[0] ? String(schools[0].id) : "");
    setCode("");
    setName("");
    setGroupName("Umum");
    setOpen(true);
  };

  const openEdit = (row: SubjectRow) => {
    setEditing(row);
    setSchoolId(String(row.schoolId));
    setCode(row.code);
    setName(row.name);
    setGroupName(row.groupName);
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = { schoolId, code, name, groupName };
      const res = editing
        ? await updateSubjectAction(editing.id, payload)
        : await createSubjectAction(payload);
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      toast.error("Pilih file CSV terlebih dahulu.");
      return;
    }
    startTransition(async () => {
      const text = await csvFile.text();
      const parsed = parseCsvText(text);
      const mapped = parsed.map((r) => ({
        nama_mapel: r.nama_mapel ?? "",
        kode_mapel: r.kode_mapel ?? "",
        kelompok: r.kelompok ?? "Umum",
      }));
      const res = await importSubjectsCsvAction(Number(schoolId), mapped);
      if (res.ok) {
        toast.success(res.message);
        setImportOpen(false);
        setCsvFile(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteSubjectAction(id);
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
        eyebrow="DATA KURIKULUM · MATA PELAJARAN"
        title="Mata Pelajaran"
        description="Kelola daftar mata pelajaran kurikulum nasional, muatan lokal, dan peminatan."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              Import CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openNew}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Mapel
            </Button>
          </>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Kode</TableHead>
              <TableHead className="text-xs">Kelompok</TableHead>
              <TableHead className="text-xs">Nama Mata Pelajaran</TableHead>
              <TableHead className="text-xs">Lembaga (Sekolah)</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {row.code}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {row.groupName}
                </TableCell>
                <TableCell className="text-xs font-medium text-foreground">
                  {row.name}
                </TableCell>
                <TableCell className="text-xs">{row.schoolName}</TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Edit ${row.name}`}
                      onClick={() => openEdit(row)}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending}
                      aria-label={`Hapus ${row.name}`}
                      onClick={() => onDelete(row.id)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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
                  Belum ada data mata pelajaran.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Mapel: ${editing.name}` : "Tambah Mata Pelajaran"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="m-school" className="text-xs">
                Sekolah / Lembaga *
              </Label>
              <Select
                value={schoolId}
                onValueChange={setSchoolId}
                disabled={Boolean(editing)}
              >
                <SelectTrigger id="m-school">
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="m-code" className="text-xs">
                  Kode Mapel *
                </Label>
                <Input
                  id="m-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="MTK-W"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-group" className="text-xs">
                  Kelompok *
                </Label>
                <Select value={groupName} onValueChange={setGroupName}>
                  <SelectTrigger id="m-group">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUBJECT_GROUPS.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-name" className="text-xs">
                Nama Mata Pelajaran *
              </Label>
              <Input
                id="m-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Matematika Wajib"
              />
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
                Simpan Mapel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import Mata Pelajaran (CSV)</DialogTitle>
            <DialogDescription className="text-xs">
              Header wajib: <code className="font-mono">nama_mapel</code>,{" "}
              <code className="font-mono">kode_mapel</code>,{" "}
              <code className="font-mono">kelompok</code>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onImport} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="imp-school" className="text-xs">
                Target Sekolah *
              </Label>
              <Select value={schoolId} onValueChange={setSchoolId}>
                <SelectTrigger id="imp-school">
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
              <Label htmlFor="imp-file" className="text-xs">
                File CSV *
              </Label>
              <Input
                id="imp-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0 text-xs"
                onClick={() =>
                  downloadCsv(
                    "template_mapel.csv",
                    ["nama_mapel", "kode_mapel", "kelompok"],
                    [["Kimia Dasar", "KIM-1", "Peminatan"]],
                  )
                }
              >
                Download Template CSV
              </Button>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Upload &amp; Proses
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
