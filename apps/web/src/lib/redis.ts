import { Redis } from 'ioredis';
import { env } from './env';

const REDIS_KEY = Symbol.for('genvid.web.redis');
type G = typeof globalThis & { [REDIS_KEY]?: Redis };
const g = globalThis as G;

export function getRedis(): Redis {
  if (g[REDIS_KEY]) return g[REDIS_KEY];
  const r = new Redis(env().REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
  r.on('error', (err) => console.error('[redis] error:', err));
  g[REDIS_KEY] = r;
  return r;
}
