"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Loader2,
  Plus,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createScheduleAction,
  deleteScheduleAction,
} from "@/actions/timetable";
import type { Classroom, Room, School, Subject, TimeSlot } from "@/db/schema";
import { DAY_NAME, DAYS_OF_WEEK } from "@/lib/phase1-constants";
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

export type ScheduleRow = {
  id: number;
  schoolId: number;
  schoolName: string;
  classroomId: number;
  classroomName: string;
  subjectName: string;
  teacherName: string;
  roomName: string | null;
  dayOfWeek: number;
  slotNumber: number;
  startTime: string;
  endTime: string;
};

export function SchedulesClient({
  items,
  schools,
  classrooms,
  subjects,
  teachers,
  rooms,
  timeSlots,
}: {
  items: ScheduleRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
  subjects: Pick<Subject, "id" | "name" | "schoolId">[];
  teachers: Array<{ id: number; name: string; schoolId: number | null }>;
  rooms: Pick<Room, "id" | "name" | "schoolId">[];
  timeSlots: TimeSlot[];
}) {
  const router = useRouter();
  const [schoolFilter, setSchoolFilter] = React.useState("ALL");
  const [classFilter, setClassFilter] = React.useState("ALL");
  const [dayFilter, setDayFilter] = React.useState("ALL");
  const [query, setQuery] = React.useState("");

  const [open, setOpen] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [classroomId, setClassroomId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [roomId, setRoomId] = React.useState("NONE");
  const [dayOfWeek, setDayOfWeek] = React.useState("1");
  const [timeSlotId, setTimeSlotId] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const filterClasses = React.useMemo(
    () =>
      schoolFilter === "ALL"
        ? classrooms
        : classrooms.filter((c) => String(c.schoolId) === schoolFilter),
    [classrooms, schoolFilter],
  );

  const unitClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );
  const unitSubjects = React.useMemo(
    () => subjects.filter((s) => String(s.schoolId) === schoolId),
    [subjects, schoolId],
  );
  const unitTeachers = React.useMemo(
    () => teachers.filter((t) => String(t.schoolId) === schoolId),
    [teachers, schoolId],
  );
  const unitRooms = React.useMemo(
    () => rooms.filter((r) => String(r.schoolId) === schoolId),
    [rooms, schoolId],
  );
  const unitSlots = React.useMemo(
    () =>
      timeSlots.filter(
        (sl) =>
          String(sl.schoolId) === schoolId &&
          String(sl.dayOfWeek) === dayOfWeek &&
          !sl.isBreak,
      ),
    [timeSlots, schoolId, dayOfWeek],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((r) => {
      if (schoolFilter !== "ALL" && String(r.schoolId) !== schoolFilter) {
        return false;
      }
      if (classFilter !== "ALL" && String(r.classroomId) !== classFilter) {
        return false;
      }
      if (dayFilter !== "ALL" && String(r.dayOfWeek) !== dayFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.teacherName.toLowerCase().includes(q) ||
        r.subjectName.toLowerCase().includes(q) ||
        r.classroomName.toLowerCase().includes(q)
      );
    });
  }, [items, schoolFilter, classFilter, dayFilter, query]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createScheduleAction({
        schoolId,
        classroomId,
        subjectId,
        teacherId,
        roomId,
        dayOfWeek,
        timeSlotId,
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
      const res = await deleteScheduleAction(id);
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
        eyebrow="MANAJEMEN KBM · JADWAL PELAJARAN"
        title="Jadwal Pelajaran"
        description="Kelola jadwal KBM, guru pengampu, dan pembagian ruang kelas lintas lembaga."
        actions={
          <>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Link href="/akademik/generate-jadwal-otomatis">
                <CalendarPlus className="size-3.5 text-primary" aria-hidden="true" />
                Auto-Generate
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="hidden h-9 gap-1.5 rounded-lg text-xs sm:inline-flex"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Cetak PDF
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              Jadwal Baru
            </Button>
          </>
        }
      />

      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-12 ag-card-shadow">
        <div className="relative sm:col-span-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari guru atau mapel"
            placeholder="Cari guru / mapel / kelas..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            value={schoolFilter}
            onValueChange={(v) => {
              setSchoolFilter(v);
              setClassFilter("ALL");
            }}
          >
            <SelectTrigger aria-label="Filter sekolah" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Lembaga --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Lembaga --</SelectItem>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger aria-label="Filter kelas" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Kelas --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Kelas --</SelectItem>
              {filterClasses.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Select value={dayFilter} onValueChange={setDayFilter}>
            <SelectTrigger aria-label="Filter hari" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Hari --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Hari --</SelectItem>
              {DAYS_OF_WEEK.map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Hari &amp; Waktu</TableHead>
              <TableHead className="text-xs">Mata Pelajaran &amp; Ruangan</TableHead>
              <TableHead className="text-xs">Kelas</TableHead>
              <TableHead className="text-xs">Guru Pengampu</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {DAY_NAME[row.dayOfWeek]}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    Slot {row.slotNumber} · {row.startTime}–{row.endTime}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.subjectName}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.roomName ?? "Ruang Kelas"} · {row.schoolName}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {row.classroomName}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs">{row.teacherName}</TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={isPending}
                    aria-label="Hapus jadwal"
                    onClick={() => onDelete(row.id)}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data jadwal sesuai filter. Gunakan tombol{" "}
                  <strong>Auto-Generate</strong> atau{" "}
                  <strong>Jadwal Baru</strong>.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Jadwal Manual</DialogTitle>
            <DialogDescription className="text-xs">
              Sistem otomatis memvalidasi bentrok kelas, guru, dan ruangan pada
              slot yang dipilih.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="j-sch" className="text-xs">Lembaga *</Label>
                <Select
                  value={schoolId}
                  onValueChange={(v) => {
                    setSchoolId(v);
                    setClassroomId("");
                    setSubjectId("");
                    setTeacherId("");
                    setRoomId("NONE");
                    setTimeSlotId("");
                  }}
                >
                  <SelectTrigger id="j-sch"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="j-cls" className="text-xs">Kelas *</Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger id="j-cls"><SelectValue placeholder="-- Pilih Kelas --" /></SelectTrigger>
                  <SelectContent>
                    {unitClasses.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="j-sub" className="text-xs">Mata Pelajaran *</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger id="j-sub"><SelectValue placeholder="-- Pilih Mapel --" /></SelectTrigger>
                  <SelectContent>
                    {unitSubjects.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="j-tea" className="text-xs">Guru Pengampu *</Label>
                <Select value={teacherId} onValueChange={setTeacherId}>
                  <SelectTrigger id="j-tea"><SelectValue placeholder="-- Pilih Guru --" /></SelectTrigger>
                  <SelectContent>
                    {unitTeachers.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="j-day" className="text-xs">Hari *</Label>
                <Select
                  value={dayOfWeek}
                  onValueChange={(v) => {
                    setDayOfWeek(v);
                    setTimeSlotId("");
                  }}
                >
                  <SelectTrigger id="j-day"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="j-slot" className="text-xs">Slot Waktu *</Label>
                <Select value={timeSlotId} onValueChange={setTimeSlotId}>
                  <SelectTrigger id="j-slot"><SelectValue placeholder="-- Pilih Jam --" /></SelectTrigger>
                  <SelectContent>
                    {unitSlots.map((sl) => (
                      <SelectItem key={sl.id} value={String(sl.id)}>
                        Slot {sl.slotNumber} ({sl.startTime}-{sl.endTime})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="j-room" className="text-xs">Ruangan</Label>
                <Select value={roomId} onValueChange={setRoomId}>
                  <SelectTrigger id="j-room"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Default Kelas</SelectItem>
                    {unitRooms.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Jadwal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
