"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createRoomAction,
  deleteRoomAction,
  updateRoomAction,
} from "@/actions/academic-master";
import type { Room, School } from "@/db/schema";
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
import { Textarea } from "@/components/ui/textarea";

export type RoomRow = Room & { schoolName: string };

export function RoomsClient({
  items,
  schools,
}: {
  items: RoomRow[];
  schools: Pick<School, "id" | "name" | "level">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<RoomRow | null>(null);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [capacity, setCapacity] = React.useState("32");
  const [description, setDescription] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const openNew = () => {
    setEditing(null);
    setSchoolId(schools[0] ? String(schools[0].id) : "");
    setName("");
    setCode("");
    setCapacity("32");
    setDescription("");
    setOpen(true);
  };

  const openEdit = (r: RoomRow) => {
    setEditing(r);
    setSchoolId(String(r.schoolId));
    setName(r.name);
    setCode(r.code ?? "");
    setCapacity(String(r.capacity));
    setDescription(r.description ?? "");
    setOpen(true);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const payload = { schoolId, name, code, capacity, description };
      const res = editing
        ? await updateRoomAction(editing.id, payload)
        : await createRoomAction(payload);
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
      const res = await deleteRoomAction(id);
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
        eyebrow="DATA INSTITUSI · SARANA RUANG"
        title="Master Ruangan"
        description="Kelola daftar ruang kelas, laboratorium, dan fasilitas gedung sekolah."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={openNew}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Ruangan
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Lembaga (Sekolah)</TableHead>
              <TableHead className="text-xs">Nama Ruangan</TableHead>
              <TableHead className="text-xs">Kode</TableHead>
              <TableHead className="text-xs">Kapasitas</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="text-xs font-medium">
                  {row.schoolName}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.name}
                  </div>
                  {row.description && (
                    <div className="text-[11px] text-muted-foreground">
                      {row.description}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {row.code ? (
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      {row.code}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.capacity} Kursi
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
                  Belum ada data ruangan fisik.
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
              {editing ? `Edit Ruangan: ${editing.name}` : "Tambah Ruangan Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Digunakan sebagai referensi lokasi KBM kelas dan jadwal pelajaran.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="r-school" className="text-xs">
                Sekolah / Lembaga *
              </Label>
              <Select
                value={schoolId}
                onValueChange={setSchoolId}
                disabled={Boolean(editing)}
              >
                <SelectTrigger id="r-school">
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="r-name" className="text-xs">
                  Nama Ruangan *
                </Label>
                <Input
                  id="r-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Lab Komputer 1"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-code" className="text-xs">
                  Kode Ruangan
                </Label>
                <Input
                  id="r-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="LAB-01"
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-cap" className="text-xs">
                Kapasitas (Kursi)
              </Label>
              <Input
                id="r-cap"
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-desc" className="text-xs">
                Keterangan / Fasilitas
              </Label>
              <Textarea
                id="r-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="AC, Proyektor, 36 Kursi"
              />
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
                Simpan Ruangan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
