#!/usr/bin/env bash
# Makes the HOSTED database (Railway) the same as the one on this machine: sổ thu, hóa đơn, photos that were read,
# folders, customers, attendance, everything the screens show.
#
# This is REAL customer data (phones, plates, names), so it refuses a link that opens without a password (DEMO_LOGIN).
# Not copied: who is logged in, keys of other machines, the system log, what the assistant has cost.
# Every account gets the password CLOUD_OWNER_PASSWORD: the ones on this machine are demo passwords everybody can read.
#
# All or nothing: the hosted database is emptied and filled in one transaction. Any error leaves it as it was.
#
# Needs the same three settings as cloud-reset.sh: CLOUD_DATABASE_URL, CLOUD_API_URL, CLOUD_OWNER_PASSWORD,
# the local database running, and the API built here (pnpm --filter api build).
# Usage:  scripts/cloud-copy.sh --dry-run   (looks at both, changes nothing)
#         scripts/cloud-copy.sh             (asks you to type the DB host)
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PASSWORD_JS="$ROOT/apps/api/dist/auth/password.js"
DRY=0
case "${1:-}" in "") ;; --dry-run) DRY=1 ;; *) echo "Unknown option: $1" >&2; exit 2 ;; esac
stop() { echo "STOP: $1 Nothing changed." >&2; exit 1; }

: "${CLOUD_DATABASE_URL:?Set CLOUD_DATABASE_URL (DATABASE_PUBLIC_URL of the hosted Postgres)}"
: "${CLOUD_API_URL:?Set CLOUD_API_URL (address of the app)}"
: "${CLOUD_OWNER_PASSWORD:?Set CLOUD_OWNER_PASSWORD (password for every account on the link)}"
CLOUD_API_URL="${CLOUD_API_URL%/}"
[ "${#CLOUD_OWNER_PASSWORD}" -ge 8 ] || stop "CLOUD_OWNER_PASSWORD needs at least 8 characters."
[ "$CLOUD_OWNER_PASSWORD" != demo1234 ] || stop "Choose another password than demo1234: this is real data."
[ -f "$PASSWORD_JS" ] || stop "The API is not built here. Run first: pnpm --filter api build."
DB_HOST="$(printf '%s' "$CLOUD_DATABASE_URL" | sed -E 's#^[a-z]+://[^@]*@([^/:?]+).*#\1#')"
case "$DB_HOST" in
  localhost|127.0.0.1|hoanggia-db|*.internal) stop "$DB_HOST is not the public address of the hosted database." ;;
esac

here() { docker exec -i hoanggia-db "$@"; }
# Questions read nothing from the keyboard, else they swallow the answer typed below.
ask_here() { here psql -U hoanggia -d hoanggia -v ON_ERROR_STOP=1 -q -tA -F ' | ' -c "$1" < /dev/null; }
ask_cloud() { here psql "$CLOUD_DATABASE_URL" -v ON_ERROR_STOP=1 -q -tA -F ' | ' -c "$1" < /dev/null; }

COUNTS="SELECT 'branches', count(*) FROM core.branch UNION ALL
  SELECT 'staff', count(*) FROM core.staff UNION ALL
  SELECT 'punches', count(*) FROM core.punch UNION ALL
  SELECT 'customers', count(*) FROM core.customer UNION ALL
  SELECT 'sổ thu pages', count(*) FROM core.ledger_page UNION ALL
  SELECT 'sổ thu lines', count(*) FROM core.ledger_line UNION ALL
  SELECT 'lines waiting', count(*) FROM core.ledger_line WHERE status = 'draft' UNION ALL
  SELECT 'hóa đơn', count(*) FROM core.repair_bill UNION ALL
  SELECT 'hóa đơn not in the sổ thu', count(*) FROM core.repair_bill WHERE photo_id IS NOT NULL AND line_id IS NULL AND status = 'draft' UNION ALL
  SELECT 'photos', count(*) FROM raw.photo UNION ALL
  SELECT 'Drive folders', count(*) FROM core.photo_folder UNION ALL
  SELECT 'scans', count(*) FROM raw.photo_scan"
TABLES="SELECT count(*) || ' ' || max(migration_name) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"

echo "== Copy this machine to the hosted database =="
echo "   database host: $DB_HOST"
echo "   app:           $CLOUD_API_URL"

[ "$(curl -s -m 20 -o /dev/null -w '%{http_code}' "$CLOUD_API_URL/auth/me" || true)" = 401 ] || stop "The Hoàng Gia app does not answer at $CLOUD_API_URL."
[ "$(curl -s -m 20 -o /dev/null -w '%{http_code}' -X POST "$CLOUD_API_URL/auth/demo" || true)" = 404 ] || stop "The link still opens without a password. Remove DEMO_LOGIN on Railway, press Deploy, wait until it is Online."

MINE="$(ask_here "$TABLES")"
THEIRS="$(ask_cloud "$TABLES")"
[ "$MINE" = "$THEIRS" ] || stop "The tables differ (here: $MINE; hosted: $THEIRS). Push the code and wait for the deploy, or run pnpm --filter api db:migrate here."

BY_HAND="$(ask_cloud 'SELECT count(*) FROM raw.photo_file')"
echo "== On this machine =="
ask_here "$COUNTS" | sed 's/^/    /'
echo "== In the hosted database now, will be deleted =="
ask_cloud "$COUNTS" | sed 's/^/    /'
[ "$BY_HAND" = 0 ] || echo "    !! $BY_HAND of its photos were uploaded by hand on the link and exist nowhere else"
[ "$DRY" = 0 ] || { echo "Dry run: nothing was changed."; exit 0; }

echo
echo "This DELETES all data in the hosted database and puts the data of this machine there, with REAL customers."
read -r -p "Type the database host ($DB_HOST) to continue: " answer
[ "$answer" = "$DB_HOST" ] || { echo "Cancelled. Nothing changed."; exit 1; }

# First into a file (only you can read it, deleted at the end), so that a broken export never empties the hosted side.
SQL="$(mktemp)"
trap 'rm -f "$SQL"' EXIT
HASH="$(PW="$CLOUD_OWNER_PASSWORD" node -e 'import(process.argv[1]).then((m) => m.hashPassword(process.env.PW)).then((h) => process.stdout.write(h))' "$PASSWORD_JS")"
case "$HASH" in scrypt\$*) ;; *) stop "Could not make the password." ;; esac
cat > "$SQL" <<'SQL'
DO $$ BEGIN
  EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('%I.%I', schemaname, tablename), ', ') || ' RESTART IDENTITY CASCADE' FROM pg_tables WHERE schemaname IN ('raw', 'core', 'mart'));
END $$;
SQL
here pg_dump -U hoanggia -d hoanggia --data-only --schema=raw --schema=core --schema=mart \
  --exclude-table=core.session --exclude-table=core.api_key --exclude-table=raw.assistant_use < /dev/null >> "$SQL"
printf "\nUPDATE core.app_user SET password_hash = '%s';\n" "$HASH" >> "$SQL"

echo "Copying …"
here psql "$CLOUD_DATABASE_URL" -v ON_ERROR_STOP=1 -q -1 < "$SQL" > /dev/null

echo "== Now in the hosted database =="
ask_cloud "$COUNTS" | sed 's/^/    /'
if [ "$(ask_here "$COUNTS")" = "$(ask_cloud "$COUNTS")" ]; then echo "OK: the same as on this machine. Everybody has to log in again."; else echo "WARNING: the numbers differ from this machine (did someone work meanwhile?)." >&2; exit 1; fi
