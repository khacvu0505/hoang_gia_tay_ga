#!/usr/bin/env bash
# Takes the SAMPLE revenue out of the LOCAL database, to test with real photos from Drive:
#   - deletes sổ thu pages and hóa đơn that have no photo (only sample data has none), then the customers and bikes nobody uses any more
#   - keeps everything from a photo (read or typed), what a person entered, branches, staff, attendance, accounts, the Drive folder
# A backup is made first, in .dev-tools/ (not in git). To get the sample data back: pnpm demo:reset (this deletes the real data too).
#
# Usage: scripts/clear-sample-sales.sh   (shows the counts, then asks you to type XOA)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONTAINER="hoanggia-db"
psql_run() { docker exec -i "$CONTAINER" psql -U hoanggia -d hoanggia -X -v ON_ERROR_STOP=1 "$@"; }

counts() {
  psql_run -c "
    SELECT 'sample so thu pages' AS what, count(*) FROM core.ledger_page WHERE photo_id IS NULL UNION ALL
    SELECT 'sample hoa don', count(*) FROM core.repair_bill WHERE photo_id IS NULL UNION ALL
    SELECT 'REAL so thu pages', count(*) FROM core.ledger_page WHERE photo_id IS NOT NULL UNION ALL
    SELECT 'REAL so thu lines', count(*) FROM core.ledger_line l JOIN core.ledger_page p ON p.id = l.page_id WHERE p.photo_id IS NOT NULL UNION ALL
    SELECT 'REAL hoa don', count(*) FROM core.repair_bill WHERE photo_id IS NOT NULL UNION ALL
    SELECT 'customers (all)', count(*) FROM core.customer UNION ALL
    SELECT 'punches (attendance)', count(*) FROM core.punch"
}

docker ps --format '{{.Names}}' | grep -qx "$CONTAINER" || { echo "Container $CONTAINER is not running. Start it: pnpm db:up" >&2; exit 1; }

echo "== Before =="
counts
read -r -p "Delete the sample revenue and its customers? Type XOA to continue: " answer
[ "$answer" = "XOA" ] || { echo "Cancelled. Nothing changed."; exit 1; }

mkdir -p "$ROOT/.dev-tools/backups"
BACKUP="$ROOT/.dev-tools/backups/before-clear-$(date +%Y%m%d-%H%M%S).dump"
docker exec "$CONTAINER" pg_dump -U hoanggia -d hoanggia -Fc > "$BACKUP"
echo "Backup: $BACKUP"

psql_run <<'SQL'
BEGIN;
DELETE FROM core.repair_bill WHERE photo_id IS NULL;
DELETE FROM core.ledger_page WHERE photo_id IS NULL;
DELETE FROM core.vehicle v WHERE NOT v.by_hand AND NOT EXISTS (SELECT 1 FROM core.ledger_line l WHERE l.vehicle_id = v.id);
DELETE FROM core.customer c WHERE NOT c.by_hand
  AND NOT EXISTS (SELECT 1 FROM core.ledger_line l WHERE l.customer_id = c.id)
  AND NOT EXISTS (SELECT 1 FROM core.vehicle v WHERE v.customer_id = c.id);
COMMIT;
SQL

echo "== After (the REAL rows and the punches must be the same as before) =="
counts
