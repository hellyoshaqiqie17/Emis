#!/usr/bin/env bash
# Smart Cendekia — PostgreSQL 16 Full Logical Backup Script (DEF-019)
# Usage: DATABASE_URL="postgres://..." ./scripts/pg-backup.sh [output_dir]
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required (must point to PostgreSQL 16 instance)." >&2
  exit 1
fi

if [[ "${DATABASE_URL}" == pglite://* ]]; then
  echo "ERROR: pg-backup.sh is for PostgreSQL 16 servers. For local PGlite use scripts/verify-full-restore.ts or UI Full Snapshot." >&2
  exit 1
fi

OUT_DIR="${1:-./backups}"
mkdir -p "${OUT_DIR}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="${OUT_DIR}/smart-cendekia-pg16-${STAMP}.dump"
SHA_FILE="${DUMP_FILE}.sha256"

echo "[backup] Dumping PostgreSQL database to ${DUMP_FILE} ..."
pg_dump \
  --format=custom \
  --compress=6 \
  --no-owner \
  --no-privileges \
  --file="${DUMP_FILE}" \
  "${DATABASE_URL}"

sha256sum "${DUMP_FILE}" > "${SHA_FILE}"
chmod 600 "${DUMP_FILE}" "${SHA_FILE}"

echo "[backup] Completed successfully:"
cat "${SHA_FILE}"
