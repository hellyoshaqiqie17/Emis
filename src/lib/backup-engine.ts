import crypto from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const EXPECTED_SCHEMA_TABLES = [
  "foundations",
  "schools",
  "custom_roles",
  "users",
  "audit_logs",
  "academic_years",
  "rooms",
  "classrooms",
  "subjects",
  "time_slots",
  "teaching_assignments",
  "schedules",
  "operational_rules",
  "holidays",
  "student_profiles",
  "staff_profiles",
  "alumni",
  "attendances",
  "qr_attendance_sessions",
  "qr_attendance_scans",
  "leave_requests",
  "teaching_journals",
  "guest_logs",
  "calendar_memos",
  "fee_categories",
  "tarif_categories",
  "smart_tarif_matrix",
  "student_bills",
  "payment_transactions",
  "online_payment_verifications",
  "savings_transactions",
  "wa_gateway_configs",
  "wa_broadcast_logs",
  "chart_of_accounts",
  "cms_pages",
  "public_posts",
  "landing_contents",
  "system_phases",
  "master_options",
  "cbt_question_banks",
  "cbt_questions",
  "cbt_exams",
  "cbt_attempts",
  "erapor_kkms",
  "erapor_settings",
  "boarding_report_settings",
  "student_guardians",
  "accounting_journals",
  "accounting_journal_lines",
  "canteen_stands",
  "canteen_products",
  "canteen_sales",
  "canteen_settlements",
  "library_categories",
  "library_racks",
  "library_books",
  "library_ebooks",
  "library_loans",
  "library_settings",
  "asset_categories",
  "assets",
  "asset_loans",
  "bk_rules",
  "bk_cases",
  "letter_categories",
  "letter_templates",
  "letters",
  "letter_format_settings",
  "hr_salary_settings",
  "hr_payrolls",
  "ppdb_waves",
  "ppdb_settings",
  "ppdb_applicants",
  "ppdb_selection_exams",
  "cms_sliders",
  "cms_programs",
  "cms_teams",
  "mading_submissions",
  "lms_materials",
  "lms_submissions",
  "app_theme_settings",
  "system_maintenance_logs",
  "custom_translations",
] as const;

const ALLOWED_TABLE_SET = new Set<string>(EXPECTED_SCHEMA_TABLES);

export type FullBackupSnapshot = {
  formatVersion: 2;
  kind: "FULL_DATABASE_SNAPSHOT";
  exportedAt: string;
  exportedBy: string;
  tableOrder: string[];
  tableCount: number;
  totalRows: number;
  manifest: Record<string, number>;
  checksumSha256: string;
  tables: Record<string, Record<string, unknown>[]>;
};

export async function verifyDatabaseSchemaIntegrity() {
  const res = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  const present = new Set(
    (res.rows as Array<{ table_name: string }>).map((r) => r.table_name),
  );
  const missingTables = EXPECTED_SCHEMA_TABLES.filter((t) => !present.has(t));
  return {
    ok: missingTables.length === 0,
    expectedCount: EXPECTED_SCHEMA_TABLES.length,
    presentCount: EXPECTED_SCHEMA_TABLES.length - missingTables.length,
    totalPublicTables: present.size,
    missingTables,
  };
}

async function resolveTopologicalTableOrder(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  tables: string[],
): Promise<string[]> {
  const fkRes = await tx.execute(sql`
    SELECT
      child.relname AS child_table,
      parent.relname AS parent_table
    FROM pg_constraint con
    JOIN pg_class child ON child.oid = con.conrelid
    JOIN pg_namespace cn ON cn.oid = child.relnamespace
    JOIN pg_class parent ON parent.oid = con.confrelid
    JOIN pg_namespace pn ON pn.oid = parent.relnamespace
    WHERE con.contype = 'f'
      AND cn.nspname = 'public'
      AND pn.nspname = 'public'
      AND child.relname <> parent.relname
  `);

  const tableSet = new Set(tables);
  const parentsOf = new Map<string, Set<string>>();
  const childrenOf = new Map<string, Set<string>>();
  for (const t of tables) {
    parentsOf.set(t, new Set());
    childrenOf.set(t, new Set());
  }

  for (const row of fkRes.rows as Array<{ child_table: string; parent_table: string }>) {
    if (!tableSet.has(row.child_table) || !tableSet.has(row.parent_table)) continue;
    parentsOf.get(row.child_table)!.add(row.parent_table);
    childrenOf.get(row.parent_table)!.add(row.child_table);
  }

  const inDegree = new Map<string, number>();
  const queue: string[] = [];
  for (const t of tables) {
    const deg = parentsOf.get(t)!.size;
    inDegree.set(t, deg);
    if (deg === 0) queue.push(t);
  }

  const ordered: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    ordered.push(cur);
    for (const child of childrenOf.get(cur) ?? []) {
      const nextDeg = (inDegree.get(child) ?? 1) - 1;
      inDegree.set(child, nextDeg);
      if (nextDeg === 0) queue.push(child);
    }
  }

  // Append any remaining tables (e.g., mutual cycles if ever added)
  for (const t of tables) {
    if (!ordered.includes(t)) ordered.push(t);
  }
  return ordered;
}

export async function exportFullDatabaseSnapshot(
  exportedBy: string,
): Promise<FullBackupSnapshot> {
  return db.transaction(async (tx) => {
    const schemaCheck = await tx.execute(sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const present = new Set(
      (schemaCheck.rows as Array<{ table_name: string }>).map((r) => r.table_name),
    );
    const activeTables = EXPECTED_SCHEMA_TABLES.filter((t) => present.has(t));
    const tableOrder = await resolveTopologicalTableOrder(tx, [...activeTables]);

    const tables: Record<string, Record<string, unknown>[]> = {};
    const manifest: Record<string, number> = {};
    let totalRows = 0;

    for (const tableName of tableOrder) {
      if (!ALLOWED_TABLE_SET.has(tableName)) continue;
      // Use row_to_json so PostgreSQL serializes timestamps, bigints, enums, jsonb faithfully
      const res = await tx.execute(
        sql.raw(`SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb) AS rows_json FROM public."${tableName}" t`),
      );
      const raw = (res.rows[0] as { rows_json?: Record<string, unknown>[] } | undefined)?.rows_json;
      const rows = Array.isArray(raw) ? raw : [];
      tables[tableName] = rows;
      manifest[tableName] = rows.length;
      totalRows += rows.length;
    }

    const checksumSha256 = crypto
      .createHash("sha256")
      .update(JSON.stringify({ tableOrder, tables }))
      .digest("hex");

    return {
      formatVersion: 2,
      kind: "FULL_DATABASE_SNAPSHOT",
      exportedAt: new Date().toISOString(),
      exportedBy,
      tableOrder,
      tableCount: tableOrder.length,
      totalRows,
      manifest,
      checksumSha256,
      tables,
    };
  });
}

export async function restoreFullDatabaseSnapshot(
  snapshot: FullBackupSnapshot,
): Promise<{ ok: boolean; restoredTables: number; restoredRows: number; message: string }> {
  if (
    snapshot.formatVersion !== 2 ||
    snapshot.kind !== "FULL_DATABASE_SNAPSHOT" ||
    !Array.isArray(snapshot.tableOrder) ||
    !snapshot.tables
  ) {
    return { ok: false, restoredTables: 0, restoredRows: 0, message: "Format snapshot tidak valid." };
  }

  const computedHash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ tableOrder: snapshot.tableOrder, tables: snapshot.tables }))
    .digest("hex");
  if (computedHash !== snapshot.checksumSha256) {
    return {
      ok: false,
      restoredTables: 0,
      restoredRows: 0,
      message: "Verifikasi checksum SHA-256 gagal: file backup rusak atau dimodifikasi.",
    };
  }

  for (const t of snapshot.tableOrder) {
    if (!ALLOWED_TABLE_SET.has(t)) {
      return {
        ok: false,
        restoredTables: 0,
        restoredRows: 0,
        message: `Tabel tidak dikenali dalam snapshot: ${t}`,
      };
    }
  }

  let restoredRows = 0;
  let restoredTables = 0;

  await db.transaction(async (tx) => {
    // Re-compute topological order on target DB to guarantee parent-before-child inserts
    const ordered = await resolveTopologicalTableOrder(tx, snapshot.tableOrder);
    const reverseOrder = [...ordered].reverse();

    // Clear target tables in child-to-parent order
    for (const tableName of reverseOrder) {
      await tx.execute(sql.raw(`DELETE FROM public."${tableName}"`));
    }

    // Insert rows in parent-to-child order using native jsonb_populate_recordset
    for (const tableName of ordered) {
      const rows = snapshot.tables[tableName] ?? [];
      restoredTables += 1;
      if (rows.length === 0) continue;

      const jsonText = JSON.stringify(rows);
      await tx.execute(
        sql`INSERT INTO ${sql.raw(`public."${tableName}"`)} SELECT * FROM jsonb_populate_recordset(NULL::${sql.raw(`public."${tableName}"`)}, ${jsonText}::jsonb)`,
      );
      restoredRows += rows.length;
    }

    // Reset all serial/identity sequences so subsequent INSERTs never collide
    const seqRes = await tx.execute(sql`
      SELECT
        c.table_name,
        c.column_name,
        pg_get_serial_sequence(format('%I.%I', c.table_schema, c.table_name), c.column_name) AS seq_name
      FROM information_schema.columns c
      WHERE c.table_schema = 'public'
        AND pg_get_serial_sequence(format('%I.%I', c.table_schema, c.table_name), c.column_name) IS NOT NULL
    `);

    for (const s of seqRes.rows as Array<{
      table_name: string;
      column_name: string;
      seq_name: string | null;
    }>) {
      if (!s.seq_name || !ALLOWED_TABLE_SET.has(s.table_name)) continue;
      if (!/^[a-z0-9_]+$/.test(s.column_name)) continue;
      await tx.execute(
        sql.raw(
          `SELECT setval('${s.seq_name.replace(/'/g, "''")}', COALESCE((SELECT MAX("${s.column_name}") FROM public."${s.table_name}"), 1), COALESCE((SELECT COUNT(*) > 0 FROM public."${s.table_name}"), false))`,
        ),
      );
    }
  });

  return {
    ok: true,
    restoredTables,
    restoredRows,
    message: `Restore penuh berhasil: ${restoredTables} tabel, ${restoredRows} baris dipulihkan dengan checksum terverifikasi.`,
  };
}
