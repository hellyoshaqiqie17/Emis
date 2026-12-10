"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Newspaper,
} from "lucide-react";
import { cn } from "@/lib/utils";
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

export type HeroSlideItem = {
  id: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
};

export type PublicPostItem = {
  id: number;
  category: "PENGUMUMAN" | "AGENDA" | "BERITA";
  slug: string;
  title: string;
  summary: string;
  content: string;
  publishedDate: string;
  schoolName: string | null;
};

export type PublicAgendaEntry = {
  id: string;
  date: string;
  endDate?: string;
  title: string;
  summary: string;
  content: string;
  scopeLabel: string;
  kind: "AGENDA" | "LIBUR";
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

const MONTH_FULL_ID = [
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

function parseDateBadge(iso: string): { day: string; monthShort: string; full: string } {
  const [yStr, mStr, dStr] = iso.split("-");
  const y = Number.parseInt(yStr ?? "", 10);
  const m = Number.parseInt(mStr ?? "", 10) - 1;
  const d = Number.parseInt(dStr ?? "", 10);
  if (Number.isFinite(y) && Number.isFinite(m) && m >= 0 && m <= 11 && Number.isFinite(d)) {
    return {
      day: String(d).padStart(2, "0"),
      monthShort: MONTH_SHORT_ID[m],
      full: `${d} ${MONTH_FULL_ID[m]} ${y}`,
    };
  }
  return { day: "--", monthShort: "TGL", full: iso };
}

export function LandingHeroSlider({
  slides,
  isLoggedIn,
  homeHref,
}: {
  slides: HeroSlideItem[];
  isLoggedIn: boolean;
  homeHref: string;
}) {
  const [activeIdx, setActiveIdx] = React.useState(0);
  const current = slides[activeIdx] ?? slides[0];

  if (!current) return null;

  const goPrev = () =>
    setActiveIdx((i) => (i === 0 ? slides.length - 1 : i - 1));
  const goNext = () =>
    setActiveIdx((i) => (i === slides.length - 1 ? 0 : i + 1));

  return (
    <div className="space-y-6">
      <p className="text-xs font-semibold tracking-wider text-primary uppercase">
        {current.eyebrow}
      </p>

      <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-5xl sm:leading-[1.1]">
        {current.title}
      </h1>

      {current.subtitle && (
        <p className="max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          {current.subtitle}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button
          asChild
          size="lg"
          className="h-11 gap-2 rounded-xl px-5 text-sm font-medium shadow-xs"
        >
          <Link href={homeHref} prefetch={isLoggedIn ? undefined : false}>
            {isLoggedIn ? "Buka Portal Saya" : "Masuk Portal Sekolah"}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>

        <Button
          asChild
          variant="outline"
          size="lg"
          className="h-11 rounded-xl bg-card px-5 text-sm font-medium"
        >
          <Link href={current.ctaHref}>{current.ctaLabel}</Link>
        </Button>
      </div>

      {slides.length > 1 && (
        <div
          aria-label="Navigasi sorotan beranda"
          className="flex flex-wrap items-center gap-3 pt-2"
        >
          <div className="flex items-center gap-1.5">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Sorotan ${idx + 1}: ${slide.title}`}
                aria-pressed={idx === activeIdx}
                onClick={() => setActiveIdx(idx)}
                className={cn(
                  "h-1.5 rounded-full transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  idx === activeIdx
                    ? "w-8 bg-primary"
                    : "w-2.5 bg-border hover:bg-muted-foreground/50",
                )}
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Sorotan sebelumnya"
              onClick={goPrev}
              className="size-8 rounded-lg"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Sorotan berikutnya"
              onClick={goNext}
              className="size-8 rounded-lg"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {String(activeIdx + 1).padStart(2, "0")} /{" "}
            {String(slides.length).padStart(2, "0")}
          </span>
        </div>
      )}
    </div>
  );
}

type ReaderDoc = {
  categoryLabel: string;
  dateLabel: string;
  scopeLabel: string;
  title: string;
  summary: string;
  content: string;
};

export function LandingNewsAgendaSection({
  newsPosts,
  announcements,
  agendaItems,
}: {
  newsPosts: PublicPostItem[];
  announcements: PublicPostItem[];
  agendaItems: PublicAgendaEntry[];
}) {
  const [activeDoc, setActiveDoc] = React.useState<ReaderDoc | null>(null);

  const featuredNews = newsPosts[0] ?? null;
  const secondaryNews = newsPosts.slice(1, 5);

  const openPost = (post: PublicPostItem, label: string) => {
    const dt = parseDateBadge(post.publishedDate);
    setActiveDoc({
      categoryLabel: label,
      dateLabel: dt.full,
      scopeLabel: post.schoolName ?? "Yayasan",
      title: post.title,
      summary: post.summary,
      content: post.content,
    });
  };

  const openAgenda = (item: PublicAgendaEntry) => {
    const start = parseDateBadge(item.date);
    const end = item.endDate && item.endDate !== item.date ? parseDateBadge(item.endDate) : null;
    setActiveDoc({
      categoryLabel: item.kind === "LIBUR" ? "Kalender Akademik" : "Agenda Kegiatan",
      dateLabel: end ? `${start.full} s/d ${end.full}` : start.full,
      scopeLabel: item.scopeLabel,
      title: item.title,
      summary: item.summary,
      content: item.content,
    });
  };

  return (
    <section
      id="informasi"
      className="scroll-mt-20 border-b border-border/80 bg-background"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-20">
        {/* Section Heading */}
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              Pusat Informasi &amp; Kegiatan
            </p>
            <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Kabar Berita, Pengumuman &amp; Agenda Kegiatan
            </h2>
          </div>
          <Link
            href="/informasi"
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            Lihat Semua Informasi
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column (7 cols): Kabar Berita & Artikel */}
          <div id="berita" className="min-w-0 scroll-mt-24 space-y-5 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                <Newspaper className="size-3.5 text-primary" aria-hidden="true" />
                <span>Kabar Berita &amp; Artikel</span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {newsPosts.length} terbit
              </span>
            </div>

            {featuredNews ? (
              <div className="space-y-4">
                {/* Featured Lead Story */}
                <article className="rounded-2xl border border-border/80 bg-card p-6 transition-colors hover:border-primary/40 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="bg-accent font-mono text-[10px] font-semibold text-accent-foreground uppercase"
                      >
                        Berita Utama
                      </Badge>
                      <span>{featuredNews.schoolName ?? "Yayasan"}</span>
                    </div>
                    <time
                      dateTime={featuredNews.publishedDate}
                      className="font-mono text-[11px] tabular-nums"
                    >
                      {parseDateBadge(featuredNews.publishedDate).full}
                    </time>
                  </div>

                  <h3 className="mt-4 font-display text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-2xl">
                    {featuredNews.title}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {featuredNews.summary}
                  </p>

                  <div className="mt-5 pt-4 border-t border-border/60 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => openPost(featuredNews, "Berita")}
                      className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none rounded-md px-1"
                    >
                      Baca selengkapnya
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>

                {/* Secondary News List */}
                {secondaryNews.length > 0 && (
                  <div className="divide-y divide-border/70 rounded-2xl border border-border/80 bg-card">
                    {secondaryNews.map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => openPost(post, "Berita")}
                        className="flex w-full items-start justify-between gap-4 p-4 text-left transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:p-5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono tabular-nums">
                              {parseDateBadge(post.publishedDate).full}
                            </span>
                            <span>·</span>
                            <span>{post.schoolName ?? "Yayasan"}</span>
                          </div>
                          <h4 className="font-display text-sm font-semibold text-foreground sm:text-base">
                            {post.title}
                          </h4>
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                            {post.summary}
                          </p>
                        </div>
                        <ArrowRight
                          className="mt-1 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 p-10 text-center">
                <p className="text-sm font-medium text-foreground">
                  Belum ada kabar berita yang diterbitkan.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Berita dan artikel resmi sekolah yang dipublikasikan melalui CMS akan muncul di sini.
                </p>
              </div>
            )}
          </div>

          {/* Right Column (5 cols): Pengumuman + Agenda Kegiatan */}
          <div className="min-w-0 space-y-6 lg:col-span-5">
            {/* Pengumuman Card */}
            <div
              id="pengumuman"
              className="scroll-mt-24 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
            >
              <div className="flex items-center justify-between border-b border-border/70 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-foreground uppercase">
                  <Bell className="size-3.5 text-primary" aria-hidden="true" />
                  <span>Pengumuman</span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {announcements.length}
                </span>
              </div>

              {announcements.length > 0 ? (
                <div className="mt-2 divide-y divide-border/60">
                  {announcements.slice(0, 4).map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => openPost(post, "Pengumuman")}
                      className="group block w-full py-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none rounded-md"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="font-mono text-primary tabular-nums">
                          {parseDateBadge(post.publishedDate).full}
                        </span>
                        <span className="truncate">
                          {post.schoolName ?? "Semua Unit"}
                        </span>
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                        {post.title}
                      </h4>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {post.summary}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Belum ada pengumuman terbaru saat ini.
                </p>
              )}
            </div>

            {/* Agenda Kegiatan Card (Date-tile visual list) */}
            <div
              id="agenda"
              className="scroll-mt-24 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
            >
              <div className="flex items-center justify-between border-b border-border/70 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-foreground uppercase">
                  <Calendar className="size-3.5 text-primary" aria-hidden="true" />
                  <span>Agenda Kegiatan</span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {agendaItems.length} jadwal
                </span>
              </div>

              {agendaItems.length > 0 ? (
                <div className="mt-3 space-y-2.5">
                  {agendaItems.slice(0, 6).map((item) => {
                    const badge = parseDateBadge(item.date);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openAgenda(item)}
                        className="group flex w-full items-start gap-3.5 rounded-xl border border-border/60 bg-background/60 p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {/* Minimalist Date Tile */}
                        <div
                          className={cn(
                            "flex w-12 shrink-0 flex-col items-center justify-center rounded-xl border py-1.5 text-center",
                            item.kind === "LIBUR"
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                              : "border-primary/25 bg-accent text-accent-foreground",
                          )}
                        >
                          <span className="font-display text-base font-bold leading-none tabular-nums">
                            {badge.day}
                          </span>
                          <span className="mt-1 font-mono text-[10px] font-semibold tracking-wider uppercase">
                            {badge.monthShort}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[10px] font-medium text-muted-foreground uppercase">
                              {item.kind === "LIBUR" ? "Libur Akademik" : "Agenda"} · {item.scopeLabel}
                            </span>
                          </div>
                          <h4 className="mt-0.5 line-clamp-1 font-display text-sm font-semibold text-foreground group-hover:text-primary">
                            {item.title}
                          </h4>
                          {item.summary && (
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {item.summary}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Belum ada agenda terdekat yang terjadwal.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Article / Announcement / Agenda Reader Dialog */}
      <Dialog
        open={Boolean(activeDoc)}
        onOpenChange={(open) => {
          if (!open) setActiveDoc(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {activeDoc && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge
                    variant="secondary"
                    className="bg-accent font-mono text-[10px] font-semibold text-accent-foreground uppercase"
                  >
                    {activeDoc.categoryLabel}
                  </Badge>
                  <span className="font-mono text-[11px]">{activeDoc.dateLabel}</span>
                  <span>·</span>
                  <span>{activeDoc.scopeLabel}</span>
                </div>
                <DialogTitle className="pt-2 font-display text-lg leading-snug">
                  {activeDoc.title}
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed">
                  {activeDoc.summary}
                </DialogDescription>
              </DialogHeader>

              <div className="max-h-72 overflow-y-auto border-y border-border/70 py-4 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                {activeDoc.content || activeDoc.summary}
              </div>

              <DialogFooter className="sm:justify-between">
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link href="/informasi">Buka Pusat Informasi</Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveDoc(null)}
                  className="text-xs"
                >
                  Tutup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
