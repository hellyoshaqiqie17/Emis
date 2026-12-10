"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarRange, Download, Printer, QrCode, Search } from "lucide-react";
import type { Classroom, School } from "@/db/schema";
import {
  formatAttendanceSourceLabel,
  groupAttendanceByMonth,
  isDateInRange,
  resolveAcademicYearFromDate,
  resolveRecapDateRange,
  summarizeAttendanceRows,
  type AnnualKind,
  type RecapPeriodMode,
  type SemesterKind,
} from "@/lib/attendance-recap";
import { downloadCsv } from "@/lib/csv";
import { todayIsoDate } from "@/lib/phase1-constants";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type GlobalAttRow = {
  id: number;
  userId: number;
  nis: string | null;
  date: string;
  userName: string;
  userRole: Role;
  schoolId: number;
  schoolName: string;
  classroomId: number | null;
  detailLabel: string;
  inTime: string | null;
  outTime: string | null;
  durationMin: number | null;
  status: string;
  source: string;
  notes: string | null;
};

type UserRecapRow = {
  userId: number;
  userName: string;
  nis: string | null;
  userRole: Role;
  schoolName: string;
  detailLabel: string;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  total: number;
  qrCount: number;
  rfidCount: number;
  manualCount: number;
  attendanceRatePct: number;
};

export function AttendanceReportClient({
  title,
  eyebrow,
  items,
  schools,
  classrooms,
  academicYearNames = [],
  todayIso,
  defaultCategory = "ALL",
}: {
  title: string;
  eyebrow: string;
  items: GlobalAttRow[];
  schools: Pick<School, "id" | "name">[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
  academicYearNames?: string[];
  todayIso?: string;
  defaultCategory?: "ALL" | "SISWA" | "GURU" | "STAFF";
}) {
  const effectiveToday = todayIso || todayIsoDate();
  const initialAcademic = React.useMemo(
    () => resolveAcademicYearFromDate(effectiveToday),
    [effectiveToday],
  );

  const academicYearOptions = React.useMemo(() => {
    const baseYear = initialAcademic.calendarYear;
    const set = new Set<string>([
      ...academicYearNames,
      initialAcademic.academicYear,
      `${baseYear - 1}/${baseYear}`,
      `${baseYear}/${baseYear + 1}`,
      `${baseYear + 1}/${baseYear + 2}`,
    ]);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [academicYearNames, initialAcademic]);

  const calendarYearOptions = React.useMemo(() => {
    const y = initialAcademic.calendarYear;
    return [y + 1, y, y - 1, y - 2];
  }, [initialAcademic]);

  // Period controls
  const [periodMode, setPeriodMode] = React.useState<RecapPeriodMode>("BULANAN");
  const [dayIso, setDayIso] = React.useState(effectiveToday);
  const [monthKey, setMonthKey] = React.useState(initialAcademic.monthKey);
  const [academicYear, setAcademicYear] = React.useState(
    academicYearNames[0] || initialAcademic.academicYear,
  );
  const [semester, setSemester] = React.useState<SemesterKind>(
    initialAcademic.semester,
  );
  const [annualKind, setAnnualKind] = React.useState<AnnualKind>("ACADEMIC");
  const [calendarYear, setCalendarYear] = React.useState(
    initialAcademic.calendarYear,
  );
  const [customStart, setCustomStart] = React.useState("");
  const [customEnd, setCustomEnd] = React.useState("");

  // Entity & status filters
  const [category, setCategory] = React.useState<string>(defaultCategory);
  const [schoolFilter, setSchoolFilter] = React.useState("ALL");
  const [classFilter, setClassFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [sourceFilter, setSourceFilter] = React.useState("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"rekap" | "bulanan" | "log">(
    "rekap",
  );

  const dateRange = React.useMemo(
    () =>
      resolveRecapDateRange({
        mode: periodMode,
        dayIso,
        monthKey,
        academicYear,
        semester,
        annualKind,
        calendarYear,
        customStart,
        customEnd,
      }),
    [
      periodMode,
      dayIso,
      monthKey,
      academicYear,
      semester,
      annualKind,
      calendarYear,
      customStart,
      customEnd,
    ],
  );

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((r) => {
      if (!isDateInRange(r.date, dateRange)) return false;
      if (schoolFilter !== "ALL" && String(r.schoolId) !== schoolFilter) {
        return false;
      }
      if (classFilter !== "ALL" && String(r.classroomId) !== classFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (sourceFilter !== "ALL" && r.source !== sourceFilter) return false;
      if (category === "SISWA" && r.userRole !== "SISWA") return false;
      if (
        category === "GURU" &&
        r.userRole !== "GURU" &&
        r.userRole !== "USTADZ" &&
        r.userRole !== "WALI_KELAS"
      ) {
        return false;
      }
      if (
        category === "STAFF" &&
        (r.userRole === "SISWA" ||
          r.userRole === "GURU" ||
          r.userRole === "USTADZ" ||
          r.userRole === "WALI_KELAS")
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.userName} ${r.nis ?? ""} ${r.detailLabel} ${r.schoolName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    items,
    dateRange,
    schoolFilter,
    classFilter,
    statusFilter,
    sourceFilter,
    category,
    searchQuery,
  ]);

  const summary = React.useMemo(() => summarizeAttendanceRows(filtered), [filtered]);
  const monthlyRows = React.useMemo(() => groupAttendanceByMonth(filtered), [filtered]);

  const userRecapRows: UserRecapRow[] = React.useMemo(() => {
    const byUser = new Map<number, GlobalAttRow[]>();
    for (const r of filtered) {
      const list = byUser.get(r.userId);
      if (list) list.push(r);
      else byUser.set(r.userId, [r]);
    }
    return Array.from(byUser.values())
      .map((rows) => {
        const first = rows[0];
        const agg = summarizeAttendanceRows(rows);
        return {
          userId: first.userId,
          userName: first.userName,
          nis: first.nis,
          userRole: first.userRole,
          schoolName: first.schoolName,
          detailLabel: first.detailLabel,
          ...agg,
        };
      })
      .sort((a, b) => a.userName.localeCompare(b.userName));
  }, [filtered]);

  const filterClasses =
    schoolFilter === "ALL"
      ? classrooms
      : classrooms.filter((c) => String(c.schoolId) === schoolFilter);

  const handleExportCsv = () => {
    if (activeTab === "rekap") {
      downloadCsv(
        `rekap_presensi_${dateRange.fileSlug}.csv`,
        [
          "Periode",
          "Nama",
          "NIS",
          "Kelas/Jabatan",
          "Lembaga",
          "Hadir",
          "Terlambat",
          "Izin",
          "Sakit",
          "Alpa",
          "Total",
          "Persentase(%)",
          "Via QR",
          "Via RFID",
          "Via Manual",
        ],
        userRecapRows.map((r) => [
          dateRange.label,
          r.userName,
          r.nis ?? "-",
          r.detailLabel,
          r.schoolName,
          r.hadir,
          r.terlambat,
          r.izin,
          r.sakit,
          r.alpa,
          r.total,
          r.attendanceRatePct,
          r.qrCount,
          r.rfidCount,
          r.manualCount,
        ]),
      );
      return;
    }
    if (activeTab === "bulanan") {
      downloadCsv(
        `tren_bulanan_presensi_${dateRange.fileSlug}.csv`,
        [
          "Bulan",
          "Hadir",
          "Terlambat",
          "Izin",
          "Sakit",
          "Alpa",
          "Total",
          "Persentase(%)",
          "Via QR",
          "Via RFID",
          "Via Manual",
        ],
        monthlyRows.map((m) => [
          m.monthLabel,
          m.hadir,
          m.terlambat,
          m.izin,
          m.sakit,
          m.alpa,
          m.total,
          m.attendanceRatePct,
          m.qrCount,
          m.rfidCount,
          m.manualCount,
        ]),
      );
      return;
    }
    downloadCsv(
      `log_absensi_${dateRange.fileSlug}.csv`,
      [
        "Tanggal",
        "Nama",
        "NIS",
        "Role/Kelas",
        "Lembaga",
        "Masuk(WIB)",
        "Pulang(WIB)",
        "Durasi(Mnt)",
        "Metode",
        "Status",
        "Keterangan",
      ],
      filtered.map((r) => [
        r.date,
        r.userName,
        r.nis ?? "-",
        r.detailLabel,
        r.schoolName,
        r.inTime ?? "-",
        r.outTime ?? "-",
        r.durationMin ?? "-",
        formatAttendanceSourceLabel(r.source),
        r.status,
        r.notes ?? "-",
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description="Rekapitulasi terintegrasi (QR Dinamis, Kiosk RFID, & Manual) untuk periode Harian, Bulanan, Semester, dan Tahunan."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild className="h-9 gap-1.5 text-xs">
              <Link href="/akademik/absensi/qr">
                <QrCode className="size-3.5" aria-hidden="true" />
                Scan QR Siswa
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Cetak / PDF
            </Button>
          </div>
        }
      />

      {/* Period Preset Selector Card (Bulanan / Semester / Tahunan / Harian / Rentang / Semua) */}
      <Card className="min-w-0">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "BULANAN", label: "Bulanan" },
                  { id: "SEMESTER", label: "Semester" },
                  { id: "TAHUNAN", label: "Tahunan" },
                  { id: "HARIAN", label: "Harian" },
                  { id: "CUSTOM", label: "Rentang Tanggal" },
                  { id: "ALL", label: "Semua" },
                ] as const
              ).map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="sm"
                  variant={periodMode === p.id ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => setPeriodMode(p.id)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <Badge variant="secondary" className="gap-1.5 font-mono text-[11px]">
              <CalendarRange className="size-3.5" />
              {dateRange.label}
            </Badge>
          </div>

          {/* Dynamic Period Inputs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {periodMode === "HARIAN" && (
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="ra-day" className="text-[11px]">
                  Pilih Tanggal
                </Label>
                <Input
                  id="ra-day"
                  type="date"
                  value={dayIso}
                  onChange={(e) => setDayIso(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}

            {periodMode === "BULANAN" && (
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="ra-month" className="text-[11px]">
                  Pilih Bulan
                </Label>
                <Input
                  id="ra-month"
                  type="month"
                  value={monthKey}
                  onChange={(e) => setMonthKey(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}

            {periodMode === "SEMESTER" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="ra-ta" className="text-[11px]">
                    Tahun Ajaran
                  </Label>
                  <Select value={academicYear} onValueChange={setAcademicYear}>
                    <SelectTrigger id="ra-ta" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {academicYearOptions.map((ay) => (
                        <SelectItem key={ay} value={ay}>
                          TA {ay}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ra-sem" className="text-[11px]">
                    Semester
                  </Label>
                  <Select
                    value={semester}
                    onValueChange={(v) => setSemester(v as SemesterKind)}
                  >
                    <SelectTrigger id="ra-sem" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GANJIL">Semester Ganjil (Jul - Des)</SelectItem>
                      <SelectItem value="GENAP">Semester Genap (Jan - Jun)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {periodMode === "TAHUNAN" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="ra-akind" className="text-[11px]">
                    Jenis Tahun
                  </Label>
                  <Select
                    value={annualKind}
                    onValueChange={(v) => setAnnualKind(v as AnnualKind)}
                  >
                    <SelectTrigger id="ra-akind" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACADEMIC">Tahun Ajaran (Jul - Jun)</SelectItem>
                      <SelectItem value="CALENDAR">Tahun Kalender (Jan - Des)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ra-ayear" className="text-[11px]">
                    {annualKind === "ACADEMIC" ? "Tahun Ajaran" : "Tahun Kalender"}
                  </Label>
                  {annualKind === "ACADEMIC" ? (
                    <Select value={academicYear} onValueChange={setAcademicYear}>
                      <SelectTrigger id="ra-ayear" className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {academicYearOptions.map((ay) => (
                          <SelectItem key={ay} value={ay}>
                            TA {ay}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select
                      value={String(calendarYear)}
                      onValueChange={(v) => setCalendarYear(Number(v))}
                    >
                      <SelectTrigger id="ra-ayear" className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {calendarYearOptions.map((yr) => (
                          <SelectItem key={yr} value={String(yr)}>
                            Tahun {yr}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </>
            )}

            {periodMode === "CUSTOM" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="ra-sd" className="text-[11px]">
                    Dari Tanggal
                  </Label>
                  <Input
                    id="ra-sd"
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ra-ed" className="text-[11px]">
                    Sampai Tanggal
                  </Label>
                  <Input
                    id="ra-ed"
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label htmlFor="ra-cat" className="text-[11px]">
                Kategori
              </Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="ra-cat" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua User</SelectItem>
                  <SelectItem value="SISWA">Siswa</SelectItem>
                  <SelectItem value="GURU">Guru (Pendidik)</SelectItem>
                  <SelectItem value="STAFF">Staff (Tendik)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ra-sch" className="text-[11px]">
                Lembaga / Unit
              </Label>
              <Select
                value={schoolFilter}
                onValueChange={(v) => {
                  setSchoolFilter(v);
                  setClassFilter("ALL");
                }}
              >
                <SelectTrigger id="ra-sch" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Unit</SelectItem>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ra-cls" className="text-[11px]">
                Kelas
              </Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger id="ra-cls" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Kelas</SelectItem>
                  {filterClasses.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ra-src" className="text-[11px]">
                Metode
              </Label>
              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger id="ra-src" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Metode</SelectItem>
                  <SelectItem value="QR_DYNAMIC">QR Dinamis</SelectItem>
                  <SelectItem value="KIOSK_RFID">Kiosk RFID</SelectItem>
                  <SelectItem value="MANUAL">Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa/PTK, NIS, atau kelas..."
                className="h-9 pl-9 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Status Kehadiran" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Status</SelectItem>
                <SelectItem value="HADIR">Hadir (Tepat)</SelectItem>
                <SelectItem value="TERLAMBAT">Terlambat</SelectItem>
                <SelectItem value="IZIN">Izin</SelectItem>
                <SelectItem value="SAKIT">Sakit</SelectItem>
                <SelectItem value="ALPA">Alpa</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Tingkat Kehadiran</p>
            <p className="mt-1 text-xl font-bold text-primary">
              {summary.attendanceRatePct}%
            </p>
            <p className="text-[10px] text-muted-foreground">
              {summary.total} catatan
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Hadir Tepat</p>
            <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.hadir}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Terlambat</p>
            <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
              {summary.terlambat}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Izin / Sakit</p>
            <p className="mt-1 text-xl font-bold text-sky-600 dark:text-sky-400">
              {summary.izin + summary.sakit}
            </p>
            <p className="text-[10px] text-muted-foreground">
              Izin {summary.izin} · Sakit {summary.sakit}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Alpa</p>
            <p className="mt-1 text-xl font-bold text-destructive">
              {summary.alpa}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Sumber Data</p>
            <p className="mt-1 text-xs font-semibold">
              QR: {summary.qrCount} · RFID: {summary.rfidCount}
            </p>
            <p className="text-[10px] text-muted-foreground">
              Manual: {summary.manualCount}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3 Integrated Views: Per Siswa/User Recap | Monthly Breakdown | Daily Log */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "rekap" | "bulanan" | "log")}
      >
        <TabsList className="grid h-10 w-full max-w-xl grid-cols-3">
          <TabsTrigger value="rekap" className="text-xs">
            Rekap per User ({userRecapRows.length})
          </TabsTrigger>
          <TabsTrigger value="bulanan" className="text-xs">
            Tren Bulanan ({monthlyRows.length})
          </TabsTrigger>
          <TabsTrigger value="log" className="text-xs">
            Log Harian ({filtered.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: REKAP PER USER */}
        <TabsContent value="rekap" className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 text-xs">No</TableHead>
                  <TableHead className="text-xs">Nama &amp; NIS</TableHead>
                  <TableHead className="text-xs">Unit &amp; Kelas</TableHead>
                  <TableHead className="text-center text-xs">Hadir</TableHead>
                  <TableHead className="text-center text-xs">Telat</TableHead>
                  <TableHead className="text-center text-xs">Izin</TableHead>
                  <TableHead className="text-center text-xs">Sakit</TableHead>
                  <TableHead className="text-center text-xs">Alpa</TableHead>
                  <TableHead className="text-center text-xs">Total</TableHead>
                  <TableHead className="text-center text-xs">% Hadir</TableHead>
                  <TableHead className="text-xs">QR / RFID / Man</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {userRecapRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={11}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Belum ada data presensi untuk periode {dateRange.label}.
                    </TableCell>
                  </TableRow>
                ) : (
                  userRecapRows.map((row, idx) => (
                    <TableRow key={row.userId}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="min-w-[150px]">
                        <div className="text-xs font-medium">{row.userName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {row.nis ? `NIS ${row.nis}` : ROLE_LABEL[row.userRole]}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[130px]">
                        <div className="text-xs">{row.detailLabel}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.schoolName}
                        </div>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.hadir}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {row.terlambat}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {row.izin}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {row.sakit}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-destructive">
                        {row.alpa}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-medium">
                        {row.total}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            row.attendanceRatePct >= 85
                              ? "default"
                              : row.attendanceRatePct >= 70
                                ? "secondary"
                                : "destructive"
                          }
                          className="font-mono text-[10px]"
                        >
                          {row.attendanceRatePct}%
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                        {row.qrCount} / {row.rfidCount} / {row.manualCount}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* TAB 2: TREN BULANAN */}
        <TabsContent value="bulanan" className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Bulan</TableHead>
                  <TableHead className="text-center text-xs">Hadir</TableHead>
                  <TableHead className="text-center text-xs">Terlambat</TableHead>
                  <TableHead className="text-center text-xs">Izin</TableHead>
                  <TableHead className="text-center text-xs">Sakit</TableHead>
                  <TableHead className="text-center text-xs">Alpa</TableHead>
                  <TableHead className="text-center text-xs">Total</TableHead>
                  <TableHead className="text-xs">Tingkat Kehadiran</TableHead>
                  <TableHead className="text-xs">QR / RFID / Man</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlyRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Belum ada data bulanan untuk periode {dateRange.label}.
                    </TableCell>
                  </TableRow>
                ) : (
                  monthlyRows.map((m) => (
                    <TableRow key={m.monthKey}>
                      <TableCell className="whitespace-nowrap text-xs font-medium">
                        {m.monthLabel}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {m.hadir}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {m.terlambat}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {m.izin}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {m.sakit}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-semibold text-destructive">
                        {m.alpa}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-medium">
                        {m.total}
                      </TableCell>
                      <TableCell className="min-w-[150px]">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${m.attendanceRatePct}%` }}
                            />
                          </div>
                          <span className="w-11 text-right font-mono text-xs font-medium">
                            {m.attendanceRatePct}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                        {m.qrCount} / {m.rfidCount} / {m.manualCount}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* TAB 3: LOG HARIAN DETAIL */}
        <TabsContent value="log" className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 text-xs">No</TableHead>
                  <TableHead className="text-xs">Tanggal</TableHead>
                  <TableHead className="text-xs">Identitas User</TableHead>
                  <TableHead className="text-xs">Kelas / Jabatan</TableHead>
                  <TableHead className="text-xs">Masuk</TableHead>
                  <TableHead className="text-xs">Pulang</TableHead>
                  <TableHead className="text-xs">Durasi</TableHead>
                  <TableHead className="text-xs">Metode</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">
                      {row.date}
                    </TableCell>
                    <TableCell className="min-w-[140px]">
                      <div className="text-xs font-medium">{row.userName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.schoolName}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {row.detailLabel || ROLE_LABEL[row.userRole]}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">
                      {row.inTime ? `${row.inTime} WIB` : "-"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">
                      {row.outTime ? `${row.outTime} WIB` : "-"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                      {row.durationMin !== null ? `${row.durationMin} mnt` : "-"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant="outline" className="text-[10px]">
                        {formatAttendanceSourceLabel(row.source)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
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
                      colSpan={9}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Data tidak ditemukan untuk filter &amp; periode yang dipilih.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
