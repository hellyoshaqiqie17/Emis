/**
 * Smart Cendekia — PostgreSQL 16 Staging Realistic Volume Seeder (5,000+ Students)
 * & EXPLAIN (ANALYZE, BUFFERS) Query Plan Profiler.
 *
 * Usage:
 *   DATABASE_URL="postgres://postgres:...@127.0.0.1:5433/eduroom_staging" npx tsx scripts/staging-seed-5000.ts
 */
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!dbUrl.startsWith("postgres://") && !dbUrl.startsWith("postgresql://")) {
    throw new Error("This staging script requires a real PostgreSQL 16 DATABASE_URL.");
  }

  const pool = new Pool({ connectionString: dbUrl, max: 10 });
  try {
    const t0 = Date.now();
    const { rows: existingCountRows } = await pool.query<{ c: number }>(
      "SELECT COUNT(*)::int AS c FROM student_profiles",
    );
    const existingStudents = existingCountRows[0]?.c ?? 0;

    const { rows: schools } = await pool.query<{ id: number; level: string }>(
      "SELECT id, level FROM schools ORDER BY id ASC",
    );
    const { rows: classrooms } = await pool.query<{ id: number; school_id: number }>(
      "SELECT id, school_id FROM classrooms ORDER BY id ASC",
    );
    const { rows: feeCats } = await pool.query<{ id: number; school_id: number; default_amount: number }>(
      "SELECT id, school_id, default_amount FROM fee_categories ORDER BY id ASC",
    );
    const { rows: coas } = await pool.query<{ id: number; code: string }>(
      "SELECT id, code FROM chart_of_accounts WHERE code IN ('1-101','1-102','4-101','5-102') ORDER BY code",
    );
    const { rows: adminRows } = await pool.query<{ id: number }>(
      "SELECT id FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1",
    );
    const adminId = adminRows[0]?.id ?? 1;
    const coaMap = new Map(coas.map((c) => [c.code, c.id]));
    const bankCoa = coaMap.get("1-102") ?? coas[0].id;
    const sppCoa = coaMap.get("4-101") ?? coas[coas.length - 1].id;

    if (existingStudents < 5000) {
      const targetAdd = 5000 - existingStudents;
      console.log(`Seeding ${targetAdd} realistic students + 20k bills + 20k attendances + 10k savings + 5k journals into PostgreSQL 16...`);
      const pwHash = await bcrypt.hash("staging-student-pass", 4);

      const schoolIds = schools.map((s) => s.id);
      const classBySchool = new Map<number, number>();
      for (const c of classrooms) {
        if (!classBySchool.has(c.school_id)) classBySchool.set(c.school_id, c.id);
      }
      const feeBySchool = new Map<number, { id: number; amt: number }>();
      for (const f of feeCats) {
        if (!feeBySchool.has(f.school_id)) {
          feeBySchool.set(f.school_id, { id: f.id, amt: Number(f.default_amount) });
        }
      }

      // 1. Bulk insert 5,000 users & student_profiles using PostgreSQL generate_series (blazing fast!)
      const schoolArrSql = `ARRAY[${schoolIds.join(",")}]::int[]`;
      const classArrSql = `ARRAY[${schoolIds.map((sid) => classBySchool.get(sid) ?? classrooms[0].id).join(",")}]::int[]`;
      const feeArrSql = `ARRAY[${schoolIds.map((sid) => feeBySchool.get(sid)?.id ?? feeCats[0].id).join(",")}]::int[]`;
      const amtArrSql = `ARRAY[${schoolIds.map((sid) => feeBySchool.get(sid)?.amt ?? 350000).join(",")}]::bigint[]`;

      await pool.query("BEGIN");
      try {
        await pool.query(
          `
          WITH gen AS (
            SELECT
              g,
              (${schoolArrSql})[(g % ${schoolIds.length}) + 1] AS sid,
              (${classArrSql})[(g % ${schoolIds.length}) + 1] AS cid
            FROM generate_series(1, $1) AS g
          ),
          ins_users AS (
            INSERT INTO users (name, username, email, password_hash, role, school_id, rfid, phone, is_active, token_version)
            SELECT
              'Siswa Staging ' || g,
              'stg_siswa_' || g,
              'stg.siswa.' || g || '@staging.local',
              $2,
              'SISWA',
              sid,
              'STGRFID' || lpad(g::text, 6, '0'),
              '0899' || lpad(g::text, 7, '0'),
              true,
              1
            FROM gen
            RETURNING id, school_id, username
          )
          INSERT INTO student_profiles (
            user_id, school_id, classroom_id, nis, nisn, gender, status, savings_balance, guardian_name, guardian_whatsapp
          )
          SELECT
            u.id,
            u.school_id,
            (${classArrSql})[((regexp_replace(u.username, '\\D', '', 'g')::int) % ${schoolIds.length}) + 1],
            'STG' || lpad(u.id::text, 7, '0'),
            '990' || lpad(u.id::text, 7, '0'),
            CASE WHEN u.id % 2 = 0 THEN 'L'::gender ELSE 'P'::gender END,
            'AKTIF'::student_status,
            ((u.id % 10) + 1) * 50000,
            'Wali Staging ' || u.id,
            '0898' || lpad(u.id::text, 7, '0')
          FROM ins_users u
          `,
          [targetAdd, pwHash],
        );

        // 2. Bulk insert 20,000 student_bills (4 periods per student)
        await pool.query(`
          WITH stg AS (
            SELECT sp.id AS sp_id, sp.school_id,
              (${feeArrSql})[array_position(${schoolArrSql}, sp.school_id)] AS fee_id,
              (${amtArrSql})[array_position(${schoolArrSql}, sp.school_id)] AS amt
            FROM student_profiles sp
            WHERE sp.nis LIKE 'STG%'
          ),
          periods(p_label, due_dt, idx) AS (
            VALUES
              ('2026-08', '2026-08-20', 1),
              ('2026-09', '2026-09-20', 2),
              ('2026-10', '2026-10-20', 3),
              ('2026-11', '2026-11-20', 4)
          )
          INSERT INTO student_bills (school_id, student_profile_id, fee_category_id, period_label, title, amount, paid_amount, due_date, status)
          SELECT
            s.school_id,
            s.sp_id,
            s.fee_id,
            p.p_label,
            'SPP Bulanan ' || p.p_label,
            s.amt,
            CASE WHEN p.idx <= 2 THEN s.amt WHEN p.idx = 3 AND s.sp_id % 2 = 0 THEN s.amt / 2 ELSE 0 END,
            p.due_dt,
            CASE WHEN p.idx <= 2 THEN 'LUNAS'::bill_status WHEN p.idx = 3 AND s.sp_id % 2 = 0 THEN 'CICILAN'::bill_status ELSE 'BELUM_LUNAS'::bill_status END
          FROM stg s
          CROSS JOIN periods p
          ON CONFLICT DO NOTHING
        `);

        // 3. Bulk insert 10,000 payment_transactions for LUNAS bills
        await pool.query(
          `
          INSERT INTO payment_transactions (school_id, bill_id, student_profile_id, receipt_no, idempotency_key, amount_paid, method, cashier_id, notes, paid_at)
          SELECT
            b.school_id,
            b.id,
            b.student_profile_id,
            'KW-STG-' || b.id,
            'IDEMP-STG-' || b.id,
            b.paid_amount,
            CASE WHEN b.id % 3 = 0 THEN 'TRANSFER'::payment_method ELSE 'TUNAI'::payment_method END,
            $1,
            'Pembayaran staging',
            NOW() - ((b.id % 60) || ' days')::interval
          FROM student_bills b
          WHERE b.status = 'LUNAS' AND b.title LIKE 'SPP Bulanan 2026-%'
          ON CONFLICT DO NOTHING
          `,
          [adminId],
        );

        // 4. Bulk insert 20,000 attendances (4 dates per student)
        await pool.query(`
          WITH stg AS (
            SELECT sp.user_id, sp.school_id FROM student_profiles sp WHERE sp.nis LIKE 'STG%'
          ),
          dates(dt) AS (
            VALUES ('2026-11-25'), ('2026-11-26'), ('2026-11-27'), ('2026-12-02')
          )
          INSERT INTO attendances (school_id, user_id, date, check_in_time, status, source)
          SELECT
            s.school_id,
            s.user_id,
            d.dt,
            NOW() - INTERVAL '2 hours',
            CASE WHEN (s.user_id % 20) = 0 THEN 'TERLAMBAT'::attendance_status ELSE 'HADIR'::attendance_status END,
            'KIOSK_RFID'::attendance_source
          FROM stg s
          CROSS JOIN dates d
          ON CONFLICT DO NOTHING
        `);

        // 5. Bulk insert 10,000 savings_transactions (2 per student)
        await pool.query(
          `
          WITH stg AS (
            SELECT sp.id AS sp_id, sp.school_id, sp.savings_balance FROM student_profiles sp WHERE sp.nis LIKE 'STG%'
          ),
          rounds(r) AS (VALUES (1), (2))
          INSERT INTO savings_transactions (school_id, student_profile_id, type, amount, balance_after, notes, operator_id, created_at)
          SELECT
            s.school_id,
            s.sp_id,
            'SETOR'::savings_tx_type,
            25000,
            s.savings_balance,
            'Setoran staging #' || r.r,
            $1,
            NOW() - ((s.sp_id % 30) || ' days')::interval
          FROM stg s
          CROSS JOIN rounds r
          `,
          [adminId],
        );

        // 6. Bulk insert 5,000 balanced accounting_journals + 10,000 lines
        await pool.query(
          `
          WITH ins_j AS (
            INSERT INTO accounting_journals (school_id, journal_no, entry_date, description, reference, source_type, total_amount, created_by)
            SELECT
              (${schoolArrSql})[(g % ${schoolIds.length}) + 1],
              'JRN-STG-' || lpad(g::text, 6, '0'),
              to_char(DATE '2026-01-01' + (g % 330), 'YYYY-MM-DD'),
              'Penerimaan SPP Staging #' || g,
              'STG-REF-' || g,
              'CASH_IN',
              350000,
              $1
            FROM generate_series(1, 5000) AS g
            RETURNING id, total_amount
          )
          INSERT INTO accounting_journal_lines (journal_id, account_id, debit, credit, memo)
          SELECT id, $2::int, total_amount, 0, 'Debit Kas/Bank' FROM ins_j
          UNION ALL
          SELECT id, $3::int, 0, total_amount, 'Kredit Pendapatan SPP' FROM ins_j
          `,
          [adminId, bankCoa, sppCoa],
        );

        // 7. Bulk insert 2,000 audit_logs
        await pool.query(
          `
          INSERT INTO audit_logs (user_id, school_id, action, entity, ip, created_at)
          SELECT
            $1,
            (${schoolArrSql})[(g % ${schoolIds.length}) + 1],
            'STAGING_EVENT',
            'student_bills',
            '127.0.0.1',
            NOW() - ((g % 1000) || ' minutes')::interval
          FROM generate_series(1, 2000) AS g
          `,
          [adminId],
        );

        await pool.query("COMMIT");
      } catch (err) {
        await pool.query("ROLLBACK");
        throw err;
      }

      console.log(`Bulk staging seed finished in ${((Date.now() - t0) / 1000).toFixed(1)}s. Running VACUUM ANALYZE...`);
      await pool.query("VACUUM ANALYZE");
    } else {
      console.log(`Already populated (${existingStudents} students). Running ANALYZE...`);
      await pool.query("ANALYZE");
    }

    // Row counts snapshot
    const countsRes = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM student_profiles) AS student_profiles,
        (SELECT COUNT(*)::int FROM student_bills) AS student_bills,
        (SELECT COUNT(*)::int FROM payment_transactions) AS payment_transactions,
        (SELECT COUNT(*)::int FROM attendances) AS attendances,
        (SELECT COUNT(*)::int FROM savings_transactions) AS savings_transactions,
        (SELECT COUNT(*)::int FROM accounting_journals) AS accounting_journals,
        (SELECT COUNT(*)::int FROM accounting_journal_lines) AS accounting_journal_lines,
        (SELECT COUNT(*)::int FROM audit_logs) AS audit_logs
    `);

    const targetSchoolId = schools[schools.length - 1].id;
    const queries: Array<[string, string]> = [
      ["Q1_student_profiles_school", `SELECT id, nis, status FROM student_profiles WHERE school_id = ${targetSchoolId} LIMIT 100`],
      ["Q2_student_bills_agg_school", `SELECT COALESCE(SUM(amount),0), COALESCE(SUM(paid_amount),0), COUNT(DISTINCT CASE WHEN status <> 'LUNAS' THEN student_profile_id END) FROM student_bills WHERE school_id = ${targetSchoolId}`],
      ["Q3_savings_tx_school_recent", `SELECT id, amount, created_at FROM savings_transactions WHERE school_id = ${targetSchoolId} ORDER BY created_at DESC LIMIT 50`],
      ["Q4_acct_journals_school_date", `SELECT id, journal_no, entry_date FROM accounting_journals WHERE school_id = ${targetSchoolId} ORDER BY entry_date DESC LIMIT 50`],
      ["Q5_acct_lines_by_account", `SELECT id, debit, credit FROM accounting_journal_lines WHERE account_id = ${bankCoa} LIMIT 100`],
      ["Q6_attendances_school_date", `SELECT id, user_id, status FROM attendances WHERE school_id = ${targetSchoolId} AND date = '2026-12-02'`],
      ["Q7_schedules_school_day", `SELECT id, classroom_id, teacher_id FROM schedules WHERE school_id = ${targetSchoolId} AND day_of_week = 1`],
      ["Q8_leave_requests_pending", `SELECT COUNT(*) FROM leave_requests WHERE school_id = ${targetSchoolId} AND status = 'PENDING'`],
      ["Q9_guest_logs_inside", `SELECT COUNT(*) FROM guest_logs WHERE school_id = ${targetSchoolId} AND status = 'INSIDE'`],
      ["Q10_student_guardians_guardian", `SELECT student_profile_id FROM student_guardians WHERE guardian_user_id = 13`],
      ["Q11_audit_logs_school_recent", `SELECT id, action, created_at FROM audit_logs WHERE school_id = ${targetSchoolId} ORDER BY created_at DESC LIMIT 8`],
      ["Q12_payment_tx_month_sum", `SELECT COALESCE(SUM(amount_paid),0) FROM payment_transactions WHERE school_id = ${targetSchoolId} AND paid_at >= NOW() - INTERVAL '30 days'`],
    ];

    const explainResults: Array<{
      id: string;
      planNode: string;
      usesIndex: boolean;
      executionMs: number;
      planningMs: number;
      sharedHitBlocks: number;
      sharedReadBlocks: number;
    }> = [];

    for (const [id, q] of queries) {
      // Warmup 1x then profile with EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
      await pool.query(q);
      const { rows } = await pool.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${q}`);
      const planJson = (rows[0]["QUERY PLAN"] as Array<{
        "Planning Time": number;
        "Execution Time": number;
        Plan: Record<string, unknown>;
      }>)[0];
      const flat = JSON.stringify(planJson.Plan);
      const usesIndex =
        flat.includes("Index Scan") ||
        flat.includes("Index Only Scan") ||
        flat.includes("Bitmap Index Scan");
      const topNode = String(planJson.Plan["Node Type"] ?? "");
      const subNodes: string[] = [topNode];
      const collect = (node: Record<string, unknown>) => {
        const children = node["Plans"] as Array<Record<string, unknown>> | undefined;
        if (!children) return;
        for (const ch of children) {
          subNodes.push(String(ch["Node Type"] ?? ""));
          collect(ch);
        }
      };
      collect(planJson.Plan);
      explainResults.push({
        id,
        planNode: subNodes.slice(0, 3).join(" -> "),
        usesIndex,
        executionMs: Math.round(planJson["Execution Time"] * 100) / 100,
        planningMs: Math.round(planJson["Planning Time"] * 100) / 100,
        sharedHitBlocks: Number(planJson.Plan["Shared Hit Blocks"] ?? 0),
        sharedReadBlocks: Number(planJson.Plan["Shared Read Blocks"] ?? 0),
      });
    }

    const report = {
      ok: true,
      rowCounts: countsRes.rows[0],
      explainResults,
    };
    const outPath = process.env.EXPLAIN_JSON_OUT;
    if (outPath) fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await pool.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Staging seed/profile FAILED:", err);
    process.exit(1);
  });
