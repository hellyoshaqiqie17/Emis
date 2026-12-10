"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, QrCode } from "lucide-react";
import { toast } from "sonner";
import { recordManualAttendanceAction } from "@/actions/attendance-ops";
import { todayIsoDate } from "@/lib/phase1-constants";
import { ROLE_LABEL, type Role } from "@/lib/roles";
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

export type AttendanceRow = {
  id: number;
  userId: number;
  userName: string;
  userRole: Role;
  schoolName: string;
  date: string;
  timeIn: string | null;
  status: "HADIR" | "TERLAMBAT" | "IZIN" | "SAKIT" | "ALPA";
  source: string;
  notes: string | null;
};

export type AttendanceUserOption = {
  id: number;
  name: string;
  role: Role;
  schoolName: string;
};

export function ManualAttendanceClient({
  items,
  users,
  embedded = false,
}: {
  items: AttendanceRow[];
  users: AttendanceUserOption[];
  embedded?: boolean;
}) {
  const router = useRouter();
  const [dateFilter, setDateFilter] = React.useState(todayIsoDate());
  const [catFilter, setCatFilter] = React.useState("ALL");

  const [open, setOpen] = React.useState(false);
  const [userId, setUserId] = React.useState(
    users[0] ? String(users[0].id) : "",
  );
  const [date, setDate] = React.useState(todayIsoDate());
  const [status, setStatus] =
    React.useState<AttendanceRow["status"]>("HADIR");
  const [notes, setNotes] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const filtered = React.useMemo(() => {
    return items.filter((r) => {
      if (dateFilter && r.date !== dateFilter) return false;
      if (catFilter === "SISWA" && r.userRole !== "SISWA") return false;
      if (
        catFilter === "GURU" &&
        r.userRole !== "GURU" &&
        r.userRole !== "USTADZ" &&
        r.userRole !== "WALI_KELAS"
      ) {
        return false;
      }
      if (
        catFilter === "STAFF" &&
        (r.userRole === "SISWA" ||
          r.userRole === "GURU" ||
          r.userRole === "USTADZ" ||
          r.userRole === "WALI_KELAS")
      ) {
        return false;
      }
      return true;
    });
  }, [items, dateFilter, catFilter]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordManualAttendanceAction({
        userId,
        date,
        status,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setNotes("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeader
          eyebrow="JADWAL & PRESENSI · MONITORING HARIAN"
          title="Input & Monitoring Presensi Harian"
          description="Data kehadiran real-time siswa dan PTK dari Absensi QR Dinamis, Kiosk RFID, maupun input manual operator."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-9 gap-1.5 rounded-lg text-xs"
              >
                <Link href="/akademik/absensi/qr">
                  <QrCode className="size-4" aria-hidden="true" />
                  Buka Absensi Siswa (Semua Metode)
                </Link>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setOpen(true)}
                className="h-9 gap-1.5 rounded-lg text-xs"
              >
                <Plus className="size-4" aria-hidden="true" />
                Input Presensi Manual
              </Button>
            </div>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              Input &amp; Monitoring Presensi Manual
            </h2>
            <p className="text-xs text-muted-foreground">
              Catat atau perbarui status Hadir, Terlambat, Izin, Sakit, atau Alpa secara manual.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="min-h-10 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Input Presensi Manual
          </Button>
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-2 ag-card-shadow">
        <div className="space-y-1">
          <Label htmlFor="f-date" className="text-xs">Pilih Tanggal</Label>
          <Input
            id="f-date"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-cat" className="text-xs">Kategori</Label>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger id="f-cat" className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua (Siswa &amp; Pegawai)</SelectItem>
              <SelectItem value="SISWA">Siswa</SelectItem>
              <SelectItem value="GURU">Guru (Pendidik)</SelectItem>
              <SelectItem value="STAFF">Staff (Tendik)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Waktu</TableHead>
              <TableHead className="text-xs">Nama Lengkap</TableHead>
              <TableHead className="text-xs">Info / Role</TableHead>
              <TableHead className="text-xs">Sumber</TableHead>
              <TableHead className="text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.date} {row.timeIn ? `· ${row.timeIn}` : ""}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium text-foreground">
                    {row.userName}
                  </div>
                  {row.notes && (
                    <div className="text-[11px] text-muted-foreground">
                      {row.notes}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {ROLE_LABEL[row.userRole]} · {row.schoolName}
                </TableCell>
                <TableCell className="font-mono text-[11px] text-muted-foreground">
                  {row.source === "QR_DYNAMIC"
                    ? "QR Dinamis"
                    : row.source === "KIOSK_RFID"
                      ? "Kiosk RFID"
                      : row.source}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      row.status === "TERLAMBAT" || row.status === "ALPA"
                        ? "destructive"
                        : row.status === "HADIR"
                          ? "default"
                          : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {row.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Data absensi tidak ditemukan untuk tanggal &amp; kategori ini.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Input Presensi Manual</DialogTitle>
            <DialogDescription className="text-xs">
              Catat atau perbarui status kehadiran siswa maupun PTK secara manual.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ma-u" className="text-xs">Pilih Siswa / PTK *</Label>
              <Select value={userId} onValueChange={setUserId}>
                <SelectTrigger id="ma-u" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name} ({ROLE_LABEL[u.role]})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ma-d" className="text-xs">Tanggal *</Label>
                <Input id="ma-d" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ma-s" className="text-xs">Status Kehadiran *</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as AttendanceRow["status"])}>
                  <SelectTrigger id="ma-s" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HADIR">HADIR</SelectItem>
                    <SelectItem value="TERLAMBAT">TERLAMBAT</SelectItem>
                    <SelectItem value="IZIN">IZIN</SelectItem>
                    <SelectItem value="SAKIT">SAKIT</SelectItem>
                    <SelectItem value="ALPA">ALPA</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ma-n" className="text-xs">Keterangan</Label>
              <Input id="ma-n" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opsional..." />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Simpan Presensi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
