import fs from "fs";
import path from "path";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import { BUILTIN_TRANSLATION_DICT } from "./i18n-dictionary";
import {
  isValidLocale,
  LOCALE_COOKIE_NAME,
  type LocaleCode,
  type MaintenanceTaskKey,
  type TranslationDict,
} from "./phase7-helpers";

const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

export async function getAppThemeSetting() {
  const fallback = {
    id: 0,
    foundationId: 1,
    accentPreset: "EMERALD",
    radiusPreset: "MD",
    sidebarStyle: "INSET",
    defaultMode: "SYSTEM",
    updatedBy: null as number | null,
    updatedAt: new Date(),
  };
  if (isBuildPhase()) return fallback;
  try {
    const [row] = await db.select().from(schema.appThemeSettings).limit(1);
    return row ?? fallback;
  } catch {
    return fallback;
  }
}

export async function getLocaleFromCookie(): Promise<LocaleCode> {
  try {
    const store = await cookies();
    const raw = store.get(LOCALE_COOKIE_NAME)?.value;
    return isValidLocale(raw) ? raw : "id";
  } catch {
    return "id";
  }
}

export async function getCustomTranslationOverrides(): Promise<TranslationDict> {
  if (isBuildPhase()) return {};
  try {
    const rows = await db
      .select()
      .from(schema.customTranslations)
      .orderBy(asc(schema.customTranslations.groupName), asc(schema.customTranslations.keyCode));
    const dict: TranslationDict = {};
    for (const r of rows) {
      dict[r.keyCode] = {
        id: r.valueId,
        en: r.valueEn,
        pt: r.valuePt,
        tet: r.valueTet,
      };
    }
    return dict;
  } catch {
    return {};
  }
}

export async function getTranslationDictionary(): Promise<{
  rows: (typeof schema.customTranslations.$inferSelect)[];
  dict: TranslationDict;
}> {
  if (isBuildPhase()) return { rows: [], dict: { ...BUILTIN_TRANSLATION_DICT } };
  try {
    const rows = await db
      .select()
      .from(schema.customTranslations)
      .orderBy(asc(schema.customTranslations.groupName), asc(schema.customTranslations.keyCode));
    const dict: TranslationDict = { ...BUILTIN_TRANSLATION_DICT };
    for (const r of rows) {
      dict[r.keyCode] = {
        id: r.valueId,
        en: r.valueEn,
        pt: r.valuePt,
        tet: r.valueTet,
      };
    }
    return { rows, dict };
  } catch {
    return { rows: [], dict: { ...BUILTIN_TRANSLATION_DICT } };
  }
}

export async function getMaintenanceDiagnostics(taskType?: MaintenanceTaskKey) {
  const logsQuery = taskType
    ? db
        .select()
        .from(schema.systemMaintenanceLogs)
        .where(eq(schema.systemMaintenanceLogs.taskType, taskType))
        .orderBy(desc(schema.systemMaintenanceLogs.id))
        .limit(20)
    : db
        .select()
        .from(schema.systemMaintenanceLogs)
        .orderBy(desc(schema.systemMaintenanceLogs.id))
        .limit(20);

  const [
    logs,
    users,
    phases,
    schoolsC,
    usersC,
    studentsC,
    staffC,
    billsC,
    journalsC,
    booksC,
    assetsC,
    ppdbC,
    postsC,
    auditC,
    transC,
  ] = await Promise.all([
    logsQuery,
    db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users).limit(500),
    db.select().from(schema.systemPhases).orderBy(asc(schema.systemPhases.phaseNumber)),
    db.select({ n: count() }).from(schema.schools),
    db.select({ n: count() }).from(schema.users),
    db.select({ n: count() }).from(schema.studentProfiles),
    db.select({ n: count() }).from(schema.staffProfiles),
    db.select({ n: count() }).from(schema.studentBills),
    db.select({ n: count() }).from(schema.accountingJournals),
    db.select({ n: count() }).from(schema.libraryBooks),
    db.select({ n: count() }).from(schema.assets),
    db.select({ n: count() }).from(schema.ppdbApplicants),
    db.select({ n: count() }).from(schema.publicPosts),
    db.select({ n: count() }).from(schema.auditLogs),
    db.select({ n: count() }).from(schema.customTranslations),
  ]);

  // Never fabricate table count on error (DEF-026)
  let dbTableCount = 0;
  try {
    const res = await db.execute(
      sql`SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const firstRow = res.rows[0] as { total?: number } | undefined;
    dbTableCount = Number(firstRow?.total ?? 0);
  } catch {
    dbTableCount = 0;
  }

  const uploadsFsPath = path.join(process.cwd(), "public", "uploads");
  let uploadsExists = false;
  let uploadsFileCount = 0;
  try {
    uploadsExists = fs.existsSync(uploadsFsPath);
    if (uploadsExists) {
      uploadsFileCount = fs.readdirSync(uploadsFsPath).length;
    }
  } catch {
    uploadsExists = false;
  }

  const dbDataDir = path.join(process.cwd(), ".data", "pglite");
  let pgliteFiles = 0;
  try {
    if (fs.existsSync(dbDataDir)) {
      pgliteFiles = fs.readdirSync(dbDataDir).length;
    }
  } catch {
    pgliteFiles = 0;
  }

  const userMap = new Map(users.map((u) => [u.id, u.name]));

  return {
    logs: logs.map((l) => ({
      ...l,
      executorName: l.executedBy ? (userMap.get(l.executedBy) ?? "Sistem") : "Sistem",
    })),
    phases,
    dbTableCount,
    // Expose only safe relative path, never server host absolute filesystem path (DEF-035)
    uploadsDir: "public/uploads",
    uploadsExists,
    uploadsFileCount,
    pgliteFiles,
    tableStats: [
      { name: "Unit Sekolah (schools)", rows: schoolsC[0]?.n ?? 0 },
      { name: "Akun Pengguna (users)", rows: usersC[0]?.n ?? 0 },
      { name: "Profil Siswa (student_profiles)", rows: studentsC[0]?.n ?? 0 },
      { name: "Profil PTK (staff_profiles)", rows: staffC[0]?.n ?? 0 },
      { name: "Tagihan Siswa (student_bills)", rows: billsC[0]?.n ?? 0 },
      { name: "Jurnal Akuntansi (accounting_journals)", rows: journalsC[0]?.n ?? 0 },
      { name: "Buku Perpustakaan (library_books)", rows: booksC[0]?.n ?? 0 },
      { name: "Aset Sarpras (assets)", rows: assetsC[0]?.n ?? 0 },
      { name: "Pendaftar PPDB (ppdb_applicants)", rows: ppdbC[0]?.n ?? 0 },
      { name: "Berita Publik (public_posts)", rows: postsC[0]?.n ?? 0 },
      { name: "Log Audit (audit_logs)", rows: auditC[0]?.n ?? 0 },
      { name: "Kamus Bahasa (custom_translations)", rows: transC[0]?.n ?? 0 },
    ],
  };
}
