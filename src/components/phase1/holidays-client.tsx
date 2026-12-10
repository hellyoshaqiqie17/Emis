"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  List,
  Loader2,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createHolidayAction,
  deleteHolidayAction,
  generateSundayHolidaysAction,
} from "@/actions/timetable";
import type { Holiday, School } from "@/db/schema";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  buildMonthGrid,
  formatLongDateId,
  parseIsoParts,
  VorceCalendarGrid,
  type CalendarDayEvent,
} from "@/components/phase1/vorce-calendar-grid";

export function HolidaysClient({
  items,
  schools,
  todayIso,
}: {
  items: Array<Holiday & { schoolName: string }>;
  schools: Pick<School, "id" | "name">[];
  todayIso: string;
}) {
  const router = useRouter();
  const initialParts = React.useMemo(() => parseIsoParts(todayIso), [todayIso]);

  const [viewMode, setViewMode] = React.useState<"calendar" | "list">("calendar");
  const [viewYear, setViewYear] = React.useState(initialParts.year);
  const [viewMonth, setViewMonth] = React.useState(initialParts.month);
  const [selectedIso, setSelectedIso] = React.useState<string | null>(todayIso);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [addDialogOpen, setAddDialogOpen] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [startDate, setStartDate] = React.useState(todayIso);
  const [endDate, setEndDate] = React.useState(todayIso);
  const [isNational, setIsNational] = React.useState(true);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "ALL",
  );
  const [notes, setNotes] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const filteredItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) =>
      `${row.title} ${row.notes ?? ""} ${row.schoolName} ${row.startDate} ${row.endDate}`
        .toLowerCase()
        .includes(q),
    );
  }, [items, searchQuery]);

  const monthCells = React.useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const { eventsByDate, monthEventCount } = React.useMemo(() => {
    const map = new Map<string, CalendarDayEvent[]>();
    for (const cell of monthCells) {
      for (const h of filteredItems) {
        if (cell.iso >= h.startDate && cell.iso <= h.endDate) {
          const ev: CalendarDayEvent = {
            id: `holiday-${h.id}-${cell.iso}`,
            category: "HOLIDAY",
            title: h.title,
            subtitle: h.isNational ? "Nasional / Global" : h.schoolName,
            badge: h.isNational ? "Nasional" : h.schoolName,
          };
          const arr = map.get(cell.iso);
          if (arr) arr.push(ev);
          else map.set(cell.iso, [ev]);
        }
      }
    }
    let count = 0;
    for (const cell of monthCells) {
      if (cell.inCurrentMonth) count += map.get(cell.iso)?.length ?? 0;
    }
    return { eventsByDate: map, monthEventCount: count };
  }, [monthCells, filteredItems]);

  const selectedDayHolidays = React.useMemo(() => {
    if (!selectedIso) return [];
    return filteredItems.filter(
      (h) => selectedIso >= h.startDate && selectedIso <= h.endDate,
    );
  }, [filteredItems, selectedIso]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const p = parseIsoParts(todayIso);
    setViewYear(p.year);
    setViewMonth(p.month);
    setSelectedIso(todayIso);
  };

  const handleSelectDate = (iso: string) => {
    setSelectedIso(iso);
    setStartDate(iso);
    setEndDate(iso);
    setAddDialogOpen(true);
  };

  const onAdd = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createHolidayAction({
        title,
        startDate,
        endDate,
        isNational,
        schoolId: isNational ? "ALL" : schoolId,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setTitle("");
        setNotes("");
        setAddDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onGenSundays = () => {
    startTransition(async () => {
      const res = await generateSundayHolidaysAction(viewYear);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteHolidayAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const formBody = (idPrefix: string) => (
    <form onSubmit={onAdd} className="space-y-3.5">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-t`} className="text-xs">
          Nama Agenda / Libur *
        </Label>
        <Input
          id={`${idPrefix}-t`}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Contoh: Libur Semester Ganjil"
        />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-s`} className="text-xs">
            Tanggal Mulai *
          </Label>
          <Input
            id={`${idPrefix}-s`}
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="font-mono text-xs"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-e`} className="text-xs">
            Tanggal Selesai *
          </Label>
          <Input
            id={`${idPrefix}-e`}
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="font-mono text-xs"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={isNational}
          onCheckedChange={(v) => setIsNational(Boolean(v))}
        />
        Libur Nasional / Berlaku Semua Sekolah
      </label>
      {!isNational && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-sch`} className="text-xs">
            Lembaga Khusus
          </Label>
          <Select value={schoolId} onValueChange={setSchoolId}>
            <SelectTrigger id={`${idPrefix}-sch`}>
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
      )}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-n`} className="text-xs">
          Catatan Tambahan
        </Label>
        <Textarea
          id={`${idPrefix}-n`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={isPending} className="w-full gap-1.5">
        {isPending && (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        )}
        Simpan Agenda
      </Button>
    </form>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="JADWAL & PRESENSI · KALENDER PENDIDIKAN"
        title="Kalender Akademik & Hari Libur"
        description="Atur hari libur nasional, cuti bersama yayasan, dan hari efektif sekolah."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setStartDate(selectedIso ?? todayIso);
                setEndDate(selectedIso ?? todayIso);
                setAddDialogOpen(true);
              }}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <CalendarPlus className="size-3.5" aria-hidden="true" />
              Tambah Libur
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={onGenSundays}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <CalendarCheck2 className="size-3.5 text-primary" aria-hidden="true" />
              Auto-Generate Hari Minggu ({viewYear})
            </Button>
          </div>
        }
      />

      {/* Vorce-style Floating Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Mode tampilan hari libur"
          className="inline-flex w-fit items-center rounded-xl border border-border/80 bg-card p-1 ag-card-shadow"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "calendar"}
            onClick={() => setViewMode("calendar")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all",
              viewMode === "calendar"
                ? "bg-muted font-semibold text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Calendar View
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all",
              viewMode === "list"
                ? "bg-muted font-semibold text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            List View
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari hari libur atau agenda..."
            aria-label="Cari hari libur"
            className="h-9 rounded-xl border-border/80 bg-card pl-8 text-xs shadow-xs"
          />
        </div>
      </div>

      {viewMode === "calendar" ? (
        <div className="space-y-3">
          <VorceCalendarGrid
            year={viewYear}
            month={viewMonth}
            todayIso={todayIso}
            selectedIso={selectedIso}
            eventsByDate={eventsByDate}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onToday={handleToday}
            onSelectDate={handleSelectDate}
            monthEventCount={monthEventCount}
          />
          <p className="px-1 text-[11px] text-muted-foreground">
            Klik tanggal mana saja untuk melihat daftar libur atau menambahkan agenda libur baru pada tanggal tersebut.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="gap-4 py-5 ag-card-shadow lg:col-span-4">
            <CardHeader className="px-5 pb-0">
              <CardTitle className="flex items-center gap-2 font-display text-base">
                <CalendarPlus className="size-4 text-primary" aria-hidden="true" />
                Tambah Agenda Manual
              </CardTitle>
              <CardDescription className="text-xs">
                Samakan tanggal mulai &amp; selesai untuk libur 1 hari.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">{formBody("hl")}</CardContent>
          </Card>

          <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow lg:col-span-8">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="w-12 text-xs">No</TableHead>
                  <TableHead className="text-xs">Tanggal</TableHead>
                  <TableHead className="text-xs">Nama Agenda</TableHead>
                  <TableHead className="text-xs">Cakupan</TableHead>
                  <TableHead className="text-right text-xs">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {row.startDate === row.endDate
                        ? row.startDate
                        : `${row.startDate} s/d ${row.endDate}`}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium">{row.title}</div>
                      {row.notes && (
                        <div className="text-[11px] text-muted-foreground">
                          {row.notes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={row.isNational ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {row.isNational ? "Nasional / Global" : row.schoolName}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        disabled={isPending}
                        aria-label={`Hapus ${row.title}`}
                        onClick={() => onDelete(row.id)}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredItems.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-10 text-center text-xs text-muted-foreground"
                    >
                      Belum ada agenda libur terdaftar.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Date Detail & Quick Add Holiday Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              {selectedIso ? formatLongDateId(selectedIso) : "Tambah Hari Libur"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Kelola hari libur pada tanggal ini atau tambahkan agenda baru.
            </DialogDescription>
          </DialogHeader>

          {selectedDayHolidays.length > 0 && (
            <div className="space-y-2 border-b border-border/70 pb-3">
              <div className="text-xs font-semibold text-foreground">
                Agenda Tercatat ({selectedDayHolidays.length})
              </div>
              {selectedDayHolidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium">{h.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {h.startDate === h.endDate
                        ? h.startDate
                        : `${h.startDate} s/d ${h.endDate}`}{" "}
                      · {h.isNational ? "Nasional" : h.schoolName}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={isPending}
                    aria-label={`Hapus ${h.title}`}
                    onClick={() => onDelete(h.id)}
                    className="text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {formBody("dlg-hl")}
        </DialogContent>
      </Dialog>
    </div>
  );
}
