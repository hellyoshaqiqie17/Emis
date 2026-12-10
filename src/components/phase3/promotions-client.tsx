"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { promoteStudentsAction } from "@/actions/assessment";
import type { Classroom, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export type RosterStudent = {
  profileId: number;
  schoolId: number;
  classroomId: number | null;
  nis: string;
  nisn: string | null;
  status: string;
  name: string;
  gender: string;
};

export function PromotionsClient({
  schools,
  classrooms,
  students,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  classrooms: Pick<Classroom, "id" | "schoolId" | "name" | "gradeLevel">[];
  students: RosterStudent[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const schoolClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );
  const [sourceClassId, setSourceClassId] = React.useState(
    schoolClasses[0] ? String(schoolClasses[0].id) : "",
  );
  const [mode, setMode] = React.useState<"NAIK_KELAS" | "LULUSKAN">("NAIK_KELAS");
  const [targetClassId, setTargetClassId] = React.useState(
    schoolClasses[1] ? String(schoolClasses[1].id) : "",
  );
  const [gradYear, setGradYear] = React.useState(String(new Date().getFullYear()));
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setSourceClassId(schoolClasses[0] ? String(schoolClasses[0].id) : "");
    setTargetClassId(schoolClasses[1] ? String(schoolClasses[1].id) : "");
    setSelectedIds([]);
  }, [schoolClasses, schoolId]);

  const classStudents = React.useMemo(
    () =>
      students.filter(
        (s) =>
          String(s.schoolId) === schoolId &&
          String(s.classroomId ?? "") === sourceClassId &&
          s.status === "AKTIF",
      ),
    [students, schoolId, sourceClassId],
  );

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? classStudents.map((s) => s.profileId) : []);
  };

  const toggleOne = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );
  };

  const onSubmit = () => {
    startTransition(async () => {
      const res = await promoteStudentsAction({
        schoolId: Number(schoolId),
        sourceClassroomId: Number(sourceClassId),
        mode,
        targetClassroomId: mode === "NAIK_KELAS" ? Number(targetClassId) : null,
        graduationYear: Number(gradYear) || new Date().getFullYear(),
        studentProfileIds: selectedIds,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setSelectedIds([]);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Asesmen & Evaluasi"
        title="Manajemen Penaikan Kelas"
        description="Proses kenaikan rombel siswa secara massal atau kelulusan menuju daftar alumni."
      />

      <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
        <div className="grid gap-4 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Unit Lembaga</Label>
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger className="h-9 text-xs">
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
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Kelas Asal</Label>
            <Select
              value={sourceClassId}
              onValueChange={(v) => {
                setSourceClassId(v);
                setSelectedIds([]);
              }}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih kelas asal" />
              </SelectTrigger>
              <SelectContent>
                {schoolClasses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name} (Tingkat {c.gradeLevel})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Aksi Penetapan</Label>
            <Select
              value={mode}
              onValueChange={(v) => setMode(v as "NAIK_KELAS" | "LULUSKAN")}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NAIK_KELAS">Naik Kelas (Pindah Rombel)</SelectItem>
                <SelectItem value="LULUSKAN">Luluskan ke Data Alumni</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {mode === "NAIK_KELAS" ? (
            <div className="space-y-1.5">
              <Label className="text-xs">Kelas Tujuan</Label>
              <Select value={targetClassId} onValueChange={setTargetClassId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih kelas tujuan" />
                </SelectTrigger>
                <SelectContent>
                  {schoolClasses
                    .filter((c) => String(c.id) !== sourceClassId)
                    .map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name} (Tingkat {c.gradeLevel})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs">Tahun Lulus</Label>
              <Input
                type="number"
                value={gradYear}
                onChange={(e) => setGradYear(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <span className="text-xs text-muted-foreground">
            {selectedIds.length} dari {classStudents.length} siswa aktif dipilih
          </span>
          <Button
            type="button"
            size="sm"
            disabled={isPending || selectedIds.length === 0}
            onClick={onSubmit}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : mode === "NAIK_KELAS" ? (
              <ArrowRight className="size-3.5" aria-hidden="true" />
            ) : (
              <GraduationCap className="size-3.5" aria-hidden="true" />
            )}
            SIMPAN PERUBAHAN
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">
                <Checkbox
                  aria-label="Pilih semua siswa"
                  checked={
                    classStudents.length > 0 && selectedIds.length === classStudents.length
                  }
                  onCheckedChange={(v) => toggleAll(Boolean(v))}
                />
              </TableHead>
              <TableHead className="text-xs">Nama Lengkap</TableHead>
              <TableHead className="text-xs">NIS / NISN</TableHead>
              <TableHead className="text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {classStudents.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Tidak ada siswa aktif pada kelas asal terpilih.
                </TableCell>
              </TableRow>
            ) : (
              classStudents.map((st) => (
                <TableRow key={st.profileId}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Pilih ${st.name}`}
                      checked={selectedIds.includes(st.profileId)}
                      onCheckedChange={(v) => toggleOne(st.profileId, Boolean(v))}
                    />
                  </TableCell>
                  <TableCell className="font-medium text-foreground">{st.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {st.nis} {st.nisn ? `/ ${st.nisn}` : ""}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className="bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                    >
                      {st.status}
                    </Badge>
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
