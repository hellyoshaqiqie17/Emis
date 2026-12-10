"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarRange, Download, Printer, QrCode, Search } from "lucide-react";
import {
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

export type StudentRecapProfile = {
  profileId: number;
  userId: number;
  name: string;
  nis: string;
  schoolId: number;
  schoolName: string;
  classroomId: number | null;
  classroomName: string | null;
};

export type StudentAttEvent = {
  userId: number;
  schoolId: number;
  date: string;
  status: string;
  source: string;
};

export function StudentAttendanceRecapClient({
  todayIso,
  schools,
  classrooms,
  academicYearNames,
  students,
  attendances,
}: {
  todayIso: string;
  schools: Array<{ id: number; name: string }>;
  classrooms: Array<{ id: number; schoolId: number; name: string }>;
  academicYearNames: string[];
  students: StudentRecapProfile[];
  attendances: StudentAttEvent[];
}) {
  const initialAcademic = React.useMemo(
    () => resolveAcademicYearFromDate(todayIso),
    [todayIso],
  );

  const academicYearOptions = React.useMemo(() => {
    const baseYear = initialAcademic.calendarYear;
    return Array.from(
      new Set([
        ...academicYearNames,
        initialAcademic.academicYear,
        `${baseYear - 1}/${baseYear}`,
        `${baseYear}/${baseYear + 1}`,
        `${baseYear + 1}/${baseYear + 2}`,
      ]),
    ).sort((a, b) => b.localeCompare(a));
  }, [academicYearNames, initialAcademic]);

  const calendarYearOptions = React.useMemo(() => {
    const y = initialAcademic.calendarYear;
    return [y + 1, y, y - 1, y - 2];
  }, [initialAcademic]);

  const [periodMode, setPeriodMode] = React.useState<RecapPeriodMode>("BULANAN");
  const [dayIso, setDayIso] = React.useState(todayIso);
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

  const [schoolFilter, setSchoolFilter] = React.useState("ALL");
  const [classFilter, setClassFilter] = React.useState("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"siswa" | "bulanan">("siswa");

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

  const visibleStudents = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (schoolFilter !== "ALL" && String(s.schoolId) !== schoolFilter) return false;
      if (classFilter !== "ALL" && String(s.classroomId) !== classFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.nis} ${s.classroomName ?? ""} ${s.schoolName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, schoolFilter, classFilter, searchQuery]);

  const visibleUserIds = React.useMemo(
    () => new Set(visibleStudents.map((s) => s.userId)),
    [visibleStudents],
  );

  const periodAttendances = React.useMemo(
    () =>
      attendances.filter(
        (a) => visibleUserIds.has(a.userId) && isDateInRange(a.date, dateRange),
      ),
    [attendances, visibleUserIds, dateRange],
  );

  const overallSummary = React.useMemo(
    () => summarizeAttendanceRows(periodAttendances),
    [periodAttendances],
  );

  const monthlyTrend = React.useMemo(
    () => groupAttendanceByMonth(periodAttendances),
    [periodAttendances],
  );

  const perStudentRows = React.useMemo(() => {
    const map = new Map<number, StudentAttEvent[]>();
    for (const a of periodAttendances) {
      const list = map.get(a.userId);
      if (list) list.push(a);
      else map.set(a.userId, [a]);
    }
    return visibleStudents.map((s) => {
      const mine = map.get(s.userId) ?? [];
      return {
        student: s,
        ...summarizeAttendanceRows(mine),
      };
    });
  }, [visibleStudents, periodAttendances]);

  const filterClasses =
    schoolFilter === "ALL"
      ? classrooms
      : classrooms.filter((c) => String(c.schoolId) === schoolFilter);

  const onExportCsv = () => {
    if (activeTab === "bulanan") {
      downloadCsv(
        `rekap_siswa_bulanan_${dateRange.fileSlug}.csv`,
        ["Bulan", "Hadir", "Terlambat", "Izin", "Sakit", "Alpa", "Total", "% Hadir", "Via QR", "Via RFID", "Via Manual"],
        monthlyTrend.map((m) => [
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
      `detail_presensi_siswa_${dateRange.fileSlug}.csv`,
      [
        "Periode",
        "Nama Siswa",
        "NIS",
        "Lembaga",
        "Kelas",
        "Hadir",
        "Terlambat",
        "Izin",
        "Sakit",
        "Alpa",
        "Total",
        "% Hadir",
        "Via QR",
        "Via RFID",
        "Via Manual",
      ],
      perStudentRows.map((r) => [
        dateRange.label,
        r.student.name,
        r.student.nis,
        r.student.schoolName,
        r.student.classroomName ?? "-",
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
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="LAPORAN AKADEMIK · REKAP PER PESERTA DIDIK"
        title="Detail Presensi Siswa"
        description="Akumulasi kehadiran masing-masing siswa per periode Bulanan, Semester (Ganjil/Genap), maupun Tahunan (Tahun Ajaran)."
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
              onClick={onExportCsv}
              className="h-9 gap-1.5 text-xs"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-9 gap-1.5 text-xs"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Cetak / PDF
            </Button>
          </div>
        }
      />

      {/* Period & Filter Card */}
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
                  { id: "CUSTOM", label: "Rentang" },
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {periodMode === "HARIAN" && (
              <div className="space-y-1">
                <Label htmlFor="sd-day" className="text-[11px]">
                  Tanggal
                </Label>
                <Input
                  id="sd-day"
                  type="date"
                  value={dayIso}
                  onChange={(e) => setDayIso(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}
            {periodMode === "BULANAN" && (
              <div className="space-y-1">
                <Label htmlFor="sd-month" className="text-[11px]">
                  Bulan
                </Label>
                <Input
                  id="sd-month"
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
                  <Label htmlFor="sd-ta" className="text-[11px]">
                    Tahun Ajaran
                  </Label>
                  <Select value={academicYear} onValueChange={setAcademicYear}>
                    <SelectTrigger id="sd-ta" className="h-9 text-xs">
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
                  <Label htmlFor="sd-sem" className="text-[11px]">
                    Semester
                  </Label>
                  <Select
                    value={semester}
                    onValueChange={(v) => setSemester(v as SemesterKind)}
                  >
                    <SelectTrigger id="sd-sem" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GANJIL">Ganjil (Jul - Des)</SelectItem>
                      <SelectItem value="GENAP">Genap (Jan - Jun)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            {periodMode === "TAHUNAN" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="sd-ak" className="text-[11px]">
                    Jenis Tahun
                  </Label>
                  <Select
                    value={annualKind}
                    onValueChange={(v) => setAnnualKind(v as AnnualKind)}
                  >
                    <SelectTrigger id="sd-ak" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACADEMIC">Tahun Ajaran (Jul - Jun)</SelectItem>
                      <SelectItem value="CALENDAR">Tahun Kalender (Jan - Des)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sd-ay" className="text-[11px]">
                    Tahun
                  </Label>
                  {annualKind === "ACADEMIC" ? (
                    <Select value={academicYear} onValueChange={setAcademicYear}>
                      <SelectTrigger id="sd-ay" className="h-9 text-xs">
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
                      <SelectTrigger id="sd-ay" className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {calendarYearOptions.map((yr) => (
                          <SelectItem key={yr} value={String(yr)}>
                            {yr}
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
                  <Label htmlFor="sd-cs" className="text-[11px]">
                    Dari Tanggal
                  </Label>
                  <Input
                    id="sd-cs"
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sd-ce" className="text-[11px]">
                    Sampai Tanggal
                  </Label>
                  <Input
                    id="sd-ce"
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label htmlFor="sd-sch" className="text-[11px]">
                Lembaga
              </Label>
              <Select
                value={schoolFilter}
                onValueChange={(v) => {
                  setSchoolFilter(v);
                  setClassFilter("ALL");
                }}
              >
                <SelectTrigger id="sd-sch" className="h-9 text-xs">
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
              <Label htmlFor="sd-cls" className="text-[11px]">
                Kelas
              </Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger id="sd-cls" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Kelas</SelectItem>
                  {filterClasses.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      Kelas {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sd-q" className="text-[11px]">
                Cari Siswa / NIS
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  id="sd-q"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama atau NIS..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Jumlah Siswa</p>
            <p className="mt-1 text-xl font-bold">{visibleStudents.length}</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Rata-rata Hadir</p>
            <p className="mt-1 text-xl font-bold text-primary">
              {overallSummary.attendanceRatePct}%
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Hadir Tepat</p>
            <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {overallSummary.hadir}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Terlambat</p>
            <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
              {overallSummary.terlambat}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Izin / Sakit / Alpa</p>
            <p className="mt-1 text-sm font-bold">
              {overallSummary.izin} / {overallSummary.sakit} /{" "}
              <span className="text-destructive">{overallSummary.alpa}</span>
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-muted-foreground">Via QR / RFID / Man</p>
            <p className="mt-1 font-mono text-sm font-bold">
              {overallSummary.qrCount} / {overallSummary.rfidCount} /{" "}
              {overallSummary.manualCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "siswa" | "bulanan")}
      >
        <TabsList className="grid h-10 w-full max-w-md grid-cols-2">
          <TabsTrigger value="siswa" className="text-xs">
            Akumulasi per Siswa ({perStudentRows.length})
          </TabsTrigger>
          <TabsTrigger value="bulanan" className="text-xs">
            Rekap per Bulan ({monthlyTrend.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="siswa" className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-10 text-xs">No</TableHead>
                  <TableHead className="text-xs">Nama Siswa &amp; NIS</TableHead>
                  <TableHead className="text-xs">Lembaga &amp; Kelas</TableHead>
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
                {perStudentRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={11}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Tidak ada siswa pada filter yang dipilih.
                    </TableCell>
                  </TableRow>
                ) : (
                  perStudentRows.map((row, idx) => (
                    <TableRow key={row.student.profileId}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="min-w-[150px]">
                        <div className="text-xs font-medium">{row.student.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          NIS {row.student.nis}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[130px]">
                        <div className="text-xs">{row.student.schoolName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.student.classroomName
                            ? `Kelas ${row.student.classroomName}`
                            : "Belum masuk kelas"}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="default" className="font-mono text-[10px]">
                          {row.hadir}
                        </Badge>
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
                      <TableCell className="text-center">
                        <Badge
                          variant={row.alpa > 0 ? "destructive" : "secondary"}
                          className="font-mono text-[10px]"
                        >
                          {row.alpa}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs font-medium">
                        {row.total}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            row.total === 0
                              ? "outline"
                              : row.attendanceRatePct >= 85
                                ? "default"
                                : row.attendanceRatePct >= 70
                                  ? "secondary"
                                  : "destructive"
                          }
                          className="font-mono text-[10px]"
                        >
                          {row.total === 0 ? "-" : `${row.attendanceRatePct}%`}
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

        <TabsContent value="bulanan" className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="text-xs">Bulan</TableHead>
                  <TableHead className="text-center text-xs">Hadir</TableHead>
                  <TableHead className="text-center text-xs">Telat</TableHead>
                  <TableHead className="text-center text-xs">Izin</TableHead>
                  <TableHead className="text-center text-xs">Sakit</TableHead>
                  <TableHead className="text-center text-xs">Alpa</TableHead>
                  <TableHead className="text-center text-xs">Total</TableHead>
                  <TableHead className="text-xs">Tingkat Kehadiran</TableHead>
                  <TableHead className="text-xs">QR / RFID / Man</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlyTrend.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Belum ada data bulanan pada periode {dateRange.label}.
                    </TableCell>
                  </TableRow>
                ) : (
                  monthlyTrend.map((m) => (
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
      </Tabs>
    </div>
  );
}
