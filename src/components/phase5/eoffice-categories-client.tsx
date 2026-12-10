"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createLetterCategoryAction,
  deleteLetterCategoryAction,
} from "@/actions/bk-eoffice";
import type { LetterCategory, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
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

export function EofficeCategoriesClient({
  schools,
  categories,
}: {
  schools: School[];
  categories: LetterCategory[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLetterCategoryAction({
        schoolId: Number(schoolId),
        code,
        name,
        description,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setCode("");
        setName("");
        setDescription("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="E-Office & Persuratan"
        title="Kategori Surat"
        description="Atur kode klasifikasi surat resmi (UND, SK, SKT, dll.) untuk kebutuhan penomoran surat otomatis."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Kategori Klasifikasi</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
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
              placeholder="Kode (e.g. UND)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <Input
              placeholder="Nama Kategori"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              placeholder="Keterangan singkat"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
              Tambah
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
                  <TableHead>Deskripsi</TableHead>
                  <TableHead className="text-right">Hapus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs font-semibold">{c.code}</TableCell>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {schoolMap.get(c.schoolId) ?? "-"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {c.description ?? "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteLetterCategoryAction(c.id);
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
