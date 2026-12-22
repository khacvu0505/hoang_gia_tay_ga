#!/usr/bin/env bash
# Puts the LOCAL demo database back to the starting state for a dry run or the client meeting:
#   - empties every table (uploads, punches, errors, rules, closures, staff, branches, summary), ids restart at 1
#   - loads the fake branches, staff and the default rule (07:30 / grace 0 / 17:30)
#   - uploads the 2-week file through the API (this also builds the summary)
# The 1-day file (2026-12-21) is NOT uploaded: it is uploaded live during the demo.
#
# Usage:  scripts/demo-reset.sh            (asks you to type RESET)
#         scripts/demo-reset.sh --yes      (no question)
#         scripts/demo-reset.sh --dry-run  (prints what it would do, changes nothing)
# Needs: Docker container "hoanggia-db" running (pnpm db:up). The API on :3000 for step 3 (optional).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONTAINER="hoanggia-db"
API_URL="${API_URL:-http://localhost:3000}"
OUT="$ROOT/packages/seed/out"
MAIN_CSV="$OUT/attendance_2026-12-07_2026-12-20.csv"
NEXT_CSV="$OUT/attendance_2026-12-21.csv"

DRY=0
YES=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --yes) YES=1 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done

psql_run() { docker exec -i "$CONTAINER" psql -U hoanggia -d hoanggia -v ON_ERROR_STOP=1 -q "$@"; }

WIPE_SQL='BEGIN;
TRUNCATE mart.daily_attendance, mart.daily_branch;
TRUNCATE raw.upload_file, raw.attendance_row, core.punch, core.ingest_error, core.rule, core.branch_closure, core.staff, core.branch RESTART IDENTITY CASCADE;
COMMIT;'

echo "== Demo reset (local only) =="

# 0. Safety: only the local demo container, and it must be up.
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "Container $CONTAINER is not running. Start it first: pnpm db:up" >&2
  exit 1
fi

# 1. Fake data files (deterministic: same files every time). Files only.
echo "1/4 Generate fake data files"
if [ "$DRY" = 1 ]; then echo "    (dry run) node packages/seed/src/cli.ts"; else (cd "$ROOT/packages/seed" && node src/cli.ts | sed 's/^/    /'); fi

if [ "$DRY" = 1 ]; then
  echo "2/4 (dry run) would run on $CONTAINER:"
  echo "$WIPE_SQL" | sed 's/^/    /'
  echo "3/4 (dry run) would load $OUT/seed.sql (22 branches, 152 staff, rule 07:30)"
  echo "4/4 (dry run) would POST $MAIN_CSV to $API_URL/uploads"
  echo "Dry run: nothing was changed."
  exit 0
fi

if [ "$YES" != 1 ]; then
  echo
  echo "This DELETES all data in the local demo database ($CONTAINER) and loads the fake data again."
  read -r -p "Type RESET to continue: " answer
  [ "$answer" = "RESET" ] || { echo "Cancelled. Nothing changed."; exit 1; }
fi

# 2. Empty everything (one transaction).
echo "2/4 Empty all tables"
echo "$WIPE_SQL" | psql_run

# 3. Master data + default rule.
echo "3/4 Load branches, staff, default rule"
psql_run < "$OUT/seed.sql"

# 4. Upload the 2-week file through the API (the API also rebuilds the summary).
echo "4/4 Upload the 2-week file"
if curl -sf -o /dev/null "$API_URL/rules"; then
  RES="$(curl -s -F "file=@$MAIN_CSV" "$API_URL/uploads")"
  echo "    $RES"
  case "$RES" in
    *'"inserted":4118'*'"errors":206'*) echo "    OK: 4118 punches, 206 error rows (as expected)" ;;
    *) echo "    WARNING: result is not the expected 4118 / 206. Check the API log." >&2 ;;
  esac
else
  echo "    API is not running at $API_URL. Start it (cd apps/api && pnpm start:dev), then run:"
  echo "    curl -s -F file=@$MAIN_CSV $API_URL/uploads; echo"
fi

echo
echo "== Now in the database =="
docker exec "$CONTAINER" psql -U hoanggia -d hoanggia -tA -F ' | ' -c "
  SELECT 'branches', count(*) FROM core.branch UNION ALL
  SELECT 'staff', count(*) FROM core.staff UNION ALL
  SELECT 'rules', count(*) FROM core.rule UNION ALL
  SELECT 'files', count(*) FROM raw.upload_file UNION ALL
  SELECT 'punches', count(*) FROM core.punch UNION ALL
  SELECT 'open errors', count(*) FROM core.ingest_error WHERE status = 'open' UNION ALL
  SELECT 'summary rows', count(*) FROM mart.daily_attendance" | sed 's/^/    /'
echo
echo "Expected: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 206, summary rows 2128."
echo "For the live upload in the demo, use: $NEXT_CSV"
echo "In the browser: Tổng quan → Chỉnh bố cục → Về mặc định (card layout is saved per browser)."
