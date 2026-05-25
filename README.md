# mote-genvid

AI image-to-motion video SaaS for Indonesian TikTok affiliators.

Prompt → AI image → motion video → hook overlay + subtitles → finished 9:16 TikTok-ready clip → download or schedule auto-upload.

See [PRD.md](./PRD.md) for the full product spec — single source of truth.

## Quick start

```bash
pnpm install
cp .env.example .env
# fill in env vars (DB, Redis, Google OAuth, fal.ai, R2, iPaymu, …)
pnpm db:push          # apply Drizzle schema to local Postgres
pnpm dev              # runs web (3015) + worker
```

Web app listens on `http://localhost:3015`.

## Monorepo layout

```
apps/
  web/      Next.js 15 — UI, auth, billing, API routes, BullMQ producer
  worker/   Node + BullMQ — fal.ai orchestration, FFmpeg, TTS, R2 upload, Repliz
```

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Run all apps in dev mode (Turbo) |
| `pnpm build` | Production build |
| `pnpm typecheck` | TypeScript strict typecheck |
| `pnpm lint` | ESLint |
| `pnpm db:generate` | Generate Drizzle migrations |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:push` | Push schema directly (dev only) |
| `pnpm db:studio` | Drizzle Studio |

## Tech stack

Next.js 15 · TypeScript strict · Turborepo · pnpm workspaces · Drizzle · PostgreSQL 16 (schema `genvid`) · Redis 7 · BullMQ · better-auth · Tailwind v4 · shadcn/ui · Plus Jakarta Sans · Cloudflare R2 · iPaymu · fal.ai · Repliz · FFmpeg · edge-tts.

## Deploy

4 Easypanel services: `genvid-app` (web, port 3015), `genvid-worker`, `genvid-db`, `genvid-redis`. Custom domain `genvid.motekreatif.com`. Auto-deploy OFF — manual trigger after push.
