// Pure client-safe constants and i18n lookup helpers for Phase 7.

export const LOCALE_COOKIE_NAME = "eduroom_locale";

export const SUPPORTED_LOCALES = [
  { code: "id", short: "ID", label: "Bahasa Indonesia" },
  { code: "en", short: "EN", label: "English" },
  { code: "pt", short: "PT", label: "Portugues" },
  { code: "tet", short: "TET", label: "Tetun" },
] as const;

export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]["code"];

export const THEME_ACCENTS = [
  {
    key: "EMERALD",
    label: "Emerald Cendekia (Default)",
    lightPrimary: "#047857",
    lightAccent: "#E6F7F0",
    lightAccentFg: "#065F46",
    darkPrimary: "#10B981",
    darkPrimaryFg: "#052E16",
  },
  {
    key: "TEAL",
    label: "Teal Samudra",
    lightPrimary: "#0F766E",
    lightAccent: "#CCFBF1",
    lightAccentFg: "#115E59",
    darkPrimary: "#14B8A6",
    darkPrimaryFg: "#042F2E",
  },
  {
    key: "BLUE",
    label: "Biru Akademika",
    lightPrimary: "#1D4ED8",
    lightAccent: "#EFF6FF",
    lightAccentFg: "#1E40AF",
    darkPrimary: "#60A5FA",
    darkPrimaryFg: "#0F172A",
  },
  {
    key: "SLATE",
    label: "Slate Minimalis",
    lightPrimary: "#334155",
    lightAccent: "#F1F5F9",
    lightAccentFg: "#1E293B",
    darkPrimary: "#E2E8F0",
    darkPrimaryFg: "#0F172A",
  },
  {
    key: "AMBER",
    label: "Amber Emas",
    lightPrimary: "#B45309",
    lightAccent: "#FEF3C7",
    lightAccentFg: "#92400E",
    darkPrimary: "#FBBF24",
    darkPrimaryFg: "#451A03",
  },
] as const;

export type AccentPresetKey = (typeof THEME_ACCENTS)[number]["key"];

export const THEME_RADIUS_PRESETS = [
  { key: "SM", label: "Tajam (6px)", cssValue: "0.375rem" },
  { key: "MD", label: "Seimbang (10px)", cssValue: "0.625rem" },
  { key: "LG", label: "Lembut (14px)", cssValue: "0.875rem" },
] as const;

export type RadiusPresetKey = (typeof THEME_RADIUS_PRESETS)[number]["key"];

export const SIDEBAR_STYLES = ["INSET", "COMPACT"] as const;
export type SidebarStyleKey = (typeof SIDEBAR_STYLES)[number];

export const THEME_MODES = ["SYSTEM", "LIGHT", "DARK"] as const;
export type ThemeModeKey = (typeof THEME_MODES)[number];

export const TRANSLATION_GROUPS = [
  "CUSTOM",
  "NAV",
  "SHELL",
  "DASHBOARD",
  "PUBLIC",
] as const;

export const TRANSLATION_GROUP_LABEL: Record<
  (typeof TRANSLATION_GROUPS)[number],
  string
> = {
  CUSTOM: "CUSTOM (Label Umum / Menu)",
  NAV: "NAV (Menu Sidebar)",
  SHELL: "SHELL (Topbar & Tombol)",
  DASHBOARD: "DASHBOARD (Ringkasan)",
  PUBLIC: "PUBLIC (Halaman Publik)",
};

export function slugifyTranslationKey(groupName: string, valueId: string): string {
  const prefix = groupName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "") || "custom";
  const slug = valueId
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return `${prefix}.${slug || "label"}`;
}

export const MAINTENANCE_TASKS = [
  "CLEAR_CACHE",
  "STORAGE_LINK",
  "MIGRATE",
  "BACKUP",
] as const;
export type MaintenanceTaskKey = (typeof MAINTENANCE_TASKS)[number];

export type TranslationEntry = {
  id: string;
  en: string;
  pt: string;
  tet: string;
};

export type TranslationDict = Record<string, TranslationEntry>;

export function isValidLocale(val: string | undefined | null): val is LocaleCode {
  return val === "id" || val === "en" || val === "pt" || val === "tet";
}

export function tLookup(
  dict: TranslationDict,
  key: string,
  locale: LocaleCode,
  fallback: string,
): string {
  const row = dict[key];
  if (!row) return fallback;
  return row[locale] || row.id || fallback;
}

/**
 * Fallback lookup by matching the Indonesian source label (case-insensitive),
 * so custom entries like "Rombel / Kelas" -> "Class" work automatically across menus.
 */
export function tLookupByLabel(
  dict: TranslationDict,
  sourceLabel: string,
  locale: LocaleCode,
): string {
  if (locale === "id") return sourceLabel;
  const norm = sourceLabel.trim().toLowerCase();
  if (!norm) return sourceLabel;
  // Pass 1: Custom DB entries take highest priority over built-in defaults
  for (const [key, entry] of Object.entries(dict)) {
    if (key.startsWith("builtin.")) continue;
    if (entry.id.trim().toLowerCase() === norm) {
      return entry[locale] || entry.id || sourceLabel;
    }
  }
  // Pass 2: Built-in dictionary fallback
  for (const [key, entry] of Object.entries(dict)) {
    if (!key.startsWith("builtin.")) continue;
    if (entry.id.trim().toLowerCase() === norm) {
      return entry[locale] || entry.id || sourceLabel;
    }
  }
  return sourceLabel;
}
