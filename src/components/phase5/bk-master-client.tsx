"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createBkRuleAction,
  deleteBkRuleAction,
  toggleBkRuleAction,
} from "@/actions/bk-eoffice";
import type { BkRule, School } from "@/db/schema";
import { BK_CATEGORIES, type BkCategory } from "@/lib/phase5-helpers";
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

export function BkMasterClient({
  schools,
  rules,
}: {
  schools: School[];
  rules: BkRule[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [catFilter, setCatFilter] = React.useState("ALL");

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState<BkCategory>("RINGAN");
  const [points, setPoints] = React.useState("10");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const filtered = React.useMemo(
    () => rules.filter((r) => catFilter === "ALL" || r.category === catFilter),
    [rules, catFilter],
  );

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBkRuleAction({
        schoolId: Number(schoolId),
        name,
        category,
        points: Number(points) || 5,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setName("");
        setPoints("10");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bimbingan Konseling"
        title="Master Tata Tertib"
        description="Kelola daftar kategori pelanggaran dan bobot poin kedisiplinan siswa untuk pencatatan BK."
        actions={
          <Button variant="outline" asChild>
            <Link href="/kesiswaan/bk">Kembali ke Dasbor BK</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Pasal Tata Tertib</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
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
              placeholder="Uraian jenis pelanggaran..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Select
              value={category}
              onValueChange={(v) => setCategory(v as BkCategory)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BK_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              min={1}
              max={200}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder="Poin"
              required
            />
            <Button type="submit" disabled={isPending}>
              {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
              Tambah
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{filtered.length} aturan ditampilkan</p>
            <Select value={catFilter} onValueChange={setCatFilter}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kategori</SelectItem>
                {BK_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis Pelanggaran</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead className="text-right">Bobot Poin</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {schoolMap.get(r.schoolId) ?? "-"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.category === "BERAT"
                            ? "destructive"
                            : r.category === "SEDANG"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {r.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      +{r.points}
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.isActive ? "default" : "outline"}>
                        {r.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await toggleBkRuleAction(r.id);
                              if (res.ok) toast.success(res.message);
                              else toast.error(res.message);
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
                              const res = await deleteBkRuleAction(r.id);
                              if (res.ok) toast.success(res.message);
                              else toast.error(res.message);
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
    </div>
  );
}
