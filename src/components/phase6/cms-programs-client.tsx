"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteCmsProgramAction,
  toggleCmsProgramAction,
  upsertCmsProgramAction,
} from "@/actions/cms";
import type { CmsProgram, School } from "@/db/schema";
import { CMS_PROGRAM_CATS } from "@/lib/phase6-helpers";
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

export function CmsProgramsClient({
  schools,
  programs,
}: {
  schools: School[];
  programs: CmsProgram[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  const allowGlobal = schools.length > 1;
  const defaultSchoolVal = allowGlobal ? "NONE" : String(schools[0]?.id ?? "NONE");

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(defaultSchoolVal);
  const [category, setCategory] = React.useState<string>(CMS_PROGRAM_CATS[0]);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [highlightMetric, setHighlightMetric] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState("1");

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(defaultSchoolVal);
    setCategory(CMS_PROGRAM_CATS[0]);
    setTitle("");
    setDescription("");
    setHighlightMetric("");
    setSortOrder(String(programs.length + 1));
    setOpen(true);
  };

  const openEdit = (p: CmsProgram) => {
    setEditingId(p.id);
    setSchoolId(p.schoolId ? String(p.schoolId) : defaultSchoolVal);
    setCategory(p.category);
    setTitle(p.title);
    setDescription(p.description);
    setHighlightMetric(p.highlightMetric ?? "");
    setSortOrder(String(p.sortOrder));
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertCmsProgramAction({
        id: editingId,
        schoolId: schoolId !== "NONE" ? Number(schoolId) : null,
        category,
        title,
        description,
        highlightMetric,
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
        title="Program Unggulan"
        description="Atur daftar program akademik, bahasa, dan prestasi unggulan yang ditampilkan kepada publik."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Program
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {programs.map((p) => (
          <Card key={p.id} className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">{p.category}</Badge>
                <Badge variant={p.isActive ? "default" : "secondary"}>
                  {p.isActive ? "Publik" : "Draft"}
                </Badge>
              </div>
              <CardTitle className="pt-1 text-base">{p.title}</CardTitle>
              <CardDescription className="text-xs">{p.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between pt-3">
              <span className="font-mono text-xs font-semibold text-primary">
                {p.highlightMetric ?? `#${p.sortOrder}`}
              </span>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => openEdit(p)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await toggleCmsProgramAction(p.id);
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
                      const r = await deleteCmsProgramAction(p.id);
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
            <DialogTitle>{editingId ? "Edit Program Unggulan" : "Tambah Program Unggulan"}</DialogTitle>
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
                    {allowGlobal && <SelectItem value="NONE">Yayasan (Semua Unit)</SelectItem>}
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
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CMS_PROGRAM_CATS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Nama Program</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Deskripsi</Label>
              <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Sorotan Capaian (Metrik)</Label>
                <Input
                  value={highlightMetric}
                  onChange={(e) => setHighlightMetric(e.target.value)}
                  placeholder="Contoh: Target 5 Juz Lulus"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Urutan</Label>
                <Input
                  type="number"
                  min={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Program
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
