#!/usr/bin/env bash
# Puts the LOCAL demo database back to the starting state for a dry run or the client meeting:
#   - empties every table (uploads, punches, errors, rules, closures, staff, branches, summary, accounts), ids restart at 1
#   - loads the fake branches, staff and the default rule (07:30 / grace 0 / 17:30)
#   - loads a sample sổ thu with customers, from the 1st of the month to yesterday (CN01 and CN02 without yesterday:
#     docs/demo-papers.md), one total per branch and day before that, from 1 January of last year, and about 11 customers
#     a day over the 13 months before (for Marketing)
#   - makes two demo accounts: admin / demo1234 (chủ công ty) and ketoan / demo1234 (kế toán)
#   - uploads the 2-week file through the API (this also builds the summary)
# The 1-day file (2026-12-21) is NOT uploaded: it is uploaded live during the demo.
#
# Usage:  scripts/demo-reset.sh            (asks you to type RESET)
#         scripts/demo-reset.sh --yes      (no question)
#         scripts/demo-reset.sh --dry-run  (prints what it would do, changes nothing)
# Needs: Docker container "hoanggia-db" running (pnpm db:up), the API built (pnpm --filter api build) and running on :3100.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONTAINER="hoanggia-db"
API_URL="${API_URL:-http://localhost:3100}"
OUT="$ROOT/packages/seed/out"
MAIN_CSV="$OUT/attendance_2026-12-07_2026-12-20.csv"
NEXT_CSV="$OUT/attendance_2026-12-21.csv"

DRY=0
YES=0
DEMO_PASSWORD="demo1234" # local demo only; cloud-reset.sh never uses it
CREATE_USER="$ROOT/apps/api/dist/auth/create-user.js"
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
TRUNCATE raw.upload_file, raw.attendance_row, core.punch, core.ingest_error, core.rule, core.type_word, core.branch_closure, core.staff, core.app_user, core.session, core.message_send, core.message_stop, core.customer_message, core.customer, core.branch RESTART IDENTITY CASCADE;
COMMIT;'

echo "== Demo reset (local only) =="

# 0. Safety: only the local demo container, and it must be up.
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "Container $CONTAINER is not running. Start it first: pnpm db:up" >&2
  exit 1
fi

# 1. Fake data files (the same files every time; only the sổ thu follows the date). Files only.
echo "1/4 Generate fake data files"
if [ "$DRY" = 1 ]; then echo "    (dry run) node packages/seed/src/cli.ts"; else (cd "$ROOT/packages/seed" && node src/cli.ts | sed 's/^/    /'); fi

if [ "$DRY" = 1 ]; then
  echo "2/4 (dry run) would run on $CONTAINER:"
  echo "$WIPE_SQL" | sed 's/^/    /'
  echo "3/4 (dry run) would load $OUT/seed.sql (22 branches, 152 staff, rule 07:30)"
  echo "    (dry run) would load $OUT/sales.sql (sample sổ thu up to yesterday; CN01 and CN02 without yesterday)"
  echo "    (dry run) would load $OUT/sales-history.sql (one total per branch and day for the older months)"
  echo "    (dry run) would make the accounts admin and ketoan"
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

[ -f "$CREATE_USER" ] || { echo "The API is not built. Run first: pnpm --filter api build. Nothing changed." >&2; exit 1; }
# Our own API must answer before anything is deleted: another project's app on the same port answers "/" too.
[ "$(curl -s -o /dev/null -w '%{http_code}' "$API_URL/auth/me" || true)" = "401" ] || {
  echo "The Hoàng Gia API does not answer at $API_URL (not started, or another app uses this port). Nothing changed." >&2
  echo "Start it: cd apps/api && pnpm start:dev. To see what uses the port: lsof -nP -iTCP:3100 -sTCP:LISTEN" >&2
  exit 1
}

# 2. Empty everything (one transaction).
echo "2/4 Empty all tables"
echo "$WIPE_SQL" | psql_run

# 3. Master data + default rule.
echo "3/4 Load branches, staff, default rule"
psql_run < "$OUT/seed.sql"
echo "    sample sổ thu, hóa đơn and customers"
psql_run < "$OUT/sales.sql" > /dev/null
psql_run < "$OUT/sales-history.sql" > /dev/null
(cd "$ROOT/apps/api" && node "$CREATE_USER" --login admin --name "Chủ công ty" --password "$DEMO_PASSWORD" | sed 's/^/    /'
 node "$CREATE_USER" --login ketoan --name "Kế toán" --role accountant --password "$DEMO_PASSWORD" | sed 's/^/    /')

# 4. Upload the 2-week file through the API (the API also rebuilds the summary).
echo "4/4 Upload the 2-week file"
COOKIES="$(mktemp)"
trap 'rm -f "$COOKIES"' EXIT
curl -s -o /dev/null -c "$COOKIES" -H 'content-type: application/json' -d "{\"login\":\"admin\",\"password\":\"$DEMO_PASSWORD\"}" "$API_URL/auth/login"
RES="$(curl -s -b "$COOKIES" -F "file=@$MAIN_CSV" "$API_URL/uploads")"
echo "    $RES"
case "$RES" in
  *'"inserted":4118'*'"errors":165'*) echo "    OK: 4118 punches, 165 rows to look at (as expected)" ;;
  *) echo "    WARNING: result is not the expected 4118 / 165. Check the API log." >&2 ;;
esac

echo
echo "== Now in the database =="
docker exec "$CONTAINER" psql -U hoanggia -d hoanggia -tA -F ' | ' -c "
  SELECT 'branches', count(*) FROM core.branch UNION ALL
  SELECT 'staff', count(*) FROM core.staff UNION ALL
  SELECT 'rules', count(*) FROM core.rule UNION ALL
  SELECT 'files', count(*) FROM raw.upload_file UNION ALL
  SELECT 'punches', count(*) FROM core.punch UNION ALL
  SELECT 'open errors', count(*) FROM core.ingest_error WHERE status = 'open' UNION ALL
  SELECT 'summary rows', count(*) FROM mart.daily_attendance UNION ALL
  SELECT 'sổ thu lines', count(*) FROM core.ledger_line UNION ALL
  SELECT 'customers', count(*) FROM core.customer" | sed 's/^/    /'
echo
echo "Expected: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128; sổ thu lines and customers as printed in step 1."
echo "Log in: admin / $DEMO_PASSWORD (chủ công ty) or ketoan / $DEMO_PASSWORD (kế toán)"
echo "For the live upload in the demo, use: $NEXT_CSV"
echo "In the browser: Tổng quan → Chỉnh bố cục → Về mặc định (card layout is saved per browser)."
