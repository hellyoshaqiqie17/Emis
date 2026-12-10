"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  CreditCard,
  Download,
  ImageDown,
  Loader2,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  createStudentAction,
  deleteStudentAction,
  importStudentsCsvAction,
  updateStudentAction,
} from "@/actions/people";
import type { Classroom, School, StudentProfile } from "@/db/schema";
import { downloadCsv, parseCsvText } from "@/lib/csv";
import {
  buildStudentQrFilename,
  downloadPngDataUrl,
  printStudentQrCardPng,
  renderStudentQrCardPng,
  renderStudentQrOnlyPng,
  type StudentQrExportInfo,
} from "@/lib/student-qr-export";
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

export type StudentRow = StudentProfile & {
  name: string;
  username: string;
  rfid: string | null;
  schoolName: string;
  classroomName: string | null;
};

type FormState = {
  schoolId: string;
  classroomId: string;
  name: string;
  nis: string;
  nisn: string;
  gender: "L" | "P";
  birthPlace: string;
  birthDate: string;
  religion: string;
  familyStatus: string;
  childOrder: string;
  address: string;
  previousSchool: string;
  entryYear: string;
  entryDate: string;
  acceptedGrade: string;
  fatherName: string;
  fatherJob: string;
  motherName: string;
  motherJob: string;
  parentAddress: string;
  guardianName: string;
  guardianWhatsapp: string;
  guardianJob: string;
  guardianAddress: string;
  status: "AKTIF" | "PINDAH" | "KELUAR" | "LULUS";
  sppSubsidyPercent: string;
  hasDocKk: boolean;
  hasDocIjazah: boolean;
  hasDocSkl: boolean;
  rfid: string;
};

export function StudentsClient({
  items,
  schools,
  classrooms,
}: {
  items: StudentRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
}) {
  const router = useRouter();
  const [schoolFilter, setSchoolFilter] = React.useState("ALL");
  const [classFilter, setClassFilter] = React.useState("ALL");
  const [search, setSearch] = React.useState("");

  const [open, setOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StudentRow | null>(null);
  const [csvFile, setCsvFile] = React.useState<File | null>(null);
  const [importSchoolId, setImportSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [isPending, startTransition] = React.useTransition();

  // Static printable Student QR modal state
  const [qrOpen, setQrOpen] = React.useState(false);
  const [qrLoading, setQrLoading] = React.useState(false);
  const [qrError, setQrError] = React.useState("");
  const [qrInfo, setQrInfo] = React.useState<StudentQrExportInfo | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = React.useState("");
  const [qrExporting, setQrExporting] = React.useState<
    "card" | "qr-only" | "print" | null
  >(null);

  const openStudentQr = async (row: StudentRow) => {
    setQrOpen(true);
    setQrLoading(true);
    setQrError("");
    setQrInfo(null);
    setQrPreviewUrl("");
    try {
      const res = await fetch(
        `/api/qr-attendance/student-card?studentUserId=${row.userId}`,
        { cache: "no-store" },
      );
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        student?: {
          name: string;
          nis: string | null;
          classroomName: string | null;
          schoolName: string;
        };
        staticQr?: { token: string; cardPin: string };
      };
      if (!res.ok || !json.ok || !json.staticQr || !json.student) {
        setQrError(json.message ?? "Gagal memuat Kartu QR siswa.");
        return;
      }
      const info: StudentQrExportInfo = {
        token: json.staticQr.token,
        name: json.student.name,
        nis: json.student.nis,
        classroomName: json.student.classroomName,
        schoolName: json.student.schoolName,
        cardPin: json.staticQr.cardPin,
      };
      const preview = await QRCode.toDataURL(info.token, {
        width: 420,
        margin: 2,
        errorCorrectionLevel: "H",
        color: { dark: "#09090b", light: "#ffffff" },
      });
      setQrInfo(info);
      setQrPreviewUrl(preview);
    } catch {
      setQrError("Gagal terhubung ke server saat memuat Kartu QR.");
    } finally {
      setQrLoading(false);
    }
  };

  const handleStudentQrExport = async (variant: "card" | "qr-only" | "print") => {
    if (!qrInfo) return;
    setQrExporting(variant);
    try {
      if (variant === "qr-only") {
        const png = await renderStudentQrOnlyPng(qrInfo.token);
        downloadPngDataUrl(png, buildStudentQrFilename(qrInfo, "qr-only"));
        toast.success("Gambar QR PNG berhasil diunduh.");
      } else {
        const cardPng = await renderStudentQrCardPng(qrInfo);
        if (variant === "print") {
          printStudentQrCardPng(cardPng, `Kartu QR ${qrInfo.name}`);
        } else {
          downloadPngDataUrl(cardPng, buildStudentQrFilename(qrInfo, "card"));
          toast.success("Kartu QR Siswa PNG siap cetak berhasil diunduh.");
        }
      }
    } catch {
      toast.error("Gagal membuat file gambar PNG.");
    } finally {
      setQrExporting(null);
    }
  };

  const blankForm = React.useCallback((): FormState => {
    return {
      schoolId: schools[0] ? String(schools[0].id) : "",
      classroomId: "NONE",
      name: "",
      nis: "",
      nisn: "",
      gender: "L",
      birthPlace: "",
      birthDate: "",
      religion: "Islam",
      familyStatus: "Anak Kandung",
      childOrder: "1",
      address: "",
      previousSchool: "",
      entryYear: "2026",
      entryDate: "",
      acceptedGrade: "",
      fatherName: "",
      fatherJob: "",
      motherName: "",
      motherJob: "",
      parentAddress: "",
      guardianName: "",
      guardianWhatsapp: "",
      guardianJob: "",
      guardianAddress: "",
      status: "AKTIF",
      sppSubsidyPercent: "0",
      hasDocKk: false,
      hasDocIjazah: false,
      hasDocSkl: false,
      rfid: "",
    };
  }, [schools]);

  const [form, setForm] = React.useState<FormState>(blankForm);

  const filterClasses = React.useMemo(
    () =>
      schoolFilter === "ALL"
        ? classrooms
        : classrooms.filter((c) => String(c.schoolId) === schoolFilter),
    [classrooms, schoolFilter],
  );

  const formClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === form.schoolId),
    [classrooms, form.schoolId],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((s) => {
      if (schoolFilter !== "ALL" && String(s.schoolId) !== schoolFilter) {
        return false;
      }
      if (classFilter !== "ALL" && String(s.classroomId) !== classFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.nisn ?? "").toLowerCase().includes(q) ||
        (s.rfid ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, schoolFilter, classFilter, search]);

  const openNew = () => {
    setEditing(null);
    setForm(blankForm());
    setOpen(true);
  };

  const openEdit = (row: StudentRow) => {
    setEditing(row);
    setForm({
      schoolId: String(row.schoolId),
      classroomId: row.classroomId ? String(row.classroomId) : "NONE",
      name: row.name,
      nis: row.nis,
      nisn: row.nisn ?? "",
      gender: row.gender,
      birthPlace: row.birthPlace ?? "",
      birthDate: row.birthDate ?? "",
      religion: row.religion ?? "Islam",
      familyStatus: row.familyStatus ?? "Anak Kandung",
      childOrder: row.childOrder ? String(row.childOrder) : "",
      address: row.address ?? "",
      previousSchool: row.previousSchool ?? "",
      entryYear: row.entryYear ?? "",
      entryDate: row.entryDate ?? "",
      acceptedGrade: row.acceptedGrade ?? "",
      fatherName: row.fatherName ?? "",
      fatherJob: row.fatherJob ?? "",
      motherName: row.motherName ?? "",
      motherJob: row.motherJob ?? "",
      parentAddress: row.parentAddress ?? "",
      guardianName: row.guardianName,
      guardianWhatsapp: row.guardianWhatsapp,
      guardianJob: row.guardianJob ?? "",
      guardianAddress: row.guardianAddress ?? "",
      status: row.status,
      sppSubsidyPercent: String(row.sppSubsidyPercent),
      hasDocKk: row.hasDocKk,
      hasDocIjazah: row.hasDocIjazah,
      hasDocSkl: row.hasDocSkl,
      rfid: row.rfid ?? "",
    });
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = editing
        ? await updateStudentAction(editing.id, form)
        : await createStudentAction(form);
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
      const res = await deleteStudentAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      toast.error("Pilih file CSV.");
      return;
    }
    startTransition(async () => {
      const text = await csvFile.text();
      const parsed = parseCsvText(text);
      const res = await importStudentsCsvAction(
        Number(importSchoolId),
        parsed.map((r) => ({
          nama_lengkap: r.nama_lengkap ?? "",
          nis: r.nis ?? "",
          nisn: r.nisn,
          jk: r.jk,
          nama_wali: r.nama_wali,
          whatsapp_wali: r.whatsapp_wali,
          rfid: r.rfid,
        })),
      );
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="PESERTA DIDIK · BUKU INDUK SISWA"
        title="Manajemen Siswa"
        description={`Kelola buku induk akademik siswa, status, informasi wali murid, dan kartu RFID. Total: ${filtered.length} Data.`}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(
                  "buku_induk_siswa.csv",
                  ["NIS", "NISN", "Nama", "JK", "Lembaga", "Kelas", "Wali", "WhatsApp", "RFID", "Status"],
                  filtered.map((s) => [
                    s.nis,
                    s.nisn,
                    s.name,
                    s.gender,
                    s.schoolName,
                    s.classroomName,
                    s.guardianName,
                    s.guardianWhatsapp,
                    s.rfid,
                    s.status,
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
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              Import
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="hidden h-9 gap-1.5 rounded-lg text-xs sm:inline-flex"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openNew}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              Siswa Baru
            </Button>
          </>
        }
      />

      <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground print:hidden">
        <strong className="font-semibold text-foreground">Akses Portal Siswa Otomatis:</strong>{" "}
        Setiap siswa berstatus <span className="font-semibold text-foreground">AKTIF</span> dapat langsung masuk ke Portal Siswa melalui halaman{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">/login</code>{" "}
        tab <strong className="text-foreground">Portal Siswa (NIS)</strong> menggunakan{" "}
        <strong className="text-foreground">NIS</strong> dan{" "}
        <strong className="text-foreground">Nama Wali</strong> yang tercatat di buku induk ini.
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-12 ag-card-shadow">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari siswa"
            placeholder="Cari nama, NIS, NISN, atau RFID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="sm:col-span-4">
          <Select
            value={schoolFilter}
            onValueChange={(v) => {
              setSchoolFilter(v);
              setClassFilter("ALL");
            }}
          >
            <SelectTrigger aria-label="Filter sekolah" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Sekolah --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Sekolah --</SelectItem>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger aria-label="Filter kelas" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Kelas --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Kelas --</SelectItem>
              {filterClasses.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Profil Siswa</TableHead>
              <TableHead className="text-xs">Kelas</TableHead>
              <TableHead className="text-xs">Alamat</TableHead>
              <TableHead className="text-xs">Subsidi &amp; RFID</TableHead>
              <TableHead className="text-xs">Wali / WhatsApp</TableHead>
              <TableHead className="text-xs">Status</TableHead>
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
                    {row.name}{" "}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      ({row.gender})
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    NIS {row.nis}
                    {row.nisn ? ` · NISN ${row.nisn}` : ""}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium">
                    {row.classroomName ?? "Belum masuk kelas"}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.schoolName}
                  </div>
                </TableCell>
                <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">
                  {row.address ?? "-"}
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {row.rfid ? (
                      <span className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px]">
                        <CreditCard className="size-3 text-primary" aria-hidden="true" />
                        {row.rfid}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Tanpa RFID
                      </span>
                    )}
                    {row.sppSubsidyPercent > 0 && (
                      <div className="font-mono text-[10px] text-primary">
                        Subsidi {row.sppSubsidyPercent}%
                      </div>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs">{row.guardianName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.guardianWhatsapp}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={row.status === "AKTIF" ? "default" : "outline"}
                    className="text-[10px]"
                  >
                    {row.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      title={`Export / Cetak Kartu QR ${row.name}`}
                      aria-label={`Kartu QR ${row.name}`}
                      onClick={() => void openStudentQr(row)}
                    >
                      <QrCode className="size-3.5 text-primary" aria-hidden="true" />
                    </Button>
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
                  colSpan={8}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Tidak ada data siswa ditemukan.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add / Edit Buku Induk Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Siswa: ${editing.name}` : "Registrasi Siswa Baru (Buku Induk)"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pendaftaran siswa berstatus AKTIF otomatis mengaktifkan akses Portal
              Siswa menggunakan NIS dan Nama Wali.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onSubmit} className="space-y-4">
            <Tabs defaultValue="pribadi">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="pribadi">1. Data Pribadi</TabsTrigger>
                <TabsTrigger value="ortu">2. Riwayat &amp; Ortu</TabsTrigger>
                <TabsTrigger value="penempatan">3. Wali &amp; Penempatan</TabsTrigger>
              </TabsList>

              <TabsContent value="pribadi" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-name" className="text-xs">Nama Lengkap *</Label>
                    <Input id="st-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gender" className="text-xs">Jenis Kelamin *</Label>
                    <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v as "L" | "P" })}>
                      <SelectTrigger id="st-gender"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="L">Laki-laki</SelectItem>
                        <SelectItem value="P">Perempuan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-nis" className="text-xs">NIS (Lokal) *</Label>
                    <Input id="st-nis" required value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-nisn" className="text-xs">NISN (Nasional)</Label>
                    <Input id="st-nisn" value={form.nisn} onChange={(e) => setForm({ ...form, nisn: e.target.value })} className="font-mono text-xs" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-bp" className="text-xs">Tempat Lahir</Label>
                    <Input id="st-bp" value={form.birthPlace} onChange={(e) => setForm({ ...form, birthPlace: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-bd" className="text-xs">Tanggal Lahir</Label>
                    <Input id="st-bd" type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-rel" className="text-xs">Agama</Label>
                    <Select value={form.religion} onValueChange={(v) => setForm({ ...form, religion: v })}>
                      <SelectTrigger id="st-rel"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"].map((r) => (
                          <SelectItem key={r} value={r}>{r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="st-addr" className="text-xs">Alamat Tempat Tinggal</Label>
                  <Textarea id="st-addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
              </TabsContent>

              <TabsContent value="ortu" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-prev" className="text-xs">Asal Sekolah</Label>
                    <Input id="st-prev" value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-ey" className="text-xs">Tahun Masuk</Label>
                    <Input id="st-ey" value={form.entryYear} onChange={(e) => setForm({ ...form, entryYear: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-co" className="text-xs">Anak Ke-</Label>
                    <Input id="st-co" type="number" min={1} value={form.childOrder} onChange={(e) => setForm({ ...form, childOrder: e.target.value })} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-fa" className="text-xs">Nama Ayah</Label>
                    <Input id="st-fa" value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-fj" className="text-xs">Pekerjaan Ayah</Label>
                    <Input id="st-fj" value={form.fatherJob} onChange={(e) => setForm({ ...form, fatherJob: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-mo" className="text-xs">Nama Ibu</Label>
                    <Input id="st-mo" value={form.motherName} onChange={(e) => setForm({ ...form, motherName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-mj" className="text-xs">Pekerjaan Ibu</Label>
                    <Input id="st-mj" value={form.motherJob} onChange={(e) => setForm({ ...form, motherJob: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-3">
                  <div className="text-xs font-medium">Kelengkapan Berkas</div>
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox checked={form.hasDocKk} onCheckedChange={(v) => setForm({ ...form, hasDocKk: Boolean(v) })} />
                      Kartu Keluarga
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox checked={form.hasDocIjazah} onCheckedChange={(v) => setForm({ ...form, hasDocIjazah: Boolean(v) })} />
                      Ijazah Terakhir
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <Checkbox checked={form.hasDocSkl} onCheckedChange={(v) => setForm({ ...form, hasDocSkl: Boolean(v) })} />
                      SKL / Mutasi
                    </label>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="penempatan" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gn" className="text-xs">Nama Wali / Penanggung Jawab *</Label>
                    <Input id="st-gn" required value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gw" className="text-xs">No. WhatsApp Wali *</Label>
                    <Input id="st-gw" required value={form.guardianWhatsapp} onChange={(e) => setForm({ ...form, guardianWhatsapp: e.target.value })} className="font-mono text-xs" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-sch" className="text-xs">Sekolah Penempatan *</Label>
                    <Select
                      value={form.schoolId}
                      onValueChange={(v) => setForm({ ...form, schoolId: v, classroomId: "NONE" })}
                    >
                      <SelectTrigger id="st-sch"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {schools.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-cls" className="text-xs">Kelas Tujuan</Label>
                    <Select value={form.classroomId} onValueChange={(v) => setForm({ ...form, classroomId: v })}>
                      <SelectTrigger id="st-cls"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">-- Belum Masuk Kelas --</SelectItem>
                        {formClasses.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="st-rfid" className="text-xs">UID Kartu RFID</Label>
                    <Input id="st-rfid" value={form.rfid} onChange={(e) => setForm({ ...form, rfid: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-sub" className="text-xs">Subsidi SPP (%)</Label>
                    <Input id="st-sub" type="number" min={0} max={100} value={form.sppSubsidyPercent} onChange={(e) => setForm({ ...form, sppSubsidyPercent: e.target.value })} className="font-mono text-xs" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-stat" className="text-xs">Status Siswa</Label>
                    <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as FormState["status"] })}>
                      <SelectTrigger id="st-stat"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AKTIF">Aktif</SelectItem>
                        <SelectItem value="PINDAH">Pindah</SelectItem>
                        <SelectItem value="KELUAR">Keluar / DO</SelectItem>
                        <SelectItem value="LULUS">Lulus</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                {editing ? "Simpan Perubahan" : "Daftarkan Siswa"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import Data Siswa (CSV)</DialogTitle>
            <DialogDescription className="text-xs">
              Kolom wajib: <code className="font-mono">nama_lengkap, nis</code>. Password akun otomatis memakai NIS.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onImport} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="imp-st-s" className="text-xs">Tujuan Sekolah</Label>
              <Select value={importSchoolId} onValueChange={setImportSchoolId}>
                <SelectTrigger id="imp-st-s"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="imp-st-f" className="text-xs">File CSV</Label>
              <Input id="imp-st-f" type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)} />
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0 text-xs"
                onClick={() =>
                  downloadCsv(
                    "template_siswa.csv",
                    ["nama_lengkap", "nis", "nisn", "jk", "nama_wali", "whatsapp_wali", "rfid"],
                    [["Fauzan Kamil", "20269901", "0099887766", "L", "Bapak Kamil", "081234567890", "3000009901"]],
                  )
                }
              >
                Download Template CSV
              </Button>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Import Sekarang
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Static Printable Student QR Card Dialog */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="size-4 text-primary" />
              Kartu QR Absensi Siswa
            </DialogTitle>
            <DialogDescription className="text-xs">
              QR permanen bertanda tangan sistem. Unduh PNG atau cetak untuk kartu absen fisik siswa.
            </DialogDescription>
          </DialogHeader>

          {qrLoading ? (
            <div className="flex h-60 items-center justify-center">
              <Loader2 className="size-7 animate-spin text-muted-foreground" />
            </div>
          ) : qrError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center text-xs text-destructive">
              {qrError}
            </div>
          ) : qrInfo ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="rounded-2xl border-2 border-border bg-white p-3.5 shadow-sm">
                {qrPreviewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrPreviewUrl}
                    alt={`QR Statis ${qrInfo.name}`}
                    className="aspect-square w-56 select-none"
                    draggable={false}
                  />
                ) : null}
              </div>

              <div className="w-full rounded-xl border border-border bg-muted/30 p-3 text-center">
                <p className="truncate text-sm font-bold">{qrInfo.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {qrInfo.nis ? `NIS ${qrInfo.nis}` : "Siswa"}
                  {qrInfo.classroomName ? ` · Kelas ${qrInfo.classroomName}` : ""} · {qrInfo.schoolName}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  <Badge
                    variant="secondary"
                    className="gap-1 bg-emerald-500/15 text-[11px] text-emerald-700 dark:text-emerald-300"
                  >
                    <ShieldCheck className="size-3" />
                    QR Statis Permanen
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    Kode Kartu: {qrInfo.cardPin}
                  </Badge>
                </div>
              </div>

              <div className="w-full space-y-2">
                <Button
                  type="button"
                  className="min-h-10 w-full"
                  disabled={qrExporting !== null}
                  onClick={() => void handleStudentQrExport("card")}
                >
                  {qrExporting === "card" ? (
                    <Loader2 className="mr-1.5 size-4 animate-spin" />
                  ) : (
                    <Download className="mr-1.5 size-4" />
                  )}
                  Download Kartu QR Siap Cetak (PNG)
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-9 text-xs"
                    disabled={qrExporting !== null}
                    onClick={() => void handleStudentQrExport("qr-only")}
                  >
                    {qrExporting === "qr-only" ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                      <ImageDown className="mr-1.5 size-3.5" />
                    )}
                    Export QR Polos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-9 text-xs"
                    disabled={qrExporting !== null}
                    onClick={() => void handleStudentQrExport("print")}
                  >
                    {qrExporting === "print" ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                      <Printer className="mr-1.5 size-3.5" />
                    )}
                    Cetak Kartu
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
