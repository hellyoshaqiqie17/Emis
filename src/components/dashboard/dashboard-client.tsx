"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  GraduationCap,
  Layers,
  Radio,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  KobraCard,
  KobraCountUp,
  KobraDonutChart,
  KobraProgressBar,
  KobraReveal,
  KobraScrollReveal,
  KobraSlidingTabs,
  KobraTabPanel,
} from "@/components/ui/kobra-motion";

export type KpiTone = "blue" | "violet" | "emerald" | "sky" | "amber";
export type KpiIconKey =
  | "graduation"
  | "users"
  | "layers"
  | "check"
  | "wallet"
  | "alert"
  | "activity"
  | "shield";

export type KpiItem = {
  id: string;
  label: string;
  value: string;
  context: string;
  tone: KpiTone;
  icon: KpiIconKey;
};

export type ClassAttendanceRow = {
  id: number;
  name: string;
  schoolName: string;
  present: number;
  total: number;
  pct: number;
};

export type AttendanceBreakdown = {
  hadir: number;
  terlambat: number;
  izinSakit: number;
  alpa: number;
  total: number;
  presentPct: number;
};

export type QuickActionTile = {
  id: string;
  label: string;
  href: string;
  tone: "blue" | "sky" | "emerald" | "violet";
  icon: "users" | "check" | "wallet" | "report" | "calendar" | "radio" | "profile";
};

export type FeeCollectionSummary = {
  monthLabel: string;
  collected: number;
  collectedFormatted: string;
  pending: number;
  pendingFormatted: string;
  targetFormatted: string;
  pct: number;
};

export type ActivityFeedItem = {
  id: string;
  category: "PRESENSI" | "KEUANGAN" | "AUDIT";
  title: string;
  subtitle: string;
  badge: string;
  timeLabel: string;
  href?: string;
};

export type UnitBreakdown = {
  id: number;
  name: string;
  level: string;
  classCount: number;
  classes: Array<{
    id: number;
    name: string;
    male: number;
    female: number;
    total: number;
  }>;
};

export type DashboardPhaseRow = {
  id: number;
  phaseNumber: number;
  title: string;
  isActive: boolean;
};

export type DashboardClientProps = {
  greeting: string;
  activeSchoolName: string;
  todayFormatted: string;
  roleLabel: string;
  canExportPdf: boolean;
  canMonitorKbm: boolean;
  canOpenKiosk: boolean;
  canSeeFinance: boolean;
  canManageSchools: boolean;
  kpis: KpiItem[];
  classAttendanceRows: ClassAttendanceRow[];
  overallAttendancePct: number;
  attendanceMix: {
    students: AttendanceBreakdown;
    staff: AttendanceBreakdown;
  };
  quickActions: QuickActionTile[];
  feeSummary: FeeCollectionSummary | null;
  demographics: {
    male: number;
    female: number;
    malePct: number;
    femalePct: number;
    total: number;
    onlineTotal: number;
    onlineGuru: number;
    onlineSiswa: number;
  };
  activityFeed: ActivityFeedItem[];
  unitBreakdowns: UnitBreakdown[];
  phases: DashboardPhaseRow[];
  totalRegisteredRoutes: number;
};

const TONE_BADGE_CLASSES: Record<KpiTone, string> = {
  blue: "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#172554] dark:text-[#93C5FD]",
  violet: "bg-[#F5F3FF] text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]",
  emerald: "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]",
  sky: "bg-[#F0F9FF] text-[#0369A1] dark:bg-[#0C4A6E] dark:text-[#7DD3FC]",
  amber: "bg-[#FFFBEB] text-[#B45309] dark:bg-[#451A03] dark:text-[#FCD34D]",
};

const QUICK_TILE_CLASSES: Record<QuickActionTile["tone"], string> = {
  blue: "bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE] hover:border-[#93C5FD] dark:bg-[#172554]/80 dark:text-[#93C5FD] dark:border-[#1E3A8A] dark:hover:border-[#60A5FA]",
  sky: "bg-[#F0F9FF] text-[#0369A1] border-[#E0F2FE] hover:border-[#7DD3FC] dark:bg-[#0C4A6E]/80 dark:text-[#7DD3FC] dark:border-[#075985] dark:hover:border-[#38BDF8]",
  emerald:
    "bg-[#E6F7F0] text-[#065F46] border-[#D1FAE5] hover:border-[#6EE7B7] dark:bg-[#052E16]/80 dark:text-[#34D399] dark:border-[#064E3B] dark:hover:border-[#34D399]",
  violet:
    "bg-[#F5F3FF] text-[#6D28D9] border-[#EDE9FE] hover:border-[#C4B5FD] dark:bg-[#2E1065]/80 dark:text-[#C4B5FD] dark:border-[#4C1D95] dark:hover:border-[#A78BFA]",
};

const KPI_ICONS: Record<KpiIconKey, React.ComponentType<{ className?: string }>> = {
  graduation: GraduationCap,
  users: Users,
  layers: Layers,
  check: UserCheck,
  wallet: Wallet,
  alert: AlertCircle,
  activity: Activity,
  shield: ShieldCheck,
};

const QUICK_ICONS: Record<
  QuickActionTile["icon"],
  React.ComponentType<{ className?: string }>
> = {
  users: Users,
  check: ClipboardCheck,
  wallet: Banknote,
  report: FileDown,
  calendar: Calendar,
  radio: Radio,
  profile: ShieldCheck,
};

function barToneForPct(pct: number): "emerald" | "sky" | "amber" {
  if (pct >= 90) return "emerald";
  if (pct >= 70) return "sky";
  return "amber";
}

export function DashboardClient(props: DashboardClientProps) {
  const [mixTab, setMixTab] = React.useState<"students" | "staff">("students");
  const [feedTab, setFeedTab] = React.useState<
    "ALL" | "PRESENSI" | "KEUANGAN" | "AUDIT"
  >("ALL");
  const [summaryTab, setSummaryTab] = React.useState<
    "units" | "demographics" | "roadmap"
  >("units");

  const activeMix =
    mixTab === "students"
      ? props.attendanceMix.students
      : props.attendanceMix.staff;

  const filteredFeed = React.useMemo(() => {
    if (feedTab === "ALL") return props.activityFeed;
    return props.activityFeed.filter((item) => item.category === feedTab);
  }, [feedTab, props.activityFeed]);

  const feedTabs = React.useMemo(() => {
    const base: Array<{ id: "ALL" | "PRESENSI" | "KEUANGAN" | "AUDIT"; label: string }> = [
      { id: "ALL", label: "Semua" },
      { id: "PRESENSI", label: "Presensi" },
    ];
    if (props.canSeeFinance) {
      base.push({ id: "KEUANGAN", label: "Keuangan" });
    }
    base.push({ id: "AUDIT", label: "Audit" });
    return base;
  }, [props.canSeeFinance]);

  const activePhaseSummary = props.phases
    .filter((p) => p.isActive)
    .map((p) => `F${p.phaseNumber}`)
    .join(", ");

  return (
    <div className="space-y-6">
      {/* Page Greeting Header (Shikshaloy style) */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">
            Dashboard Eksekutif Yayasan · {props.activeSchoolName} ({props.roleLabel})
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-[26px]">
            {props.greeting}
          </h1>
          <p className="text-xs text-muted-foreground">{props.todayFormatted}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {props.canExportPdf && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 max-md:h-11 gap-1.5 rounded-xl text-xs"
            >
              <Link href="/yayasan/export-pdf">
                <FileDown className="size-3.5" aria-hidden="true" />
                Export PDF
              </Link>
            </Button>
          )}
          {props.canMonitorKbm && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 max-md:h-11 gap-1.5 rounded-xl text-xs"
            >
              <Link href="/yayasan/monitoring-kbm">
                <Radio
                  className="size-3.5 text-[#047857] dark:text-[#34D399]"
                  aria-hidden="true"
                />
                Live KBM
              </Link>
            </Button>
          )}
          {props.canOpenKiosk && (
            <Button
              asChild
              size="sm"
              className="h-9 max-md:h-11 gap-1.5 rounded-xl text-xs"
            >
              <Link href="/kiosk">
                <Users className="size-3.5" aria-hidden="true" />
                Buka Kiosk
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Section 1: 6 KPI Cards (Shikshaloy 3x2 grid) */}
      <section aria-label="Ringkasan Metrik Utama">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {props.kpis.map((kpi, idx) => {
            const Icon = KPI_ICONS[kpi.icon] ?? Layers;
            return (
              <KobraReveal key={kpi.id} index={idx}>
                <KobraCard interactive className="group p-5">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none",
                        TONE_BADGE_CLASSES[kpi.tone],
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      {kpi.context}
                    </span>
                  </div>
                  <div className="mt-4">
                    <div className="font-display text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                      <KobraCountUp value={kpi.value} />
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                      {kpi.label}
                    </p>
                  </div>
                </KobraCard>
              </KobraReveal>
            );
          })}
        </div>
      </section>

      {/* Section 2: 3-Column Analytics Row */}
      <section
        aria-label="Analitik Kehadiran dan Keuangan"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Left: Attendance by Class */}
        <KobraReveal index={4} className="flex flex-col lg:col-span-4">
          <KobraCard className="flex h-full flex-col justify-between p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-foreground">
                  Kehadiran per Rombel
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Kehadiran siswa hari ini per kelas
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#F0F9FF] px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] tabular-nums dark:bg-[#0C4A6E] dark:text-[#7DD3FC]">
                Rata-rata {props.overallAttendancePct}%
              </span>
            </div>

            <div className="mt-5 space-y-3.5">
              {props.classAttendanceRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                  Belum ada data rombel atau siswa aktif pada cakupan unit ini.
                </div>
              ) : (
                props.classAttendanceRows.map((row) => (
                  <div key={row.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-foreground">
                        {row.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {row.present}/{row.total} ({row.pct}%)
                      </span>
                    </div>
                    <KobraProgressBar
                      percent={row.pct}
                      tone={barToneForPct(row.pct)}
                      label={`Kehadiran ${row.name}`}
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#047857] dark:bg-[#10B981]" />
              &ge; 90%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#0369A1] dark:bg-[#38BDF8]" />
              70 - 89%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#B45309] dark:bg-[#FBBF24]" />
              &lt; 70%
            </span>
          </div>
          </KobraCard>
        </KobraReveal>

        {/* Center: Attendance Status Mix */}
        <KobraReveal index={5} className="flex flex-col lg:col-span-4">
          <KobraCard className="flex h-full flex-col justify-between p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">
                Komposisi Kehadiran
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Distribusi status hari ini
              </p>
            </div>
            <KobraSlidingTabs
              ariaLabel="Filter status kehadiran siswa atau PTK"
              value={mixTab}
              onValueChange={setMixTab}
              items={[
                { id: "students", label: "Siswa" },
                { id: "staff", label: "PTK" },
              ]}
            />
          </div>

          <KobraTabPanel
            key={mixTab}
            className="my-5 flex flex-col items-center gap-5 sm:flex-row sm:justify-around"
          >
            <KobraDonutChart
              size={140}
              strokeWidth={15}
              centerValue={`${activeMix.presentPct}%`}
              centerLabel="hadir"
              ariaLabel={`Persentase kehadiran ${mixTab === "students" ? "siswa" : "PTK"} ${activeMix.presentPct}%`}
              segments={[
                {
                  id: "hadir",
                  label: "Hadir",
                  value: activeMix.hadir,
                  colorClass: "text-[#047857] dark:text-[#10B981]",
                },
                {
                  id: "terlambat",
                  label: "Terlambat",
                  value: activeMix.terlambat,
                  colorClass: "text-[#0369A1] dark:text-[#38BDF8]",
                },
                {
                  id: "izinsakit",
                  label: "Izin/Sakit",
                  value: activeMix.izinSakit,
                  colorClass: "text-[#B45309] dark:text-[#FBBF24]",
                },
                {
                  id: "alpa",
                  label: "Alpa",
                  value: activeMix.alpa,
                  colorClass: "text-[#B91C1C] dark:text-[#F87171]",
                },
              ]}
            />

            <div className="w-full max-w-[175px] space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full bg-[#047857] dark:bg-[#10B981]" />
                  Hadir
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeMix.hadir}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full bg-[#0369A1] dark:bg-[#38BDF8]" />
                  Terlambat
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeMix.terlambat}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full bg-[#B45309] dark:bg-[#FBBF24]" />
                  Izin / Sakit
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeMix.izinSakit}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <span className="size-2 rounded-full bg-[#B91C1C] dark:bg-[#F87171]" />
                  Alpa
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {activeMix.alpa}
                </span>
              </div>
            </div>
          </KobraTabPanel>

          <div className="flex items-center justify-between border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
            <span>
              {activeMix.total === 0
                ? "Belum ada presensi hari ini"
                : `Total ${activeMix.total} log presensi hari ini`}
            </span>
            <Link
              href="/laporan/absensi"
              className="font-medium text-[#047857] hover:underline dark:text-[#34D399]"
            >
              Lihat detail
            </Link>
          </div>
          </KobraCard>
        </KobraReveal>

        {/* Right: Quick Actions + Fee Collection (or Demographics fallback) */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <KobraReveal index={6}>
            <KobraCard className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Aksi Cepat
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Sesuai hak akses
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {props.quickActions.map((tile) => {
                const Icon = QUICK_ICONS[tile.icon] ?? Layers;
                return (
                  <Link
                    key={tile.id}
                    href={tile.href}
                    className={cn(
                      "flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
                      QUICK_TILE_CLASSES[tile.tone],
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold leading-tight">
                      {tile.label}
                    </span>
                  </Link>
                );
              })}
            </div>
            </KobraCard>
          </KobraReveal>

          <KobraReveal index={6} className="flex flex-1 flex-col">
            {props.feeSummary ? (
              <KobraCard className="h-full flex-1 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-foreground">
                  Koleksi SPP: {props.feeSummary.monthLabel}
                </h2>
                <Link
                  href="/keuangan/dashboard"
                  className="text-xs font-medium text-[#047857] hover:underline dark:text-[#34D399]"
                >
                  Detail
                </Link>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <KobraDonutChart
                  size={88}
                  strokeWidth={10}
                  centerValue={`${props.feeSummary.pct}%`}
                  centerLabel="lunas"
                  ariaLabel={`Koleksi SPP ${props.feeSummary.pct}%`}
                  segments={[
                    {
                      id: "collected",
                      label: "Terkumpul",
                      value: props.feeSummary.collected,
                      colorClass: "text-[#6D28D9] dark:text-[#A78BFA]",
                    },
                    {
                      id: "pending",
                      label: "Tunggakan",
                      value: props.feeSummary.pending,
                      colorClass: "text-[#B45309] dark:text-[#FBBF24]",
                    },
                  ]}
                />
                <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Terkumpul</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {props.feeSummary.collectedFormatted}
                      </span>
                    </div>
                    <KobraProgressBar
                      percent={props.feeSummary.pct}
                      tone="violet"
                      label="Persentase SPP terkumpul"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Tunggakan</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {props.feeSummary.pendingFormatted}
                      </span>
                    </div>
                    <KobraProgressBar
                      percent={Math.max(0, 100 - props.feeSummary.pct)}
                      tone="amber"
                      label="Persentase tunggakan SPP"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Total tagihan: {props.feeSummary.targetFormatted}
                  </p>
                </div>
              </div>
            </KobraCard>
          ) : (
            <KobraCard className="h-full flex-1 p-5">
              <h2 className="font-display text-sm font-semibold text-foreground">
                Demografi Siswa Aktif
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <KobraDonutChart
                  size={88}
                  strokeWidth={10}
                  centerValue={String(props.demographics.total)}
                  centerLabel="siswa"
                  ariaLabel="Demografi siswa laki-laki dan perempuan"
                  segments={[
                    {
                      id: "male",
                      label: "Laki-laki",
                      value: props.demographics.male,
                      colorClass: "text-[#0369A1] dark:text-[#38BDF8]",
                    },
                    {
                      id: "female",
                      label: "Perempuan",
                      value: props.demographics.female,
                      colorClass: "text-[#047857] dark:text-[#10B981]",
                    },
                  ]}
                />
                <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Laki-laki</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {props.demographics.male} ({props.demographics.malePct}%)
                      </span>
                    </div>
                    <KobraProgressBar
                      percent={props.demographics.malePct}
                      tone="sky"
                      label="Persentase siswa laki-laki"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Perempuan</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {props.demographics.female} ({props.demographics.femalePct}%)
                      </span>
                    </div>
                    <KobraProgressBar
                      percent={props.demographics.femalePct}
                      tone="emerald"
                      label="Persentase siswa perempuan"
                    />
                  </div>
                </div>
              </div>
            </KobraCard>
          )}
          </KobraReveal>
        </div>
      </section>

      {/* Section 3: Bottom 2-Column Workspace Split */}
      <section
        aria-label="Aktivitas dan Ringkasan Lembaga"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Left: Recent Activity Feed */}
        <KobraScrollReveal delayMs={0} className="lg:col-span-7">
          <KobraCard className="h-full p-5">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">
                Aktivitas Terbaru
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Riwayat presensi, pembayaran, dan aktivitas akun terbaru
              </p>
            </div>
            <div>
              <KobraSlidingTabs
                ariaLabel="Filter jenis aktivitas"
                value={feedTab}
                onValueChange={setFeedTab}
                items={feedTabs}
              />
            </div>
          </div>

          <KobraTabPanel key={feedTab} className="mt-4 space-y-2">
            {filteredFeed.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                Belum ada catatan aktivitas pada kategori ini.
              </div>
            ) : (
              filteredFeed.slice(0, 7).map((item) => {
                const badgeTone =
                  item.category === "KEUANGAN"
                    ? "emerald"
                    : item.category === "PRESENSI"
                      ? "sky"
                      : "violet";
                const ItemIcon =
                  item.category === "KEUANGAN"
                    ? Banknote
                    : item.category === "PRESENSI"
                      ? CheckCircle2
                      : ShieldCheck;

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs transition-colors hover:border-foreground/15"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-xl",
                          TONE_BADGE_CLASSES[badgeTone],
                        )}
                      >
                        <ItemIcon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {item.href ? (
                            <Link href={item.href} className="hover:underline">
                              {item.title}
                            </Link>
                          ) : (
                            item.title
                          )}
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {item.badge}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {item.timeLabel}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </KobraTabPanel>
          </KobraCard>
        </KobraScrollReveal>

        {/* Right: Yayasan Breakdown, Demographics & System Phases */}
        <KobraScrollReveal delayMs={80} className="lg:col-span-5">
          <KobraCard className="h-full p-5">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-foreground">
                Ringkasan Yayasan
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Rombel unit, demografi, dan status modul ({activePhaseSummary || "Aktif"})
              </p>
            </div>
            <div>
              <KobraSlidingTabs
                ariaLabel="Tab ringkasan yayasan"
                value={summaryTab}
                onValueChange={setSummaryTab}
                items={[
                  { id: "units", label: "Lembaga" },
                  { id: "demographics", label: "Demografi" },
                  { id: "roadmap", label: "Roadmap" },
                ]}
              />
            </div>
          </div>

          <KobraTabPanel key={summaryTab} className="mt-4">
            {summaryTab === "units" && (
              <div className="space-y-3">
                {props.unitBreakdowns.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                    Belum ada lembaga terdaftar pada cakupan ini.
                  </div>
                ) : (
                  props.unitBreakdowns.map((unit) => (
                    <div
                      key={unit.id}
                      className="rounded-xl border border-border/80 bg-background/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Building2
                            className="size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-semibold text-foreground">
                            {unit.name}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {unit.level}
                          </Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {unit.classCount} Rombel
                          </span>
                        </div>
                      </div>

                      {unit.classes.length === 0 ? (
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Belum ada rombel kelas.
                        </p>
                      ) : (
                        <div className="mt-2.5 overflow-hidden rounded-lg border border-border/70 bg-card">
                          <table className="w-full text-xs">
                            <thead className="bg-muted/50 text-[11px] text-muted-foreground">
                              <tr>
                                <th className="px-2.5 py-1.5 text-left font-medium">
                                  Kelas
                                </th>
                                <th className="px-2 py-1.5 text-right font-medium">
                                  L
                                </th>
                                <th className="px-2 py-1.5 text-right font-medium">
                                  P
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-medium">
                                  Tot
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60 font-mono text-[11px] tabular-nums">
                              {unit.classes.map((c) => (
                                <tr key={c.id}>
                                  <td className="px-2.5 py-1.5 font-sans font-medium text-foreground">
                                    {c.name}
                                  </td>
                                  <td className="px-2 py-1.5 text-right">{c.male}</td>
                                  <td className="px-2 py-1.5 text-right">{c.female}</td>
                                  <td className="px-2.5 py-1.5 text-right font-semibold">
                                    {c.total}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))
                )}
                {props.canManageSchools && (
                  <div className="pt-1 text-right">
                    <Link
                      href="/master/sekolah"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:underline dark:text-[#34D399]"
                    >
                      Kelola lembaga
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            )}

            {summaryTab === "demographics" && (
              <div className="space-y-4 rounded-xl border border-border/80 bg-background/60 p-4">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-foreground">Siswa Laki-laki</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {props.demographics.male} ({props.demographics.malePct}%)
                    </span>
                  </div>
                  <KobraProgressBar
                    percent={props.demographics.malePct}
                    tone="sky"
                    label="Siswa Laki-laki"
                  />
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-foreground">Siswa Perempuan</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {props.demographics.female} ({props.demographics.femalePct}%)
                    </span>
                  </div>
                  <KobraProgressBar
                    percent={props.demographics.femalePct}
                    tone="emerald"
                    label="Siswa Perempuan"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-center text-xs">
                  <div className="rounded-lg border border-border/70 bg-card p-2.5">
                    <div className="text-[11px] text-muted-foreground">Total Online</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {props.demographics.onlineTotal}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-card p-2.5">
                    <div className="text-[11px] text-muted-foreground">Guru Online</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {props.demographics.onlineGuru}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-card p-2.5">
                    <div className="text-[11px] text-muted-foreground">Siswa Online</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">
                      {props.demographics.onlineSiswa}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {summaryTab === "roadmap" && (
              <div className="space-y-2">
                <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Tahapan pengembangan sistem sekolah</span>
                  <span className="font-mono font-medium">
                    {props.totalRegisteredRoutes} halaman layanan
                  </span>
                </div>
                {props.phases.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "inline-flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-semibold",
                          p.isActive
                            ? "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        F{p.phaseNumber}
                      </span>
                      <span className="truncate font-medium text-foreground">
                        {p.title}
                      </span>
                    </div>
                    {p.isActive ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold text-[#047857] dark:text-[#34D399]">
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        LIVE
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        TERJADWAL
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </KobraTabPanel>
          </KobraCard>
        </KobraScrollReveal>
      </section>
    </div>
  );
}
