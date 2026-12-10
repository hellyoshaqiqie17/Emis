"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createTimeSlotAction,
  deleteTimeSlotAction,
  generateTimeSlotsAction,
} from "@/actions/academic-master";
import type { School, TimeSlot } from "@/db/schema";
import { DAY_NAME, DAYS_OF_WEEK, timeToMinutes } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export type TimeSlotRow = TimeSlot & { schoolName: string };

export function TimeSlotsClient({
  items,
  schools,
}: {
  items: TimeSlotRow[];
  schools: Pick<School, "id" | "name" | "level">[];
}) {
  const router = useRouter();
  const [genOpen, setGenOpen] = React.useState(false);
  const [manualOpen, setManualOpen] = React.useState(false);

  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [dayOfWeek, setDayOfWeek] = React.useState("1");

  // Generator state
  const [genStart, setGenStart] = React.useState("07:00");
  const [jpDuration, setJpDuration] = React.useState("45");
  const [totalJp, setTotalJp] = React.useState("8");
  const [break1After, setBreak1After] = React.useState("4");
  const [break1Min, setBreak1Min] = React.useState("15");
  const [break2After, setBreak2After] = React.useState("");
  const [break2Min, setBreak2Min] = React.useState("15");

  // Manual state
  const [slotNumber, setSlotNumber] = React.useState("1");
  const [startTime, setStartTime] = React.useState("07:00");
  const [endTime, setEndTime] = React.useState("07:45");
  const [isBreak, setIsBreak] = React.useState(false);

  const [isPending, startTransition] = React.useTransition();

  const onGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await generateTimeSlotsAction({
        schoolId,
        dayOfWeek,
        startTime: genStart,
        jpDurationMin: jpDuration,
        totalJp,
        break1After,
        break1Min,
        break2After,
        break2Min,
      });
      if (res.ok) {
        toast.success(res.message);
        setGenOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onManual = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createTimeSlotAction({
        schoolId,
        dayOfWeek,
        slotNumber,
        startTime,
        endTime,
        isBreak,
      });
      if (res.ok) {
        toast.success(res.message);
        setManualOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteTimeSlotAction(id);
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
        eyebrow="DATA KURIKULUM · MASTER SLOT WAKTU"
        title="Jam Belajar"
        description="Kelola jam belajar dan jam istirahat sebagai patokan mesin jadwal otomatis."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setManualOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Tambah Manual
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setGenOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Clock className="size-3.5" aria-hidden="true" />
              Generate Otomatis
            </Button>
          </>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Lembaga / Sekolah</TableHead>
              <TableHead className="text-xs">Hari</TableHead>
              <TableHead className="text-xs">Slot Ke-</TableHead>
              <TableHead className="text-xs">Waktu (Mulai - Selesai)</TableHead>
              <TableHead className="text-xs">Durasi</TableHead>
              <TableHead className="text-xs">Jenis Slot</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => {
              const mins =
                timeToMinutes(row.endTime) - timeToMinutes(row.startTime);
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {row.schoolName}
                  </TableCell>
                  <TableCell className="text-xs">
                    {DAY_NAME[row.dayOfWeek] ?? row.dayOfWeek}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    Slot {row.slotNumber}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.startTime} – {row.endTime}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {mins} Menit
                  </TableCell>
                  <TableCell>
                    {row.isBreak ? (
                      <Badge variant="outline" className="text-[10px]">
                        Jam Istirahat
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">
                        Jam KBM
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending}
                      aria-label="Hapus slot"
                      onClick={() => onDelete(row.id)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada pengaturan slot waktu. Klik &ldquo;Generate
                  Otomatis&rdquo; untuk menyusun jadwal sehari penuh dalam 1 klik.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Auto-Generator Dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Generator Slot Waktu Cerdas</DialogTitle>
            <DialogDescription className="text-xs">
              Menghapus slot lama pada hari target dan menyusun ulang slot KBM +
              istirahat secara berurutan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onGenerate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="g-school" className="text-xs">
                  Pilih Lembaga *
                </Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger id="g-school">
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
                <Label htmlFor="g-day" className="text-xs">
                  Target Hari *
                </Label>
                <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
                  <SelectTrigger id="g-day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="g-start" className="text-xs">
                  Jam Masuk *
                </Label>
                <Input
                  id="g-start"
                  type="time"
                  required
                  value={genStart}
                  onChange={(e) => setGenStart(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-dur" className="text-xs">
                  Durasi 1 JP (Mnt) *
                </Label>
                <Input
                  id="g-dur"
                  type="number"
                  min={15}
                  max={120}
                  required
                  value={jpDuration}
                  onChange={(e) => setJpDuration(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-tot" className="text-xs">
                  Total Jam KBM *
                </Label>
                <Input
                  id="g-tot"
                  type="number"
                  min={1}
                  max={15}
                  required
                  value={totalJp}
                  onChange={(e) => setTotalJp(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="b1-after" className="text-xs">
                  Istirahat 1 Setelah JP ke-
                </Label>
                <Input
                  id="b1-after"
                  type="number"
                  min={1}
                  value={break1After}
                  onChange={(e) => setBreak1After(e.target.value)}
                  placeholder="4"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b1-min" className="text-xs">
                  Durasi Istirahat 1 (Mnt)
                </Label>
                <Input
                  id="b1-min"
                  type="number"
                  min={5}
                  value={break1Min}
                  onChange={(e) => setBreak1Min(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b2-after" className="text-xs">
                  Istirahat 2 Setelah JP ke-
                </Label>
                <Input
                  id="b2-after"
                  type="number"
                  min={1}
                  value={break2After}
                  onChange={(e) => setBreak2After(e.target.value)}
                  placeholder="Opsional"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b2-min" className="text-xs">
                  Durasi Istirahat 2 (Mnt)
                </Label>
                <Input
                  id="b2-min"
                  type="number"
                  min={5}
                  value={break2Min}
                  onChange={(e) => setBreak2Min(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGenOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Generate Slot Waktu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manual Slot Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Slot Waktu Manual</DialogTitle>
          </DialogHeader>
          <form onSubmit={onManual} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ms-school" className="text-xs">
                  Sekolah / Lembaga *
                </Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger id="ms-school">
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
                <Label htmlFor="ms-day" className="text-xs">
                  Hari *
                </Label>
                <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
                  <SelectTrigger id="ms-day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS_OF_WEEK.map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-no" className="text-xs">
                  Slot Ke- *
                </Label>
                <Input
                  id="ms-no"
                  type="number"
                  min={1}
                  required
                  value={slotNumber}
                  onChange={(e) => setSlotNumber(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-s" className="text-xs">
                  Jam Mulai *
                </Label>
                <Input
                  id="ms-s"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-e" className="text-xs">
                  Jam Selesai *
                </Label>
                <Input
                  id="ms-e"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="ms-break"
                checked={isBreak}
                onCheckedChange={(v) => setIsBreak(Boolean(v))}
              />
              <Label htmlFor="ms-break" className="text-xs font-normal">
                Tandai ini sebagai Jam Istirahat
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Simpan Slot
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
