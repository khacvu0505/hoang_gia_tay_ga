#!/usr/bin/env bash
# cloud-copy.sh in one go, with the settings in .env.cloud (in the project folder, never in git):
#   1. compares both databases   2. backs up the hosted one   3. copies this machine there (asks you to type the DB host)
#
# Usage:  scripts/cloud-sync.sh --dry-run   (only step 1, changes nothing)
#         scripts/cloud-sync.sh
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FILE="${CLOUD_ENV_FILE:-$ROOT/.env.cloud}"
BACKUPS="${CLOUD_BACKUP_DIR:-$HOME/hoanggia-backup}"
PG_IMAGE=postgres:18 # the version on Railway; an older pg_dump refuses to read it
stop() { echo "DỪNG: $1 Chưa có gì thay đổi." >&2; exit 1; }
case "${1:-}" in ""|--dry-run) ;; *) echo "Unknown option: $1" >&2; exit 2 ;; esac

[ -f "$FILE" ] || stop "Không thấy file $FILE."

# Read as text, not run as a script: a password may contain $ or quotes.
value() {
  local v
  v="$(sed -n "s/^[[:space:]]*$1[[:space:]]*=//p" "$FILE" | tail -n 1 | tr -d '\r' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
  case "$v" in \"*\") v="${v#\"}"; v="${v%\"}" ;; \'*\') v="${v#\'}"; v="${v%\'}" ;; esac
  case "$v" in '') stop "Trong .env.cloud còn trống dòng $1." ;; *'${{'*) stop "$1 đang là chuỗi mẫu của Railway (\${{…}}), cần giá trị thật." ;; esac
  printf '%s' "$v"
}
CLOUD_API_URL="$(value CLOUD_API_URL)"
CLOUD_OWNER_PASSWORD="$(value CLOUD_OWNER_PASSWORD)"
DB_HOST="$(value CLOUD_DB_HOST)"
DB_PORT="$(value CLOUD_DB_PORT)"
DB_USER="$(value CLOUD_DB_USER)"
DB_NAME="$(value CLOUD_DB_NAME)"
DB_PASSWORD="$(value CLOUD_DB_PASSWORD)"
case "$DB_PORT" in *[!0-9]*) stop "CLOUD_DB_PORT phải là số." ;; esac
SAFE_PASSWORD="$(PW="$DB_PASSWORD" node -p 'encodeURIComponent(process.env.PW)')"
CLOUD_DATABASE_URL="postgresql://$DB_USER:$SAFE_PASSWORD@$DB_HOST:$DB_PORT/$DB_NAME"
export CLOUD_API_URL CLOUD_OWNER_PASSWORD CLOUD_DATABASE_URL

docker exec hoanggia-db pg_isready -q -U hoanggia -d hoanggia 2>/dev/null || stop "Database trên máy chưa chạy. Chạy trước: pnpm db:up."

echo "### 1. So sánh hai bên"
"$ROOT/scripts/cloud-copy.sh" --dry-run
[ "${1:-}" != --dry-run ] || exit 0

echo
echo "### 2. Sao lưu database trên Railway"
mkdir -p "$BACKUPS"
BACKUP="$BACKUPS/railway-$(date +%Y-%m-%d-%H%M%S).dump"
docker run --rm -e CLOUD_DATABASE_URL "$PG_IMAGE" sh -c 'exec pg_dump "$CLOUD_DATABASE_URL" -Fc' > "$BACKUP" || { rm -f "$BACKUP"; stop "Sao lưu không được."; }
# A backup that cannot be opened is no backup.
docker run --rm -i "$PG_IMAGE" pg_restore --list < "$BACKUP" | grep 'TABLE DATA core ledger_line' > /dev/null || stop "File sao lưu $BACKUP không đọc được."
echo "    Đã lưu: $BACKUP ($(du -h "$BACKUP" | cut -f1 | tr -d ' ')). Có thông tin khách, đừng gửi cho ai."

echo
echo "### 3. Chép dữ liệu máy này lên Railway"
"$ROOT/scripts/cloud-copy.sh"

echo
echo "XONG. Còn 2 việc: xóa Public Access của Postgres trên Railway rồi bấm Deploy; xóa file .env.cloud."
