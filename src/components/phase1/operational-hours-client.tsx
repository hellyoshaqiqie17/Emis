"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { upsertOperationalRuleAction } from "@/actions/timetable";
import type { OperationalRule, School } from "@/db/schema";
import { DAYS_OF_WEEK, OPERATIONAL_SCOPES } from "@/lib/phase1-constants";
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

export function OperationalHoursClient({
  rules,
  schools,
}: {
  rules: OperationalRule[];
  schools: Pick<School, "id" | "name" | "openTime" | "closeTime">[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [gradeScope, setGradeScope] = React.useState("GLOBAL");
  const [editDay, setEditDay] = React.useState<{
    id: number;
    name: string;
  } | null>(null);

  const [openTime, setOpenTime] = React.useState("07:00");
  const [closeTime, setCloseTime] = React.useState("14:00");
  const [scanInStart, setScanInStart] = React.useState("06:00");
  const [scanInEnd, setScanInEnd] = React.useState("08:00");
  const [lateToleranceMin, setLateToleranceMin] = React.useState("15");
  const [scanOutStart, setScanOutStart] = React.useState("13:00");
  const [scanOutEnd, setScanOutEnd] = React.useState("17:00");
  const [isPending, startTransition] = React.useTransition();

  const school = schools.find((s) => String(s.id) === schoolId);

  const getRuleForDay = (dayId: number) =>
    rules.find(
      (r) =>
        String(r.schoolId) === schoolId &&
        r.gradeScope === gradeScope &&
        r.dayOfWeek === dayId,
    );

  const openEditor = (day: { id: number; name: string }) => {
    const existing = getRuleForDay(day.id);
    setEditDay(day);
    setOpenTime(existing?.openTime ?? school?.openTime ?? "07:00");
    setCloseTime(existing?.closeTime ?? school?.closeTime ?? "14:00");
    setScanInStart(existing?.scanInStart ?? "06:00");
    setScanInEnd(existing?.scanInEnd ?? "08:00");
    setLateToleranceMin(String(existing?.lateToleranceMin ?? 15));
    setScanOutStart(existing?.scanOutStart ?? "13:00");
    setScanOutEnd(existing?.scanOutEnd ?? "17:00");
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDay) return;
    startTransition(async () => {
      const res = await upsertOperationalRuleAction({
        schoolId,
        gradeScope,
        dayOfWeek: editDay.id,
        openTime,
        closeTime,
        scanInStart,
        scanInEnd,
        lateToleranceMin,
        scanOutStart,
        scanOutEnd,
      });
      if (res.ok) {
        toast.success(res.message);
        setEditDay(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="JADWAL & PRESENSI · SINKRON KIOSK RFID"
        title="Jadwal Operasional"
        description="Atur rentang waktu scan masuk/pulang dan batas toleransi keterlambatan per lembaga & tingkat."
      />

      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-2 ag-card-shadow">
        <div className="space-y-1">
          <Label htmlFor="op-sch" className="text-xs">Lembaga</Label>
          <Select value={schoolId} onValueChange={setSchoolId}>
            <SelectTrigger id="op-sch" className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="op-lv" className="text-xs">Level / Tingkat</Label>
          <Select value={gradeScope} onValueChange={setGradeScope}>
            <SelectTrigger id="op-lv" className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPERATIONAL_SCOPES.map((sc) => (
                <SelectItem key={sc.value} value={sc.value}>{sc.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Hari</TableHead>
              <TableHead className="text-xs">Jam Kerja</TableHead>
              <TableHead className="text-xs">Rentang Scan Masuk</TableHead>
              <TableHead className="text-xs">Batas Terlambat</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {DAYS_OF_WEEK.map((d) => {
              const r = getRuleForDay(d.id);
              const inTime = r?.openTime ?? school?.openTime ?? "07:00";
              const outTime = r?.closeTime ?? school?.closeTime ?? "14:00";
              return (
                <TableRow key={d.id}>
                  <TableCell className="text-xs font-medium">
                    <span className="mr-2 font-mono text-[10px] text-muted-foreground">
                      {d.short}
                    </span>
                    {d.name}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {inTime} – {outTime}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {r?.scanInStart ?? "06:00"} – {r?.scanInEnd ?? "08:00"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    +{r?.lateToleranceMin ?? 15} Menit
                  </TableCell>
                  <TableCell>
                    {r ? (
                      <Badge className="bg-emerald-600 text-[10px] text-white hover:bg-emerald-600">
                        Tersimpan
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        Default Global
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Edit ${d.name}`}
                      onClick={() => openEditor(d)}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(editDay)} onOpenChange={(o) => !o && setEditDay(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Jadwal Operasional · {editDay?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Data ini otomatis digunakan oleh Kiosk RFID saat mengklasifikasikan
              kehadiran Hadir vs Terlambat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="eo-in" className="text-xs">Jam Masuk (Bel Masuk)</Label>
                <Input id="eo-in" type="time" required value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eo-out" className="text-xs">Jam Pulang (Bel Pulang)</Label>
                <Input id="eo-out" type="time" required value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="eo-s1" className="text-xs">Awal Scan Masuk</Label>
                <Input id="eo-s1" type="time" value={scanInStart} onChange={(e) => setScanInStart(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eo-s2" className="text-xs">Akhir Scan Masuk</Label>
                <Input id="eo-s2" type="time" value={scanInEnd} onChange={(e) => setScanInEnd(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eo-tol" className="text-xs">Toleransi (Menit)</Label>
                <Input id="eo-tol" type="number" min={0} value={lateToleranceMin} onChange={(e) => setLateToleranceMin(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="eo-o1" className="text-xs">Mulai Scan Pulang</Label>
                <Input id="eo-o1" type="time" value={scanOutStart} onChange={(e) => setScanOutStart(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eo-o2" className="text-xs">Akhir Scan Pulang</Label>
                <Input id="eo-o2" type="time" value={scanOutEnd} onChange={(e) => setScanOutEnd(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditDay(null)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
