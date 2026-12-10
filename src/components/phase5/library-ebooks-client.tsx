"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Globe, Library, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  createLibraryEbookAction,
  deleteLibraryEbookAction,
} from "@/actions/library-assets";
import type { LibraryCategory, LibraryEbook, School } from "@/db/schema";
import { EBOOK_SOURCES } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export function LibraryEbooksClient({
  mode = "browse",
  schools,
  categories,
  ebooks,
}: {
  mode?: "browse" | "upload";
  schools: School[];
  categories: LibraryCategory[];
  ebooks: LibraryEbook[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [sourceTab, setSourceTab] = React.useState<"ALL" | "SEKOLAH" | "ONLINE">("ALL");

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [sourceType, setSourceType] = React.useState<(typeof EBOOK_SOURCES)[number]>("SEKOLAH");
  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [fileUrl, setFileUrl] = React.useState("");

  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return ebooks.filter((e) => {
      if (sourceTab !== "ALL" && e.sourceType !== sourceTab) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.author.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [ebooks, sourceTab, search]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLibraryEbookAction({
        schoolId: Number(schoolId),
        categoryId: categoryId !== "NONE" ? Number(categoryId) : null,
        sourceType,
        title,
        author,
        description,
        fileUrl,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setTitle("");
      setAuthor("");
      setDescription("");
      setFileUrl("");
      router.refresh();
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteLibraryEbookAction(id);
      if (!res.ok) toast.error(res.message);
      else toast.success(res.message);
      router.refresh();
    });
  };

  if (mode === "upload") {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Perpustakaan Digital"
          title="Upload E-Book"
          description="Publikasikan modul digital internal sekolah maupun tautan sumber literasi terbuka."
          actions={
            <Button variant="outline" asChild>
              <Link href="/perpustakaan/ebook">Kembali ke Katalog E-Book</Link>
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Upload className="h-4 w-4 text-primary" />
                Formulir Publikasi E-Book
              </CardTitle>
              <CardDescription>
                Pastikan tautan dokumen PDF/reader dapat diakses siswa maupun pendidik.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onCreate} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                    <Label>Jenis Sumber</Label>
                    <Select
                      value={sourceType}
                      onValueChange={(v) => setSourceType(v as (typeof EBOOK_SOURCES)[number])}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SEKOLAH">Koleksi Sekolah</SelectItem>
                        <SelectItem value="ONLINE">Sumber Online</SelectItem>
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
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Judul E-Book</Label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: Modul Kimia Terapan XII"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Penulis / Penyusun</Label>
                    <Input
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Contoh: Tim MGMP Kimia"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>URL Dokumen / Reader (HTTPS)</Label>
                  <Input
                    type="url"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="https://buku.kemdikbud.go.id/..."
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Deskripsi Ringkas</Label>
                  <Textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ringkasan materi atau kelas sasaran..."
                  />
                </div>

                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Publikasikan E-Book
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Publikasi Terbaru</CardTitle>
              <CardDescription>{ebooks.length} koleksi digital aktif</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {ebooks.slice(0, 5).map((item) => (
                <div key={item.id} className="rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-foreground">{item.title}</span>
                    <Badge variant="outline">{item.sourceType}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{item.author}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Katalog E-Book"
        description="Akses modul ajar internal sekolah serta pustaka digital daring untuk pembelajaran mandiri."
        actions={
          <Button asChild>
            <Link href="/perpustakaan/ebook/upload">
              <Plus className="mr-1.5 h-4 w-4" />
              Upload E-Book
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={sourceTab}
          onValueChange={(v) => setSourceTab(v as "ALL" | "SEKOLAH" | "ONLINE")}
        >
          <TabsList>
            <TabsTrigger value="ALL">Semua ({ebooks.length})</TabsTrigger>
            <TabsTrigger value="SEKOLAH">Koleksi Sekolah</TabsTrigger>
            <TabsTrigger value="ONLINE">Sumber Online</TabsTrigger>
          </TabsList>
        </Tabs>
        <Input
          placeholder="Cari judul atau penulis e-book..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Belum ada koleksi e-book untuk filter yang dipilih.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={item.sourceType === "SEKOLAH" ? "default" : "secondary"}>
                    {item.sourceType === "SEKOLAH" ? (
                      <Library className="mr-1 h-3 w-3" />
                    ) : (
                      <Globe className="mr-1 h-3 w-3" />
                    )}
                    {item.sourceType}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {item.categoryId ? catMap.get(item.categoryId) ?? "Umum" : "Umum"}
                  </span>
                </div>
                <CardTitle className="text-base leading-snug">{item.title}</CardTitle>
                <CardDescription className="text-xs">{item.author}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {item.description ?? "Dokumen referensi digital perpustakaan unit."}
                </p>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <Button size="sm" variant="outline" asChild>
                    <a href={item.fileUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Buka E-Book
                    </a>
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={isPending}
                    onClick={() => onDelete(item.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
