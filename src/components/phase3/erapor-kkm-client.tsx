"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteEraporKkmAction,
  saveEraporKkmAction,
} from "@/actions/erapor-master";
import type { EraporKkm, School, Subject } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export type KkmRow = EraporKkm & { subjectName: string; subjectCode: string };

export function EraporKkmClient({
  schools,
  subjects,
  kkms,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  subjects: Pick<Subject, "id" | "schoolId" | "name" | "code">[];
  kkms: KkmRow[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const unitSubjects = React.useMemo(
    () => subjects.filter((s) => String(s.schoolId) === schoolId),
    [subjects, schoolId],
  );
  const unitKkms = React.useMemo(
    () => kkms.filter((k) => String(k.schoolId) === schoolId),
    [kkms, schoolId],
  );

  const [subjectId, setSubjectId] = React.useState(
    unitSubjects[0] ? String(unitSubjects[0].id) : "",
  );
  const [gradeLevel, setGradeLevel] = React.useState("10");
  const [kkmScore, setKkmScore] = React.useState("75");
  const [weightDaily, setWeightDaily] = React.useState("50");
  const [weightMidterm, setWeightMidterm] = React.useState("25");
  const [weightFinal, setWeightFinal] = React.useState("25");
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setSubjectId(unitSubjects[0] ? String(unitSubjects[0].id) : "");
  }, [unitSubjects, schoolId]);

  const totalWeight =
    (Number(weightDaily) || 0) +
    (Number(weightMidterm) || 0) +
    (Number(weightFinal) || 0);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveEraporKkmAction({
        schoolId: Number(schoolId),
        subjectId: Number(subjectId),
        gradeLevel,
        kkmScore: Number(kkmScore),
        weightDaily: Number(weightDaily),
        weightMidterm: Number(weightMidterm),
        weightFinal: Number(weightFinal),
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteEraporKkmAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Konfigurasi Sistem"
        title="Konfigurasi KKTP"
        description="Tetapkan target capaian minimum (KKTP/KKM) serta komposisi bobot Sumatif Harian, STS, dan SAS per lembaga."
      />

      <div className="flex flex-wrap gap-2">
        {schools.map((s) => (
          <Button
            key={s.id}
            type="button"
            variant={String(s.id) === schoolId ? "default" : "outline"}
            size="sm"
            onClick={() => setSchoolId(String(s.id))}
            className="h-9 rounded-lg text-xs"
          >
            {s.name}
          </Button>
        ))}
      </div>

      <form
        onSubmit={onSave}
        className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Mata Pelajaran</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih mapel" />
              </SelectTrigger>
              <SelectContent>
                {unitSubjects.map((sub) => (
                  <SelectItem key={sub.id} value={String(sub.id)}>
                    {sub.code} - {sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tingkat Kelas</Label>
            <Input
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder="10"
              required
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Target KKTP</Label>
            <Input
              type="number"
              min={1}
              max={100}
              value={kkmScore}
              onChange={(e) => setKkmScore(e.target.value)}
              required
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Harian / STS / SAS (%)</Label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                max={100}
                value={weightDaily}
                onChange={(e) => setWeightDaily(e.target.value)}
                aria-label="Bobot Sumatif Harian"
                className="h-9 px-2 text-center font-mono text-xs"
              />
              <Input
                type="number"
                min={0}
                max={100}
                value={weightMidterm}
                onChange={(e) => setWeightMidterm(e.target.value)}
                aria-label="Bobot Sumatif Tengah Semester"
                className="h-9 px-2 text-center font-mono text-xs"
              />
              <Input
                type="number"
                min={0}
                max={100}
                value={weightFinal}
                onChange={(e) => setWeightFinal(e.target.value)}
                aria-label="Bobot Sumatif Akhir Semester"
                className="h-9 px-2 text-center font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex flex-col justify-end space-y-1.5">
            <div className="text-right font-mono text-[11px]">
              Total:{" "}
              <span
                className={
                  totalWeight === 100
                    ? "font-semibold text-[#047857] dark:text-[#34D399]"
                    : "font-semibold text-destructive"
                }
              >
                {totalWeight}%
              </span>
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={isPending || !subjectId || totalWeight !== 100}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              {isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" aria-hidden="true" />
              )}
              SIMPAN KONFIGURASI
            </Button>
          </div>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Mata Pelajaran</TableHead>
              <TableHead className="text-xs">Tingkat</TableHead>
              <TableHead className="text-xs">KKTP</TableHead>
              <TableHead className="text-xs">Komposisi Nilai</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {unitKkms.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada konfigurasi KKTP pada lembaga ini.
                </TableCell>
              </TableRow>
            ) : (
              unitKkms.map((row, idx) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {row.subjectCode} - {row.subjectName}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Tingkat {row.gradeLevel}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-display text-sm font-semibold tabular-nums">
                    {row.kkmScore}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    Harian {row.weightDaily}% / STS {row.weightMidterm}% / SAS {row.weightFinal}%
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isPending}
                      onClick={() => onDelete(row.id)}
                      aria-label="Hapus konfigurasi KKTP"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
