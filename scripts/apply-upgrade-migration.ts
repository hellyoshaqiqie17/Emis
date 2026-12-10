import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

/**
 * Applies drizzle/0001_qc_remediation_upgrade.sql idempotently to an existing
 * PostgreSQL 16 or PGlite database without truncating any tables.
 */
async function main() {
  const sqlFile = path.resolve(
    process.cwd(),
    "drizzle",
    "0001_qc_remediation_upgrade.sql",
  );
  const content = fs.readFileSync(sqlFile, "utf8");
  const url = process.env.DATABASE_URL || "";
  if (!url) {
    throw new Error("DATABASE_URL is required.");
  }

  if (url.startsWith("pglite://")) {
    const dir = url.slice("pglite://".length);
    const client = new PGlite(dir);
    try {
      await client.exec(content);
      const res = await client.query<{ users: number; bills: number; journals: number }>(
        `SELECT
          (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM student_bills) AS bills,
          (SELECT COUNT(*)::int FROM accounting_journals) AS journals`,
      );
      console.log("Upgrade migration applied cleanly (PGlite). Row counts preserved:", res.rows[0]);
    } finally {
      await client.close();
    }
  } else {
    const pool = new Pool({ connectionString: url });
    try {
      await pool.query(content);
      const res = await pool.query(
        `SELECT
          (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM student_bills) AS bills,
          (SELECT COUNT(*)::int FROM accounting_journals) AS journals`,
      );
      console.log("Upgrade migration applied cleanly (PostgreSQL). Row counts preserved:", res.rows[0]);
    } finally {
      await pool.end();
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Upgrade migration FAILED:", err);
    process.exit(1);
  });
