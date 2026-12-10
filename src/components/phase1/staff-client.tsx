"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CreditCard,
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createStaffAction,
  deleteStaffAction,
  updateStaffAction,
} from "@/actions/people";
import type { School, StaffProfile } from "@/db/schema";
import { downloadCsv } from "@/lib/csv";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export type StaffRow = StaffProfile & {
  name: string;
  email: string | null;
  phone: string | null;
  rfid: string | null;
  isActive: boolean;
  schoolName: string;
};

type StaffForm = {
  schoolId: string;
  frontTitle: string;
  name: string;
  backTitle: string;
  nip: string;
  nuptk: string;
  gender: "L" | "P";
  birthPlace: string;
  birthDate: string;
  email: string;
  phone: string;
  address: string;
  education: string;
  rankGrade: string;
  childrenCount: string;
  skNumber: string;
  skDate: string;
  skValidUntil: string;
  employmentStatus: "PNS" | "PPPK" | "GTY" | "GTT";
  positionTitle: string;
  schoolStatus: "INDUK" | "NON_INDUK";
  joinDate: string;
  rfid: string;
  isActive: boolean;
  notes: string;
};

export function StaffClient({
  items,
  schools,
  positionOptions,
}: {
  items: StaffRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  positionOptions: string[];
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StaffRow | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const blank = React.useCallback((): StaffForm => {
    return {
      schoolId: schools[0] ? String(schools[0].id) : "",
      frontTitle: "",
      name: "",
      backTitle: "",
      nip: "",
      nuptk: "",
      gender: "L",
      birthPlace: "",
      birthDate: "",
      email: "",
      phone: "",
      address: "",
      education: "",
      rankGrade: "",
      childrenCount: "0",
      skNumber: "",
      skDate: "",
      skValidUntil: "",
      employmentStatus: "GTY",
      positionTitle: positionOptions[0] ?? "",
      schoolStatus: "INDUK",
      joinDate: todayIsoDate(),
      rfid: "",
      isActive: true,
      notes: "",
    };
  }, [schools, positionOptions]);

  const [form, setForm] = React.useState<StaffForm>(blank);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.nip ?? "").toLowerCase().includes(q) ||
        (i.email ?? "").toLowerCase().includes(q) ||
        (i.rfid ?? "").toLowerCase().includes(q),
    );
  }, [items, search]);

  const openNew = () => {
    setEditing(null);
    setForm(blank());
    setOpen(true);
  };

  const openEdit = (r: StaffRow) => {
    setEditing(r);
    setForm({
      schoolId: String(r.schoolId),
      frontTitle: r.frontTitle ?? "",
      name: r.name,
      backTitle: r.backTitle ?? "",
      nip: r.nip ?? "",
      nuptk: r.nuptk ?? "",
      gender: r.gender,
      birthPlace: r.birthPlace ?? "",
      birthDate: r.birthDate ?? "",
      email: r.email ?? "",
      phone: r.phone ?? "",
      address: r.address ?? "",
      education: r.education ?? "",
      rankGrade: r.rankGrade ?? "",
      childrenCount: String(r.childrenCount),
      skNumber: r.skNumber ?? "",
      skDate: r.skDate ?? "",
      skValidUntil: r.skValidUntil ?? "",
      employmentStatus: r.employmentStatus,
      positionTitle: r.positionTitle,
      schoolStatus: r.schoolStatus === "NON_INDUK" ? "NON_INDUK" : "INDUK",
      joinDate: r.joinDate,
      rfid: r.rfid ?? "",
      isActive: r.isActive,
      notes: r.notes ?? "",
    });
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = editing
        ? await updateStaffAction(editing.id, form)
        : await createStaffAction(form);
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteStaffAction(id);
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
        eyebrow="PESERTA DIDIK & PTK · DIREKTORI PEGAWAI"
        title="Direktori Guru & Staff"
        description={`Kelola data pendidik, tenaga kependidikan, SK kepegawaian, dan kartu akses RFID. Total: ${filtered.length} Pegawai.`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(
                  "direktori_ptk.csv",
                  ["Nama", "NIP", "NUPTK", "Jabatan", "Status", "Lembaga", "Email", "HP", "RFID"],
                  filtered.map((s) => [
                    s.name,
                    s.nip,
                    s.nuptk,
                    s.positionTitle,
                    s.employmentStatus,
                    s.schoolName,
                    s.email,
                    s.phone,
                    s.rfid,
                  ]),
                )
              }
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openNew}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Pegawai
            </Button>
          </>
        }
      />

      <div className="rounded-xl border border-border/80 bg-card p-3.5 ag-card-shadow">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari pegawai"
            placeholder="Cari nama, NIP, email, atau UID RFID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Profil Pegawai</TableHead>
              <TableHead className="text-xs">ID Kartu (RFID)</TableHead>
              <TableHead className="text-xs">Kontak</TableHead>
              <TableHead className="text-xs">Mulai Tugas</TableHead>
              <TableHead className="text-xs">Status Aktif</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.name}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.positionTitle} · {row.schoolName} ({row.employmentStatus})
                  </div>
                  {row.nip && (
                    <div className="font-mono text-[10px] text-muted-foreground">
                      NIP {row.nip}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {row.rfid ? (
                    <span className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/40 px-2 py-0.5 font-mono text-[11px]">
                      <CreditCard className="size-3 text-primary" aria-hidden="true" />
                      {row.rfid}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="text-xs">{row.email ?? "—"}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.phone ?? "—"}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">{row.joinDate}</TableCell>
                <TableCell>
                  <Badge
                    variant={row.isActive ? "default" : "outline"}
                    className="text-[10px]"
                  >
                    {row.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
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
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Tidak ada data pegawai ditemukan.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Pegawai: ${editing.name}` : "Tambah Pegawai Baru (PTK)"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Role akun otomatis mengikuti jabatan yang dipilih. Sandi default
              akun baru: 12345678.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <Tabs defaultValue="identitas">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="identitas">1. Identitas &amp; Kontak</TabsTrigger>
                <TabsTrigger value="sk">2. Kepegawaian &amp; SK</TabsTrigger>
                <TabsTrigger value="jabatan">3. Jabatan &amp; RFID</TabsTrigger>
              </TabsList>

              <TabsContent value="identitas" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-ft" className="text-xs">Gelar Depan</Label>
                    <Input id="ptk-ft" value={form.frontTitle} onChange={(e) => setForm({ ...form, frontTitle: e.target.value })} placeholder="Drs." />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ptk-n" className="text-xs">Nama Lengkap *</Label>
                    <Input id="ptk-n" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-bt" className="text-xs">Gelar Blk.</Label>
                    <Input id="ptk-bt" value={form.backTitle} onChange={(e) => setForm({ ...form, backTitle: e.target.value })} placeholder="S.Pd." />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-nip" className="text-xs">NIP</Label>
                    <Input id="ptk-nip" value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-nuptk" className="text-xs">NUPTK</Label>
                    <Input id="ptk-nuptk" value={form.nuptk} onChange={(e) => setForm({ ...form, nuptk: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-jk" className="text-xs">Jenis Kelamin *</Label>
                    <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v as "L" | "P" })}>
                      <SelectTrigger id="ptk-jk"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="L">Laki-Laki</SelectItem>
                        <SelectItem value="P">Perempuan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-em" className="text-xs">Email (Untuk Login) *</Label>
                    <Input id="ptk-em" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-hp" className="text-xs">No. Handphone (WA)</Label>
                    <Input id="ptk-hp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="font-mono text-xs" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ptk-addr" className="text-xs">Alamat Domisili</Label>
                  <Textarea id="ptk-addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
              </TabsContent>

              <TabsContent value="sk" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-edu" className="text-xs">Pendidikan Terakhir</Label>
                    <Input id="ptk-edu" value={form.education} onChange={(e) => setForm({ ...form, education: e.target.value })} placeholder="S1 Pendidikan" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-rank" className="text-xs">Golongan / Pangkat</Label>
                    <Input id="ptk-rank" value={form.rankGrade} onChange={(e) => setForm({ ...form, rankGrade: e.target.value })} placeholder="III/a" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-ch" className="text-xs">Jumlah Anak</Label>
                    <Input id="ptk-ch" type="number" min={0} value={form.childrenCount} onChange={(e) => setForm({ ...form, childrenCount: e.target.value })} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-sk" className="text-xs">Nomor SK</Label>
                    <Input id="ptk-sk" value={form.skNumber} onChange={(e) => setForm({ ...form, skNumber: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-skd" className="text-xs">Tanggal SK</Label>
                    <Input id="ptk-skd" type="date" value={form.skDate} onChange={(e) => setForm({ ...form, skDate: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-skv" className="text-xs">Masa Berlaku SK</Label>
                    <Input id="ptk-skv" type="date" value={form.skValidUntil} onChange={(e) => setForm({ ...form, skValidUntil: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ptk-notes" className="text-xs">Keterangan Tambahan</Label>
                  <Textarea id="ptk-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                </div>
              </TabsContent>

              <TabsContent value="jabatan" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-sch" className="text-xs">Unit Sekolah *</Label>
                    <Select value={form.schoolId} onValueChange={(v) => setForm({ ...form, schoolId: v })}>
                      <SelectTrigger id="ptk-sch"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {schools.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-pos" className="text-xs">Jabatan *</Label>
                    <Select value={form.positionTitle} onValueChange={(v) => setForm({ ...form, positionTitle: v })}>
                      <SelectTrigger id="ptk-pos"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {positionOptions.map((p) => (
                          <SelectItem key={p} value={p}>{p}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-emp" className="text-xs">Status Kepegawaian *</Label>
                    <Select value={form.employmentStatus} onValueChange={(v) => setForm({ ...form, employmentStatus: v as StaffForm["employmentStatus"] })}>
                      <SelectTrigger id="ptk-emp"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PNS">PNS</SelectItem>
                        <SelectItem value="PPPK">PPPK</SelectItem>
                        <SelectItem value="GTY">GTY (Tetap Yayasan)</SelectItem>
                        <SelectItem value="GTT">GTT / Honorer</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-jd" className="text-xs">Tanggal Mulai Tugas *</Label>
                    <Input id="ptk-jd" type="date" required value={form.joinDate} onChange={(e) => setForm({ ...form, joinDate: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ptk-rfid" className="text-xs">ID Kartu (RFID)</Label>
                    <Input id="ptk-rfid" value={form.rfid} onChange={(e) => setForm({ ...form, rfid: e.target.value })} className="font-mono text-xs" />
                  </div>
                </div>
                <label className="flex items-center gap-2 pt-1 text-xs">
                  <Checkbox checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: Boolean(v) })} />
                  Akun Aktif
                </label>
              </TabsContent>
            </Tabs>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                {editing ? "Simpan Perubahan" : "Simpan Pegawai"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
