# syntax=docker/dockerfile:1.7
# Production image for apps/worker — Node + BullMQ + FFmpeg.
#
# Build context: REPO ROOT.
# Build:   docker build -f apps/worker/Dockerfile -t genvid-worker .
# Run:     docker run --rm --env-file .env genvid-worker
#
# FFmpeg is installed at runtime so worker can stitch / burn overlay / mux audio.

ARG NODE_VERSION=20-alpine
ARG PNPM_VERSION=10.32.1

# ---------- deps ----------
FROM node:${NODE_VERSION} AS deps
RUN apk add --no-cache libc6-compat
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/

RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store/v3 \
    pnpm install --frozen-lockfile --filter @genvid/worker... --filter @genvid/db

# ---------- builder ----------
FROM node:${NODE_VERSION} AS builder
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

COPY --from=deps /repo /repo
COPY tsconfig.base.json turbo.json ./
COPY packages/db packages/db
COPY apps/worker apps/worker

RUN pnpm --filter @genvid/worker build

# Prune dev deps to slim the runtime image.
RUN pnpm --filter @genvid/worker deploy --prod /out

# ---------- runner ----------
FROM node:${NODE_VERSION} AS runner
RUN apk add --no-cache libc6-compat ffmpeg ttf-dejavu fontconfig
# (ffmpeg + a unicode font for libass subtitle rendering)

WORKDIR /app
ENV NODE_ENV=production
ENV NODE_OPTIONS="--enable-source-maps"

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 worker \
 && mkdir -p /tmp/genvid \
 && chown -R worker:nodejs /tmp/genvid /app

USER worker

# Pruned deps + compiled dist
COPY --from=builder --chown=worker:nodejs /out/node_modules ./node_modules
COPY --from=builder --chown=worker:nodejs /out/dist ./dist
COPY --from=builder --chown=worker:nodejs /out/package.json ./package.json

HEALTHCHECK --interval=60s --timeout=10s --start-period=20s --retries=3 \
  CMD pgrep -f "node .*dist/index.js" >/dev/null || exit 1

CMD ["node", "dist/index.js"]
