"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createAlumniAction, deleteAlumniAction } from "@/actions/people";
import type { AlumniRecord, School } from "@/db/schema";
import { ALUMNI_STATUS_LABEL } from "@/lib/phase1-constants";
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

export type AlumniRow = AlumniRecord & { schoolName: string };

export function AlumniClient({
  items,
  schools,
}: {
  items: AlumniRow[];
  schools: Pick<School, "id" | "name" | "level">[];
}) {
  const router = useRouter();
  const [schoolFilter, setSchoolFilter] = React.useState("ALL");
  const [yearFilter, setYearFilter] = React.useState("ALL");
  const [open, setOpen] = React.useState(false);

  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [fullName, setFullName] = React.useState("");
  const [nisn, setNisn] = React.useState("");
  const [gender, setGender] = React.useState<"L" | "P">("L");
  const [phone, setPhone] = React.useState("");
  const [graduationYear, setGraduationYear] = React.useState("2025");
  const [status, setStatus] =
    React.useState<AlumniRecord["status"]>("KULIAH");
  const [institutionName, setInstitutionName] = React.useState("");
  const [roleOrMajor, setRoleOrMajor] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const years = React.useMemo(
    () =>
      Array.from(new Set(items.map((i) => i.graduationYear))).sort(
        (a, b) => b - a,
      ),
    [items],
  );

  const filtered = React.useMemo(
    () =>
      items.filter((i) => {
        if (schoolFilter !== "ALL" && String(i.schoolId) !== schoolFilter) {
          return false;
        }
        if (yearFilter !== "ALL" && String(i.graduationYear) !== yearFilter) {
          return false;
        }
        return true;
      }),
    [items, schoolFilter, yearFilter],
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAlumniAction({
        schoolId,
        fullName,
        nisn,
        gender,
        phone,
        graduationYear,
        status,
        institutionName,
        roleOrMajor,
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setFullName("");
        setNisn("");
        setPhone("");
        setInstitutionName("");
        setRoleOrMajor("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteAlumniAction(id);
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
        eyebrow="PESERTA DIDIK & PTK · TRACER STUDY"
        title="Manajemen Alumni"
        description="Pantau sebaran lulusan (kuliah, bekerja, wirausaha) dari seluruh unit lembaga."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Alumni Baru
          </Button>
        }
      />

      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-2 ag-card-shadow">
        <Select value={schoolFilter} onValueChange={setSchoolFilter}>
          <SelectTrigger aria-label="Filter lembaga" className="h-9 text-xs">
            <SelectValue placeholder="-- Semua Lembaga --" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">-- Semua Lembaga --</SelectItem>
            {schools.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger aria-label="Filter tahun lulus" className="h-9 text-xs">
            <SelectValue placeholder="-- Semua Angkatan --" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">-- Semua Angkatan --</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                Angkatan {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Lembaga</TableHead>
              <TableHead className="text-xs">Profil Alumni</TableHead>
              <TableHead className="text-xs">Lulusan</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-xs">Info Detail</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="text-xs">{row.schoolName}</TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.fullName} ({row.gender})
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.nisn ? `NISN ${row.nisn}` : "—"}
                    {row.phone ? ` · ${row.phone}` : ""}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.graduationYear}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="text-[10px]">
                    {ALUMNI_STATUS_LABEL[row.status]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="text-xs">{row.institutionName ?? "—"}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.roleOrMajor ?? ""}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={isPending}
                    aria-label={`Hapus ${row.fullName}`}
                    onClick={() => onDelete(row.id)}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data alumni terdaftar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Data Alumni</DialogTitle>
            <DialogDescription className="text-xs">
              Catat lulusan dan status tracer study saat ini.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="al-sch" className="text-xs">Asal Lembaga *</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger id="al-sch"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="al-yr" className="text-xs">Tahun Lulus *</Label>
                <Input id="al-yr" type="number" required value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="al-name" className="text-xs">Nama Lengkap *</Label>
                <Input id="al-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="al-jk" className="text-xs">Jenis Kelamin *</Label>
                <Select value={gender} onValueChange={(v) => setGender(v as "L" | "P")}>
                  <SelectTrigger id="al-jk"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="L">Laki-laki</SelectItem>
                    <SelectItem value="P">Perempuan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="al-nisn" className="text-xs">NISN</Label>
                <Input id="al-nisn" value={nisn} onChange={(e) => setNisn(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="al-hp" className="text-xs">No. WhatsApp</Label>
                <Input id="al-hp" value={phone} onChange={(e) => setPhone(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-stat" className="text-xs">Status Saat Ini *</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as AlumniRecord["status"])}>
                <SelectTrigger id="al-stat"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ALUMNI_STATUS_LABEL).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="al-inst" className="text-xs">Nama Instansi / Kampus</Label>
                <Input id="al-inst" value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="al-role" className="text-xs">Jabatan / Jurusan</Label>
                <Input id="al-role" value={roleOrMajor} onChange={(e) => setRoleOrMajor(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Data
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
