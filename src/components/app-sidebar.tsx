"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  Book,
  Boxes,
  Calculator,
  Calendar,
  CalendarClock,
  ChevronRight,
  ExternalLink,
  Gauge,
  Globe,
  HeartHandshake,
  Languages,
  Library,
  LineChart,
  LogOut,
  Mail,
  PiggyBank,
  School as SchoolIcon,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  UserCircle,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { BrandMark } from "@/components/brand-mark";
import type { NavSection } from "@/lib/nav";
import {
  tLookup,
  tLookupByLabel,
  type LocaleCode,
  type TranslationDict,
} from "@/lib/phase7-helpers";
import { homeFor, ROLE_LABEL, type Role } from "@/lib/roles";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  gauge: Gauge,
  calendar: Calendar,
  school: SchoolIcon,
  book: Book,
  users: Users,
  "calendar-clock": CalendarClock,
  award: Award,
  "line-chart": LineChart,
  wallet: Wallet,
  "piggy-bank": PiggyBank,
  store: Store,
  calculator: Calculator,
  shield: Shield,
  library: Library,
  boxes: Boxes,
  "heart-handshake": HeartHandshake,
  mail: Mail,
  "user-cog": UserCog,
  "user-plus": UserPlus,
  globe: Globe,
  settings: Settings,
  "shield-check": ShieldCheck,
  wrench: Wrench,
  languages: Languages,
  "external-link": ExternalLink,
  "user-circle": UserCircle,
};

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

const SECTION_TRANSLATION_KEY: Record<string, string> = {
  "Manajemen KBM": "nav.academic",
  "Manajemen Keuangan": "nav.finance",
  "Manajemen Operasional": "nav.operational",
  "Pengaturan Sistem": "nav.settings",
};

const GROUP_TRANSLATION_KEY: Record<string, string> = {
  "Admisi & PPDB": "nav.ppdb",
  "Perpustakaan Digital": "nav.library",
  "Human Resources (HRD)": "nav.hr",
};

const HREF_TRANSLATION_KEY: Record<string, string> = {
  "/dashboard": "nav.dashboard",
  "/kalender": "nav.calendar",
};

export function AppSidebar({
  sections,
  userName,
  userRole,
  userRoleLabel,
  homeHref: homeHrefProp,
  brandTitle,
  brandSubtitle,
  activeLocale = "id",
  translations = {},
  sidebarStyle = "INSET",
  onOpenCommand,
}: {
  sections: NavSection[];
  userName: string;
  userRole: Role;
  userRoleLabel?: string;
  homeHref?: string;
  brandTitle?: string;
  brandSubtitle?: string;
  versionTag?: string;
  activeLocale?: LocaleCode;
  translations?: TranslationDict;
  sidebarStyle?: string;
  onOpenCommand?: () => void;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const [query, setQuery] = React.useState("");
  const homeHref = homeHrefProp ?? homeFor(userRole);

  const translateSection = React.useCallback(
    (title: string) => {
      const key = SECTION_TRANSLATION_KEY[title];
      if (key && translations[key]) {
        return tLookup(translations, key, activeLocale, title);
      }
      return tLookupByLabel(translations, title, activeLocale);
    },
    [translations, activeLocale],
  );

  const translateItemLabel = React.useCallback(
    (label: string, href?: string) => {
      const key =
        (href ? HREF_TRANSLATION_KEY[href] : undefined) ??
        GROUP_TRANSLATION_KEY[label];
      if (key && translations[key]) {
        return tLookup(translations, key, activeLocale, label);
      }
      return tLookupByLabel(translations, label, activeLocale);
    },
    [translations, activeLocale],
  );

  const q = query.trim().toLowerCase();

  const filteredSections = React.useMemo(() => {
    if (!q) return sections;
    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items
          .map((item) => {
            const itemDisplay = translateItemLabel(item.label, item.href);
            if (item.href) {
              return item.label.toLowerCase().includes(q) ||
                itemDisplay.toLowerCase().includes(q)
                ? item
                : null;
            }
            const matchedChildren = (item.children ?? []).filter((c) => {
              const childDisplay = translateItemLabel(c.label, c.href);
              return (
                c.label.toLowerCase().includes(q) ||
                childDisplay.toLowerCase().includes(q) ||
                item.label.toLowerCase().includes(q) ||
                itemDisplay.toLowerCase().includes(q)
              );
            });
            return matchedChildren.length > 0
              ? { ...item, children: matchedChildren }
              : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [sections, q, translateItemLabel]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const activeNavClasses =
    "min-h-9 max-md:min-h-11 rounded-xl text-[13px] transition-colors data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground dark:data-[active=true]:bg-sidebar-primary dark:data-[active=true]:text-sidebar-primary-foreground";

  const filterPlaceholder = tLookup(
    translations,
    "shell.filter_menu",
    activeLocale,
    "Filter menu...",
  );
  const logoutLabel = tLookup(
    translations,
    "shell.logout",
    activeLocale,
    "Keluar dari sistem",
  );

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      data-sidebar-style={sidebarStyle}
      className="border-r-0"
    >
      <SidebarHeader className="gap-2.5 px-2 pt-2.5 pb-1">
        <div className="rounded-xl border border-border/80 bg-card px-2.5 py-2 shadow-2xs group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:shadow-none">
          <div className="flex items-center justify-between group-data-[collapsible=icon]:justify-center">
            <BrandMark
              variant="emerald"
              href={homeHref}
              title={brandTitle}
              subtitle={brandSubtitle}
              className="group-data-[collapsible=icon]:hidden"
            />
            <BrandMark
              variant="emerald"
              href={homeHref}
              title={brandTitle}
              subtitle={brandSubtitle}
              compact
              className="hidden group-data-[collapsible=icon]:inline-flex"
            />
          </div>
        </div>

        <div className="relative group-data-[collapsible=icon]:hidden">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label={filterPlaceholder}
            placeholder={filterPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 rounded-xl border-border/80 bg-card pr-14 pl-8 text-xs shadow-2xs"
          />
          {onOpenCommand && (
            <button
              type="button"
              onClick={() => {
                setOpenMobile(false);
                onOpenCommand();
              }}
              aria-label="Buka pencarian cepat Ctrl K"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:text-foreground"
            >
              Ctrl K
            </button>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-1.5 py-2">
        {filteredSections.map((section) => (
          <SidebarGroup key={section.title} className="py-1.5">
            <SidebarGroupLabel className="px-2 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              {translateSection(section.title)}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-0.5">
              {section.items.map((item) => {
                const Icon = ICON_MAP[item.icon] ?? Gauge;
                const displayLabel = translateItemLabel(item.label, item.href);

                if (item.href) {
                  const active = isActive(item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={displayLabel}
                        className={activeNavClasses}
                      >
                        <Link href={item.href}>
                          <Icon className="size-4" aria-hidden="true" />
                          <span className="truncate">{displayLabel}</span>
                          {item.phase !== undefined && item.phase > 2 && (
                            <span className="ml-auto font-mono text-[9px] opacity-70">
                              F{item.phase}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }

                const children = item.children ?? [];
                const groupActive = children.some((c) => isActive(c.href));

                return (
                  <Collapsible
                    key={item.label}
                    asChild
                    defaultOpen={groupActive || Boolean(q)}
                    className="group/collapsible"
                  >
                    <SidebarMenuItem>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton
                          tooltip={displayLabel}
                          isActive={groupActive}
                          className="min-h-9 max-md:min-h-11 rounded-xl text-[13px]"
                        >
                          <Icon className="size-4" aria-hidden="true" />
                          <span className="truncate">{displayLabel}</span>
                          <ChevronRight
                            className="ml-auto size-3.5 transition-transform duration-150 group-data-[state=open]/collapsible:rotate-90 motion-reduce:transition-none"
                            aria-hidden="true"
                          />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub className="border-sidebar-border/80">
                          {children.map((sub) => {
                            const active = isActive(sub.href);
                            return (
                              <SidebarMenuSubItem key={sub.href}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={active}
                                  size="sm"
                                  className="min-h-8 max-md:min-h-10 rounded-lg data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground dark:data-[active=true]:bg-sidebar-primary dark:data-[active=true]:text-sidebar-primary-foreground"
                                >
                                  <Link
                                    href={sub.href}
                                    className="justify-between"
                                  >
                                    <span className="truncate">
                                      {translateItemLabel(sub.label, sub.href)}
                                    </span>
                                    {sub.phase > 2 && (
                                      <span className="ml-2 shrink-0 font-mono text-[9px] opacity-70">
                                        F{sub.phase}
                                      </span>
                                    )}
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            );
                          })}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}

        {filteredSections.length === 0 && (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">
            Menu &ldquo;{query}&rdquo; tidak ditemukan.
          </div>
        )}
      </SidebarContent>

      <SidebarFooter className="p-2 group-data-[collapsible=icon]:hidden">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-2.5 py-2 shadow-2xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-[11px] font-semibold text-sidebar-accent-foreground dark:bg-white/15 dark:text-foreground">
              {initialsOf(userName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">
                {userName}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {userRoleLabel ?? ROLE_LABEL[userRole]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logoutAction()}
            aria-label={logoutLabel}
            title={logoutLabel}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-md:size-11"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
