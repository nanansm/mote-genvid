#!/usr/bin/env bash
# Nightly Postgres backup → Cloudflare R2.
#
# Run via cron (see backup-cron-setup.sh). Requires `aws` CLI (S3-compatible)
# and these env vars (sourced from deploy/.env):
#   BACKUP_R2_BUCKET, BACKUP_R2_ACCOUNT_ID, BACKUP_R2_ACCESS_KEY_ID,
#   BACKUP_R2_SECRET_ACCESS_KEY, BACKUP_RETENTION_DAYS, POSTGRES_USER, POSTGRES_DB

set -euo pipefail

cd "$(dirname "$0")"
[[ -f .env ]] || { echo "deploy/.env missing"; exit 1; }
set -a; . ./.env; set +a

: "${POSTGRES_USER:=genvid}"
: "${POSTGRES_DB:=genvid}"
: "${BACKUP_R2_BUCKET:?BACKUP_R2_BUCKET not set}"
: "${BACKUP_R2_ACCOUNT_ID:?BACKUP_R2_ACCOUNT_ID not set}"
: "${BACKUP_R2_ACCESS_KEY_ID:?BACKUP_R2_ACCESS_KEY_ID not set}"
: "${BACKUP_R2_SECRET_ACCESS_KEY:?BACKUP_R2_SECRET_ACCESS_KEY not set}"
: "${BACKUP_RETENTION_DAYS:=14}"

TS=$(date -u +%Y%m%dT%H%M%SZ)
HOST=$(hostname -s)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
DUMP="$TMP/genvid-${HOST}-${TS}.sql.gz"

echo "[backup] dumping $POSTGRES_DB → $DUMP"
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl \
  | gzip -9 > "$DUMP"

SIZE=$(du -h "$DUMP" | cut -f1)
echo "[backup] dump $SIZE — uploading to r2://$BACKUP_R2_BUCKET/"

AWS_ACCESS_KEY_ID="$BACKUP_R2_ACCESS_KEY_ID" \
AWS_SECRET_ACCESS_KEY="$BACKUP_R2_SECRET_ACCESS_KEY" \
aws --endpoint-url "https://${BACKUP_R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
  s3 cp "$DUMP" "s3://${BACKUP_R2_BUCKET}/postgres/$(basename "$DUMP")"

# Prune local + remote older than retention.
echo "[backup] pruning > ${BACKUP_RETENTION_DAYS}d in r2://$BACKUP_R2_BUCKET/postgres/"
AWS_ACCESS_KEY_ID="$BACKUP_R2_ACCESS_KEY_ID" \
AWS_SECRET_ACCESS_KEY="$BACKUP_R2_SECRET_ACCESS_KEY" \
aws --endpoint-url "https://${BACKUP_R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
  s3 ls "s3://${BACKUP_R2_BUCKET}/postgres/" \
  | awk -v cutoff="$(date -u -d "-${BACKUP_RETENTION_DAYS} days" +%Y-%m-%d 2>/dev/null || date -u -v-${BACKUP_RETENTION_DAYS}d +%Y-%m-%d)" \
        '$1 < cutoff { print $4 }' \
  | while read -r f; do
      [[ -z "$f" ]] && continue
      echo "[backup]  delete $f"
      AWS_ACCESS_KEY_ID="$BACKUP_R2_ACCESS_KEY_ID" \
      AWS_SECRET_ACCESS_KEY="$BACKUP_R2_SECRET_ACCESS_KEY" \
      aws --endpoint-url "https://${BACKUP_R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
        s3 rm "s3://${BACKUP_R2_BUCKET}/postgres/$f"
    done

echo "[backup] done."
