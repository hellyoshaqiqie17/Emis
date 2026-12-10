"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { assignStudentClassroomAction } from "@/actions/erapor-master";
import type { Classroom, School } from "@/db/schema";
import type { RosterStudent } from "@/components/phase3/promotions-client";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export function EnrollmentsClient({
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
  const [classroomId, setClassroomId] = React.useState(
    schoolClasses[0] ? String(schoolClasses[0].id) : "",
  );
  const [addStudentId, setAddStudentId] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setClassroomId(schoolClasses[0] ? String(schoolClasses[0].id) : "");
  }, [schoolClasses, schoolId]);

  const inClass = React.useMemo(
    () =>
      students.filter(
        (s) =>
          String(s.schoolId) === schoolId &&
          String(s.classroomId ?? "") === classroomId &&
          s.status === "AKTIF",
      ),
    [students, schoolId, classroomId],
  );

  const candidates = React.useMemo(
    () =>
      students.filter(
        (s) =>
          String(s.schoolId) === schoolId &&
          s.status === "AKTIF" &&
          String(s.classroomId ?? "") !== classroomId,
      ),
    [students, schoolId, classroomId],
  );

  React.useEffect(() => {
    setAddStudentId(candidates[0] ? String(candidates[0].profileId) : "");
  }, [candidates]);

  const classMap = React.useMemo(
    () => new Map(classrooms.map((c) => [c.id, c.name])),
    [classrooms],
  );

  const assign = (studentProfileId: number, targetClassId: number | null) => {
    startTransition(async () => {
      const res = await assignStudentClassroomAction({
        studentProfileId,
        classroomId: targetClassId,
      });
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
        eyebrow="Peserta Didik & PTK"
        title="Data Siswa per Kelas"
        description="Lihat daftar siswa aktif tiap rombel kelas serta tempatkan atau pindahkan siswa ke rombel yang sesuai."
      />

      <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
        <div className="grid gap-4 md:grid-cols-3">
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
            <Label className="text-xs">Pilih Rombel / Kelas</Label>
            <Select value={classroomId} onValueChange={setClassroomId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih kelas" />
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
            <Label className="text-xs">Masukkan / Pindahkan Siswa ke Kelas Ini</Label>
            <div className="flex gap-2">
              <Select value={addStudentId} onValueChange={setAddStudentId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih siswa unit ini" />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((st) => (
                    <SelectItem key={st.profileId} value={String(st.profileId)}>
                      {st.name} (
                      {st.classroomId
                        ? classMap.get(st.classroomId) ?? "Kelas Lain"
                        : "Belum Masuk Kelas"}
                      )
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                disabled={isPending || !addStudentId || !classroomId}
                onClick={() => assign(Number(addStudentId), Number(classroomId))}
                className="h-9 shrink-0 gap-1 rounded-lg text-xs"
              >
                {isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <UserPlus className="size-3.5" aria-hidden="true" />
                )}
                Tempatkan
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Nama Siswa</TableHead>
              <TableHead className="text-xs">NIS / NISN</TableHead>
              <TableHead className="text-xs">Gender</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {inClass.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada siswa yang ditempatkan di rombel ini.
                </TableCell>
              </TableRow>
            ) : (
              inClass.map((st, idx) => (
                <TableRow key={st.profileId}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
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
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => assign(st.profileId, null)}
                      className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                    >
                      <UserMinus className="size-3.5" aria-hidden="true" />
                      Keluarkan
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
