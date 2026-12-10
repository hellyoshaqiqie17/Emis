"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createClassroomAction,
  deleteClassroomAction,
  updateClassroomAction,
} from "@/actions/academic-master";
import type { Classroom, Room, School } from "@/db/schema";
import { GRADE_LEVELS } from "@/lib/phase1-constants";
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

export type ClassroomRow = Classroom & {
  schoolName: string;
  teacherName: string | null;
  roomName: string | null;
};

export function ClassroomsClient({
  items,
  schools,
  teachers,
  rooms,
}: {
  items: ClassroomRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  teachers: Array<{ id: number; name: string; schoolId: number | null }>;
  rooms: Pick<Room, "id" | "name" | "schoolId">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClassroomRow | null>(null);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [name, setName] = React.useState("");
  const [gradeLevel, setGradeLevel] = React.useState("10");
  const [homeroomTeacherId, setHomeroomTeacherId] = React.useState("NONE");
  const [roomId, setRoomId] = React.useState("NONE");
  const [isPending, startTransition] = React.useTransition();

  const schoolTeachers = React.useMemo(
    () => teachers.filter((t) => String(t.schoolId) === schoolId),
    [teachers, schoolId],
  );
  const schoolRooms = React.useMemo(
    () => rooms.filter((r) => String(r.schoolId) === schoolId),
    [rooms, schoolId],
  );

  const openNew = () => {
    setEditing(null);
    setSchoolId(schools[0] ? String(schools[0].id) : "");
    setName("");
    setGradeLevel("10");
    setHomeroomTeacherId("NONE");
    setRoomId("NONE");
    setOpen(true);
  };

  const openEdit = (row: ClassroomRow) => {
    setEditing(row);
    setSchoolId(String(row.schoolId));
    setName(row.name);
    setGradeLevel(row.gradeLevel);
    setHomeroomTeacherId(
      row.homeroomTeacherId ? String(row.homeroomTeacherId) : "NONE",
    );
    setRoomId(row.roomId ? String(row.roomId) : "NONE");
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = {
        schoolId,
        name,
        gradeLevel,
        homeroomTeacherId,
        roomId,
      };
      const res = editing
        ? await updateClassroomAction(editing.id, payload)
        : await createClassroomAction(payload);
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
      const res = await deleteClassroomAction(id);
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
        eyebrow="DATA INSTITUSI · ROMBONGAN BELAJAR"
        title="Manajemen Kelas"
        description="Kelola rombongan belajar, tingkat kelas, wali kelas, dan ruangan default."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={openNew}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Kelas
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Nama Kelas &amp; Ruangan</TableHead>
              <TableHead className="text-xs">Lembaga (Sekolah)</TableHead>
              <TableHead className="text-xs">Tingkat</TableHead>
              <TableHead className="text-xs">Wali Kelas</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.name}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.roomName ?? "Tanpa ruangan default"}
                  </div>
                </TableCell>
                <TableCell className="text-xs">{row.schoolName}</TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    Level {row.gradeLevel}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs">
                  {row.teacherName ?? (
                    <span className="text-muted-foreground">Belum diatur</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Edit ${row.name}`}
                      onClick={() => openEdit(row)}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending}
                      aria-label={`Hapus ${row.name}`}
                      onClick={() => onDelete(row.id)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data rombongan belajar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Kelas: ${editing.name}` : "Registrasi Kelas Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tips penamaan: SD (1-A), SMP (7-B), SMA (X-IPA-1).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="c-school" className="text-xs">
                Sekolah Induk *
              </Label>
              <Select
                value={schoolId}
                onValueChange={(v) => {
                  setSchoolId(v);
                  setHomeroomTeacherId("NONE");
                  setRoomId("NONE");
                }}
                disabled={Boolean(editing)}
              >
                <SelectTrigger id="c-school">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name} ({s.level})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="c-name" className="text-xs">
                  Nama Kelas *
                </Label>
                <Input
                  id="c-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="X-IPA-1"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-level" className="text-xs">
                  Tingkat / Level *
                </Label>
                <Select value={gradeLevel} onValueChange={setGradeLevel}>
                  <SelectTrigger id="c-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRADE_LEVELS.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g === "Lainnya" ? "Level Lainnya" : `Level ${g}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-teacher" className="text-xs">
                Wali Kelas (Opsional)
              </Label>
              <Select
                value={homeroomTeacherId}
                onValueChange={setHomeroomTeacherId}
              >
                <SelectTrigger id="c-teacher">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">-- Pilih Guru --</SelectItem>
                  {schoolTeachers.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-room" className="text-xs">
                Ruangan Default
              </Label>
              <Select value={roomId} onValueChange={setRoomId}>
                <SelectTrigger id="c-room">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">-- Tanpa Ruangan --</SelectItem>
                  {schoolRooms.map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                Simpan Kelas
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
