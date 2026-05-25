# CLAUDE.md — mote-genvid

Project-specific guidance for Claude Code. **Read PRD.md first** — it is the single source of truth.

## Hard rules

1. **Schema rule**: only ADD columns/tables. Never modify, rename, or drop existing ones.
2. **All UI copy in Bahasa Indonesia** (labels, buttons, errors, empty states). Code/comments/commits stay English.
3. **Currency**: `Rp 300.000` (Indonesian formatting). Dates/times in **WIB (GMT+7)**.
4. **iPaymu redirect**: ALWAYS `target="_blank"` (new tab). Never same-tab.
5. **No bring-your-own-key**. All AI keys server-side via env.
6. **TikTok connect = lazy** — at schedule time, not onboarding.
7. **§11 performance fixes are mandatory from day one** — singleton DB pool, internal KeepAlive, global error handlers, `output: 'standalone'`, instrumentationHook, BullMQ low concurrency, aggressive `/tmp` cleanup.
8. **fal URLs are temporary** — always download immediately and re-upload to R2.
9. **Credit deduction**: deduct on enqueue, refund on `failed` job.
10. **Starter tier locked to single-mode** (margin protection).

## Design

Mote Klir: clean, minimal, generous whitespace. Plus Jakarta Sans. shadcn/ui defaults. No visual clutter. Mobile-first responsive.

## Stack pins

- Next.js 15 App Router, TypeScript strict
- Turborepo + pnpm workspaces
- Drizzle ORM (Postgres schema `genvid`)
- BullMQ + ioredis (Redis prefix `genvid:`)
- better-auth (Google OAuth + email/password for owner)
- Tailwind v4 (CSS-based config)
- shadcn/ui + Plus Jakarta Sans
- Cloudflare R2 (4-day retention)
- fal.ai (image + Kling video, audio off)
- edge-tts (id-ID voice)
- FFmpeg self-host
- iPaymu (new tab redirect)
- Repliz API (TikTok publishing)

## Build order (do not skip)

Phase 1 → 2 → 3 → 4 → 5 per PRD §16. Each must pass `pnpm dev` locally before next.

## Internal port

Web app: `3015`. Worker: no public port.

## Deployment

4 Easypanel services (`genvid-app`, `genvid-worker`, `genvid-db`, `genvid-redis`). Domain `genvid.motekreatif.com`. Auto-deploy OFF.
