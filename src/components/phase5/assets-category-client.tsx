"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createAssetCategoryAction,
  deleteAssetCategoryAction,
} from "@/actions/library-assets";
import type { Asset, AssetCategory, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export function AssetsCategoryClient({
  schools,
  categories,
  assets,
}: {
  schools: School[];
  categories: AssetCategory[];
  assets: Asset[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);
  const assetCountByCat = React.useMemo(() => {
    const m = new Map<number, number>();
    for (const a of assets) {
      if (!a.isDeleted && a.categoryId) m.set(a.categoryId, (m.get(a.categoryId) ?? 0) + 1);
    }
    return m;
  }, [assets]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAssetCategoryAction({
        schoolId: Number(schoolId),
        code,
        name,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setCode("");
        setName("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sarana Prasarana"
        title="Kategori Aset"
        description="Kelompokkan jenis barang inventaris untuk memudahkan pelaporan dan kodefikasi sarana."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Kategori Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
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
            <Input
              placeholder="Kode (e.g. TIK)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <Input
              placeholder="Nama Kategori Aset"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
              Simpan Kategori
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama Kategori</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead className="text-right">Jumlah Aset</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">{c.code}</TableCell>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {schoolMap.get(c.schoolId) ?? "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="outline">{assetCountByCat.get(c.id) ?? 0} item</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteAssetCategoryAction(c.id);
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
  );
}
