"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createLibraryCategoryAction,
  createLibraryRackAction,
  deleteLibraryCategoryAction,
  deleteLibraryRackAction,
} from "@/actions/library-assets";
import type { LibraryCategory, LibraryRack, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function LibraryTaxonomyClient({
  schools,
  categories,
  racks,
}: {
  schools: School[];
  categories: LibraryCategory[];
  racks: LibraryRack[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));

  const [catCode, setCatCode] = React.useState("");
  const [catName, setCatName] = React.useState("");
  const [catDesc, setCatDesc] = React.useState("");

  const [rackCode, setRackCode] = React.useState("");
  const [rackName, setRackName] = React.useState("");
  const [rackLoc, setRackLoc] = React.useState("");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const onAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLibraryCategoryAction({
        schoolId: Number(schoolId),
        code: catCode,
        name: catName,
        extra: catDesc,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setCatCode("");
        setCatName("");
        setCatDesc("");
        router.refresh();
      }
    });
  };

  const onAddRack = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLibraryRackAction({
        schoolId: Number(schoolId),
        code: rackCode,
        name: rackName,
        extra: rackLoc,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setRackCode("");
        setRackName("");
        setRackLoc("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Kategori & Rak"
        description="Atur klasifikasi bidang ilmu dan penomoran rak penyimpanan fisik perpustakaan."
        actions={
          <Select value={schoolId} onValueChange={setSchoolId}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Pilih unit" />
            </SelectTrigger>
            <SelectContent>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Kategori Koleksi</CardTitle>
            <CardDescription>Pengelompokan buku cetak dan e-book per bidang studi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onAddCategory} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                placeholder="Kode (SAINS)"
                value={catCode}
                onChange={(e) => setCatCode(e.target.value)}
                required
              />
              <Input
                placeholder="Nama Kategori"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
              />
              <Button type="submit" disabled={isPending}>
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                Tambah
              </Button>
              <div className="sm:col-span-3">
                <Label className="sr-only">Deskripsi Kategori</Label>
                <Input
                  placeholder="Keterangan singkat kategori (opsional)"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                />
              </div>
            </form>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Nama & Unit</TableHead>
                    <TableHead className="text-right">Hapus</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs">{c.code}</TableCell>
                      <TableCell>
                        <div className="font-medium">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {schoolMap.get(c.schoolId) ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const r = await deleteLibraryCategoryAction(c.id);
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lokasi Rak Buku</CardTitle>
            <CardDescription>Daftar kode rak untuk penelusuran eksemplar di ruang baca.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onAddRack} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                placeholder="Kode (R-A1)"
                value={rackCode}
                onChange={(e) => setRackCode(e.target.value)}
                required
              />
              <Input
                placeholder="Nama Rak"
                value={rackName}
                onChange={(e) => setRackName(e.target.value)}
                required
              />
              <Button type="submit" disabled={isPending}>
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                Tambah
              </Button>
              <div className="sm:col-span-3">
                <Label className="sr-only">Lokasi Rak</Label>
                <Input
                  placeholder="Lokasi ruangan / lantai (opsional)"
                  value={rackLoc}
                  onChange={(e) => setRackLoc(e.target.value)}
                />
              </div>
            </form>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kode</TableHead>
                    <TableHead>Rak & Lokasi</TableHead>
                    <TableHead className="text-right">Hapus</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {racks.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell>
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.location ?? schoolMap.get(r.schoolId) ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await deleteLibraryRackAction(r.id);
                              if (res.ok) toast.success(res.message);
                              else toast.error(res.message);
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
