"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  FileCheck2,
  List,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createMemoAction,
  deleteMemoAction,
  submitLeaveRequestAction,
} from "@/actions/attendance-ops";
import type { CalendarMemo, Holiday, LeaveRequest } from "@/db/schema";
import { DAY_NAME } from "@/lib/phase1-constants";
import type { Role } from "@/lib/roles";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  buildMonthGrid,
  formatLongDateId,
  MONTH_NAMES_ID,
  parseIsoParts,
  VorceCalendarGrid,
  type CalendarDayEvent,
  type CalendarEventCategory,
} from "@/components/phase1/vorce-calendar-grid";

export type CalendarParticipant = {
  userId: number;
  name: string;
  role: Role;
  initials: string;
};

export type TeamLeaveRow = {
  id: number;
  userId: number;
  userName: string;
  userRole: Role;
  type: LeaveRequest["type"];
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveRequest["status"];
};

const AVATAR_TONES = [
  "bg-[#C49622] text-white",
  "bg-[#2E95A0] text-white",
  "bg-[#C86928] text-white",
  "bg-[#047857] text-white",
  "bg-[#4B5563] text-white",
] as const;

const LEAVE_TYPE_LABEL: Record<LeaveRequest["type"], string> = {
  SAKIT: "Sakit",
  IZIN_TERENCANA: "Izin Terencana",
  DINAS_LUAR: "Dinas Luar",
};

const CATEGORY_META: Record<
  CalendarEventCategory,
  { label: string; dotClass: string; badgeClass: string }
> = {
  HOLIDAY: {
    label: "Libur Akademik",
    dotClass: "bg-rose-500",
    badgeClass:
      "bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  },
  MEMO: {
    label: "Memo Pribadi",
    dotClass: "bg-primary",
    badgeClass: "bg-primary/12 text-primary dark:bg-primary/20",
  },
  LEAVE: {
    label: "Izin / Sakit / DL",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  },
  SCHEDULE: {
    label: "Jadwal KBM",
    dotClass: "bg-sky-500",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  },
};

export function KalenderClient({
  todayIso,
  currentUserId,
  currentUserName,
  memos,
  holidays,
  myLeaves,
  teamLeaves,
  participants,
  mySchedules,
  hasSchoolId,
  canViewTeam,
}: {
  todayIso: string;
  currentUserId: number;
  currentUserName: string;
  memos: CalendarMemo[];
  holidays: Holiday[];
  myLeaves: LeaveRequest[];
  teamLeaves: TeamLeaveRow[];
  participants: CalendarParticipant[];
  mySchedules: Array<{
    id: number;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    classroomName: string;
  }>;
  hasSchoolId: boolean;
  canViewTeam: boolean;
}) {
  const router = useRouter();
  const initialParts = React.useMemo(() => parseIsoParts(todayIso), [todayIso]);

  const [viewMode, setViewMode] = React.useState<"calendar" | "list">("calendar");
  const [viewYear, setViewYear] = React.useState(initialParts.year);
  const [viewMonth, setViewMonth] = React.useState(initialParts.month);
  const [selectedIso, setSelectedIso] = React.useState<string | null>(todayIso);
  const [detailOpen, setDetailOpen] = React.useState(false);

  // Filters & search (Vorce toolbar)
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedParticipantId, setSelectedParticipantId] = React.useState<
    number | null
  >(null);
  const [enabledCategories, setEnabledCategories] = React.useState<
    Record<CalendarEventCategory, boolean>
  >({
    HOLIDAY: true,
    MEMO: true,
    LEAVE: true,
    SCHEDULE: true,
  });

  // Modals & forms
  const [memoDialogOpen, setMemoDialogOpen] = React.useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = React.useState(false);

  const [memoDate, setMemoDate] = React.useState(todayIso);
  const [memoContent, setMemoContent] = React.useState("");
  const [quickMemoContent, setQuickMemoContent] = React.useState("");

  const [leaveType, setLeaveType] =
    React.useState<LeaveRequest["type"]>("IZIN_TERENCANA");
  const [startDate, setStartDate] = React.useState(todayIso);
  const [endDate, setEndDate] = React.useState(todayIso);
  const [reason, setReason] = React.useState("");
  const [attachmentName, setAttachmentName] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const toggleCategory = (cat: CalendarEventCategory) => {
    setEnabledCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const disabledCategoryCount = Object.values(enabledCategories).filter(
    (v) => !v,
  ).length;

  const activeParticipant = React.useMemo(
    () => participants.find((p) => p.userId === selectedParticipantId) ?? null,
    [participants, selectedParticipantId],
  );

  // Combine leaves (teamLeaves for managers, otherwise own leaves)
  const effectiveLeaves: TeamLeaveRow[] = React.useMemo(() => {
    if (canViewTeam && teamLeaves.length > 0) {
      return teamLeaves;
    }
    return myLeaves.map((l) => ({
      id: l.id,
      userId: l.userId,
      userName: currentUserName,
      userRole: "GURU" as Role,
      type: l.type,
      startDate: l.startDate,
      endDate: l.endDate,
      reason: l.reason,
      status: l.status,
    }));
  }, [canViewTeam, teamLeaves, myLeaves, currentUserName]);

  const monthCells = React.useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  // Build map of events per ISO date across the visible 42-day grid
  const { eventsByDate, monthEventCount } = React.useMemo(() => {
    const map = new Map<string, CalendarDayEvent[]>();
    const pushEvent = (iso: string, ev: CalendarDayEvent) => {
      const list = map.get(iso);
      if (list) list.push(ev);
      else map.set(iso, [ev]);
    };

    const q = searchQuery.trim().toLowerCase();
    const matchesQuery = (text: string) =>
      !q || text.toLowerCase().includes(q);

    // Pre-index holidays by visible cells
    const holidayDates = new Set<string>();
    if (enabledCategories.HOLIDAY && selectedParticipantId === null) {
      for (const cell of monthCells) {
        for (const h of holidays) {
          if (cell.iso >= h.startDate && cell.iso <= h.endDate) {
            holidayDates.add(cell.iso);
            if (matchesQuery(`${h.title} ${h.notes ?? ""} libur`)) {
              pushEvent(cell.iso, {
                id: `holiday-${h.id}-${cell.iso}`,
                category: "HOLIDAY",
                title: h.title,
                subtitle: h.isNational ? "Libur Nasional / Global" : "Agenda Unit",
                badge: h.isNational ? "Nasional" : "Unit",
              });
            }
          }
        }
      }
    }

    // Personal memos
    if (
      enabledCategories.MEMO &&
      (selectedParticipantId === null || selectedParticipantId === currentUserId)
    ) {
      const visibleIsoSet = new Set(monthCells.map((c) => c.iso));
      for (const m of memos) {
        if (!visibleIsoSet.has(m.date)) continue;
        if (matchesQuery(`${m.content} memo agenda`)) {
          pushEvent(m.date, {
            id: `memo-${m.id}`,
            category: "MEMO",
            title: m.content,
            subtitle: "Memo Pribadi",
            badge: "Memo",
            memoId: m.id,
            userId: currentUserId,
          });
        }
      }
    }

    // Leave requests (own or scoped team)
    if (enabledCategories.LEAVE) {
      for (const cell of monthCells) {
        for (const lv of effectiveLeaves) {
          if (
            selectedParticipantId !== null &&
            lv.userId !== selectedParticipantId
          ) {
            continue;
          }
          if (cell.iso >= lv.startDate && cell.iso <= lv.endDate) {
            const label = LEAVE_TYPE_LABEL[lv.type] ?? lv.type;
            const title = canViewTeam
              ? `${lv.userName} · ${label}`
              : `${label}: ${lv.reason}`;
            if (matchesQuery(`${lv.userName} ${label} ${lv.reason} ${lv.status}`)) {
              pushEvent(cell.iso, {
                id: `leave-${lv.id}-${cell.iso}`,
                category: "LEAVE",
                title,
                subtitle: lv.reason,
                badge: lv.status,
                userId: lv.userId,
                userName: lv.userName,
              });
            }
          }
        }
      }
    }

    // Weekly recurring teaching/class schedules (shown on non-holiday in-month & visible days)
    if (
      enabledCategories.SCHEDULE &&
      (selectedParticipantId === null || selectedParticipantId === currentUserId)
    ) {
      for (const cell of monthCells) {
        if (holidayDates.has(cell.iso)) continue;
        for (const sc of mySchedules) {
          if (sc.dayOfWeek !== cell.dayOfWeek) continue;
          const title = `${sc.startTime} ${sc.subjectName}`;
          const subtitle = `Kelas ${sc.classroomName} (${sc.startTime}–${sc.endTime})`;
          if (matchesQuery(`${sc.subjectName} ${sc.classroomName} ${sc.startTime} jadwal`)) {
            pushEvent(cell.iso, {
              id: `sched-${sc.id}-${cell.iso}`,
              category: "SCHEDULE",
              title,
              subtitle,
              badge: sc.classroomName,
            });
          }
        }
      }
    }

    let inMonthTotal = 0;
    for (const cell of monthCells) {
      if (cell.inCurrentMonth) {
        inMonthTotal += map.get(cell.iso)?.length ?? 0;
      }
    }
    return { eventsByDate: map, monthEventCount: inMonthTotal };
  }, [
    monthCells,
    holidays,
    memos,
    effectiveLeaves,
    mySchedules,
    enabledCategories,
    searchQuery,
    selectedParticipantId,
    currentUserId,
    canViewTeam,
  ]);

  // Flat chronological list for the active month (used in List View)
  const monthlyTimeline = React.useMemo(() => {
    return monthCells
      .filter((c) => c.inCurrentMonth)
      .map((c) => ({
        iso: c.iso,
        events: eventsByDate.get(c.iso) ?? [],
      }))
      .filter((entry) => entry.events.length > 0);
  }, [monthCells, eventsByDate]);

  const selectedDayEvents = React.useMemo(
    () => (selectedIso ? (eventsByDate.get(selectedIso) ?? []) : []),
    [selectedIso, eventsByDate],
  );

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
    setQuickMemoContent("");
    setDetailOpen(true);
  };

  const openNewMemoForDate = (iso: string) => {
    setMemoDate(iso);
    setMemoContent("");
    setMemoDialogOpen(true);
  };

  const openLeaveForDate = (iso: string) => {
    setStartDate(iso);
    setEndDate(iso);
    setReason("");
    setAttachmentName("");
    setDetailOpen(false);
    setLeaveDialogOpen(true);
  };

  const onSaveMemo = (e: React.FormEvent, targetDate?: string, text?: string) => {
    e.preventDefault();
    const finalDate = targetDate ?? memoDate;
    const finalText = (text ?? memoContent).trim();
    if (!finalText) return;
    startTransition(async () => {
      const res = await createMemoAction({
        date: finalDate,
        content: finalText,
      });
      if (res.ok) {
        toast.success(res.message);
        setMemoContent("");
        setQuickMemoContent("");
        setMemoDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDeleteMemo = (id: number) => {
    startTransition(async () => {
      const res = await deleteMemoAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await submitLeaveRequestAction({
        type: leaveType,
        startDate,
        endDate,
        reason,
        attachmentName,
      });
      if (res.ok) {
        toast.success(res.message);
        setReason("");
        setAttachmentName("");
        setLeaveDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const visibleAvatars = participants.slice(0, 5);
  const extraAvatarCount = Math.max(0, participants.length - visibleAvatars.length);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="DASHBOARD UTAMA · SMART KALENDER"
        title="Smart Kalender & Pengajuan Izin"
        description="Visualisasi agenda bulanan, libur akademik, jadwal mengajar, dan pengajuan izin dalam satu layar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => openNewMemoForDate(selectedIso ?? todayIso)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Agenda Baru
            </Button>
            {hasSchoolId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openLeaveForDate(selectedIso ?? todayIso)}
                className="h-9 gap-1.5 rounded-lg text-xs"
              >
                <FileCheck2 className="size-3.5 text-primary" aria-hidden="true" />
                Ajukan Izin
              </Button>
            )}
          </div>
        }
      />

      {/* Vorce-style Top Floating Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Calendar View | List View Segmented Pill */}
        <div
          role="tablist"
          aria-label="Mode tampilan kalender"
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
                ? "bg-muted text-foreground font-semibold shadow-xs"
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
                ? "bg-muted text-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            List View
          </button>
        </div>

        {/* Right: Avatar Stack + Filter + Search (Vorce-style) */}
        <div className="flex flex-wrap items-center gap-2.5">
          {participants.length > 0 && (
            <div className="flex items-center">
              <div className="flex items-center -space-x-2">
                {visibleAvatars.map((person, idx) => {
                  const isPicked = selectedParticipantId === person.userId;
                  return (
                    <button
                      key={person.userId}
                      type="button"
                      title={`Filter agenda ${person.name}`}
                      aria-label={`Filter agenda ${person.name}`}
                      aria-pressed={isPicked}
                      onClick={() =>
                        setSelectedParticipantId((cur) =>
                          cur === person.userId ? null : person.userId,
                        )
                      }
                      className={cn(
                        "inline-flex size-8 items-center justify-center rounded-full text-[11px] font-semibold ring-2 ring-background transition-transform hover:z-10 hover:scale-105 focus-visible:z-10 focus-visible:ring-ring focus-visible:outline-none",
                        AVATAR_TONES[idx % AVATAR_TONES.length],
                        isPicked && "z-10 scale-105 ring-primary",
                      )}
                    >
                      {person.initials}
                    </button>
                  );
                })}
                {extraAvatarCount > 0 && (
                  <span
                    title={`${extraAvatarCount} PTK lainnya di unit aktif`}
                    className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground ring-2 ring-background tabular-nums"
                  >
                    +{extraAvatarCount}
                  </span>
                )}
              </div>
              {activeParticipant && (
                <button
                  type="button"
                  onClick={() => setSelectedParticipantId(null)}
                  className="ml-2 inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/15"
                >
                  <span className="max-w-[110px] truncate">
                    {activeParticipant.name}
                  </span>
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Category Filter Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 rounded-xl border-border/80 bg-card px-3.5 text-xs font-medium shadow-xs"
              >
                <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
                Filter
                {disabledCategoryCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-0.5 h-4 min-w-4 px-1 text-[10px]"
                  >
                    {4 - disabledCategoryCount}/4
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="text-xs">
                Tampilkan Kategori
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {(Object.keys(CATEGORY_META) as CalendarEventCategory[]).map(
                (cat) => (
                  <DropdownMenuCheckboxItem
                    key={cat}
                    checked={enabledCategories[cat]}
                    onCheckedChange={() => toggleCategory(cat)}
                    className="text-xs"
                  >
                    <span
                      className={cn(
                        "mr-2 inline-block size-2 rounded-full",
                        CATEGORY_META[cat].dotClass,
                      )}
                    />
                    {CATEGORY_META[cat].label}
                  </DropdownMenuCheckboxItem>
                ),
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Search Input */}
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                canViewTeam
                  ? "Cari PTK, agenda, libur..."
                  : "Cari agenda, jadwal, libur..."
              }
              aria-label="Cari agenda kalender"
              className="h-9 rounded-xl border-border/80 bg-card pl-8 text-xs shadow-xs"
            />
          </div>
        </div>
      </div>

      {/* Main View Content */}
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

          {/* Subtle Category Legend Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3.5">
              {(Object.keys(CATEGORY_META) as CalendarEventCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={cn(
                      "inline-flex items-center gap-1.5 transition-opacity",
                      !enabledCategories[cat] && "line-through opacity-45",
                    )}
                  >
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        CATEGORY_META[cat].dotClass,
                      )}
                    />
                    <span>{CATEGORY_META[cat].label}</span>
                  </button>
                ),
              )}
            </div>
            <span>Klik tanggal mana saja untuk melihat detail atau tambah memo.</span>
          </div>
        </div>
      ) : (
        /* List View Mode — preserves all original Memo, Jadwal, and Pengajuan Izin features */
        <Tabs defaultValue="timeline" className="space-y-4">
          <TabsList>
            <TabsTrigger value="timeline">
              Agenda {MONTH_NAMES_ID[viewMonth]} ({monthEventCount})
            </TabsTrigger>
            <TabsTrigger value="memo">
              Memo &amp; Libur ({memos.length})
            </TabsTrigger>
            <TabsTrigger value="jadwal">
              Jadwal KBM ({mySchedules.length})
            </TabsTrigger>
            <TabsTrigger value="izin">
              Izin / Sakit ({myLeaves.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="timeline">
            <Card className="gap-3 py-5 ag-card-shadow">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-5 pb-0">
                <div>
                  <CardTitle className="font-display text-base">
                    Daftar Agenda — {MONTH_NAMES_ID[viewMonth]} {viewYear}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Urutan kronologis libur akademik, memo pribadi, jadwal, dan izin pada bulan terpilih.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handlePrevMonth}
                    className="h-8 text-xs"
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToday}
                    className="h-8 text-xs"
                  >
                    Hari Ini
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleNextMonth}
                    className="h-8 text-xs"
                  >
                    Berikutnya
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 px-5">
                {monthlyTimeline.map((group) => (
                  <div
                    key={group.iso}
                    className="rounded-xl border border-border/70 bg-background/60 p-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectDate(group.iso)}
                        className="font-display text-xs font-semibold text-foreground hover:text-primary"
                      >
                        {formatLongDateId(group.iso)}
                        {group.iso === todayIso && (
                          <Badge className="ml-2 text-[10px]">Hari Ini</Badge>
                        )}
                      </button>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {group.iso}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {group.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                CATEGORY_META[ev.category].dotClass,
                              )}
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-foreground">
                                {ev.title}
                              </div>
                              {ev.subtitle && (
                                <div className="truncate text-[11px] text-muted-foreground">
                                  {ev.subtitle}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={cn(
                                "rounded-md px-2 py-0.5 text-[10px] font-medium",
                                CATEGORY_META[ev.category].badgeClass,
                              )}
                            >
                              {ev.badge ?? CATEGORY_META[ev.category].label}
                            </span>
                            {ev.memoId && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Hapus memo"
                                onClick={() => onDeleteMemo(ev.memoId!)}
                                className="size-7 text-destructive"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {monthlyTimeline.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border/80 py-10 text-center">
                    <p className="text-xs text-muted-foreground">
                      Tidak ada agenda pada {MONTH_NAMES_ID[viewMonth]} {viewYear} sesuai filter aktif.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openNewMemoForDate(todayIso)}
                      className="mt-3 gap-1.5 text-xs"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Tambah Agenda Baru
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="memo">
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="gap-4 py-5 ag-card-shadow lg:col-span-5">
                <CardHeader className="px-5 pb-0">
                  <CardTitle className="flex items-center gap-2 font-display text-base">
                    <CalendarPlus className="size-4 text-primary" aria-hidden="true" />
                    Agenda Baru
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Jadwalkan aktivitas atau pengingat pribadi Anda.
                  </CardDescription>
                </CardHeader>
                <CardContent className="px-5">
                  <form onSubmit={(e) => onSaveMemo(e)} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="km-d" className="text-xs">
                        Tanggal Agenda
                      </Label>
                      <Input
                        id="km-d"
                        type="date"
                        required
                        value={memoDate}
                        onChange={(e) => setMemoDate(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="km-c" className="text-xs">
                        Deskripsi Singkat
                      </Label>
                      <Textarea
                        id="km-c"
                        required
                        value={memoContent}
                        onChange={(e) => setMemoContent(e.target.value)}
                        placeholder="Contoh: Rapat koordinasi wali kelas..."
                      />
                    </div>
                    <Button type="submit" disabled={isPending} className="w-full gap-1.5">
                      {isPending && (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      )}
                      Simpan Agenda
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="space-y-4 lg:col-span-7">
                <Card className="gap-3 py-5 ag-card-shadow">
                  <CardHeader className="px-5 pb-0">
                    <CardTitle className="font-display text-sm font-semibold">
                      Memo Pribadi ({memos.length} Catatan)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 px-5">
                    {memos.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono text-[11px] text-primary">
                            {m.date}
                          </div>
                          <div className="mt-0.5 text-foreground">{m.content}</div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Hapus memo"
                          onClick={() => onDeleteMemo(m.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                    {memos.length === 0 && (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        Belum ada catatan agenda tambahan.
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card className="gap-3 py-5 ag-card-shadow">
                  <CardHeader className="px-5 pb-0">
                    <CardTitle className="flex items-center gap-2 font-display text-sm font-semibold">
                      <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                      Agenda Libur Akademik ({holidays.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 px-5">
                    {holidays.slice(0, 8).map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
                      >
                        <span className="font-medium">{h.title}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {h.startDate === h.endDate
                            ? h.startDate
                            : `${h.startDate} s/d ${h.endDate}`}
                        </span>
                      </div>
                    ))}
                    {holidays.length === 0 && (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        Belum ada jadwal hari libur terdaftar.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="jadwal">
            <Card className="gap-3 py-5 ag-card-shadow">
              <CardHeader className="px-5 pb-0">
                <CardTitle className="font-display text-base">
                  Jadwal KBM Mingguan
                </CardTitle>
                <CardDescription className="text-xs">
                  Daftar jam pelajaran aktif yang terhubung ke akun Anda.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 px-5">
                {mySchedules.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="size-3.5 text-sky-600" aria-hidden="true" />
                      <span className="font-semibold">{s.subjectName}</span> · Kelas{" "}
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        {s.classroomName}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      <Clock className="size-3" aria-hidden="true" />
                      {DAY_NAME[s.dayOfWeek]} · {s.startTime}–{s.endTime}
                    </div>
                  </div>
                ))}
                {mySchedules.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Belum ada jadwal mengajar terikat ke akun Anda.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="izin">
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="gap-4 py-5 ag-card-shadow lg:col-span-5">
                <CardHeader className="px-5 pb-0">
                  <CardTitle className="flex items-center gap-2 font-display text-base">
                    <FileCheck2 className="size-4 text-primary" aria-hidden="true" />
                    Form Pengajuan Izin / Sakit / DL
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5">
                  {!hasSchoolId ? (
                    <p className="text-xs text-muted-foreground">
                      Akun tingkat Yayasan (Global) tidak memerlukan pengajuan izin per unit sekolah.
                    </p>
                  ) : (
                    <form onSubmit={onSubmitLeave} className="space-y-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="lv-t" className="text-xs">
                          Jenis Pengajuan *
                        </Label>
                        <Select
                          value={leaveType}
                          onValueChange={(v) =>
                            setLeaveType(v as LeaveRequest["type"])
                          }
                        >
                          <SelectTrigger id="lv-t">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SAKIT">Sakit</SelectItem>
                            <SelectItem value="IZIN_TERENCANA">
                              Izin Terencana
                            </SelectItem>
                            <SelectItem value="DINAS_LUAR">
                              Dinas Luar (DL)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="lv-s" className="text-xs">
                            Mulai *
                          </Label>
                          <Input
                            id="lv-s"
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="lv-e" className="text-xs">
                            Sampai *
                          </Label>
                          <Input
                            id="lv-e"
                            type="date"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="font-mono text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="lv-r" className="text-xs">
                          Keterangan *
                        </Label>
                        <Textarea
                          id="lv-r"
                          required
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="Jelaskan alasan izin/sakit/tugas..."
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="lv-f" className="text-xs">
                          Nama / Nomor Surat Bukti (Opsional)
                        </Label>
                        <Input
                          id="lv-f"
                          value={attachmentName}
                          onChange={(e) => setAttachmentName(e.target.value)}
                          placeholder="Surat Dokter / Surat Tugas"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={isPending}
                        className="w-full gap-1.5"
                      >
                        {isPending && (
                          <Loader2
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        )}
                        Kirim Pengajuan
                      </Button>
                    </form>
                  )}
                </CardContent>
              </Card>

              <Card className="gap-3 py-5 ag-card-shadow lg:col-span-7">
                <CardHeader className="px-5 pb-0">
                  <CardTitle className="font-display text-sm font-semibold">
                    Riwayat Pengajuan Izin Saya ({myLeaves.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 px-5">
                  {myLeaves.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium">
                          {LEAVE_TYPE_LABEL[l.type] ?? l.type} · {l.startDate} s/d{" "}
                          {l.endDate}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {l.reason}
                        </div>
                      </div>
                      <Badge
                        variant={
                          l.status === "APPROVED"
                            ? "default"
                            : l.status === "REJECTED"
                              ? "destructive"
                              : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {l.status}
                      </Badge>
                    </div>
                  ))}
                  {myLeaves.length === 0 && (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      Belum ada riwayat pengajuan izin.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Selected Date Detail & Quick-Add Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              {selectedIso ? formatLongDateId(selectedIso) : "Detail Tanggal"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {selectedIso} · {selectedDayEvents.length} agenda tercatat
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {selectedDayEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span
                    className={cn(
                      "mt-1 size-2 shrink-0 rounded-full",
                      CATEGORY_META[ev.category].dotClass,
                    )}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">{ev.title}</div>
                    {ev.subtitle && (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {ev.subtitle}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[10px] font-medium",
                      CATEGORY_META[ev.category].badgeClass,
                    )}
                  >
                    {ev.badge ?? CATEGORY_META[ev.category].label}
                  </span>
                  {ev.memoId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Hapus memo"
                      disabled={isPending}
                      onClick={() => onDeleteMemo(ev.memoId!)}
                      className="size-7 text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {selectedDayEvents.length === 0 && (
              <div className="rounded-lg border border-dashed border-border/80 py-6 text-center text-xs text-muted-foreground">
                Belum ada agenda pada tanggal ini. Tambahkan memo cepat di bawah.
              </div>
            )}
          </div>

          {/* Inline Quick Memo Add for the Clicked Date */}
          {selectedIso && (
            <form
              onSubmit={(e) => onSaveMemo(e, selectedIso, quickMemoContent)}
              className="space-y-2.5 border-t border-border/70 pt-3"
            >
              <Label htmlFor="quick-memo-input" className="text-xs font-medium">
                Tambah Memo Cepat ({selectedIso})
              </Label>
              <div className="flex gap-2">
                <Input
                  id="quick-memo-input"
                  value={quickMemoContent}
                  onChange={(e) => setQuickMemoContent(e.target.value)}
                  placeholder="Tulis catatan agenda untuk tanggal ini..."
                  className="text-xs"
                  required
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPending || !quickMemoContent.trim()}
                  className="shrink-0 gap-1 text-xs"
                >
                  {isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="size-3.5" aria-hidden="true" />
                  )}
                  Simpan
                </Button>
              </div>
            </form>
          )}

          <DialogFooter className="sm:justify-between">
            {hasSchoolId && selectedIso ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openLeaveForDate(selectedIso)}
                className="gap-1.5 text-xs"
              >
                <FileCheck2 className="size-3.5 text-primary" aria-hidden="true" />
                Ajukan Izin Mulai Tanggal Ini
              </Button>
            ) : (
              <span />
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setDetailOpen(false)}
              className="text-xs"
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Memo Dialog */}
      <Dialog open={memoDialogOpen} onOpenChange={setMemoDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-base">
              <CalendarPlus className="size-4 text-primary" aria-hidden="true" />
              Agenda / Memo Baru
            </DialogTitle>
            <DialogDescription className="text-xs">
              Catatan pribadi akan langsung tampil pada kotak tanggal di kalender.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => onSaveMemo(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="dlg-km-d" className="text-xs">
                Tanggal Agenda *
              </Label>
              <Input
                id="dlg-km-d"
                type="date"
                required
                value={memoDate}
                onChange={(e) => setMemoDate(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dlg-km-c" className="text-xs">
                Deskripsi Agenda *
              </Label>
              <Textarea
                id="dlg-km-c"
                required
                value={memoContent}
                onChange={(e) => setMemoContent(e.target.value)}
                placeholder="Contoh: Rapat evaluasi semester atau supervisi kelas..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMemoDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Simpan Agenda
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Leave Request Dialog */}
      <Dialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-base">
              <FileCheck2 className="size-4 text-primary" aria-hidden="true" />
              Pengajuan Izin / Sakit / Dinas Luar
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pengajuan akan muncul di kalender dan diteruskan ke pimpinan unit untuk persetujuan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmitLeave} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="dlg-lv-t" className="text-xs">
                Jenis Pengajuan *
              </Label>
              <Select
                value={leaveType}
                onValueChange={(v) => setLeaveType(v as LeaveRequest["type"])}
              >
                <SelectTrigger id="dlg-lv-t">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SAKIT">Sakit</SelectItem>
                  <SelectItem value="IZIN_TERENCANA">Izin Terencana</SelectItem>
                  <SelectItem value="DINAS_LUAR">Dinas Luar (DL)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dlg-lv-s" className="text-xs">
                  Mulai *
                </Label>
                <Input
                  id="dlg-lv-s"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dlg-lv-e" className="text-xs">
                  Sampai *
                </Label>
                <Input
                  id="dlg-lv-e"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dlg-lv-r" className="text-xs">
                Keterangan *
              </Label>
              <Textarea
                id="dlg-lv-r"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Jelaskan alasan izin/sakit/dinas luar..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dlg-lv-f" className="text-xs">
                Nama / Nomor Surat Bukti (Opsional)
              </Label>
              <Input
                id="dlg-lv-f"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Surat Dokter / Surat Tugas"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLeaveDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                Kirim Pengajuan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
