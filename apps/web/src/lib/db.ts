import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '@genvid/db';
import { env } from './env';

/**
 * Singleton Postgres pool — PRD §11.1.
 * Stored on globalThis so Next.js module reloads in dev don't spawn new pools.
 */
const POOL_KEY = Symbol.for('genvid.pool');
const DB_KEY = Symbol.for('genvid.db');

type GlobalWithPool = typeof globalThis & {
  [POOL_KEY]?: Pool;
  [DB_KEY]?: NodePgDatabase<typeof schema>;
};

const g = globalThis as GlobalWithPool;

export function getPool(): Pool {
  if (g[POOL_KEY]) return g[POOL_KEY];

  const pool = new Pool({
    connectionString: env().DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    keepAlive: true,
  });

  pool.on('error', (err) => {
    console.error('[db] pool error:', err);
  });

  g[POOL_KEY] = pool;
  return pool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (g[DB_KEY]) return g[DB_KEY];
  const db = drizzle(getPool(), { schema });
  g[DB_KEY] = db;
  return db;
}

export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_target, prop) {
    return Reflect.get(getDb() as unknown as object, prop);
  },
});

export async function pingDb(): Promise<boolean> {
  try {
    const pool = getPool();
    const r = await pool.query('select 1 as ok');
    return r.rows[0]?.ok === 1;
  } catch (err) {
    console.error('[db] ping failed:', err);
    return false;
  }
}
