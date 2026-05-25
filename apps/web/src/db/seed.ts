import 'dotenv/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import * as schema from '@genvid/db';

/**
 * Idempotent seed:
 *   1. Owner user (email+password via better-auth API), promoted to role=owner.
 *   2. Hook templates per niche (PRD §8).
 */
async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query('CREATE SCHEMA IF NOT EXISTS genvid');
  const db = drizzle(pool, { schema });

  const ownerEmail = (process.env.OWNER_EMAIL ?? '').toLowerCase();
  const ownerPassword = process.env.OWNER_PASSWORD;
  if (!ownerEmail || !ownerPassword) {
    throw new Error('OWNER_EMAIL and OWNER_PASSWORD are required');
  }

  // Lazy-import auth so env validation runs only after we've loaded .env above.
  const { auth } = await import('../lib/auth');

  const existing = await db.select().from(schema.user).where(eq(schema.user.email, ownerEmail));
  if (existing.length === 0) {
    console.log(`Creating owner ${ownerEmail}…`);
    try {
      await auth.api.signUpEmail({
        body: {
          email: ownerEmail,
          password: ownerPassword,
          name: 'Mote Owner',
          // Additional required field — required by user.additionalFields.phone.
          phone: '+6281234567890',
        },
      });
    } catch (err) {
      console.error('signUpEmail failed:', err);
      throw err;
    }
  } else {
    console.log(`Owner row already exists for ${ownerEmail}.`);
  }

  // Promote to owner + mark email verified (skip verification step for the seed owner).
  await db
    .update(schema.user)
    .set({ role: 'owner', emailVerified: true, updatedAt: new Date() })
    .where(eq(schema.user.email, ownerEmail));
  console.log(`✓ Owner ready: ${ownerEmail} (role=owner, emailVerified=true)`);

  // Seed hook templates (Indonesian).
  const hooks: Array<{ niche: schema.HookNiche; label: string; pattern: string }> = [
    { niche: 'affiliator', label: 'Stop scroll', pattern: 'Stop scroll kalau kamu lagi cari {produk}' },
    { niche: 'affiliator', label: 'POV viral', pattern: 'POV: nemu {produk} yang lagi viral' },
    { niche: 'affiliator', label: 'Kenapa laku', pattern: 'Ini kenapa {produk} ini laku banget' },
    { niche: 'fnb', label: 'Wajib coba', pattern: 'Tempat makan yang wajib kamu coba' },
    { niche: 'fnb', label: 'Bikin nagih', pattern: 'Rasanya bikin nagih' },
    { niche: 'fashion', label: 'OOTD murah', pattern: 'OOTD under {harga}' },
    { niche: 'fashion', label: 'Outfit beda', pattern: 'Outfit ini bikin beda' },
    { niche: 'general', label: 'Harus tau', pattern: 'Kamu harus tau ini' },
    { niche: 'general', label: 'Jangan kelewat', pattern: 'Jangan sampai kelewatan' },
  ];

  for (const h of hooks) {
    const present = await db
      .select({ id: schema.hookTemplates.id })
      .from(schema.hookTemplates)
      .where(eq(schema.hookTemplates.pattern, h.pattern));
    if (present.length === 0) {
      await db.insert(schema.hookTemplates).values({
        niche: h.niche,
        label: h.label,
        pattern: h.pattern,
        isActive: true,
      });
    }
  }
  console.log(`✓ Hook templates seeded (${hooks.length}).`);

  await pool.end();
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
