"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteLibraryBookAction,
  upsertLibraryBookAction,
} from "@/actions/library-assets";
import type {
  LibraryBook,
  LibraryCategory,
  LibraryRack,
  School,
} from "@/db/schema";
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

export function LibraryBooksClient({
  schools,
  categories,
  racks,
  books,
}: {
  schools: School[];
  categories: LibraryCategory[];
  racks: LibraryRack[];
  books: LibraryBook[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [catFilter, setCatFilter] = React.useState("ALL");

  const [open, setOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [rackId, setRackId] = React.useState("NONE");
  const [code, setCode] = React.useState("");
  const [isbn, setIsbn] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [publisher, setPublisher] = React.useState("");
  const [publishYear, setPublishYear] = React.useState("2024");
  const [totalCopies, setTotalCopies] = React.useState("5");

  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const rackMap = React.useMemo(() => new Map(racks.map((r) => [r.id, r.name])), [racks]);
  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (catFilter !== "ALL" && String(b.categoryId ?? "") !== catFilter) return false;
      if (
        q &&
        !b.title.toLowerCase().includes(q) &&
        !b.code.toLowerCase().includes(q) &&
        !b.author.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [books, catFilter, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(String(schools[0]?.id ?? ""));
    setCategoryId("NONE");
    setRackId("NONE");
    setCode("");
    setIsbn("");
    setTitle("");
    setAuthor("");
    setPublisher("");
    setPublishYear("2025");
    setTotalCopies("5");
    setOpen(true);
  };

  const openEdit = (b: LibraryBook) => {
    setEditingId(b.id);
    setSchoolId(String(b.schoolId));
    setCategoryId(b.categoryId ? String(b.categoryId) : "NONE");
    setRackId(b.rackId ? String(b.rackId) : "NONE");
    setCode(b.code);
    setIsbn(b.isbn ?? "");
    setTitle(b.title);
    setAuthor(b.author);
    setPublisher(b.publisher ?? "");
    setPublishYear(b.publishYear ? String(b.publishYear) : "");
    setTotalCopies(String(b.totalCopies));
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertLibraryBookAction({
        id: editingId,
        schoolId: Number(schoolId),
        categoryId: categoryId !== "NONE" ? Number(categoryId) : null,
        rackId: rackId !== "NONE" ? Number(rackId) : null,
        code,
        isbn,
        title,
        author,
        publisher,
        publishYear: publishYear ? Number(publishYear) : null,
        totalCopies: Number(totalCopies) || 1,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteLibraryBookAction(id);
      if (!res.ok) toast.error(res.message);
      else toast.success(res.message);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Katalog Buku Cetak"
        description="Kelola koleksi eksemplar fisik, kode ISBN, pengelompokan kategori, dan lokasi rak."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Buku
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Cari judul, kode katalog, atau pengarang..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={catFilter} onValueChange={setCatFilter}>
              <SelectTrigger className="w-full sm:w-52">
                <SelectValue placeholder="Filter kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kategori</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Judul & Pengarang</TableHead>
                  <TableHead>Kategori / Rak</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead className="text-right">Stok Tersedia</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada judul buku pada katalog ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">{b.code}</TableCell>
                      <TableCell>
                        <div className="font-medium">{b.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {b.author} {b.publishYear ? `(${b.publishYear})` : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{b.categoryId ? catMap.get(b.categoryId) ?? "-" : "Tanpa Kategori"}</div>
                        <div className="text-muted-foreground">
                          {b.rackId ? rackMap.get(b.rackId) ?? "-" : "Belum dipetakan"}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {schoolMap.get(b.schoolId) ?? "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={b.availableCopies > 0 ? "default" : "destructive"}>
                          {b.availableCopies} / {b.totalCopies}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openEdit(b)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            disabled={isPending}
                            onClick={() => onDelete(b.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Buku Cetak" : "Tambah Buku Cetak"}</DialogTitle>
            <DialogDescription>
              Lengkapi detail bibliografi dan jumlah eksemplar yang dimiliki unit sekolah.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <Label>Kode Katalog</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BK-MTK-004" required />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Judul Buku</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Pengarang / Penulis</Label>
                <Input value={author} onChange={(e) => setAuthor(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>ISBN (Opsional)</Label>
                <Input value={isbn} onChange={(e) => setIsbn(e.target.value)} placeholder="978-..." />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Tanpa Kategori</SelectItem>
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
                <Label>Rak Penyimpanan</Label>
                <Select value={rackId} onValueChange={setRackId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Belum Dipetakan</SelectItem>
                    {racks
                      .filter((r) => r.schoolId === Number(schoolId))
                      .map((r) => (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {r.code} - {r.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Penerbit</Label>
                <Input value={publisher} onChange={(e) => setPublisher(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Tahun Terbit</Label>
                <Input
                  type="number"
                  value={publishYear}
                  onChange={(e) => setPublishYear(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Jumlah Eksemplar</Label>
                <Input
                  type="number"
                  min={1}
                  value={totalCopies}
                  onChange={(e) => setTotalCopies(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Buku
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
