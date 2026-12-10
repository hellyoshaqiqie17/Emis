"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, FileText, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createLetterAction,
  deleteLetterAction,
  updateLetterStatusAction,
} from "@/actions/bk-eoffice";
import type {
  Letter,
  LetterCategory,
  LetterFormatSetting,
  LetterTemplate,
  School,
} from "@/db/schema";
import { formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import {
  formatLetterNumber,
  LETTER_STATUSES_IN,
  LETTER_STATUSES_OUT,
  renderTemplatePreview,
} from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

export function EofficeLettersClient({
  mode,
  schools,
  categories,
  templates,
  letters,
  formatSettings,
}: {
  mode: "IN" | "OUT";
  schools: School[];
  categories: LetterCategory[];
  templates: LetterTemplate[];
  letters: Letter[];
  formatSettings: LetterFormatSetting[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  const [openCreate, setOpenCreate] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [templateId, setTemplateId] = React.useState("NONE");
  const [letterNo, setLetterNo] = React.useState("");
  const [letterDate, setLetterDate] = React.useState(todayIsoDate());
  const [senderOrRecipient, setSenderOrRecipient] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [signerName, setSignerName] = React.useState("Kepala Sekolah");
  const [dispositionNote, setDispositionNote] = React.useState("");

  const [activeLetter, setActiveLetter] = React.useState<Letter | null>(null);
  const [editStatus, setEditStatus] = React.useState("");
  const [editDisposition, setEditDisposition] = React.useState("");
  const [previewOutLetter, setPreviewOutLetter] = React.useState<Letter | null>(null);

  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s])), [schools]);
  const formatBySchool = React.useMemo(
    () => new Map(formatSettings.map((f) => [f.schoolId, f])),
    [formatSettings],
  );

  const modeLetters = React.useMemo(
    () => letters.filter((l) => l.direction === mode),
    [letters, mode],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return modeLetters.filter((l) => {
      if (statusFilter !== "ALL" && l.status !== statusFilter) return false;
      if (
        q &&
        !l.letterNo.toLowerCase().includes(q) &&
        !l.subject.toLowerCase().includes(q) &&
        !l.senderOrRecipient.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [modeLetters, statusFilter, search]);

  const autoNoPreview = React.useMemo(() => {
    const sid = Number(schoolId);
    const fmt = formatBySchool.get(sid);
    const sch = schoolMap.get(sid);
    const cat = categoryId !== "NONE" ? catMap.get(Number(categoryId)) : undefined;
    const seq =
      modeLetters.filter((l) => l.schoolId === sid).length + 1;
    return formatLetterNumber(
      fmt?.numberPattern ?? "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}",
      {
        seq,
        catCode: cat?.code ?? "UMM",
        unitCode: sch?.level ?? "SEKOLAH",
        dateIso: letterDate,
      },
    );
  }, [schoolId, categoryId, letterDate, formatBySchool, schoolMap, catMap, modeLetters]);

  const onSelectTemplate = (val: string) => {
    setTemplateId(val);
    if (val !== "NONE") {
      const tpl = templates.find((t) => String(t.id) === val);
      if (tpl) {
        if (!subject.trim()) setSubject(tpl.name);
        if (tpl.categoryId) setCategoryId(String(tpl.categoryId));
      }
    }
  };

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLetterAction({
        schoolId: Number(schoolId),
        direction: mode,
        categoryId: categoryId !== "NONE" ? Number(categoryId) : null,
        letterNo,
        letterDate,
        senderOrRecipient,
        subject,
        signerName,
        dispositionNote,
        status: mode === "IN" ? "DITERIMA" : "TERBIT",
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpenCreate(false);
      setLetterNo("");
      setSenderOrRecipient("");
      setSubject("");
      setDispositionNote("");
      router.refresh();
    });
  };

  const onUpdateStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLetter) return;
    startTransition(async () => {
      const res = await updateLetterStatusAction(
        activeLetter.id,
        editStatus,
        editDisposition,
      );
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setActiveLetter(null);
        router.refresh();
      }
    });
  };

  const statusChoices = mode === "IN" ? LETTER_STATUSES_IN : LETTER_STATUSES_OUT;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="E-Office & Persuratan"
        title={mode === "IN" ? "Arsip Surat Masuk" : "Arsip Surat Keluar"}
        description={
          mode === "IN"
            ? "Registrasi surat dinas eksternal yang masuk ke unit beserta lembar catatan disposisi pimpinan."
            : "Terbitkan surat resmi unit dengan penomoran otomatis sesuai pola kop surat dan pratinjau cetak."
        }
        actions={
          <Button onClick={() => setOpenCreate(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            {mode === "IN" ? "Catat Surat Masuk" : "Buat Surat Keluar"}
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Cari nomor surat, perihal, atau instansi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Status</SelectItem>
                {statusChoices.map((st) => (
                  <SelectItem key={st} value={st}>
                    {st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor Surat & Tgl</TableHead>
                  <TableHead>{mode === "IN" ? "Pengirim" : "Tujuan"}</TableHead>
                  <TableHead>Perihal & Kategori</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada arsip surat untuk filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((l) => {
                    const cat = l.categoryId ? catMap.get(l.categoryId) : undefined;
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="font-mono text-xs font-medium">{l.letterNo}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatShortDate(l.letterDate)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{l.senderOrRecipient}</div>
                          <div className="text-xs text-muted-foreground">
                            {schoolMap.get(l.schoolId)?.name ?? "-"}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-md text-xs">
                          <div className="font-medium">{l.subject}</div>
                          {cat && (
                            <Badge variant="outline" className="mt-1 mr-1.5 text-[10px]">
                              {cat.code}
                            </Badge>
                          )}
                          {l.dispositionNote && (
                            <span className="text-muted-foreground">
                              Catatan: {l.dispositionNote}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              l.status === "TERBIT" || l.status === "DISPOSISI"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {l.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {mode === "OUT" && (
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setPreviewOutLetter(l)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setActiveLetter(l);
                                setEditStatus(l.status);
                                setEditDisposition(l.dispositionNote ?? "");
                              }}
                            >
                              {mode === "IN" ? "Disposisi" : "Status"}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-destructive"
                              disabled={isPending}
                              onClick={() =>
                                startTransition(async () => {
                                  const res = await deleteLetterAction(l.id);
                                  if (res.ok) toast.success(res.message);
                                  else toast.error(res.message);
                                  router.refresh();
                                })
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {mode === "IN" ? "Registrasi Surat Masuk" : "Buat Surat Keluar"}
            </DialogTitle>
            <DialogDescription>
              {mode === "IN"
                ? "Masukkan nomor surat sesuai dokumen asli dan ringkasan disposisi awal."
                : "Biarkan nomor surat kosong untuk menggunakan generator nomor otomatis sesuai format kop."}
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
                <Label>Kategori Surat</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Umum (UMM)</SelectItem>
                    {categories
                      .filter((c) => c.schoolId === Number(schoolId))
                      .map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.code} - {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {mode === "OUT" && templates.length > 0 && (
              <div className="space-y-1.5">
                <Label>Ambil dari Templat (Opsional)</Label>
                <Select value={templateId} onValueChange={onSelectTemplate}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Tulis Manual</SelectItem>
                    {templates
                      .filter((t) => t.schoolId === Number(schoolId))
                      .map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.name} ({t.paperFormat})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{mode === "IN" ? "Nomor Surat Asal" : "Nomor Surat (Otomatis jika kosong)"}</Label>
                <Input
                  value={letterNo}
                  onChange={(e) => setLetterNo(e.target.value)}
                  placeholder={mode === "IN" ? "421.3/..." : autoNoPreview}
                  required={mode === "IN"}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Surat</Label>
                <Input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{mode === "IN" ? "Instansi / Pengirim" : "Pihak / Tujuan Surat"}</Label>
              <Input
                value={senderOrRecipient}
                onChange={(e) => setSenderOrRecipient(e.target.value)}
                placeholder={mode === "IN" ? "Dinas Pendidikan..." : "Wali Murid / Instansi..."}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Perihal Surat</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Penandatangan</Label>
                <Input value={signerName} onChange={(e) => setSignerName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>{mode === "IN" ? "Disposisi Awal" : "Catatan Internal"}</Label>
                <Input
                  value={dispositionNote}
                  onChange={(e) => setDispositionNote(e.target.value)}
                  placeholder="Opsional..."
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Surat
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(activeLetter)} onOpenChange={(o) => !o && setActiveLetter(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{mode === "IN" ? "Lembar Disposisi Surat" : "Ubah Status Surat"}</DialogTitle>
            <DialogDescription>{activeLetter?.letterNo}</DialogDescription>
          </DialogHeader>
          <form onSubmit={onUpdateStatus} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Status Dokumen</Label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusChoices.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan Disposisi / Tindak Lanjut</Label>
              <Textarea
                rows={3}
                value={editDisposition}
                onChange={(e) => setEditDisposition(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveLetter(null)}>
                Tutup
              </Button>
              <Button type="submit" disabled={isPending}>
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewOutLetter)} onOpenChange={(o) => !o && setPreviewOutLetter(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Pratinjau Cetak Surat Keluar
            </DialogTitle>
            <DialogDescription>{previewOutLetter?.letterNo}</DialogDescription>
          </DialogHeader>
          {previewOutLetter && (() => {
            const fmt = formatBySchool.get(previewOutLetter.schoolId);
            const matchedTpl = templates.find(
              (t) =>
                t.schoolId === previewOutLetter.schoolId &&
                t.categoryId === previewOutLetter.categoryId,
            );
            const fallbackBody = [
              "Nomor   : {{nomor_surat}}",
              "Tanggal : {{tanggal}}",
              "Perihal : {{perihal}}",
              "Kepada  : {{nama_penerima}}",
              "",
              "Dengan hormat, bersama ini kami sampaikan dokumen resmi terkait perihal di atas.",
              "",
              "Hormat kami,",
              "{{penandatangan}}",
            ].join("\n");
            const lines = renderTemplatePreview(matchedTpl?.bodyHtml ?? fallbackBody, {
              nomor_surat: previewOutLetter.letterNo,
              tanggal: formatShortDate(previewOutLetter.letterDate),
              nama_penerima: previewOutLetter.senderOrRecipient,
              perihal: previewOutLetter.subject,
              penandatangan: previewOutLetter.signerName ?? "Kepala Sekolah",
            });
            return (
              <div className="rounded-lg border border-border bg-white p-6 text-slate-900 space-y-4">
                <div className="border-b-2 border-slate-800 pb-3 text-center">
                  <div className="text-sm font-bold uppercase tracking-wide">
                    {fmt?.headerTitle ?? schoolMap.get(previewOutLetter.schoolId)?.name ?? "SMART CENDEKIA"}
                  </div>
                  <div className="text-xs text-slate-600">{fmt?.headerSubtitle ?? ""}</div>
                </div>
                <div className="space-y-1.5 text-sm leading-relaxed">
                  {lines.map((ln, idx) => (
                    <p key={idx} className={ln.trim() === "" ? "h-3" : ""}>
                      {ln}
                    </p>
                  ))}
                </div>
                {fmt?.footerNote && (
                  <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                    {fmt.footerNote}
                  </div>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOutLetter(null)}>
              Tutup
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="mr-1.5 h-4 w-4" />
              Cetak Surat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
