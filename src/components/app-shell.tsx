"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, LogOut, Search, UserCircle } from "lucide-react";
import { toast } from "sonner";
import { logoutAction } from "@/actions/auth";
import type { School } from "@/db/schema";
import { findLeaf, homeForActor, roleDisplayName, type NavSection } from "@/lib/nav";
import {
  tLookup,
  tLookupByLabel,
  type LocaleCode,
  type TranslationDict,
} from "@/lib/phase7-helpers";
import { isGlobalRole, type Role } from "@/lib/roles";
import type { CurrentUser } from "@/lib/session";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandSearch } from "@/components/command-search";
import { GlobalTranslationObserver } from "@/components/global-translation-observer";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SchoolSwitcher } from "@/components/school-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

export type ShellNotification = {
  id: string;
  title: string;
  detail: string;
  href: string;
  count: number;
};

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function DeniedToastWatcher() {
  const searchParams = useSearchParams();
  React.useEffect(() => {
    if (searchParams.get("denied") === "1") {
      toast.error(
        "Akses ditolak: role Anda tidak memiliki izin membuka halaman tersebut.",
      );
    }
  }, [searchParams]);
  return null;
}

export function AppShell({
  user,
  schools,
  activeSchoolId,
  sections,
  foundationName = "Smart Cendekia",
  brandTitle,
  brandSubtitle,
  versionTag,
  notifications = [],
  activeLocale = "id",
  translations = {},
  themeAccent = "EMERALD",
  themeRadius = "MD",
  sidebarStyle = "INSET",
  children,
}: {
  user: CurrentUser;
  schools: Pick<School, "id" | "name" | "level">[];
  activeSchoolId: number | null;
  sections: NavSection[];
  foundationName?: string;
  brandTitle?: string;
  brandSubtitle?: string;
  versionTag?: string;
  notifications?: ShellNotification[];
  activeLocale?: LocaleCode;
  translations?: TranslationDict;
  themeAccent?: string;
  themeRadius?: string;
  sidebarStyle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const leaf = findLeaf(pathname);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const homeHref = homeForActor(user);
  const userRoleLabel = roleDisplayName(user);

  // Scope admin CSS tokens onto document.body so Radix portals (Dialog, Dropdown, Sheet)
  // inherit the exact same light/dark admin palette while preserving public routes.
  React.useEffect(() => {
    document.body.classList.add("admin-theme");
    document.body.dataset.accent = themeAccent;
    document.body.dataset.radius = themeRadius;
    return () => {
      document.body.classList.remove("admin-theme");
      delete document.body.dataset.accent;
      delete document.body.dataset.radius;
    };
  }, [themeAccent, themeRadius]);

  const totalAlertCount = notifications.reduce((acc, n) => acc + n.count, 0);
  const activeUnitLabel = isGlobalRole(user.role)
    ? activeSchoolId
      ? (schools.find((s) => s.id === activeSchoolId)?.name ?? foundationName)
      : foundationName
    : (schools.find((s) => s.id === user.schoolId)?.name ?? foundationName);

  return (
    <div
      data-accent={themeAccent}
      data-radius={themeRadius}
      data-sidebar-style={sidebarStyle}
      className="admin-theme min-h-svh w-full bg-[var(--shell-bg)] text-foreground"
    >
      <SidebarProvider defaultOpen={sidebarStyle !== "COMPACT"}>
        <React.Suspense fallback={null}>
          <DeniedToastWatcher />
        </React.Suspense>

        <CommandSearch
          sections={sections}
          open={cmdOpen}
          onOpenChange={setCmdOpen}
        />

        <GlobalTranslationObserver
        translations={translations}
        activeLocale={activeLocale}
      />
      <AppSidebar
          sections={sections}
          userName={user.name}
          userRole={user.role}
          userRoleLabel={userRoleLabel}
          homeHref={homeHref}
          brandTitle={brandTitle}
          brandSubtitle={brandSubtitle}
          versionTag={versionTag}
          activeLocale={activeLocale}
          translations={translations}
          sidebarStyle={sidebarStyle}
          onOpenCommand={() => setCmdOpen(true)}
        />

        <SidebarInset className="min-w-0 overflow-x-clip bg-background md:peer-data-[variant=inset]:m-2.5 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-2xl kobra-inset-frame">
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-1.5 border-b border-border/80 bg-card px-2.5 sm:gap-2 sm:px-5 md:rounded-t-2xl">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              <SidebarTrigger
                className="size-9 max-md:size-11 shrink-0 rounded-xl"
                aria-label="Buka atau tutup sidebar"
              />
              <Separator orientation="vertical" className="hidden h-4 sm:block" />
              <Breadcrumb className="min-w-0">
                <BreadcrumbList className="flex-nowrap text-xs">
                  <BreadcrumbItem className="hidden sm:inline-flex">
                    <BreadcrumbLink asChild>
                      <Link href={homeHref}>
                        {tLookup(translations, "shell.overview", activeLocale, "Ringkasan")}
                      </Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden sm:inline-flex" />
                  <BreadcrumbItem className="min-w-0">
                    <BreadcrumbPage className="truncate font-medium sm:max-w-[240px]">
                      {leaf?.label
                        ? tLookupByLabel(translations, leaf.label, activeLocale)
                        : foundationName}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="Cari modul atau halaman (Ctrl K)"
                className="hidden sm:inline-flex size-9 items-center justify-center gap-2 rounded-xl border border-border/80 bg-background/70 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:h-9 lg:w-auto lg:px-3"
              >
                <Search className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">
                  {tLookup(translations, "shell.search", activeLocale, "Cari modul...")}
                </span>
                <kbd className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:inline">
                  Ctrl K
                </kbd>
              </button>

              <SchoolSwitcher
                role={user.role as Role}
                schools={schools}
                activeSchoolId={activeSchoolId}
                assignedSchoolId={user.schoolId}
              />

              <LanguageSwitcher activeLocale={activeLocale} />

              <ThemeToggle className="size-9 max-md:size-11 rounded-xl bg-card" />

              {/* Real Database Notifications Queue */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      totalAlertCount > 0
                        ? `Notifikasi (${totalAlertCount} antrean aktif)`
                        : "Notifikasi"
                    }
                    className="relative inline-flex size-9 max-md:size-11 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Bell className="size-4" aria-hidden="true" />
                    {totalAlertCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#B45309] ring-2 ring-card dark:bg-[#FBBF24]"
                      />
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 rounded-xl p-1.5">
                  <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5 text-xs font-semibold">
                    <span>
                      {tLookup(translations, "shell.notifications", activeLocale, "Antrean Tindakan")}
                    </span>
                    <span className="font-mono text-[11px] font-normal text-muted-foreground tabular-nums">
                      {totalAlertCount} aktif
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {notifications.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                      {tLookup(
                        translations,
                        "shell.notifications_empty",
                        activeLocale,
                        "Semua antrean bersih. Tidak ada tindakan tertunda.",
                      )}
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <DropdownMenuItem key={n.id} asChild className="rounded-lg p-0">
                        <Link
                          href={n.href}
                          className="flex w-full items-start justify-between gap-2 px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {n.title}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {n.detail}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#B45309] tabular-nums dark:bg-[#451A03] dark:text-[#FCD34D]">
                            {n.count}
                          </span>
                        </Link>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Profile & School Chip */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Menu akun pengguna"
                    className="inline-flex min-h-9 max-md:min-h-11 items-center gap-2 rounded-xl border border-border/80 bg-card px-2 py-1 text-left transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <div className="hidden max-w-[140px] text-right leading-tight xl:block">
                      <p className="truncate text-xs font-medium text-foreground">
                        {activeUnitLabel}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {userRoleLabel}
                      </p>
                    </div>
                    <Avatar className="size-7 rounded-full">
                      <AvatarFallback className="rounded-full bg-accent text-[10px] font-semibold text-accent-foreground dark:bg-white/15 dark:text-foreground">
                        {initialsOf(user.name)}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl">
                  <DropdownMenuLabel className="space-y-0.5">
                    <p className="truncate text-xs font-semibold">{user.name}</p>
                    <p className="truncate text-[11px] font-normal text-muted-foreground">
                      {userRoleLabel}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/profile" className="text-xs">
                      <UserCircle className="mr-2 size-3.5" aria-hidden="true" />
                      {tLookup(translations, "shell.profile", activeLocale, "Profil & Sandi")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => void logoutAction()}
                    className="text-xs text-destructive focus:text-destructive"
                  >
                    <LogOut className="mr-2 size-3.5" aria-hidden="true" />
                    {tLookup(translations, "shell.logout", activeLocale, "Keluar dari Sistem")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
