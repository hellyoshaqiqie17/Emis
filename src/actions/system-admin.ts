"use server";

import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, schema } from "@/db";
import { shouldUseSecureCookies } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  exportFullDatabaseSnapshot,
  verifyDatabaseSchemaIntegrity,
} from "@/lib/backup-engine";
import { canAccess } from "@/lib/nav";
import {
  isValidLocale,
  LOCALE_COOKIE_NAME,
  SIDEBAR_STYLES,
  slugifyTranslationKey,
  THEME_ACCENTS,
  THEME_MODES,
  THEME_RADIUS_PRESETS,
  TRANSLATION_GROUPS,
} from "@/lib/phase7-helpers";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type SystemActionResult = {
  ok: boolean;
  message: string;
  filename?: string;
  jsonPayload?: string;
};

export async function setUserLocaleAction(
  locale: string,
): Promise<SystemActionResult> {
  if (!isValidLocale(locale)) {
    return { ok: false, message: "Bahasa tidak didukung." };
  }
  const store = await cookies();
  store.set(LOCALE_COOKIE_NAME, locale, {
    path: "/",
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  revalidatePath("/", "layout");
  const localizedMsg: Record<string, string> = {
    id: "Bahasa tampilan diubah ke Bahasa Indonesia (ID).",
    en: "Interface language switched to English (EN).",
    pt: "Idioma da interface alterado para Português (PT).",
    tet: "Lian interfase troka ona ba Tetun (TET).",
  };
  return {
    ok: true,
    message: localizedMsg[locale] ?? `Bahasa tampilan diubah ke ${locale.toUpperCase()}.`,
  };
}

const themeSchema = z.object({
  accentPreset: z.enum([
    THEME_ACCENTS[0].key,
    THEME_ACCENTS[1].key,
    THEME_ACCENTS[2].key,
    THEME_ACCENTS[3].key,
    THEME_ACCENTS[4].key,
  ]),
  radiusPreset: z.enum([
    THEME_RADIUS_PRESETS[0].key,
    THEME_RADIUS_PRESETS[1].key,
    THEME_RADIUS_PRESETS[2].key,
  ]),
  sidebarStyle: z.enum(SIDEBAR_STYLES),
  defaultMode: z.enum(THEME_MODES),
});

export async function saveAppThemeAction(
  input: unknown,
): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/app-theme")) {
    return { ok: false, message: "Hanya Super Admin (IT) yang dapat mengubah tema global." };
  }
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Konfigurasi tema tidak valid." };
  }

  try {
    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [existing] = await db
      .select()
      .from(schema.appThemeSettings)
      .where(eq(schema.appThemeSettings.foundationId, foundation.id))
      .limit(1);

    if (existing) {
      await db
        .update(schema.appThemeSettings)
        .set({
          accentPreset: parsed.data.accentPreset,
          radiusPreset: parsed.data.radiusPreset,
          sidebarStyle: parsed.data.sidebarStyle,
          defaultMode: parsed.data.defaultMode,
          updatedBy: user.id,
          updatedAt: new Date(),
        })
        .where(eq(schema.appThemeSettings.id, existing.id));
    } else {
      await db.insert(schema.appThemeSettings).values({
        foundationId: foundation.id,
        accentPreset: parsed.data.accentPreset,
        radiusPreset: parsed.data.radiusPreset,
        sidebarStyle: parsed.data.sidebarStyle,
        defaultMode: parsed.data.defaultMode,
        updatedBy: user.id,
      });
    }

    await recordAudit({
      userId: user.id,
      action: "SAVE_APP_THEME",
      entity: "app_theme_settings",
      entityId: foundation.id,
      meta: parsed.data,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Konfigurasi tema aplikasi berhasil disimpan dan diterapkan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function runClearCacheAction(): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/clear-cache")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }

  try {
    const targets = [
      "/",
      "/dashboard",
      "/lembaga",
      "/spmb",
      "/informasi",
      "/admin/maintenance/clear-cache",
    ];
    revalidatePath("/", "layout");
    for (const t of targets) revalidatePath(t);

    await db.insert(schema.systemMaintenanceLogs).values({
      taskType: "CLEAR_CACHE",
      status: "SUCCESS",
      summary: `Revalidasi layout root dan ${targets.length} jalur cache utama selesai.`,
      detailsJson: { targets },
      executedBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      action: "MAINT_CLEAR_CACHE",
      entity: "system_maintenance_logs",
      entityId: "CLEAR_CACHE",
    });
    return {
      ok: true,
      message: "Cache aplikasi & metadata halaman berhasil direvalidasi.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function runStorageLinkAction(): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/storage-link")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  let writable = false;
  let fileCount = 0;

  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.accessSync(uploadsDir, fs.constants.R_OK | fs.constants.W_OK);
    writable = true;
    fileCount = fs.readdirSync(uploadsDir).length;
  } catch {
    writable = false;
  }

  const status = writable ? "SUCCESS" : "FAILED";
  const summary = writable
    ? `Direktori public/uploads aktif dan siap tulis (${fileCount} item).`
    : "Direktori public/uploads tidak dapat ditulis.";

  try {
    await db.insert(schema.systemMaintenanceLogs).values({
      taskType: "STORAGE_LINK",
      status,
      summary,
      // Never log host absolute paths (DEF-035)
      detailsJson: { relativePath: "public/uploads", writable, fileCount },
      executedBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      action: "MAINT_STORAGE_LINK",
      entity: "system_maintenance_logs",
      entityId: "STORAGE_LINK",
      meta: { writable, fileCount },
    });
    revalidatePath("/admin/maintenance/storage-link");
    return { ok: writable, message: summary };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function runMigrationVerifyAction(): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/migrate")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }

  try {
    // Truthful verification of all 80 expected schema tables (DEF-026)
    const [integrity, phases] = await Promise.all([
      verifyDatabaseSchemaIntegrity(),
      db.select().from(schema.systemPhases),
    ]);
    const activePhases = phases.filter((p) => p.isActive).length;
    const ok = integrity.ok;
    const summary = ok
      ? `Verifikasi skema DB sukses: ${integrity.presentCount}/${integrity.expectedCount} tabel inti lengkap, ${activePhases}/${phases.length} fase aktif.`
      : `Deteksi drift skema DB: ${integrity.missingTables.length} tabel hilang (${integrity.missingTables.slice(0, 5).join(", ")}).`;

    await db.insert(schema.systemMaintenanceLogs).values({
      taskType: "MIGRATE",
      status: ok ? "SUCCESS" : "FAILED",
      summary,
      detailsJson: {
        presentCount: integrity.presentCount,
        expectedCount: integrity.expectedCount,
        missingTables: integrity.missingTables,
        activePhases,
        totalPhases: phases.length,
      },
      executedBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      action: "MAINT_MIGRATE_VERIFY",
      entity: "system_maintenance_logs",
      entityId: "MIGRATE",
      meta: { ok, presentCount: integrity.presentCount, missingCount: integrity.missingTables.length },
    });
    revalidatePath("/admin/maintenance/migrate");
    return { ok, message: summary };
  } catch (err) {
    return { ok: false, message: `Verifikasi skema DB gagal: ${safePgError(err)}` };
  }
}

/**
 * Exports portable 10-table system configuration JSON (with user FK references nulled so
 * config-only imports onto fresh environments never fail FK checks) (DEF-019).
 */
export async function runSystemBackupAction(): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/backup")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }

  try {
    const [
      foundations,
      schools,
      academicYears,
      systemPhases,
      rawAppThemeSettings,
      customTranslations,
      ppdbSettings,
      librarySettings,
      cmsPages,
      publicPosts,
    ] = await Promise.all([
      db.select().from(schema.foundations),
      db.select().from(schema.schools),
      db.select().from(schema.academicYears),
      db.select().from(schema.systemPhases),
      db.select().from(schema.appThemeSettings),
      db.select().from(schema.customTranslations),
      db.select().from(schema.ppdbSettings),
      db.select().from(schema.librarySettings),
      db.select().from(schema.cmsPages),
      db.select().from(schema.publicPosts),
    ]);

    // Null out user FK updatedBy in config-only export so restore onto empty DB succeeds cleanly
    const appThemeSettings = rawAppThemeSettings.map((t) => ({ ...t, updatedBy: null }));

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `smart-cendekia-config-export-${stamp}.json`;
    const payload = {
      formatVersion: 1,
      kind: "CONFIG_EXPORT_10_TABLES",
      note: "Ekspor konfigurasi (10 tabel). Untuk backup pemulihan bencana penuh gunakan Snapshot Penuh 80 Tabel atau pg_dump.",
      exportedAt: new Date().toISOString(),
      exportedBy: user.username,
      manifest: {
        foundations: foundations.length,
        schools: schools.length,
        academicYears: academicYears.length,
        systemPhases: systemPhases.length,
        appThemeSettings: appThemeSettings.length,
        customTranslations: customTranslations.length,
        ppdbSettings: ppdbSettings.length,
        librarySettings: librarySettings.length,
        cmsPages: cmsPages.length,
        publicPosts: publicPosts.length,
      },
      data: {
        foundations,
        schools,
        academicYears,
        systemPhases,
        appThemeSettings,
        customTranslations,
        ppdbSettings,
        librarySettings,
        cmsPages,
        publicPosts,
      },
    };

    const jsonPayload = JSON.stringify(payload, null, 2);
    const sizeKb = Math.max(1, Math.round(Buffer.byteLength(jsonPayload, "utf8") / 1024));
    const summary = `Ekspor Konfigurasi Sistem selesai (${filename}, ${sizeKb} KB, 10 tabel konfigurasi).`;

    await db.insert(schema.systemMaintenanceLogs).values({
      taskType: "BACKUP",
      status: "SUCCESS",
      summary,
      detailsJson: { kind: "CONFIG_EXPORT_10_TABLES", filename, sizeKb, manifest: payload.manifest },
      executedBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      action: "MAINT_CONFIG_EXPORT",
      entity: "system_maintenance_logs",
      entityId: filename,
      meta: { sizeKb, tables: 10 },
    });
    revalidatePath("/admin/maintenance/backup");
    return { ok: true, message: summary, filename, jsonPayload };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

/**
 * Exports a consistent transactional full database snapshot covering all 80 tables in
 * topological FK order with SHA-256 integrity checksum (DEF-019).
 */
export async function runFullDatabaseSnapshotAction(): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/backup")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }

  try {
    const snapshot = await exportFullDatabaseSnapshot(user.username);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `smart-cendekia-full-80tables-${stamp}.json`;
    const jsonPayload = JSON.stringify(snapshot);
    const sizeKb = Math.max(1, Math.round(Buffer.byteLength(jsonPayload, "utf8") / 1024));
    const summary = `Backup Penuh Database selesai (${filename}, ${sizeKb} KB, ${snapshot.tableCount} tabel, ${snapshot.totalRows} baris, SHA-256 ${snapshot.checksumSha256.slice(0, 12)}...).`;

    await db.insert(schema.systemMaintenanceLogs).values({
      taskType: "BACKUP",
      status: "SUCCESS",
      summary,
      detailsJson: {
        kind: "FULL_DATABASE_SNAPSHOT",
        filename,
        sizeKb,
        tableCount: snapshot.tableCount,
        totalRows: snapshot.totalRows,
        checksumSha256: snapshot.checksumSha256,
      },
      executedBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      action: "MAINT_FULL_DB_SNAPSHOT",
      entity: "system_maintenance_logs",
      entityId: filename,
      meta: { sizeKb, tableCount: snapshot.tableCount, totalRows: snapshot.totalRows },
    });
    revalidatePath("/admin/maintenance/backup");
    return { ok: true, message: summary, filename, jsonPayload };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== CUSTOM TRANSLATIONS ====================

const translationSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  keyCode: z
    .string()
    .trim()
    .max(96)
    .optional()
    .or(z.literal("")),
  groupName: z.enum(TRANSLATION_GROUPS).default("CUSTOM"),
  valueId: z.string().trim().min(1, "Teks Bahasa Indonesia wajib diisi.").max(400),
  valueEn: z.string().trim().min(1, "Teks English wajib diisi.").max(400),
  valuePt: z.string().trim().min(1, "Teks Portugues wajib diisi.").max(400),
  valueTet: z.string().trim().min(1, "Teks Tetun wajib diisi.").max(400),
});

export async function upsertTranslationAction(
  input: unknown,
): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/translations")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }
  const parsed = translationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data kamus terjemahan tidak valid.",
    };
  }

  const rawKey = (parsed.data.keyCode ?? "").trim().toLowerCase();
  const resolvedKeyCode =
    rawKey.length >= 2
      ? rawKey
      : slugifyTranslationKey(parsed.data.groupName, parsed.data.valueId);

  if (!/^[a-z0-9._-]{2,96}$/.test(resolvedKeyCode)) {
    return {
      ok: false,
      message:
        "Key Kode hanya boleh huruf kecil, angka, titik, dash, atau underscore (minimal 2 karakter).",
    };
  }

  try {
    const [existing] = parsed.data.id
      ? await db
          .select()
          .from(schema.customTranslations)
          .where(eq(schema.customTranslations.id, parsed.data.id))
          .limit(1)
      : await db
          .select()
          .from(schema.customTranslations)
          .where(eq(schema.customTranslations.keyCode, resolvedKeyCode))
          .limit(1);

    if (existing) {
      await db
        .update(schema.customTranslations)
        .set({
          keyCode: resolvedKeyCode,
          groupName: parsed.data.groupName,
          valueId: parsed.data.valueId,
          valueEn: parsed.data.valueEn,
          valuePt: parsed.data.valuePt,
          valueTet: parsed.data.valueTet,
          updatedAt: new Date(),
        })
        .where(eq(schema.customTranslations.id, existing.id));
    } else {
      await db.insert(schema.customTranslations).values({
        keyCode: resolvedKeyCode,
        groupName: parsed.data.groupName,
        valueId: parsed.data.valueId,
        valueEn: parsed.data.valueEn,
        valuePt: parsed.data.valuePt,
        valueTet: parsed.data.valueTet,
      });
    }

    await recordAudit({
      userId: user.id,
      action: "UPSERT_TRANSLATION",
      entity: "custom_translations",
      entityId: resolvedKeyCode,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: `Terjemahan "${parsed.data.valueId}" (${resolvedKeyCode}) disimpan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteTranslationAction(
  id: number,
): Promise<SystemActionResult> {
  const user = await requireUser();
  if (!canAccess(user, "/translations")) {
    return { ok: false, message: "Akses ditolak: khusus Super Admin (IT)." };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID terjemahan tidak valid." };
  }

  try {
    const [row] = await db
      .select()
      .from(schema.customTranslations)
      .where(eq(schema.customTranslations.id, id))
      .limit(1);
    if (!row) return { ok: false, message: "Entri terjemahan tidak ditemukan." };

    await db
      .delete(schema.customTranslations)
      .where(eq(schema.customTranslations.id, id));
    await recordAudit({
      userId: user.id,
      action: "DELETE_TRANSLATION",
      entity: "custom_translations",
      entityId: row.keyCode,
    });
    revalidatePath("/", "layout");
    return { ok: true, message: `Kunci "${row.keyCode}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
