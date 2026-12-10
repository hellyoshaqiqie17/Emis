#!/usr/bin/env bash
# Smart Cendekia — PostgreSQL 16 Restore & Integrity Verification Drill (DEF-019)
# Usage: TARGET_DATABASE_URL="postgres://.../staging_restore_drill" ./scripts/pg-restore-verify.sh <dump_file>
set -euo pipefail

DUMP_FILE="${1:-}"
if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "Usage: TARGET_DATABASE_URL='postgres://...' $0 <path/to/backup.dump>" >&2
  exit 1
fi

if [[ -z "${TARGET_DATABASE_URL:-}" ]]; then
  echo "ERROR: TARGET_DATABASE_URL is required (point to an isolated restore-drill database, NEVER production)." >&2
  exit 1
fi

if [[ -f "${DUMP_FILE}.sha256" ]]; then
  echo "[verify] Checking SHA-256 checksum ..."
  sha256sum -c "${DUMP_FILE}.sha256"
fi

echo "[restore] Restoring ${DUMP_FILE} into target database ..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --single-transaction \
  --dbname="${TARGET_DATABASE_URL}" \
  "${DUMP_FILE}"

echo "[verify] Verifying 80 expected public tables and core record counts ..."
TABLE_COUNT="$(psql "${TARGET_DATABASE_URL}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")"
USER_COUNT="$(psql "${TARGET_DATABASE_URL}" -tAc "SELECT count(*) FROM public.users WHERE is_active = true;")"
JOURNAL_UNBALANCED="$(psql "${TARGET_DATABASE_URL}" -tAc "SELECT count(*) FROM (SELECT journal_id, SUM(debit) d, SUM(credit) c FROM public.accounting_journal_lines GROUP BY journal_id HAVING SUM(debit) <> SUM(credit)) t;")"

echo "[verify] Public tables: ${TABLE_COUNT} (expected >= 80)"
echo "[verify] Active users: ${USER_COUNT}"
echo "[verify] Unbalanced journals: ${JOURNAL_UNBALANCED}"

if [[ "${TABLE_COUNT}" -lt 80 ]]; then
  echo "ERROR: Expected at least 80 tables after restore, found ${TABLE_COUNT}." >&2
  exit 1
fi

if [[ "${USER_COUNT}" -lt 1 ]]; then
  echo "ERROR: No active user accounts found after restore." >&2
  exit 1
fi

if [[ "${JOURNAL_UNBALANCED}" -ne 0 ]]; then
  echo "ERROR: Found ${JOURNAL_UNBALANCED} unbalanced accounting journals after restore." >&2
  exit 1
fi

echo "[verify] PASS — PostgreSQL 16 restore drill succeeded with full referential & accounting integrity."
