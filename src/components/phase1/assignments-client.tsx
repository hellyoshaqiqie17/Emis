"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createTeachingAssignmentAction,
  deleteTeachingAssignmentAction,
} from "@/actions/academic-master";
import type { Classroom, School, Subject } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export type AssignmentRow = {
  id: number;
  schoolName: string;
  teacherName: string;
  subjectName: string;
  classroomName: string;
  weeklyHours: number;
};

export function AssignmentsClient({
  items,
  schools,
  teachers,
  subjects,
  classrooms,
}: {
  items: AssignmentRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  teachers: Array<{ id: number; name: string; schoolId: number | null }>;
  subjects: Pick<Subject, "id" | "name" | "schoolId">[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [teacherId, setTeacherId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [classroomId, setClassroomId] = React.useState("");
  const [weeklyHours, setWeeklyHours] = React.useState("4");
  const [isPending, startTransition] = React.useTransition();

  const unitTeachers = React.useMemo(
    () => teachers.filter((t) => String(t.schoolId) === schoolId),
    [teachers, schoolId],
  );
  const unitSubjects = React.useMemo(
    () => subjects.filter((s) => String(s.schoolId) === schoolId),
    [subjects, schoolId],
  );
  const unitClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createTeachingAssignmentAction({
        schoolId,
        teacherId,
        subjectId,
        classroomId,
        weeklyHours,
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteTeachingAssignmentAction(id);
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
        eyebrow="DATA KURIKULUM · REFERENSI GENERATOR JADWAL"
        title="Beban Mengajar Guru"
        description="Pembagian tugas mengajar (Mapel, Kelas, dan Beban JP/Minggu) berdasarkan Tahun Ajaran Aktif."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Beban Mengajar
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Lembaga</TableHead>
              <TableHead className="text-xs">Nama Guru</TableHead>
              <TableHead className="text-xs">Mata Pelajaran</TableHead>
              <TableHead className="text-xs">Kelas</TableHead>
              <TableHead className="text-xs">Beban (JP)</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="text-xs">{row.schoolName}</TableCell>
                <TableCell className="text-xs font-medium text-foreground">
                  {row.teacherName}
                </TableCell>
                <TableCell className="text-xs">{row.subjectName}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {row.classroomName}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {row.weeklyHours} JP / Minggu
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={isPending}
                    aria-label="Hapus penugasan"
                    onClick={() => onDelete(row.id)}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada pembagian tugas mengajar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Beri Tugas Mengajar</DialogTitle>
            <DialogDescription className="text-xs">
              Algoritma Auto-Timetabling akan memecah Beban JP otomatis (mis. 4
              JP menjadi 2 JP + 2 JP di hari berbeda).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ta-school" className="text-xs">
                Pilih Sekolah / Lembaga *
              </Label>
              <Select
                value={schoolId}
                onValueChange={(v) => {
                  setSchoolId(v);
                  setTeacherId("");
                  setSubjectId("");
                  setClassroomId("");
                }}
              >
                <SelectTrigger id="ta-school">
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
              <Label htmlFor="ta-teacher" className="text-xs">
                Pilih Guru *
              </Label>
              <Select value={teacherId} onValueChange={setTeacherId}>
                <SelectTrigger id="ta-teacher">
                  <SelectValue placeholder="-- Pilih Guru --" />
                </SelectTrigger>
                <SelectContent>
                  {unitTeachers.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ta-sub" className="text-xs">
                Mata Pelajaran *
              </Label>
              <Select value={subjectId} onValueChange={setSubjectId}>
                <SelectTrigger id="ta-sub">
                  <SelectValue placeholder="-- Pilih Mapel --" />
                </SelectTrigger>
                <SelectContent>
                  {unitSubjects.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ta-cls" className="text-xs">
                  Mengajar di Kelas *
                </Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger id="ta-cls">
                    <SelectValue placeholder="-- Pilih Kelas --" />
                  </SelectTrigger>
                  <SelectContent>
                    {unitClasses.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ta-jp" className="text-xs">
                  Beban JP / Minggu *
                </Label>
                <Input
                  id="ta-jp"
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={weeklyHours}
                  onChange={(e) => setWeeklyHours(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Simpan Penugasan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
