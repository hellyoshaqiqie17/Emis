"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteCmsSliderAction,
  toggleCmsSliderAction,
  upsertCmsSliderAction,
} from "@/actions/cms";
import type { CmsSlider, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

export function CmsSlidersClient({
  schools,
  sliders,
}: {
  schools: School[];
  sliders: CmsSlider[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  const allowGlobal = schools.length > 1;
  const defaultSchoolVal = allowGlobal ? "NONE" : String(schools[0]?.id ?? "NONE");

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(defaultSchoolVal);
  const [eyebrow, setEyebrow] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [ctaLabel, setCtaLabel] = React.useState("Selengkapnya");
  const [ctaHref, setCtaHref] = React.useState("/spmb");
  const [sortOrder, setSortOrder] = React.useState("1");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(defaultSchoolVal);
    setEyebrow("");
    setTitle("");
    setSubtitle("");
    setCtaLabel("Selengkapnya");
    setCtaHref("/spmb");
    setSortOrder(String(sliders.length + 1));
    setOpen(true);
  };

  const openEdit = (s: CmsSlider) => {
    setEditingId(s.id);
    setSchoolId(s.schoolId ? String(s.schoolId) : defaultSchoolVal);
    setEyebrow(s.eyebrow ?? "");
    setTitle(s.title);
    setSubtitle(s.subtitle ?? "");
    setCtaLabel(s.ctaLabel ?? "");
    setCtaHref(s.ctaHref ?? "");
    setSortOrder(String(s.sortOrder));
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertCmsSliderAction({
        id: editingId,
        schoolId: schoolId !== "NONE" ? Number(schoolId) : null,
        eyebrow,
        title,
        subtitle,
        ctaLabel,
        ctaHref,
        sortOrder: Number(sortOrder) || 1,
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
        eyebrow="Portal Website (CMS)"
        title="Slider Tampilan"
        description="Kelola banner sorotan utama pada beranda publik yayasan dan unit pendidikan."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Slider
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sliders.map((s) => (
          <Card key={s.id} className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant={s.isActive ? "default" : "outline"}>
                  Urutan #{s.sortOrder} ({s.isActive ? "Aktif" : "Nonaktif"})
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {s.schoolId ? schoolMap.get(s.schoolId) ?? "Unit" : "Yayasan"}
                </span>
              </div>
              {s.eyebrow && (
                <p className="pt-1 font-mono text-[10px] uppercase text-primary">{s.eyebrow}</p>
              )}
              <CardTitle className="text-base leading-snug">{s.title}</CardTitle>
              <CardDescription className="line-clamp-2 text-xs">
                {s.subtitle ?? "-"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between pt-3">
              <span className="text-xs font-medium text-muted-foreground">
                CTA: {s.ctaLabel ?? "-"} ({s.ctaHref ?? "-"})
              </span>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => openEdit(s)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await toggleCmsSliderAction(s.id);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.message);
                      router.refresh();
                    })
                  }
                >
                  <Power className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await deleteCmsSliderAction(s.id);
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Slider" : "Tambah Slider Baru"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Cakupan Unit</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowGlobal && <SelectItem value="NONE">Yayasan (Umum)</SelectItem>}
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Urutan Tampil</Label>
                <Input
                  type="number"
                  min={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Label Atas (Eyebrow)</Label>
              <Input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Judul Utama</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Subjudul</Label>
              <Textarea rows={2} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Teks Tombol CTA</Label>
                <Input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Tautan Tujuan</Label>
                <Input value={ctaHref} onChange={(e) => setCtaHref(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Slider
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
