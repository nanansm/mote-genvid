# PRD — mote-genvid

> AI image-to-motion video SaaS for Indonesian TikTok affiliators.
> Single source of truth for Claude Code. Read this fully before writing any code.

---

## 0. Meta

| Key | Value |
|---|---|
| Product name | mote-genvid (public brand TBD) |
| Repo | `nanansm/mote-genvid` (private) |
| Production domain | `genvid.motekreatif.com` |
| Owner | Mote (smnanan@motekreatif.com) |
| Timezone | All user-facing times in WIB (GMT+7) |
| UI language | **Bahasa Indonesia** (all copy, labels, errors) |
| Code/docs language | English (variables, comments, commits) |
| Design language | Follow **Mote Klir**: clean, simple, minimal, generous whitespace, easy for non-technical users. Plus Jakarta Sans. shadcn/ui defaults. No visual clutter. |
| Internal port (web) | 3015 |

---

## 1. Product summary

mote-genvid lets a user generate a short vertical video (max 15s, 9:16) from a text prompt. The pipeline generates an AI image, animates it into motion video, burns a hook overlay + subtitles, and produces a finished TikTok-ready clip. After generation the user can **download** it (to post manually with viral sound + product link) or **schedule auto-upload** to their connected TikTok account (max 3 days ahead, WIB).

It is a **credit-based monthly subscription**. The platform supplies all AI API keys (NOT bring-your-own-key). Users spend credits; 1 finished video = 1 credit.

### Core value (why users pay, not just use fal.ai directly)
End-to-end automation + distribution: prompt → finished hook-driven video → scheduled TikTok upload or one-click download. The AI model is a commodity; the **workflow, hook system, scheduling, and multi-account management** are the product.

---

## 2. Non-goals (explicitly out of scope for v1)

- No bring-your-own-key. Keys live server-side only.
- No viral TikTok sound injection via API (TikTok API forbids it; only the native app can). Users add sound manually after download.
- No TikTok Shop "yellow basket" / product link via API (same reason).
- No video longer than 15s.
- No editing timeline / manual scene editor in v1.
- No mobile native app (responsive web only).

---

## 3. Tech stack (locked)

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router), TypeScript strict |
| Monorepo | Turborepo + pnpm workspaces |
| ORM | Drizzle ORM |
| DB | PostgreSQL 16, schema `genvid` |
| Cache/Queue | Redis 7, key prefix `genvid:` |
| Job queue | BullMQ (concurrency tuned, see §11) |
| Auth | better-auth + Google OAuth (user), email+password (owner) |
| Styling | Tailwind v4 + shadcn/ui + Plus Jakarta Sans |
| Storage | Cloudflare R2 (custom domain CDN), 4-day retention |
| Payment | iPaymu (redirect, open in NEW TAB) |
| Image gen | fal.ai (model selectable: grok-imagine / flux-2-pro / nano-banana) |
| Video gen | fal.ai Kling `kling-video/v2.5-turbo/pro/image-to-video` (audio off) |
| TTS | edge-tts (free, id-ID voice) |
| Video processing | FFmpeg self-host (stitch clips, burn hook overlay + subtitles) |
| TikTok publishing | Repliz API (schedule + push-to-draft) — see §9, integration TBD |
| Sheets sync | Google Sheets API v4, service account `modaltekun-agent` |

### Monorepo apps
- `apps/web` — Next.js 15 (UI, auth, billing, dashboards, API routes, BullMQ producer)
- `apps/worker` — Node + BullMQ consumer (orchestrates fal.ai calls, FFmpeg, TTS, R2 upload, Repliz). **Node, not Python** — fal.ai does the heavy generation remotely; worker only orchestrates + runs FFmpeg.

### Easypanel (Docker Swarm) — 4 standalone services
- `genvid-app` (Next.js, internal port 3015, domain `genvid.motekreatif.com`)
- `genvid-worker` (Node BullMQ, internal-only, no public port)
- `genvid-db` (PostgreSQL 16)
- `genvid-redis` (Redis 7)

Standalone (not reusing shared db/redis) because this is a public SaaS that may spike; isolate from other projects. VPS has ~18GB RAM available.

---

## 4. Environment variables

All config from `process.env`. Never hardcode. Template (`.env.example`):

```
# App
NODE_ENV=production
APP_PORT=3015
NEXT_PUBLIC_APP_URL=https://genvid.motekreatif.com

# DB / Redis
DATABASE_URL=postgres://...@genvid-db:5432/genvid
REDIS_URL=redis://...@genvid-redis:6379

# Auth
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=https://genvid.motekreatif.com
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
OWNER_EMAIL=smnanan@motekreatif.com
OWNER_PASSWORD=

# fal.ai
FAL_KEY=
FAL_IMAGE_MODEL=fal-ai/flux-2-pro
FAL_VIDEO_MODEL=fal-ai/kling-video/v2.5-turbo/pro/image-to-video

# Cloudflare R2
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_URL=https://cdn.motekreatif.com   # or dedicated genvid CDN domain
R2_RETENTION_DAYS=4

# iPaymu
IPAYMU_VA=
IPAYMU_API_KEY=
IPAYMU_MODE=production
IPAYMU_CALLBACK_URL=https://genvid.motekreatif.com/api/payment/ipaymu/callback

# Google Sheets sync
GOOGLE_SERVICE_ACCOUNT_JSON=
GENVID_USERS_SHEET_ID=

# Repliz (TBD — confirm during integration)
REPLIZ_BASE_URL=
REPLIZ_API_KEY=

# Pricing / credits (server-authoritative; see §7)
TIER_STARTER_PRICE=300000
TIER_STARTER_CREDITS=12
TIER_PRO_PRICE=900000
TIER_PRO_CREDITS=25
TIER_BUSINESS_PRICE=1900000
TIER_BUSINESS_CREDITS=55
```

---

## 5. Data model (Drizzle, schema `genvid`)

**Schema rule: only ADD columns/tables, never modify or drop existing ones.**

### users (extends better-auth)
- `id` (pk)
- `name`, `email`, `image` (from Google)
- `phone` (string) — collected at onboarding, required, shown on user dashboard, synced to Sheets
- `role` enum: `user` | `owner` (default `user`)
- `tier` enum: `none` | `starter` | `pro` | `business` (default `none`)
- `credits_remaining` (int, default 0)
- `credits_cycle_start` (timestamp) — when current cycle began
- `subscription_status` enum: `inactive` | `active` | `expired`
- `subscription_expires_at` (timestamp, nullable)
- `created_at`, `updated_at`

### tiktok_accounts
- `id` (pk)
- `user_id` (fk users)
- `provider_account_id` — Repliz/TikTok account id
- `handle` (string) — @username
- `display_name` (string)
- `followers_count` (int, nullable) — refreshed periodically
- `likes_count` (int, nullable)
- `connected_at`, `last_synced_at`
- `is_active` (bool)

### jobs (video generation jobs)
- `id` (pk)
- `user_id` (fk)
- `status` enum: `queued` | `generating_image` | `generating_video` | `processing` | `done` | `failed`
- `prompt` (text) — user scene prompt
- `motion_prompt` (text) — motion description
- `hook_template_id` (fk hook_templates, nullable)
- `hook_text` (text) — resolved hook overlay text
- `scene_mode` enum: `single` | `multi` (single = 1 image animated; multi = up to 3 scenes. Starter tier locked to `single`)
- `duration_seconds` (int, 5/10/15)
- `image_urls` (jsonb) — fal image outputs
- `clip_urls` (jsonb) — fal video clip outputs
- `final_video_r2_key` (string, nullable)
- `final_video_url` (string, nullable) — R2 public URL
- `r2_expires_at` (timestamp) — generation time + R2_RETENTION_DAYS
- `cost_usd` (numeric) — actual COGS for this job (image + video), for owner analytics
- `credits_charged` (int, default 1)
- `error_message` (text, nullable)
- `created_at`, `updated_at`

### schedules (auto-upload)
- `id` (pk)
- `job_id` (fk)
- `tiktok_account_id` (fk)
- `caption` (text)
- `scheduled_at_wib` (timestamp) — what user picked, display
- `scheduled_at_utc` (timestamp) — converted, sent to Repliz
- `repliz_schedule_id` (string, nullable)
- `status` enum: `pending` | `scheduled` | `published` | `failed`
- `created_at`

### hook_templates
- `id` (pk)
- `niche` enum: `affiliator` | `fnb` | `fashion` | `general` (extensible)
- `label` (string) — shown to user (Indonesian)
- `pattern` (text) — e.g. "POV: {x}", "Stop scroll kalau {x}"
- `is_active` (bool)
- (Owner can manage these later; seed with examples — see §8)

### transactions (payment log)
- `id` (pk)
- `user_id` (fk)
- `tier` — purchased tier
- `amount` (int, IDR)
- `ipaymu_session_id`, `ipaymu_transaction_id`
- `status` enum: `pending` | `paid` | `failed` | `expired`
- `created_at`, `paid_at`

---

## 6. User flow (end-to-end)

### 6.1 Onboarding
1. Land on `/` (landing page, Indonesian, Klir-style, explains value + pricing).
2. Sign up / log in with Google (better-auth).
3. First login → collect **phone number** (required). Save to `users.phone`.
4. **No TikTok connect at onboarding.** No payment wall yet — user lands on dashboard.
5. New users may get a small trial credit (TBD; default 0, owner can grant). Otherwise must subscribe to generate.

### 6.2 Generate a video
1. Dashboard → "Buat Video" (Generate).
2. Form fields (Indonesian labels):
   - **Prompt scene** (describe the person/scene)
   - **Pilih Hook** (dropdown of hook templates by niche) → fills hook overlay text; user can edit
   - **Mode**: Single (1 gambar) or Multi-scene (up to 3) — *Multi disabled/locked for Starter tier*
   - **Durasi**: 5 / 10 / 15s
   - **Caption** (optional, for later upload)
3. Submit → checks credits (server-side). If `credits_remaining < 1` → block + prompt to upgrade.
4. Create `jobs` row (`status=queued`), enqueue BullMQ job, deduct 1 credit (refund on failure — see §11).
5. UI shows progress (poll job status): generating image → generating video → processing → done.
6. On `done`: show video preview + two clear actions:
   - **Download** (prominent — primary path for affiliators)
   - **Jadwalkan Upload** (auto-upload)
   - Note shown: "Video tersimpan 3 hari. Download untuk simpan permanen." (R2 actually keeps 4 days as buffer.)

### 6.3 Download path
- Click Download → serve R2 URL. No TikTok connect needed.
- Reminder copy: user adds viral sound + product link manually in TikTok app.

### 6.4 Schedule path (lazy TikTok connect)
1. Click "Jadwalkan Upload".
2. If no connected TikTok account → show "Hubungkan akun TikTok dulu" → OAuth via Repliz → store in `tiktok_accounts`. (Connect happens HERE, never at onboarding.)
3. Pick account (if multiple), caption, **date (max 3 days ahead)**, **time (WIB)**.
4. Convert WIB → UTC, send to Repliz, store `schedules` row.
5. Confirmation shows scheduled time back in WIB.
6. Disclaimer: auto-upload has no viral sound / no product link (TikTok API limitation).

### 6.5 User dashboard
- Credits remaining + cycle reset date + current tier.
- History of jobs (status, thumbnail, download, schedule).
- Connected TikTok accounts (manage in Settings too).
- Phone number (editable; re-syncs to Sheets).

### 6.6 Settings
- Profil (name, phone).
- Akun TikTok (list/add/remove connected accounts).
- Langganan (current tier, upgrade/downgrade, payment history).

---

## 7. Credits & subscription (server-authoritative)

- 1 finished video = **1 credit**.
- Credits are monthly; unused credits **expire at cycle end** (do not roll over) — this subsidizes heavy users.
- Tiers (values from env, do not hardcode):
  | Tier | Price/mo (IDR) | Credits/mo | Scene mode |
  |---|---|---|---|
  | Starter | 300.000 | 12 | Single only (locked) |
  | Pro | 900.000 | 25 | Single + Multi |
  | Business | 1.900.000 | 55 | Single + Multi |
- COGS reference (for owner analytics, validated): ~Rp 18.500 per 15s video (Kling Turbo $0.07/s + fal image). Worst-case full usage stays under 50% of price → healthy margin. Starter locked to single-image to protect margin.
- Credit deduction: deduct on enqueue; **refund 1 credit if job fails** (status `failed`).
- Subscription via iPaymu (see §10). On successful payment → set tier, set `credits_remaining = tier credits`, set cycle start, status `active`, `expires_at = +30 days`.
- On expiry → status `expired`, block generation, keep history.

---

## 8. Hook system

The differentiator. Hooks improve TikTok retention (text overlay in first 0-3s).

- `hook_templates` seeded with curated patterns per niche (owner expands later). **Seed examples (Indonesian)** — fill/expand:
  - affiliator: "Stop scroll kalau kamu lagi cari {produk}", "POV: nemu {produk} yang lagi viral", "Ini kenapa {produk} ini laku banget"
  - fnb: "Tempat makan yang wajib kamu coba", "Rasanya bikin nagih"
  - fashion: "OOTD under {harga}", "Outfit ini bikin beda"
  - general: "Kamu harus tau ini", "Jangan sampai kelewatan"
- User picks a hook → `pattern` resolved into `hook_text` (user can edit the final text).
- Worker burns `hook_text` as styled overlay on the video, prominent during first ~3 seconds. Also optionally prepended to caption.
- Subtitle of TTS narration burned for the rest (libass style, readable, safe-zone aware).

---

## 9. Pipeline (worker, BullMQ)

Per job, ordered steps. Log each step with jobId + step name (pattern proven in prior projects).

1. **generating_image** — call fal.ai image model (`FAL_IMAGE_MODEL`) with scene prompt, 9:16. Single mode = 1 image; Multi = up to 3 images. Store `image_urls`.
2. **generating_video** — for each image, call fal.ai Kling image-to-video (`FAL_VIDEO_MODEL`), audio OFF, with motion_prompt. Clip duration: single = full duration; multi = duration / N clips (~5s each). Kling max ~5-10s/clip. Store `clip_urls`.
3. **processing**:
   - Download clips from fal (fal URLs are temporary — must download immediately).
   - If multi: stitch clips with FFmpeg into one ≤15s video.
   - Generate TTS narration (edge-tts, id-ID) from a script (optional; or from hook/caption). Sync/trim to video duration.
   - Mux audio.
   - Burn hook overlay (first ~3s) + subtitles (libass).
   - Normalize to 1080x1920, H.264, 30fps, TikTok-friendly bitrate.
4. **upload R2** — upload final mp4, set `final_video_r2_key`, `final_video_url`, `r2_expires_at = now + R2_RETENTION_DAYS`.
5. **done** — update job. Compute `cost_usd` (image + video) for analytics.
6. **cleanup** — aggressively delete all temp files in `/tmp/genvid/<jobId>/` after upload (disk safety).

Failure handling: on any step error → status `failed`, store `error_message`, **refund 1 credit**, cleanup temp.

R2 cleanup cron: daily job deletes R2 objects past `r2_expires_at` (and where not still pending an unpublished schedule — keep until published or expired).

Repliz (TBD): for schedule path, push to Repliz with R2 URL + caption + scheduledAt (UTC). Confirm whether Repliz supports push-to-draft mode during integration; if so expose as option.

---

## 10. Payment (iPaymu)

- User picks tier → create iPaymu session → redirect **in a NEW TAB** (`target="_blank"`). (Learned issue from prior projects: never same-tab.)
- iPaymu callback (`/api/payment/ipaymu/callback`) verifies and marks `transactions.paid`, activates tier, sets credits/cycle/expiry.
- Show payment history in Settings.
- Upgrade/downgrade: changing tier creates a new payment; on success set new tier + reset credits to new tier amount + new cycle.

---

## 11. Performance & reliability (MANDATORY — apply from day one)

These are recurring post-launch problems in prior projects; fix up front, never retrofit.

1. **Singleton DB pool** with `idleTimeoutMillis`, `connectionTimeoutMillis`, `keepAlive: true`, and a pool `error` handler. Use a global singleton so module reloads don't spawn new pools.
2. **KeepAlive**: internal `setInterval` ping to `/api/health` (which touches DB) every 45s. Do not rely on external uptime pingers.
3. **Global error handlers**: `process.on('uncaughtException')` and `process.on('unhandledRejection')` in both app and worker.
4. **`output: 'standalone'`** in `next.config.ts`.
5. **`instrumentationHook`** enabled (BullMQ producer/consumer init via instrumentation).
6. **Light startup**: worker must NOT do heavy init on boot. Delay any heavy warmup ~10s after server ready. Process jobs one or few at a time (BullMQ concurrency low, e.g. 1-2) to avoid CPU/RAM spikes (FFmpeg is heavy).
7. **Aggressive /tmp cleanup** after every job (video files are large; disk fills fast).
8. **Health endpoint** `/api/health` returns 200 only when DB reachable (used by Easypanel healthcheck + KeepAlive).

---

## 12. Responsive & UI

- **Mobile-first**, fully responsive on phone/tablet/desktop. Test with Playwright across viewports before any push. (Recurring issue: modals/tables breaking on mobile, missing burger menu — avoid from start.)
- Admin/owner panel also responsive (burger menu on mobile).
- Design follows Mote Klir: clean, minimal, lots of whitespace, clear hierarchy, friendly for non-technical Indonesian users. Plus Jakarta Sans. shadcn/ui components, restrained color, no clutter.
- All copy, labels, buttons, errors, empty states in **Bahasa Indonesia**.
- Currency formatted Indonesian: `Rp 300.000`.
- Dates/times shown in WIB.

---

## 13. Owner dashboard (`/owner`, owner role only)

- **Users**: list all users with name, email, phone, tier, credits remaining, subscription status, joined date.
- **Per user**: connected TikTok accounts (handle, followers_count, likes_count, last synced).
- **Upgrade/downgrade tier directly** from the panel (manual override, no payment) + adjust credits.
- **Business metrics**: total users per tier, credits consumed, total COGS (sum `jobs.cost_usd`), revenue (sum paid transactions), active vs expired subscriptions.
- **Hook templates management**: CRUD hook templates per niche.
- Caveat: followers/likes depend on what Repliz/TikTok API scope returns at OAuth time. Only display fields the API actually provides; do not fabricate. Refresh periodically (cron) + on connect.

---

## 14. Google Sheets sync

- Service account `modaltekun-agent` (shared with Modal Tekun, Blaster, Toko Kartini).
- Sync user records (name, email, phone, tier, credits, status, joined) to a Google Sheet (`GENVID_USERS_SHEET_ID`).
- Trigger: on user create/update (phone change, tier change) and/or periodic batch. Idempotent upsert by email.

---

## 15. Deployment notes

- Easypanel project: dedicated (or shared per RAM); 4 services as in §3.
- Auto-deploy is OFF — manual trigger after push (project rule).
- Migrations: deploy first; if Drizzle migration not detected, run manual `ALTER/CREATE TABLE` via console. Schema rule: only ADD.
- Custom domain only (`genvid.motekreatif.com`), never default Easypanel domain. DNS via Cloudflare.
- R2 custom domain CDN for stable public video URLs (fal URLs are temporary and cannot be given directly to Repliz).
- Build check: `pnpm typecheck && pnpm build` must pass before any push.

---

## 16. Build order (phased — do NOT build all at once)

Suggested phases (each must pass local `pnpm dev` test before next; do not push until told):

- **Phase 1 — Foundation**: monorepo, web app skeleton, better-auth + Google OAuth, phone collection, DB schema + Drizzle, owner seed, health endpoint + all §11 performance fixes, dashboard shell, Klir-style layout. No pipeline yet.
- **Phase 2 — Generate pipeline (core)**: worker, BullMQ, fal.ai image + Kling video (single mode), FFmpeg stitch + hook overlay + TTS + subtitle, R2 upload, job progress UI, download path. Hardcode-safe test with 1 model.
- **Phase 3 — Credits & payment**: tiers, credit deduction/refund, iPaymu (new tab), subscription lifecycle, Settings/Langganan.
- **Phase 4 — TikTok schedule**: lazy connect, Repliz integration, schedule UI (max 3 days, WIB→UTC), schedules table, multi-account.
- **Phase 5 — Owner dashboard + Sheets sync + hooks CRUD**: full owner panel, upgrade/downgrade, metrics, followers/likes refresh, Google Sheets sync, hook template management. Multi-scene mode for Pro/Business.

After all phases pass locally → discuss Easypanel deploy (4 services, env, migrations, DNS, R2).

---

## 17. Open items (TBD — confirm before relevant phase)

1. Public brand name (currently "mote-genvid" internal).
2. Repliz: exact endpoints, auth, and whether push-to-draft is supported.
3. Followers/likes: which fields the TikTok/Repliz API actually returns.
4. Trial credits for new users (default 0).
5. Final hook template library (owner-curated).
6. Whether to use shared `cdn.motekreatif.com` R2 or a dedicated genvid CDN subdomain.
