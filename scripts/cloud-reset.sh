#!/usr/bin/env bash
# Puts a HOSTED demo database (e.g. Railway Postgres) back to the starting state, like demo-reset.sh does locally:
#   - empties every table, ids restart at 1
#   - loads the fake branches, staff and the default rule (07:30 / grace 0 / 17:30)
#   - loads a sample sổ thu with customers, from the 1st of the month to yesterday (CN01 and CN02 without yesterday:
#     docs/demo-papers.md), and one total per branch and day before that, from 1 January of last year
#   - makes two accounts with YOUR password: admin (chủ công ty) and ketoan (kế toán)
#   - uploads the 2-week file through the hosted API (this also builds the summary)
# The 1-day file (2026-12-21) is NOT uploaded.
#
# ONLY for sample data. It refuses a database that has photos in it: those are probably real books of the client.
#
# Needs: Docker (psql runs in a postgres:16 container, nothing to install), the tables already created by the API's
# migrations (first deploy), and:
#   CLOUD_DATABASE_URL  the PUBLIC connection URL of the hosted Postgres (Railway → Postgres → Connect → Public URL)
#   CLOUD_API_URL       the address of the app, e.g. https://hoanggia.up.railway.app
#   CLOUD_OWNER_PASSWORD  password of the accounts "admin" and "ketoan", at least 8 characters. All other accounts are deleted.
# And the API built on this machine: pnpm --filter api build
#
# Usage:  CLOUD_DATABASE_URL=... CLOUD_API_URL=... scripts/cloud-reset.sh --dry-run   (prints, changes nothing)
#         CLOUD_DATABASE_URL=... CLOUD_API_URL=... scripts/cloud-reset.sh             (asks you to type the DB host)
#         … --photos-too   also when there are photos in it (somebody tried "Tải ảnh lên" on the sample link)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/packages/seed/out"
MAIN_CSV="$OUT/attendance_2026-12-07_2026-12-20.csv"

DRY=0
PHOTOS_TOO=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --photos-too) PHOTOS_TOO=1 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done

: "${CLOUD_DATABASE_URL:?Set CLOUD_DATABASE_URL (hosted Postgres public URL)}"
: "${CLOUD_API_URL:?Set CLOUD_API_URL (hosted API base URL)}"
CLOUD_API_URL="${CLOUD_API_URL%/}"
: "${CLOUD_OWNER_PASSWORD:?Set CLOUD_OWNER_PASSWORD (password for the accounts admin and ketoan)}"
[ "${#CLOUD_OWNER_PASSWORD}" -ge 8 ] || { echo "CLOUD_OWNER_PASSWORD needs at least 8 characters." >&2; exit 1; }
CREATE_USER="$ROOT/apps/api/dist/auth/create-user.js"

# Host part only, for the confirmation and the log (never print the password).
DB_HOST="$(printf '%s' "$CLOUD_DATABASE_URL" | sed -E 's#^[a-z]+://[^@]*@([^/:?]+).*#\1#')"
case "$DB_HOST" in
  localhost|127.0.0.1|hoanggia-db) echo "This is for a HOSTED database. For the local one use: pnpm demo:reset" >&2; exit 1 ;;
esac

psql_cloud() { docker run --rm -i postgres:16 psql "$CLOUD_DATABASE_URL" -v ON_ERROR_STOP=1 -q "$@"; }

WIPE_SQL='BEGIN;
TRUNCATE mart.daily_attendance, mart.daily_branch;
TRUNCATE raw.upload_file, raw.attendance_row, core.punch, core.ingest_error, core.rule, core.type_word, core.branch_closure, core.staff, core.app_user, core.session, core.message_send, core.message_stop, core.customer_message, core.customer, core.branch RESTART IDENTITY CASCADE;
COMMIT;'

echo "== Cloud demo reset =="
echo "   database host: $DB_HOST"
echo "   API:           $CLOUD_API_URL"

echo "1/4 Generate fake data files (local files only)"
if [ "$DRY" = 1 ]; then echo "    (dry run) node packages/seed/src/cli.ts"; else (cd "$ROOT/packages/seed" && node src/cli.ts | sed 's/^/    /'); fi

if [ "$DRY" = 1 ]; then
  echo "2/4 (dry run) would run on $DB_HOST:"
  echo "$WIPE_SQL" | sed 's/^/    /'
  echo "3/4 (dry run) would load $OUT/seed.sql (22 branches, 152 staff, rule 07:30)"
  echo "    (dry run) would load $OUT/sales.sql (sample sổ thu up to yesterday; CN01 and CN02 without yesterday)"
  echo "    (dry run) would load $OUT/sales-history.sql (one total per branch and day for the older months)"
  echo "    (dry run) would make the accounts admin and ketoan"
  echo "4/4 (dry run) would POST $MAIN_CSV to $CLOUD_API_URL/uploads"
  echo "Dry run: nothing was changed."
  exit 0
fi

# The API must answer before anything is deleted.
[ -f "$CREATE_USER" ] || { echo "The API is not built here. Run first: pnpm --filter api build. Nothing changed." >&2; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' "$CLOUD_API_URL/auth/me" || true)" = "401" ] || { echo "The Hoàng Gia app does not answer at $CLOUD_API_URL. Nothing changed." >&2; exit 1; }

PHOTOS="$(psql_cloud -tA -c 'SELECT count(*) FROM raw.photo')"
if [ "$PHOTOS" != 0 ] && [ "$PHOTOS_TOO" != 1 ]; then
  echo "STOP: this database has $PHOTOS photos of sổ thu / hóa đơn, so it may be the client's real data. Nothing changed." >&2
  echo "Only if you are sure these are tries on the sample link: run again with --photos-too" >&2
  exit 1
fi

echo
echo "This DELETES all data in the HOSTED database at $DB_HOST for everyone who uses the team link."
read -r -p "Type the database host ($DB_HOST) to continue: " answer
[ "$answer" = "$DB_HOST" ] || { echo "Cancelled. Nothing changed."; exit 1; }

echo "2/4 Empty all tables"
echo "$WIPE_SQL" | psql_cloud

echo "3/4 Load branches, staff, default rule"
psql_cloud < "$OUT/seed.sql"
echo "    sample sổ thu, hóa đơn and customers"
psql_cloud < "$OUT/sales.sql" > /dev/null
psql_cloud < "$OUT/sales-history.sql" > /dev/null
(cd "$ROOT/apps/api" && DATABASE_URL="$CLOUD_DATABASE_URL" node "$CREATE_USER" --login admin --name "Chủ công ty" --password "$CLOUD_OWNER_PASSWORD" >/dev/null
 DATABASE_URL="$CLOUD_DATABASE_URL" node "$CREATE_USER" --login ketoan --name "Kế toán" --role accountant --password "$CLOUD_OWNER_PASSWORD" >/dev/null)
echo "    accounts admin and ketoan made"

echo "4/4 Upload the 2-week file"
COOKIES="$(mktemp)"
trap 'rm -f "$COOKIES"' EXIT
PW="$CLOUD_OWNER_PASSWORD" node -e 'process.stdout.write(JSON.stringify({login:"admin",password:process.env.PW}))' |
  curl -s -o /dev/null -c "$COOKIES" -H 'content-type: application/json' -d @- "$CLOUD_API_URL/auth/login"
RES="$(curl -s -b "$COOKIES" -F "file=@$MAIN_CSV" "$CLOUD_API_URL/uploads")"
echo "    $RES"
case "$RES" in
  *'"inserted":4118'*'"errors":165'*) echo "    OK: 4118 punches, 165 rows to look at (as expected)" ;;
  *) echo "    WARNING: result is not the expected 4118 / 165. Check the API logs." >&2 ;;
esac

echo
echo "== Now in the hosted database =="
psql_cloud -tA -F ' | ' -c "
  SELECT 'branches', count(*) FROM core.branch UNION ALL
  SELECT 'staff', count(*) FROM core.staff UNION ALL
  SELECT 'rules', count(*) FROM core.rule UNION ALL
  SELECT 'files', count(*) FROM raw.upload_file UNION ALL
  SELECT 'punches', count(*) FROM core.punch UNION ALL
  SELECT 'open errors', count(*) FROM core.ingest_error WHERE status = 'open' UNION ALL
  SELECT 'summary rows', count(*) FROM mart.daily_attendance UNION ALL
  SELECT 'sổ thu lines', count(*) FROM core.ledger_line UNION ALL
  SELECT 'customers', count(*) FROM core.customer" | sed 's/^/    /'
echo "Expected: branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128; sổ thu lines and customers as printed in step 1."
