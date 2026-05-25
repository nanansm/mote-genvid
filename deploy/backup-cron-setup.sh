#!/usr/bin/env bash
# Install the nightly backup cron job for the `genvid` user.
# Run once as `sudo -iu genvid` on the VPS.

set -euo pipefail

REPO_DIR="${REPO_DIR:-/opt/mote-genvid}"

# Install awscli if missing (used for R2 S3-compat uploads).
if ! command -v aws >/dev/null 2>&1; then
  echo "[backup-cron] installing awscli via pip…"
  pip3 install --user --break-system-packages awscli || pip3 install --user awscli
  export PATH="$HOME/.local/bin:$PATH"
fi

CRON_LINE="15 18 * * * cd $REPO_DIR/deploy && /bin/bash backup.sh >> /var/log/genvid-backup.log 2>&1"
# 18:15 UTC = 01:15 WIB — runs nightly after midnight Jakarta time.

# Append to current crontab if not present.
( crontab -l 2>/dev/null | grep -v 'genvid-backup' ; echo "$CRON_LINE" ) | crontab -

echo "[backup-cron] installed:"
crontab -l | grep genvid-backup
echo "[backup-cron] logs: /var/log/genvid-backup.log"
