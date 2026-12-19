import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocaleFromCookie } from "@/lib/phase7-queries";
import type { FoundationInfo } from "@/lib/site-data";
import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { PublicMobileMenu } from "@/components/public/public-mobile-menu";

const PUBLIC_NAV = [
  { label: "Lembaga", href: "/lembaga" },
  { label: "SPMB / PPDB", href: "/spmb" },
  { label: "Informasi", href: "/informasi" },
  { label: "Profil Yayasan", href: "/profil/visi-misi" },
  { label: "Hubungi Kami", href: "/hubungi-kami" },
];

export async function PublicHeader({
  isLoggedIn = false,
  homeHref = "/dashboard",
  foundation,
}: {
  isLoggedIn?: boolean;
  homeHref?: string;
  foundation?: Pick<FoundationInfo, "shortName" | "systemName">;
}) {
  const activeLocale = await getLocaleFromCookie();
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2.5 px-4 sm:gap-3 sm:px-6">
        <BrandMark
          variant="emerald"
          href="/"
          title={foundation?.shortName}
          subtitle={foundation?.systemName}
          hideSubtitleOnMobile
        />

        <nav
          aria-label="Navigasi publik"
          className="hidden items-center gap-6 md:flex"
        >
          {PUBLIC_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher activeLocale={activeLocale} />
          <ThemeToggle className="size-10 shrink-0 rounded-xl bg-card md:size-9" />
          {isLoggedIn ? (
            <Button
              asChild
              size="sm"
              className="h-10 gap-1.5 rounded-xl px-3.5 text-[13px] sm:px-4 md:h-9"
            >
              <Link href={homeHref}>
                <span className="hidden sm:inline">Buka Portal</span>
                <span className="sm:hidden">Portal</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden h-9 rounded-xl text-[13px] sm:inline-flex"
              >
                <Link href="/spmb">Daftar SPMB</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="h-10 gap-1.5 rounded-xl px-3.5 text-[13px] sm:px-4 md:h-9"
              >
                <Link href="/login" prefetch={false}>
                  <span className="hidden sm:inline">Masuk Portal</span>
                  <span className="sm:hidden">Masuk</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </>
          )}
          <PublicMobileMenu
            items={PUBLIC_NAV}
            isLoggedIn={isLoggedIn}
            homeHref={homeHref}
            foundationName={foundation?.shortName}
          />
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({
  foundation,
  cmsLinks = [],
  isLoggedIn = false,
  homeHref = "/dashboard",
}: {
  foundation?: Pick<
    FoundationInfo,
    "shortName" | "systemName" | "tagline" | "name" | "address" | "phone" | "email"
  >;
  cmsLinks?: Array<{ slug: string; title: string }>;
  isLoggedIn?: boolean;
  homeHref?: string;
}) {
  return (
    <footer className="border-t border-border/80 bg-card/70">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-8 md:grid-cols-12">
        <div className="space-y-3 md:col-span-5">
          <BrandMark
            variant="emerald"
            href="/"
            title={foundation?.shortName}
            subtitle={foundation?.systemName}
          />
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            {foundation?.tagline ||
              "Pengelolaan akademik, kehadiran, dan administrasi keuangan untuk seluruh unit pendidikan yayasan."}
          </p>
        </div>

        <div className="space-y-2.5 md:col-span-3">
          <p className="text-xs font-semibold tracking-wider text-foreground uppercase">
            Tautan Cepat
          </p>
          <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            <Link href="/lembaga" className="py-0.5 hover:text-foreground">
              Lembaga Naungan
            </Link>
            <Link href="/informasi" className="py-0.5 hover:text-foreground">
              Berita &amp; Agenda
            </Link>
            <Link href="/spmb" className="py-0.5 hover:text-foreground">
              PPDB Online
            </Link>
            {cmsLinks.slice(0, 2).map((item) => (
              <Link
                key={item.slug}
                href={`/profil/${item.slug}`}
                className="py-0.5 hover:text-foreground"
              >
                {item.title}
              </Link>
            ))}
            <Link
              href={isLoggedIn ? homeHref : "/login"}
              prefetch={isLoggedIn ? undefined : false}
              className="py-0.5 font-medium text-foreground hover:underline"
            >
              {isLoggedIn ? "Portal Saya" : "Masuk Portal"}
            </Link>
          </div>
        </div>

        <div className="space-y-2.5 md:col-span-4">
          <p className="text-xs font-semibold tracking-wider text-foreground uppercase">
            Kontak &amp; Sekretariat
          </p>
          <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
            {foundation?.address && <p>{foundation.address}</p>}
            {foundation?.phone && (
              <p className="font-mono text-foreground/90">{foundation.phone}</p>
            )}
            {foundation?.email && (
              <p className="font-mono text-foreground/90">{foundation.email}</p>
            )}
            <Link
              href="/hubungi-kami"
              className="inline-block pt-1 font-medium text-primary hover:underline"
            >
              Halaman Kontak &amp; Lokasi
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        {foundation?.name ?? "Yayasan Pendidikan Terpadu"} · {foundation?.systemName ?? "Sistem Manajemen Sekolah"}
      </div>
    </footer>
  );
}
