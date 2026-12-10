"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CalendarEventCategory = "HOLIDAY" | "MEMO" | "LEAVE" | "SCHEDULE";

export type CalendarDayEvent = {
  id: string;
  category: CalendarEventCategory;
  title: string;
  subtitle?: string;
  badge?: string;
  userId?: number;
  userName?: string;
  memoId?: number;
};

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const WEEKDAYS_MON_FIRST = [
  { full: "SENIN", short: "SEN", dayOfWeek: 1 },
  { full: "SELASA", short: "SEL", dayOfWeek: 2 },
  { full: "RABU", short: "RAB", dayOfWeek: 3 },
  { full: "KAMIS", short: "KAM", dayOfWeek: 4 },
  { full: "JUMAT", short: "JUM", dayOfWeek: 5 },
  { full: "SABTU", short: "SAB", dayOfWeek: 6 },
  { full: "MINGGU", short: "MIN", dayOfWeek: 7 },
] as const;

export function formatIsoDate(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const [yStr, mStr, dStr] = iso.split("-");
  const year = Number.parseInt(yStr ?? "", 10);
  const month = Number.parseInt(mStr ?? "", 10) - 1;
  const day = Number.parseInt(dStr ?? "", 10);
  if (
    Number.isFinite(year) &&
    Number.isFinite(month) &&
    month >= 0 &&
    month <= 11 &&
    Number.isFinite(day) &&
    day >= 1 &&
    day <= 31
  ) {
    return { year, month, day };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export function formatLongDateId(iso: string): string {
  const { year, month, day } = parseIsoParts(iso);
  const dt = new Date(Date.UTC(year, month, day, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export type CalendarCell = {
  iso: string;
  year: number;
  month: number;
  day: number;
  dayOfWeek: number; // 1 = Monday .. 7 = Sunday
  inCurrentMonth: boolean;
};

/**
 * Generates a stable 42-cell (6 rows x 7 columns, Monday-first) month grid
 * matching the Vorce visual calendar structure without timezone drift.
 */
export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstWeekdayJs = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (firstWeekdayJs + 6) % 7; // 0=Mon..6=Sun
  const startUtc = Date.UTC(year, monthIndex, 1 - mondayOffset);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(startUtc + i * 86_400_000);
    const cy = dt.getUTCFullYear();
    const cm = dt.getUTCMonth();
    const cd = dt.getUTCDate();
    const jsDay = dt.getUTCDay();
    cells.push({
      iso: formatIsoDate(cy, cm, cd),
      year: cy,
      month: cm,
      day: cd,
      dayOfWeek: jsDay === 0 ? 7 : jsDay,
      inCurrentMonth: cy === year && cm === monthIndex,
    });
  }
  return cells;
}

const CHIP_STYLES: Record<CalendarEventCategory, string> = {
  HOLIDAY:
    "border-l-rose-500 bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  MEMO:
    "border-l-primary bg-primary/10 text-primary dark:bg-primary/15 dark:text-primary",
  LEAVE:
    "border-l-amber-500 bg-amber-500/12 text-amber-800 dark:bg-amber-500/18 dark:text-amber-300",
  SCHEDULE:
    "border-l-sky-500 bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
};

const DOT_STYLES: Record<CalendarEventCategory, string> = {
  HOLIDAY: "bg-rose-500",
  MEMO: "bg-primary",
  LEAVE: "bg-amber-500",
  SCHEDULE: "bg-sky-500",
};

export function VorceCalendarGrid({
  year,
  month,
  todayIso,
  selectedIso,
  eventsByDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  onSelectDate,
  monthEventCount,
  headerExtra,
}: {
  year: number;
  month: number; // 0..11
  todayIso: string;
  selectedIso: string | null;
  eventsByDate: Map<string, CalendarDayEvent[]>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onSelectDate: (iso: string) => void;
  monthEventCount?: number;
  headerExtra?: React.ReactNode;
}) {
  const cells = React.useMemo(() => buildMonthGrid(year, month), [year, month]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card ag-card-shadow">
      {/* Month Header Bar (Vorce-style) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
            {MONTH_NAMES_ID[month]} {year}
          </h2>
          {typeof monthEventCount === "number" && (
            <span className="hidden rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums sm:inline-flex">
              {monthEventCount} agenda bulan ini
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {headerExtra}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Bulan sebelumnya"
            onClick={onPrevMonth}
            className="size-8 rounded-lg border-border/80 bg-background hover:bg-muted/60"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToday}
            className="h-8 rounded-lg border-border/80 bg-background px-3 text-xs font-medium hover:bg-muted/60"
          >
            Hari Ini
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Bulan berikutnya"
            onClick={onNextMonth}
            className="size-8 rounded-lg border-border/80 bg-background hover:bg-muted/60"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* 7-Column Weekday Header (Monday -> Sunday) */}
      <div
        role="row"
        className="grid grid-cols-7 border-b border-border/70 bg-card"
      >
        {WEEKDAYS_MON_FIRST.map((wd) => (
          <div
            key={wd.dayOfWeek}
            role="columnheader"
            className="py-2.5 text-center text-[10px] font-semibold tracking-wider text-muted-foreground uppercase sm:text-[11px]"
          >
            <span className="sm:hidden">{wd.short}</span>
            <span className="hidden sm:inline">{wd.full}</span>
          </div>
        ))}
      </div>

      {/* 6x7 Month Date Matrix */}
      <div role="grid" aria-label={`Kalender ${MONTH_NAMES_ID[month]} ${year}`} className="grid grid-cols-7">
        {cells.map((cell) => {
          const dayEvents = eventsByDate.get(cell.iso) ?? [];
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedIso;
          const visibleEvents = dayEvents.slice(0, 3);
          const overflowCount = dayEvents.length - visibleEvents.length;

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelectDate(cell.iso)}
              aria-label={`${formatLongDateId(cell.iso)}${dayEvents.length > 0 ? `, ${dayEvents.length} agenda` : ""}`}
              aria-current={isToday ? "date" : undefined}
              className={cn(
                "group relative flex min-h-[82px] min-w-0 flex-col justify-start border-r border-b border-border/60 p-1.5 text-left transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset sm:min-h-[112px] sm:p-2 lg:min-h-[124px] [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0",
                cell.inCurrentMonth
                  ? "bg-card hover:bg-muted/30"
                  : "bg-muted/25 hover:bg-muted/40 dark:bg-muted/10",
                isSelected && "bg-primary/[0.04] ring-1 ring-primary/50 ring-inset",
              )}
            >
              {/* Top row: mobile event dots (left) + Date numeral (top-right, Vorce signature) */}
              <div className="mb-1 flex w-full items-center justify-between gap-1">
                <div className="flex items-center gap-0.5 sm:hidden">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <span
                      key={ev.id}
                      className={cn("size-1.5 rounded-full", DOT_STYLES[ev.category])}
                    />
                  ))}
                </div>

                <span
                  className={cn(
                    "ml-auto inline-flex size-6 items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors sm:size-7 sm:text-xs",
                    isToday
                      ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                      : cell.inCurrentMonth
                        ? "text-foreground/85 group-hover:bg-muted"
                        : "text-muted-foreground/45",
                  )}
                >
                  {cell.day}
                </span>
              </div>

              {/* Desktop/Tablet Event Chips inside date cell */}
              <div className="hidden w-full min-w-0 flex-col gap-1 sm:flex">
                {visibleEvents.map((ev) => (
                  <div
                    key={ev.id}
                    title={`${ev.title}${ev.subtitle ? ` — ${ev.subtitle}` : ""}`}
                    className={cn(
                      "w-full truncate rounded-r-md rounded-l-[3px] border-l-2 px-1.5 py-0.5 text-[10px] leading-tight font-medium lg:text-[11px]",
                      CHIP_STYLES[ev.category],
                    )}
                  >
                    {ev.title}
                  </div>
                ))}
                {overflowCount > 0 && (
                  <div className="px-1 text-[10px] font-medium text-muted-foreground tabular-nums">
                    +{overflowCount} lainnya
                  </div>
                )}
              </div>

              {/* Compact mobile indicator when events exist */}
              {dayEvents.length > 0 && (
                <div className="mt-auto truncate text-[9px] font-medium text-muted-foreground sm:hidden">
                  {dayEvents.length} agenda
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
