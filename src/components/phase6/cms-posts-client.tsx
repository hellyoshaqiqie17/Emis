"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deletePublicPostAction,
  togglePublicPostAction,
  upsertPublicPostAction,
} from "@/actions/cms";
import type { PublicPost, School } from "@/db/schema";
import { formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { CMS_POST_CATS, type CmsPostCategory } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export function CmsPostsClient({
  schools,
  posts,
}: {
  schools: School[];
  posts: PublicPost[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);

  const allowGlobal = schools.length > 1;
  const defaultSchoolVal = allowGlobal ? "NONE" : String(schools[0]?.id ?? "NONE");

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(defaultSchoolVal);
  const [category, setCategory] = React.useState<CmsPostCategory>("BERITA");
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [content, setContent] = React.useState("");
  const [publishedDate, setPublishedDate] = React.useState(todayIsoDate());

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q),
    );
  }, [posts, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(defaultSchoolVal);
    setCategory("BERITA");
    setTitle("");
    setSummary("");
    setContent("");
    setPublishedDate(todayIsoDate());
    setOpen(true);
  };

  const openEdit = (p: PublicPost) => {
    setEditingId(p.id);
    setSchoolId(p.schoolId ? String(p.schoolId) : defaultSchoolVal);
    setCategory(p.category as CmsPostCategory);
    setTitle(p.title);
    setSummary(p.summary);
    setContent(p.content);
    setPublishedDate(p.publishedDate);
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertPublicPostAction({
        id: editingId,
        schoolId: schoolId !== "NONE" ? Number(schoolId) : null,
        category,
        title,
        summary,
        content,
        publishedDate,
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
        title="Berita & Artikel Publik"
        description="Kelola siaran pengumuman, agenda kalender, dan artikel berita yang tayang di portal informasi publik."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/informasi" target="_blank">
                <ExternalLink className="mr-1.5 h-4 w-4" />
                Lihat Halaman Publik
              </Link>
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Tulis Artikel
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <Input
            placeholder="Cari judul artikel atau ringkasan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Judul &amp; Ringkasan</TableHead>
                  <TableHead>Kategori / Unit</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-md">
                      <div className="font-medium">{p.title}</div>
                      <div className="line-clamp-1 text-xs text-muted-foreground">{p.summary}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline">{p.category}</Badge>
                      <div className="mt-1 text-muted-foreground">
                        {p.schoolId ? schoolMap.get(p.schoolId) ?? "Unit" : "Yayasan"}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{formatShortDate(p.publishedDate)}</TableCell>
                    <TableCell>
                      <Badge variant={p.isPublished ? "default" : "secondary"}>
                        {p.isPublished ? "Tayang" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(p)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const r = await togglePublicPostAction(p.id);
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
                              const r = await deletePublicPostAction(p.id);
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Berita / Pengumuman" : "Tulis Berita / Pengumuman"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as CmsPostCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CMS_POST_CATS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Unit Terkait</Label>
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
                <Label>Tanggal Terbit</Label>
                <Input
                  type="date"
                  value={publishedDate}
                  onChange={(e) => setPublishedDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Judul</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Ringkasan Singkat</Label>
              <Textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Isi Lengkap Artikel</Label>
              <Textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Artikel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
