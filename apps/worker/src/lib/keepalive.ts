import { env } from './env.js';

const KEEPALIVE_INTERVAL_MS = 45_000;
let timer: NodeJS.Timeout | undefined;

export function startKeepAlive(): void {
  if (timer) return;
  const url = `${env().WEB_INTERNAL_URL.replace(/\/$/, '')}/api/health`;
  timer = setInterval(() => {
    fetch(url).catch((err: Error) => {
      console.warn('[worker keepalive] ping failed:', err.message);
    });
  }, KEEPALIVE_INTERVAL_MS);
  timer.unref?.();
}
