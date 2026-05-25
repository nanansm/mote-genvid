import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '@genvid/db';
import { env } from './env.js';

const POOL_KEY = Symbol.for('genvid.worker.pool');
const DB_KEY = Symbol.for('genvid.worker.db');

type G = typeof globalThis & {
  [POOL_KEY]?: Pool;
  [DB_KEY]?: NodePgDatabase<typeof schema>;
};
const g = globalThis as G;

export function getPool(): Pool {
  if (g[POOL_KEY]) return g[POOL_KEY];
  const pool = new Pool({
    connectionString: env().DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  });
  pool.on('error', (err) => console.error('[worker db] pool error:', err));
  g[POOL_KEY] = pool;
  return pool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (g[DB_KEY]) return g[DB_KEY];
  const db = drizzle(getPool(), { schema });
  g[DB_KEY] = db;
  return db;
}

export { schema };
