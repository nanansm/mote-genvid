import 'dotenv/config';
import type { Config } from 'drizzle-kit';

export default {
  schema: '../../packages/db/src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['genvid'],
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  strict: true,
  verbose: true,
} satisfies Config;
