"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteCmsPageAction,
  toggleCmsPageAction,
  upsertCmsPageAction,
} from "@/actions/cms";
import type { CmsPage } from "@/db/schema";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export function CmsPagesClient({ pages }: { pages: CmsPage[] }) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [slug, setSlug] = React.useState("");
  const [eyebrow, setEyebrow] = React.useState("PROFIL YAYASAN");
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState("1");

  const openCreate = () => {
    setEditingId(undefined);
    setSlug("");
    setEyebrow("PROFIL YAYASAN");
    setTitle("");
    setSubtitle("");
    setBody("");
    setSortOrder(String(pages.length + 1));
    setOpen(true);
  };

  const openEdit = (p: CmsPage) => {
    setEditingId(p.id);
    setSlug(p.slug);
    setEyebrow(p.eyebrow);
    setTitle(p.title);
    setSubtitle(p.subtitle);
    setBody(p.body);
    setSortOrder(String(p.sortOrder));
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertCmsPageAction({
        id: editingId,
        slug,
        eyebrow,
        title,
        subtitle,
        body,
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
        title="Halaman Profil Web"
        description="Kelola halaman profil statis (/profil/[slug]) seperti Visi Misi, Sambutan Ketua, dan Sejarah Lembaga."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Halaman
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Urutan</TableHead>
                  <TableHead>Judul &amp; Subjudul</TableHead>
                  <TableHead>URL Slug</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pages.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">#{p.sortOrder}</TableCell>
                    <TableCell>
                      <div className="font-medium">{p.title}</div>
                      <div className="line-clamp-1 text-xs text-muted-foreground">{p.subtitle}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Link
                        href={`/profil/${p.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        /profil/{p.slug}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.isPublished ? "default" : "secondary"}>
                        {p.isPublished ? "Publik" : "Disembunyikan"}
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
                              const r = await toggleCmsPageAction(p.id);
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
                              const r = await deleteCmsPageAction(p.id);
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
            <DialogTitle>{editingId ? "Edit Halaman Profil" : "Buat Halaman Profil"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Slug URL</Label>
                <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="visi-misi" required />
              </div>
              <div className="space-y-1.5">
                <Label>Label Eyebrow</Label>
                <Input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Urutan Menu</Label>
                <Input
                  type="number"
                  min={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Judul Halaman</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Subjudul</Label>
              <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Konten Teks</Label>
              <Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Halaman
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
