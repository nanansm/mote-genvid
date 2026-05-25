/**
 * Internal KeepAlive — PRD §11.2.
 * Pings /api/health every 45s so the DB pool stays warm and we don't depend on
 * external uptime pingers. Failure is logged but never throws.
 */
const KEEPALIVE_INTERVAL_MS = 45_000;

let timer: NodeJS.Timeout | undefined;

export function startKeepAlive(): void {
  if (timer) return;
  const url = `http://127.0.0.1:${process.env.APP_PORT ?? '3015'}/api/health`;
  timer = setInterval(() => {
    fetch(url, { cache: 'no-store' }).catch((err) => {
      console.warn('[keepalive] ping failed:', err?.message ?? err);
    });
  }, KEEPALIVE_INTERVAL_MS);
  // Don't keep the event loop alive on shutdown.
  timer.unref?.();
}

export function stopKeepAlive(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = undefined;
}
