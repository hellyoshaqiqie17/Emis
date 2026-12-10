"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteLetterTemplateAction,
  upsertLetterTemplateAction,
} from "@/actions/bk-eoffice";
import type { LetterCategory, LetterTemplate, School } from "@/db/schema";
import { PAPER_FORMATS, renderTemplatePreview } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

const PLACEHOLDERS = [
  "{{nomor_surat}}",
  "{{tanggal}}",
  "{{nama_penerima}}",
  "{{perihal}}",
  "{{penandatangan}}",
];

export function EofficeTemplatesClient({
  schools,
  categories,
  templates,
}: {
  schools: School[];
  categories: LetterCategory[];
  templates: LetterTemplate[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const [previewItem, setPreviewItem] = React.useState<LetterTemplate | null>(null);

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [name, setName] = React.useState("");
  const [paperFormat, setPaperFormat] =
    React.useState<(typeof PAPER_FORMATS)[number]>("A4");
  const [bodyHtml, setBodyHtml] = React.useState("");

  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(String(schools[0]?.id ?? ""));
    setCategoryId("NONE");
    setName("");
    setPaperFormat("A4");
    setBodyHtml(
      [
        "Nomor   : {{nomor_surat}}",
        "Hal     : {{perihal}}",
        "Kepada  : {{nama_penerima}}",
        "",
        "Dengan hormat,",
        "Melalui surat ini kami sampaikan pemberitahuan resmi terkait perihal tersebut.",
        "",
        "Hormat kami,",
        "{{penandatangan}}",
      ].join("\n"),
    );
    setOpen(true);
  };

  const openEdit = (t: LetterTemplate) => {
    setEditingId(t.id);
    setSchoolId(String(t.schoolId));
    setCategoryId(t.categoryId ? String(t.categoryId) : "NONE");
    setName(t.name);
    setPaperFormat((t.paperFormat as (typeof PAPER_FORMATS)[number]) ?? "A4");
    setBodyHtml(t.bodyHtml);
    setOpen(true);
  };

  const insertPlaceholder = (token: string) => {
    setBodyHtml((prev) => `${prev}${prev.endsWith("\n") || prev.length === 0 ? "" : " "}${token}`);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertLetterTemplateAction({
        id: editingId,
        schoolId: Number(schoolId),
        categoryId: categoryId !== "NONE" ? Number(categoryId) : null,
        name,
        paperFormat,
        bodyHtml,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="E-Office & Persuratan"
        title="Templat Dokumen"
        description="Rancang templat standar surat keterangan, undangan, atau SK dengan variabel dinamis ukuran A4 maupun F4."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Buat Templat
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => (
          <Card key={t.id} className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">{t.paperFormat}</Badge>
                <span className="text-xs text-muted-foreground">
                  {t.categoryId ? catMap.get(t.categoryId) ?? "Umum" : "Umum"}
                </span>
              </div>
              <CardTitle className="text-base">{t.name}</CardTitle>
              <CardDescription className="line-clamp-3 whitespace-pre-line text-xs">
                {t.bodyHtml}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-2 pt-3">
              <Button size="sm" variant="outline" onClick={() => setPreviewItem(t)}>
                <Eye className="mr-1.5 h-3.5 w-3.5" />
                Pratinjau
              </Button>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => openEdit(t)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await deleteLetterTemplateAction(t.id);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.message);
                      router.refresh();
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Templat Surat" : "Buat Templat Surat"}</DialogTitle>
            <DialogDescription>
              Klik token variabel di bawah untuk menyisipkan isian otomatis ke dalam badan surat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={setSchoolId} disabled={Boolean(editingId)}>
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
                <Label>Kategori</Label>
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
              <div className="space-y-1.5">
                <Label>Ukuran Kertas</Label>
                <Select
                  value={paperFormat}
                  onValueChange={(v) => setPaperFormat(v as (typeof PAPER_FORMATS)[number])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAPER_FORMATS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Nama Templat</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {PLACEHOLDERS.map((tok) => (
                  <Button
                    key={tok}
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2 font-mono text-[11px]"
                    onClick={() => insertPlaceholder(tok)}
                  >
                    {tok}
                  </Button>
                ))}
              </div>
              <Textarea
                rows={8}
                value={bodyHtml}
                onChange={(e) => setBodyHtml(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Templat
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewItem)} onOpenChange={(o) => !o && setPreviewItem(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{previewItem?.name}</DialogTitle>
            <DialogDescription>Contoh hasil substitusi variabel templat ({previewItem?.paperFormat})</DialogDescription>
          </DialogHeader>
          {previewItem && (
            <div className="rounded-lg border border-border bg-white p-5 text-sm text-slate-900 space-y-1.5">
              {renderTemplatePreview(previewItem.bodyHtml, {
                nomor_surat: "005/SKT/SMA/XII/2026",
                tanggal: "01 Des 2026",
                nama_penerima: "Ali Akbar (Kelas X-IPA-1)",
                perihal: previewItem.name,
                penandatangan: "Dra. Siti Aminah, M.Pd.",
              }).map((ln, idx) => (
                <p key={idx} className={ln.trim() === "" ? "h-3" : ""}>
                  {ln}
                </p>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
