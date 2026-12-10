"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { graduateStudentsAction } from "@/actions/assessment";
import type { Classroom, School } from "@/db/schema";
import type { RosterStudent } from "@/components/phase3/promotions-client";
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

export function GraduationsClient({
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
  const [classroomId, setClassroomId] = React.useState("ALL");
  const [graduationYear, setGraduationYear] = React.useState(
    String(new Date().getFullYear()),
  );
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setClassroomId("ALL");
    setSelectedIds([]);
  }, [schoolId]);

  const candidates = React.useMemo(
    () =>
      students.filter((s) => {
        if (String(s.schoolId) !== schoolId || s.status !== "AKTIF") return false;
        if (classroomId !== "ALL" && String(s.classroomId ?? "") !== classroomId) {
          return false;
        }
        return true;
      }),
    [students, schoolId, classroomId],
  );

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? candidates.map((s) => s.profileId) : []);
  };

  const toggleOne = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );
  };

  const onGraduate = () => {
    startTransition(async () => {
      const res = await graduateStudentsAction({
        schoolId: Number(schoolId),
        graduationYear: Number(graduationYear) || new Date().getFullYear(),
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
        title="Proses Kelulusan Akhir"
        description="Tetapkan kelulusan siswa tingkat akhir dan pindahkan profil siswa secara otomatis ke Data Alumni."
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
            <Link href="/master/alumni">
              Data Alumni
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
        <div className="grid gap-4 sm:grid-cols-3">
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
            <Label className="text-xs">Filter Kelas</Label>
            <Select
              value={classroomId}
              onValueChange={(v) => {
                setClassroomId(v);
                setSelectedIds([]);
              }}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kelas Aktif Unit</SelectItem>
                {schoolClasses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name} (Tingkat {c.gradeLevel})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tahun Kelulusan</Label>
            <Input
              type="number"
              min={2000}
              max={2100}
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <span className="text-xs text-muted-foreground">
            {selectedIds.length} dari {candidates.length} siswa aktif dipilih
          </span>
          <Button
            type="button"
            size="sm"
            disabled={isPending || selectedIds.length === 0}
            onClick={onGraduate}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <GraduationCap className="size-3.5" aria-hidden="true" />
            )}
            Luluskan Siswa Terpilih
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
                  checked={candidates.length > 0 && selectedIds.length === candidates.length}
                  onCheckedChange={(v) => toggleAll(Boolean(v))}
                />
              </TableHead>
              <TableHead className="text-xs">Nama Siswa</TableHead>
              <TableHead className="text-xs">NIS / NISN</TableHead>
              <TableHead className="text-xs">Gender</TableHead>
              <TableHead className="text-xs">Status Saat Ini</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {candidates.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Tidak ada siswa berstatus AKTIF pada filter kelas ini.
                </TableCell>
              </TableRow>
            ) : (
              candidates.map((st) => (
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
                  <TableCell className="text-xs">{st.gender}</TableCell>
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
