# syntax=docker/dockerfile:1.7
# Production image for apps/web — Next.js 15 standalone, monorepo-aware.
#
# Build context: REPO ROOT (not apps/web).
# Build:   docker build -f apps/web/Dockerfile -t genvid-app .
# Run:     docker run --rm -p 3015:3015 --env-file .env genvid-app

ARG NODE_VERSION=20-alpine
ARG PNPM_VERSION=10.32.1

# ---------- deps ----------
FROM node:${NODE_VERSION} AS deps
RUN apk add --no-cache libc6-compat
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

# Copy workspace manifests + lockfile only — maximize Docker cache hit
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/

# Install all workspace deps (filtered to web's reachable graph for speed)
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store/v3 \
    pnpm install --frozen-lockfile --filter @genvid/web... --filter @genvid/db

# ---------- builder ----------
FROM node:${NODE_VERSION} AS builder
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

# Bring deps + sources
COPY --from=deps /repo /repo
COPY tsconfig.base.json turbo.json ./
COPY packages/db packages/db
COPY apps/web apps/web

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Next.js validates env at build via @/lib/env — pass safe defaults so build
# succeeds without leaking real secrets into the image.
ENV NODE_ENV=production
ENV BETTER_AUTH_SECRET=build-time-placeholder-32-chars-min-secret
ENV BETTER_AUTH_URL=http://localhost:3015
ENV NEXT_PUBLIC_APP_URL=http://localhost:3015
ENV DATABASE_URL=postgres://placeholder:placeholder@localhost:5432/placeholder
ENV REDIS_URL=redis://localhost:6379
ENV OWNER_EMAIL=placeholder@example.com
ENV OWNER_PASSWORD=placeholder-password
ENV SMTP_HOST=placeholder
ENV SMTP_USER=placeholder
ENV SMTP_PASSWORD=placeholder
ENV SMTP_FROM_EMAIL=noreply@example.com

RUN pnpm --filter @genvid/web build

# ---------- runner ----------
FROM node:${NODE_VERSION} AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3015
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Next.js standalone output bundles required workspace deps + node_modules.
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /repo/apps/web/public ./apps/web/public

USER nextjs

EXPOSE 3015

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3015/api/health || exit 1

CMD ["node", "apps/web/server.js"]
