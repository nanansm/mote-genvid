# Deploying Genvid to a fresh VPS

Target: **Sumopod · Tencent Jakarta · 2 vCPU / 8 GB / 80 GB / Ubuntu 24.04 LTS**.
Architecture: single VPS, Docker Compose, Caddy reverse proxy with auto-TLS.

```
            ┌─────────────────────────────────────────────────────┐
443  ──►  Caddy ──► web (Next.js 15)  ──► db (Postgres 16)
            │           │                  redis (BullMQ)
            │           └──► R2 (Cloudflare, off-host)
            │      worker (FFmpeg + fal.ai orchestration)
            └─────────────────────────────────────────────────────┘
```

## 0. DNS first

Point `genvid.motekreatif.com` (A record) to your new VPS public IP via Cloudflare. Set the proxy status to **DNS only (gray cloud)** during initial provisioning so Let's Encrypt can complete the HTTP-01 challenge. You can switch back to orange after Caddy obtains a cert if you want Cloudflare in front.

## 1. SSH in and bootstrap

```bash
ssh root@<vps-ip>
curl -fsSL https://raw.githubusercontent.com/nanansm/mote-genvid/main/deploy/install.sh | bash
```

Or, if the repo is private:

```bash
ssh root@<vps-ip>
git clone https://github.com/nanansm/mote-genvid.git /opt/mote-genvid
sudo bash /opt/mote-genvid/deploy/install.sh
```

`install.sh` is idempotent. It installs Docker + Compose v2, configures ufw (22/80/443 only), enables fail2ban, creates the `genvid` user, sets up a 2 GB swap file, and stops there.

## 2. Configure environment

```bash
sudo -iu genvid
cd /opt/mote-genvid/deploy
cp .env.example .env
nano .env   # fill BETTER_AUTH_SECRET, POSTGRES_PASSWORD, FAL_KEY, R2_*, SMTP_*, …
```

Generate fresh secrets:

```bash
openssl rand -hex 32      # BETTER_AUTH_SECRET
openssl rand -hex 24      # POSTGRES_PASSWORD
```

> ℹ️ Most third-party credentials (SMTP, R2, fal.ai, iPaymu, Repliz) are also editable in **`/owner/settings`** after deploy. The `.env` values are the boot defaults; admin can override them at runtime via the owner panel.

## 3. Boot the stack

```bash
cd /opt/mote-genvid/deploy
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

First build ~10 minutes (Next.js standalone + worker image with FFmpeg). Subsequent boots reuse the image.

Watch logs:

```bash
docker compose -f docker-compose.prod.yml logs -f
docker compose -f docker-compose.prod.yml logs -f web worker
```

## 4. Apply schema + seed owner

```bash
docker compose -f docker-compose.prod.yml exec web sh -c 'pnpm db:push && pnpm db:seed'
```

This creates the `genvid` schema (9 tables), seeds the owner user from `OWNER_EMAIL` / `OWNER_PASSWORD`, and inserts the default hook templates.

## 5. Verify

```bash
# health
curl https://genvid.motekreatif.com/api/health

# owner login (in browser)
https://genvid.motekreatif.com/owner/login
```

Sign in with `OWNER_EMAIL` / `OWNER_PASSWORD`. Then go to **/owner/settings** and verify each tab shows `source: environment` (i.e. it's reading your .env values). Override anything that needs to change post-deploy without touching .env.

## 6. Nightly backups → R2

Fill the `BACKUP_R2_*` block in `.env` (separate bucket from the video storage), then:

```bash
sudo -iu genvid
bash /opt/mote-genvid/deploy/backup-cron-setup.sh
```

Backups land at `r2://<BACKUP_R2_BUCKET>/postgres/genvid-<host>-<ts>.sql.gz` daily at 01:15 WIB, retained 14 days (configurable via `BACKUP_RETENTION_DAYS`).

## Operations cheat sheet

| Task | Command |
|---|---|
| Tail all logs | `docker compose -f docker-compose.prod.yml logs -f` |
| Restart web only | `docker compose -f docker-compose.prod.yml restart web` |
| Rebuild after `git pull` | `docker compose -f docker-compose.prod.yml up -d --build` |
| Open psql shell | `docker compose -f docker-compose.prod.yml exec db psql -U genvid -d genvid` |
| Open Redis CLI | `docker compose -f docker-compose.prod.yml exec redis redis-cli` |
| Push schema changes | `docker compose -f docker-compose.prod.yml exec web pnpm db:push` |
| Trigger manual backup | `cd /opt/mote-genvid/deploy && bash backup.sh` |
| Container resource usage | `docker stats` |
| Disk usage breakdown | `ncdu /` (volumes live in `/var/lib/docker/volumes`) |
| Stop everything | `docker compose -f docker-compose.prod.yml down` |
| Stop AND wipe volumes ⚠️ | `docker compose -f docker-compose.prod.yml down -v` |

## Resource budget (2 vCPU / 8 GB target)

| Service | mem_limit | notes |
|---|---|---|
| caddy | 256 MB | tiny |
| web | 1 GB | Next.js standalone |
| worker | 2.5 GB | FFmpeg burst dominates this |
| db | 1 GB | Postgres + 256 MB shm |
| redis | 320 MB | bounded by `maxmemory 256mb` |
| host OS + cache | ~2.5 GB | kernel buffers, Caddy logs, journals |

Worker concurrency is pinned to 1 — **don't raise it** without going to 4+ vCPU. FFmpeg encoding 1080×1920 H.264 30fps consumes ~1.5 vCPU per job.

## When to scale up

| Signal | Action |
|---|---|
| Queue antrian > 5 min konsisten di Redis | Provision second VPS just for the worker; keep web/db on this one |
| Postgres data dir > 5 GB | Move to managed (Neon / Supabase) |
| Egress > 80% of plan | Switch to Cloudflare R2 public bucket (already are; this is fine) |
| Web RAM persistently > 800 MB | Bump plan to 4 vCPU / 16 GB |
