import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  BookOpenText,
  Building2,
  Calendar,
  Clock,
  GraduationCap,
  Layers,
  Lock,
  Newspaper,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { homeForActor } from "@/lib/nav";
import { isSafeHttpUrl } from "@/lib/security";
import { getCurrentUser } from "@/lib/session";
import {
  getApprovedMadingSubmissions,
  getFoundationInfo,
  getOpenPpdbWaves,
  getPublicAcademicHolidays,
  getPublishedCmsLinks,
  getPublishedPrograms,
  getPublishedPublicPosts,
  getPublishedSliders,
  getPublishedTeams,
  getUpcomingPpdbSelectionExams,
} from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import {
  LandingHeroSlider,
  LandingNewsAgendaSection,
  type HeroSlideItem,
  type PublicAgendaEntry,
} from "@/components/public/landing-editorial-hub";
import {
  LandingShowcase,
  type ShowcaseModule,
} from "@/components/public/landing-showcase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  KobraCard,
  KobraCountUp,
  KobraScrollReveal,
  ScrollProgressBar,
} from "@/components/ui/kobra-motion";

export const dynamic = "force-dynamic";

const PILLAR_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  building: Building2,
  shield: ShieldCheck,
  layers: Layers,
  lock: Lock,
};

const MONTH_SHORT_ID = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MEI",
  "JUN",
  "JUL",
  "AGU",
  "SEP",
  "OKT",
  "NOV",
  "DES",
] as const;

function safePublicHref(raw: string | null | undefined, fallback = "/spmb"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : fallback;
}

function toInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function splitDateTile(iso: string): { day: string; mon: string } {
  const [, mStr, dStr] = iso.split("-");
  const m = Number.parseInt(mStr ?? "", 10) - 1;
  const d = Number.parseInt(dStr ?? "", 10);
  return {
    day: Number.isFinite(d) ? String(d).padStart(2, "0") : "--",
    mon: Number.isFinite(m) && m >= 0 && m <= 11 ? MONTH_SHORT_ID[m] : "TGL",
  };
}

export default async function HomePage() {
  const todayIso = todayIsoDate();

  const [
    user,
    foundation,
    cmsLinks,
    schoolList,
    landingRows,
    sliders,
    programs,
    teams,
    publicPosts,
    holidays,
    upcomingExams,
    madingItems,
    ppdbWaves,
    studentCountRows,
    classCountRows,
    subjectCountRows,
    staffCountRows,
  ] = await Promise.all([
    getCurrentUser(),
    getFoundationInfo(),
    getPublishedCmsLinks(),
    db
      .select({
        id: schema.schools.id,
        name: schema.schools.name,
        level: schema.schools.level,
        npsn: schema.schools.npsn,
        openTime: schema.schools.openTime,
        closeTime: schema.schools.closeTime,
      })
      .from(schema.schools)
      .orderBy(asc(schema.schools.id)),
    db
      .select()
      .from(schema.landingContents)
      .where(eq(schema.landingContents.isPublished, true))
      .orderBy(asc(schema.landingContents.sortOrder)),
    getPublishedSliders(),
    getPublishedPrograms(),
    getPublishedTeams(),
    getPublishedPublicPosts(),
    getPublicAcademicHolidays(todayIso),
    getUpcomingPpdbSelectionExams(todayIso),
    getApprovedMadingSubmissions(),
    getOpenPpdbWaves(),
    db
      .select({ total: count() })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.status, "AKTIF")),
    db.select({ total: count() }).from(schema.classrooms),
    db.select({ total: count() }).from(schema.subjects),
    db.select({ total: count() }).from(schema.staffProfiles),
  ]);

  const homeHref = user ? homeForActor(user) : "/login";
  const pillars = landingRows.filter((r) => r.kind === "PILLAR");
  const modDefs = landingRows.filter((r) => r.kind === "MODULE");

  const activeStudentCount = Number(studentCountRows[0]?.total ?? 0);
  const activeStaffCount = Number(staffCountRows[0]?.total ?? 0);
  const totalClassrooms = Number(classCountRows[0]?.total ?? 0);
  const totalSubjects = Number(subjectCountRows[0]?.total ?? 0);

  // Hero slides driven directly from published cms_sliders with honest foundation fallback
  const heroSlides: HeroSlideItem[] =
    sliders.length > 0
      ? sliders.map((s) => ({
          id: s.id,
          eyebrow: s.eyebrow || foundation.name,
          title: s.title,
          subtitle: s.subtitle || foundation.heroSubtitle || foundation.tagline,
          ctaLabel: s.ctaLabel || "Informasi SPMB",
          ctaHref: safePublicHref(s.ctaHref, "/spmb"),
        }))
      : [
          {
            id: 0,
            eyebrow: foundation.name,
            title: foundation.heroTitle,
            subtitle: foundation.heroSubtitle || foundation.tagline,
            ctaLabel: "Informasi SPMB",
            ctaHref: "/spmb",
          },
        ];

  // Segment real public_posts by category (BERITA, PENGUMUMAN, AGENDA)
  const newsPosts = publicPosts.filter((p) => p.category === "BERITA");
  const announcements = publicPosts.filter((p) => p.category === "PENGUMUMAN");
  const agendaPosts = publicPosts.filter((p) => p.category === "AGENDA");

  // Combine published AGENDA posts, upcoming PPDB selection schedules, and upcoming named academic holidays
  const combinedAgenda: PublicAgendaEntry[] = [
    ...agendaPosts.map((p) => ({
      id: `post-${p.id}`,
      date: p.publishedDate,
      title: p.title,
      summary: p.summary,
      content: p.content,
      scopeLabel: p.schoolName ?? "Yayasan",
      kind: "AGENDA" as const,
    })),
    ...upcomingExams.map((ex) => ({
      id: `exam-${ex.id}`,
      date: ex.examDate,
      title: ex.title,
      summary: `Mulai pukul ${ex.startTime} (${ex.durationMinutes} menit) di ${ex.roomName}.`,
      content: `Jadwal seleksi resmi PPDB ${ex.schoolName}.\n\nTanggal: ${ex.examDate}\nWaktu: ${ex.startTime} (${ex.durationMinutes} menit)\nLokasi: ${ex.roomName}`,
      scopeLabel: ex.schoolName,
      kind: "AGENDA" as const,
    })),
    ...holidays.slice(0, 4).map((h) => ({
      id: `hol-${h.id}`,
      date: h.startDate,
      endDate: h.endDate,
      title: h.title,
      summary:
        h.notes ||
        (h.isNational
          ? "Berlaku untuk seluruh unit pendidikan."
          : `Agenda khusus ${h.schoolName ?? "unit sekolah"}.`),
      content:
        h.notes ||
        `Jadwal kalender akademik (${h.startDate}${h.endDate !== h.startDate ? ` s/d ${h.endDate}` : ""}) untuk ${h.isNational ? "seluruh unit" : (h.schoolName ?? "unit terkait")}.`,
      scopeLabel: h.isNational ? "Semua Unit" : (h.schoolName ?? "Unit"),
      kind: "LIBUR" as const,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const heroAgendaPreview = combinedAgenda.slice(0, 3);
  const leadLeader = teams[0] ?? null;
  const secondaryLeaders = teams.slice(1, 5);

  // Public-safe overview metrics only (zero personal PII, RFID UIDs, phone numbers, receipts, or arrears)
  const overviewBySlug: Record<
    string,
    {
      metrics: ShowcaseModule["metrics"];
      logs: ShowcaseModule["logs"];
    }
  > = {
    kiosk: {
      metrics: [
        { label: "Unit Terintegrasi", value: `${schoolList.length} Unit` },
        { label: "Gerbang Presensi", value: "RFID & QR" },
        { label: "Mode Akses", value: "Terkendali" },
      ],
      logs: [
        { code: "PRESENSI", text: "Pencatatan kehadiran siswa & PTK per unit sekolah", status: "AKTIF" },
        { code: "TAMU-QR", text: "Buku tamu digital dan pemantauan kunjungan gerbang", status: "AKTIF" },
        { code: "PRIVASI", text: "Data kehadiran terproteksi berdasarkan hak akses peran", status: "AMAN" },
      ],
    },
    academic: {
      metrics: [
        { label: "Siswa Aktif", value: `${activeStudentCount} Siswa` },
        { label: "Rombel & Mapel", value: `${totalClassrooms} / ${totalSubjects}` },
        { label: "Pendidik & PTK", value: `${activeStaffCount} PTK` },
      ],
      logs: [
        { code: "KURIKULUM", text: "Penjadwalan KBM, jurnal harian, dan penilaian CBT", status: "AKTIF" },
        { code: "E-RAPOR", text: "Pengelolaan KKM, kenaikan kelas, dan arsip kelulusan", status: "AKTIF" },
        { code: "LMS", text: "Materi ajar dan pengumpulan tugas digital siswa", status: "AKTIF" },
      ],
    },
    billing: {
      metrics: [
        { label: "Unit Layanan", value: `${schoolList.length} Unit` },
        { label: "Kanal Bayar", value: "Loket & Online" },
        { label: "Layanan Siswa", value: "Tabungan & Kantin" },
      ],
      logs: [
        { code: "SPP", text: "Administrasi tagihan rutin dan verifikasi transfer wali", status: "AKTIF" },
        { code: "TABUNGAN", text: "Pencatatan setoran dan penarikan tabungan siswa", status: "AKTIF" },
        { code: "AUDIT", text: "Seluruh transaksi tercatat otomatis dan diaudit per unit", status: "AMAN" },
      ],
    },
    accounting: {
      metrics: [
        { label: "Standar Jurnal", value: "Double-Entry" },
        { label: "Cakupan Unit", value: `${schoolList.length} Unit` },
        { label: "Laporan Utama", value: "Neraca & L/R" },
      ],
      logs: [
        { code: "COA", text: "Bagan akun terstruktur per unit dan konsolidasi yayasan", status: "AKTIF" },
        { code: "JURNAL", text: "Pembukuan otomatis terintegrasi dari loket dan penggajian", status: "AKTIF" },
        { code: "LAPORAN", text: "Laba Rugi, Neraca, Arus Kas, dan Realisasi Anggaran", status: "AKTIF" },
      ],
    },
    wa: {
      metrics: [
        { label: "Cakupan Info", value: "Wali & PTK" },
        { label: "Penerima", value: "Per Unit" },
        { label: "Status Kanal", value: "Terotorisasi" },
      ],
      logs: [
        { code: "SIARAN", text: "Pengumuman resmi sekolah dan agenda akademik", status: "AKTIF" },
        { code: "PPDB", text: "Pembaruan informasi seleksi dan pendaftaran peserta didik", status: "AKTIF" },
        { code: "KEAMANAN", text: "Pengiriman terbatas hanya oleh petugas berwenang", status: "AMAN" },
      ],
    },
  };

  const modules: ShowcaseModule[] = modDefs.map((m) => ({
    id: m.keySlug,
    label: m.label,
    tag: m.tag,
    iconKey: m.iconKey,
    title: m.title,
    description: m.description,
    metrics: overviewBySlug[m.keySlug]?.metrics ?? [],
    logs: overviewBySlug[m.keySlug]?.logs ?? [],
  }));

  const quickDockItems = [
    {
      label: user ? "Buka Portal" : "Smart System",
      href: homeHref,
      icon: Layers,
    },
    {
      label: "Info PPDB",
      href: "/spmb",
      icon: GraduationCap,
    },
    {
      label: "Program",
      href: "#program",
      icon: BookOpen,
    },
    {
      label: "Kabar Berita",
      href: "#berita",
      icon: Newspaper,
    },
    {
      label: "Pengumuman",
      href: "#pengumuman",
      icon: Bell,
    },
    {
      label: "Agenda",
      href: "#agenda",
      icon: Calendar,
    },
    {
      label: "Mading",
      href: "#mading",
      icon: BookOpenText,
    },
    {
      label: "Hubungi Kami",
      href: "/hubungi-kami",
      icon: Phone,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ScrollProgressBar />
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={homeHref}
        foundation={foundation}
      />

      <main>
        {/* 1. Minimalist Editorial Hero + Live Agenda Snapshot */}
        <section className="border-b border-border/80 bg-background">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
            <div className="grid items-start gap-10 lg:grid-cols-12 lg:items-center">
              <div className="min-w-0 lg:col-span-7">
                <LandingHeroSlider
                  slides={heroSlides}
                  isLoggedIn={Boolean(user)}
                  homeHref={homeHref}
                />
              </div>

              {/* Right Column: Live Agenda & Real Institution Metrics */}
              <div className="min-w-0 lg:col-span-5">
                <KobraCard className="p-6">
                  <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-4">
                    <div>
                      <h2 className="font-display text-sm font-semibold text-foreground">
                        Agenda &amp; Statistik Sekolah
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Data publik {foundation.shortName}
                      </p>
                    </div>
                    <Badge
                      variant="secondary"
                      className="bg-accent font-mono text-[11px] font-semibold text-accent-foreground"
                    >
                      {foundation.versionTag}
                    </Badge>
                  </div>

                  {/* 3 Real Aggregate Counters */}
                  <div className="mt-4 grid grid-cols-3 divide-x divide-border/70 rounded-xl border border-border/70 bg-background/70 py-3 text-center">
                    <div className="px-2">
                      <div className="font-display text-xl font-semibold tabular-nums text-foreground">
                        <KobraCountUp value={String(schoolList.length)} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Unit
                      </p>
                    </div>
                    <div className="px-2">
                      <div className="font-display text-xl font-semibold tabular-nums text-foreground">
                        <KobraCountUp value={String(activeStudentCount)} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Siswa Aktif
                      </p>
                    </div>
                    <div className="px-2">
                      <div className="font-display text-xl font-semibold tabular-nums text-foreground">
                        <KobraCountUp value={String(activeStaffCount)} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Guru &amp; PTK
                      </p>
                    </div>
                  </div>

                  {/* Upcoming Real Agenda Preview */}
                  <div className="mt-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Agenda Terdekat
                      </span>
                      <Link
                        href="#agenda"
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Semua agenda
                      </Link>
                    </div>

                    {heroAgendaPreview.length > 0 ? (
                      <div className="space-y-2">
                        {heroAgendaPreview.map((ev) => {
                          const tile = splitDateTile(ev.date);
                          return (
                            <Link
                              key={ev.id}
                              href="#agenda"
                              className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 p-2.5 transition-colors hover:border-primary/40 hover:bg-muted/30"
                            >
                              <div className="flex w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-accent py-1 text-center text-accent-foreground">
                                <span className="font-display text-xs font-bold leading-none tabular-nums">
                                  {tile.day}
                                </span>
                                <span className="mt-0.5 font-mono text-[9px] font-semibold uppercase">
                                  {tile.mon}
                                </span>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-semibold text-foreground">
                                  {ev.title}
                                </div>
                                <div className="truncate text-[11px] text-muted-foreground">
                                  {ev.scopeLabel}
                                </div>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-border/80 py-4 text-center text-xs text-muted-foreground">
                        Belum ada agenda terdekat yang dipublikasikan.
                      </p>
                    )}
                  </div>
                </KobraCard>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Quick Access Strip (Minimalist Dock inspired by eduroomapp.com) */}
        <section
          aria-label="Akses cepat layanan publik"
          className="border-b border-border/80 bg-card/70"
        >
          <div className="mx-auto max-w-6xl px-4 py-3.5 sm:px-8">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:flex lg:items-center lg:justify-between lg:gap-1">
              {quickDockItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    prefetch={item.href === "/login" ? false : undefined}
                    className="group flex min-h-11 items-center gap-2 rounded-xl border border-transparent px-3 py-2 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:border-border/80 hover:bg-background hover:text-foreground"
                  >
                    <Icon
                      className="size-4 shrink-0 text-primary transition-transform group-hover:scale-105"
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Program Keunggulan (Numbered Minimalist Index) */}
        <section id="program" className="scroll-mt-20 border-b border-border/80 bg-background">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
            <KobraScrollReveal className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                    Kurikulum Terintegrasi
                  </p>
                  <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                    Program Keunggulan
                  </h2>
                </div>
                <Link
                  href="/lembaga"
                  className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Lihat Profil Lembaga
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              {programs.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {programs.slice(0, 6).map((prog, idx) => (
                    <KobraCard
                      key={prog.id}
                      interactive
                      className="flex h-full flex-col justify-between p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-[10px] uppercase">
                              {prog.category}
                            </Badge>
                            {prog.highlightMetric && (
                              <span className="font-mono text-[11px] font-semibold text-primary">
                                {prog.highlightMetric}
                              </span>
                            )}
                          </div>
                        </div>
                        <h3 className="mt-4 font-display text-base font-semibold tracking-tight text-foreground">
                          {prog.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                          {prog.description}
                        </p>
                      </div>
                    </KobraCard>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border/80 bg-card/40 p-10 text-center text-xs text-muted-foreground">
                  Data program unggulan belum dipublikasikan di CMS.
                </div>
              )}
            </KobraScrollReveal>
          </div>
        </section>

        {/* 4. Pesan Pimpinan & Struktur Pengurus (Asymmetric Editorial Split) */}
        {(leadLeader || foundation.chairmanName) && (
          <section id="pimpinan" className="scroll-mt-20 border-b border-border/80 bg-card/50">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
              <KobraScrollReveal>
                <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
                  {/* Left: Architectural Monogram Card (Zero Fabricated Portrait Photos) */}
                  <div className="min-w-0 lg:col-span-4">
                    <div className="rounded-2xl border border-border/80 bg-card p-6">
                      <div className="flex items-center gap-4">
                        <div
                          aria-hidden="true"
                          className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-accent font-display text-xl font-bold text-accent-foreground"
                        >
                          {toInitials(
                            leadLeader?.fullName ??
                              foundation.chairmanName ??
                              foundation.shortName,
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] font-semibold tracking-wider text-primary uppercase">
                            {leadLeader?.division ?? "Pimpinan Yayasan"}
                          </p>
                          <h3 className="mt-0.5 font-display text-base font-semibold text-foreground">
                            {leadLeader?.fullName ?? foundation.chairmanName}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {leadLeader?.roleTitle ?? "Ketua Yayasan"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Leadership Statement */}
                  <div className="min-w-0 space-y-4 lg:col-span-8">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                      Pesan Pimpinan
                    </p>
                    <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                      Membangun Pendidikan yang Tertib, Transparan &amp; Berkarakter
                    </h2>
                    <blockquote className="border-l-2 border-primary/50 pl-4 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                      {leadLeader?.bio || foundation.tagline}
                    </blockquote>
                    <div className="pt-1">
                      <Link
                        href="/profil/visi-misi"
                        className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                      >
                        Baca Profil &amp; Visi Misi
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Compact Leadership Directory Strip */}
                {secondaryLeaders.length > 0 && (
                  <div className="mt-10 grid gap-3 border-t border-border/70 pt-8 sm:grid-cols-2 lg:grid-cols-4">
                    {secondaryLeaders.map((member) => (
                      <div
                        key={member.id}
                        className="rounded-xl border border-border/70 bg-card p-4"
                      >
                        <span className="font-mono text-[10px] text-muted-foreground uppercase">
                          {member.division}
                        </span>
                        <h3 className="mt-1 font-display text-sm font-semibold text-foreground">
                          {member.fullName}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-primary">
                          {member.roleTitle}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </KobraScrollReveal>
            </div>
          </section>
        )}

        {/* 5. Kabar Berita, Pengumuman & Agenda Kegiatan */}
        <LandingNewsAgendaSection
          newsPosts={newsPosts}
          announcements={announcements}
          agendaItems={combinedAgenda}
        />

        {/* 6. Mading Karya Siswa */}
        <section id="mading" className="scroll-mt-20 border-b border-border/80 bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
            <KobraScrollReveal className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                    Kreativitas &amp; Literasi
                  </p>
                  <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                    Mading Karya Siswa
                  </h2>
                </div>
                <Link
                  href="/informasi"
                  className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Lihat Galeri Karya
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              {madingItems.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-3">
                  {madingItems.slice(0, 6).map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-primary uppercase">
                            <BookOpenText className="size-3.5" aria-hidden="true" />
                            {item.category.replaceAll("_", " ")}
                          </span>
                          {item.classroomLabel && (
                            <span className="font-mono text-[10px]">
                              Kelas {item.classroomLabel}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-3 font-display text-base font-semibold leading-snug text-foreground">
                          {item.title}
                        </h3>
                        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                          {item.content}
                        </p>
                      </div>
                      <div className="mt-4 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                        Oleh <strong className="text-foreground">{item.authorName}</strong>
                        {item.schoolName ? ` · ${item.schoolName}` : ""}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 p-10 text-center text-xs text-muted-foreground">
                  Belum ada karya mading siswa yang dipublikasikan saat ini.
                </div>
              )}
            </KobraScrollReveal>
          </div>
        </section>

        {/* 7. Penerimaan Peserta Didik Baru (Deep Emerald Editorial Conversion Band) */}
        <section id="ppdb" className="scroll-mt-20 border-b border-border/80 bg-background">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-16">
            <KobraScrollReveal>
              <div className="rounded-2xl bg-[#064E3B] px-6 py-10 text-white sm:px-10 sm:py-12 dark:bg-[#052E16]">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
                  <div className="min-w-0 space-y-4 lg:col-span-7">
                    <p className="font-mono text-xs font-semibold tracking-wider text-emerald-200 uppercase">
                      Penerimaan Peserta Didik Baru · {foundation.versionTag}
                    </p>
                    <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                      Mari Bergabung Bersama {foundation.shortName}
                    </h2>
                    <p className="max-w-xl text-sm leading-relaxed text-emerald-100/90">
                      Pendaftaran peserta didik baru dilakukan secara daring melalui portal
                      SPMB dengan verifikasi berkas digital dan pengumuman seleksi yang
                      terpantau langsung oleh orang tua.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button
                        asChild
                        size="lg"
                        className="h-11 gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#064E3B] hover:bg-emerald-50"
                      >
                        <Link href="/spmb">
                          Daftar SPMB Online
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="lg"
                        className="h-11 rounded-xl border-white/30 bg-transparent px-5 text-sm font-medium text-white hover:bg-white/10 hover:text-white"
                      >
                        <Link href="/hubungi-kami">Info Pendaftaran</Link>
                      </Button>
                    </div>
                  </div>

                  {/* Active Real PPDB Waves */}
                  <div className="min-w-0 space-y-2.5 lg:col-span-5">
                    {ppdbWaves.length > 0 ? (
                      ppdbWaves.slice(0, 3).map((wave) => (
                        <div
                          key={wave.id}
                          className="rounded-xl border border-white/15 bg-white/10 px-4 py-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-white">
                              {wave.schoolName}
                            </span>
                            <span className="font-mono text-[11px] text-emerald-200">
                              Kuota {wave.quota}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100/85">
                            <span>{wave.name}</span>
                            <span className="font-mono">
                              {wave.startDate} s/d {wave.endDate}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-xl border border-white/15 bg-white/10 p-5 text-xs text-emerald-100/90">
                        Jadwal gelombang pendaftaran terbaru dapat dipantau pada halaman SPMB.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </KobraScrollReveal>
          </div>
        </section>

        {/* 8. Lembaga Naungan Kami */}
        <section id="lembaga" className="scroll-mt-20 border-b border-border/80 bg-background">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
            <KobraScrollReveal className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                    Jenjang Pendidikan
                  </p>
                  <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                    Lembaga Naungan Kami ({schoolList.length} Unit)
                  </h2>
                </div>
                <Link
                  href="/lembaga"
                  className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  Detail Semua Unit
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {schoolList.map((school, idx) => (
                  <KobraScrollReveal key={school.id} delayMs={idx * 60}>
                    <KobraCard interactive className="p-6">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Badge
                            variant="secondary"
                            className="bg-accent font-mono text-[10px] tracking-wider text-accent-foreground uppercase"
                          >
                            {school.level}
                          </Badge>
                          <h3 className="mt-3 font-display text-lg font-semibold tracking-tight text-foreground">
                            {school.name}
                          </h3>
                        </div>
                        <span className="rounded-lg border border-border/80 bg-muted/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                          Resmi
                        </span>
                      </div>

                      <div className="mt-5 space-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="size-3.5" aria-hidden="true" />
                            Jam Operasional
                          </span>
                          <span className="font-mono font-medium text-foreground">
                            {school.openTime} - {school.closeTime}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5">
                            <BookOpen className="size-3.5" aria-hidden="true" />
                            NPSN
                          </span>
                          <span className="font-mono text-foreground">
                            {school.npsn ?? "Belum diisi"}
                          </span>
                        </div>
                      </div>
                    </KobraCard>
                  </KobraScrollReveal>
                ))}
              </div>
            </KobraScrollReveal>
          </div>
        </section>

        {/* 9. Interactive Smart System Showcase & Governance Pillars */}
        <section id="modul" className="scroll-mt-20 bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
            <KobraScrollReveal>
              <div className="mb-10 max-w-2xl space-y-2">
                <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                  Layanan Digital Terpadu
                </p>
                <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  Ekosistem Manajemen Sekolah dalam Satu Portal
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Pilih modul di sisi kiri untuk melihat cakupan layanan kehadiran,
                  akademik, keuangan, pembukuan, dan komunikasi sekolah.
                </p>
              </div>

              <LandingShowcase modules={modules} schoolCount={schoolList.length} />
            </KobraScrollReveal>

            {pillars.length > 0 && (
              <div className="mt-16 grid gap-10 border-t border-border/70 pt-14 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-4">
                  <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                    Tata Kelola Yayasan
                  </p>
                  <h2 className="font-display text-2xl font-semibold tracking-tight">
                    Akses Teratur untuk Setiap Peran
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Pimpinan, bendahara, guru, siswa, dan orang tua mengakses layanan
                    sesuai tanggung jawab masing-masing unit.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
                  {pillars.map((item) => {
                    const Icon = PILLAR_ICON[item.iconKey] ?? Users;
                    return (
                      <KobraCard key={item.id} className="h-full p-5">
                        <div className="flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                          <Icon className="size-4" aria-hidden="true" />
                        </div>
                        <h3 className="mt-3.5 font-display text-sm font-semibold text-foreground">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {item.description}
                        </p>
                      </KobraCard>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <PublicFooter
        foundation={foundation}
        cmsLinks={cmsLinks}
        isLoggedIn={Boolean(user)}
        homeHref={homeHref}
      />
    </div>
  );
}
