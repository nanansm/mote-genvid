#!/usr/bin/env bash
# Bootstrap a fresh Ubuntu 24.04 LTS VPS for Genvid.
#
# Run as root after first SSH:
#   curl -fsSL https://raw.githubusercontent.com/nanansm/mote-genvid/main/deploy/install.sh | bash
# or from a checkout:
#   sudo bash deploy/install.sh
#
# What it does (idempotent):
#   1. apt update + upgrade
#   2. Install Docker Engine + Compose v2
#   3. Install ufw firewall, allow 22/80/443 only
#   4. Install fail2ban (SSH brute-force protection)
#   5. Create unprivileged `genvid` user + add to docker group
#   6. Set up swap (2 GB) — cheap insurance for FFmpeg bursts
#   7. Print next steps (clone repo, fill .env, docker compose up)
#
# Does NOT clone the repo or start services — that's a deliberate manual step.

set -euo pipefail

LOG() { printf '\033[1;34m[install]\033[0m %s\n' "$*"; }
WARN() { printf '\033[1;33m[install] %s\033[0m\n' "$*"; }
ERR() { printf '\033[1;31m[install] %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || ERR "Run as root: sudo bash $0"

# --- 1. Basics ---
LOG "Updating apt and installing prerequisites…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get upgrade -y
apt-get install -y \
  ca-certificates curl gnupg lsb-release \
  ufw fail2ban \
  htop ncdu unzip jq \
  python3-pip

# --- 2. Docker Engine + Compose v2 ---
if ! command -v docker >/dev/null 2>&1; then
  LOG "Installing Docker Engine…"
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
else
  LOG "Docker already installed: $(docker --version)"
fi

# --- 3. Firewall ---
LOG "Configuring ufw (allow 22, 80, 443)…"
ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
ufw allow 443/udp comment 'HTTP/3'
ufw --force enable

# --- 4. fail2ban ---
LOG "Enabling fail2ban (sshd jail)…"
systemctl enable --now fail2ban
cat > /etc/fail2ban/jail.d/sshd.local <<EOF
[sshd]
enabled = true
port = 22
maxretry = 5
bantime = 1h
findtime = 10m
EOF
systemctl restart fail2ban

# --- 5. genvid user ---
if ! id -u genvid >/dev/null 2>&1; then
  LOG "Creating genvid user…"
  useradd --create-home --shell /bin/bash genvid
  usermod -aG docker genvid
else
  LOG "User genvid already exists."
fi

# --- 6. Swap ---
if ! swapon --show | grep -q '/swapfile'; then
  LOG "Creating 2 GB swapfile (anti-OOM insurance for FFmpeg)…"
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10
  echo 'vm.swappiness=10' >> /etc/sysctl.d/99-genvid.conf
else
  LOG "Swap already configured."
fi

# --- 7. App dir ---
APP_DIR="/opt/mote-genvid"
if [[ ! -d "$APP_DIR" ]]; then
  LOG "Creating $APP_DIR (chowned to genvid)…"
  mkdir -p "$APP_DIR"
  chown -R genvid:genvid "$APP_DIR"
fi

LOG "Bootstrap complete."
echo
echo "─── Next steps ─────────────────────────────────────────────"
echo "1. Switch to the genvid user:"
echo "     sudo -iu genvid"
echo
echo "2. Clone the repo:"
echo "     git clone https://github.com/nanansm/mote-genvid.git /opt/mote-genvid"
echo "   (or scp your local checkout)"
echo
echo "3. Configure environment:"
echo "     cd /opt/mote-genvid/deploy"
echo "     cp .env.example .env"
echo "     # then edit .env and fill secrets"
echo
echo "4. Point DNS:"
echo "     genvid.motekreatif.com  A  <vps-public-ip>"
echo
echo "5. Build + boot the stack:"
echo "     docker compose -f docker-compose.prod.yml --env-file .env up -d --build"
echo
echo "6. Push schema + seed owner:"
echo "     docker compose -f docker-compose.prod.yml exec web sh -c 'pnpm db:push && pnpm db:seed'"
echo
echo "7. (Optional) Set up nightly backups:"
echo "     bash backup-cron-setup.sh"
echo "────────────────────────────────────────────────────────────"
