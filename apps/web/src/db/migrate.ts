import 'dotenv/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query('CREATE SCHEMA IF NOT EXISTS genvid');
  const db = drizzle(pool);
  console.log('Running Drizzle migrations…');
  await migrate(db, { migrationsFolder: './drizzle', migrationsSchema: 'genvid_migrations' });
  console.log('Migrations applied.');
  await pool.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
