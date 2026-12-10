/**
 * Smart Cendekia — End-to-End 80-Table Backup & Restore Drill (DEF-019)
 * Usage:
 *   DATABASE_URL="pglite://.../source" npx tsx scripts/verify-full-restore.ts export <out.json>
 *   DATABASE_URL="pglite://.../target" npx tsx scripts/verify-full-restore.ts restore <in.json>
 */
import fs from "fs";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "../src/db";
import {
  exportFullDatabaseSnapshot,
  restoreFullDatabaseSnapshot,
  verifyDatabaseSchemaIntegrity,
  type FullBackupSnapshot,
} from "../src/lib/backup-engine";

async function main() {
  const mode = process.argv[2];
  const filePath = process.argv[3];
  if (!mode || !filePath || !["export", "restore"].includes(mode)) {
    console.error("Usage: tsx scripts/verify-full-restore.ts <export|restore> <snapshot.json>");
    process.exit(1);
  }

  const integrity = await verifyDatabaseSchemaIntegrity();
  if (!integrity.ok) {
    console.error("Schema integrity check FAILED. Missing tables:", integrity.missingTables);
    process.exit(1);
  }

  if (mode === "export") {
    const snap = await exportFullDatabaseSnapshot("restore-drill");
    fs.writeFileSync(filePath, JSON.stringify(snap), "utf8");
    console.log(
      JSON.stringify({
        ok: true,
        mode: "export",
        tableCount: snap.tableCount,
        totalRows: snap.totalRows,
        checksumSha256: snap.checksumSha256,
      }),
    );
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const snap = JSON.parse(raw) as FullBackupSnapshot;
  const res = await restoreFullDatabaseSnapshot(snap);
  if (!res.ok) {
    console.error("Restore FAILED:", res.message);
    process.exit(1);
  }

  // Verify every table row count matches snapshot manifest 100%
  const mismatches: string[] = [];
  for (const table of snap.tableOrder) {
    const expected = snap.manifest[table] ?? 0;
    const countRes = await db.execute(
      sql.raw(`SELECT COUNT(*)::int AS c FROM public."${table}"`),
    );
    const actual = Number((countRes.rows[0] as { c?: number } | undefined)?.c ?? -1);
    if (actual !== expected) {
      mismatches.push(`${table}: expected=${expected} actual=${actual}`);
    }
  }

  // Verify SUPER_ADMIN account exists and password hash validates after restore
  const [sa] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.role, "SUPER_ADMIN"))
    .limit(1);

  const canAuthenticate = sa ? await bcrypt.compare("password123", sa.passwordHash) : false;

  // Verify double-entry accounting balance across restored journals
  const unbal = await db.execute(sql`
    SELECT COUNT(*)::int AS c
    FROM (
      SELECT journal_id
      FROM public.accounting_journal_lines
      GROUP BY journal_id
      HAVING SUM(debit) <> SUM(credit)
    ) t
  `);
  const unbalancedJournals = Number((unbal.rows[0] as { c?: number } | undefined)?.c ?? -1);

  const summary = {
    ok: mismatches.length === 0 && Boolean(sa) && unbalancedJournals === 0,
    mode: "restore",
    restoredTables: res.restoredTables,
    restoredRows: res.restoredRows,
    mismatches,
    superAdminFound: Boolean(sa),
    seedPasswordVerified: canAuthenticate,
    unbalancedJournals,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.ok) process.exit(1);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Backup/restore drill failed:", err);
    process.exit(1);
  });
