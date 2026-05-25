import { Redis } from 'ioredis';
import { env } from './env.js';

const REDIS_KEY = Symbol.for('genvid.worker.redis');
type G = typeof globalThis & { [REDIS_KEY]?: Redis };
const g = globalThis as G;

export function getRedis(): Redis {
  if (g[REDIS_KEY]) return g[REDIS_KEY];
  const r = new Redis(env().REDIS_URL, {
    maxRetriesPerRequest: null, // required by BullMQ
    enableReadyCheck: true,
    keyPrefix: undefined, // BullMQ uses its own queue prefix
  });
  r.on('error', (err) => console.error('[redis] error:', err));
  g[REDIS_KEY] = r;
  return r;
}
