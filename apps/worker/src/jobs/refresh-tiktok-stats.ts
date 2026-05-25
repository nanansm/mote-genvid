import { eq } from 'drizzle-orm';
import { getDb, schema } from '../lib/db.js';
import { env } from '../lib/env.js';

/**
 * Refresh follower / likes stats for all active TikTok accounts.
 * Calls Repliz API. Best-effort: each account failure is logged, not thrown.
 */
export async function runRefreshTiktokStats(): Promise<{ updated: number; skipped: number }> {
  const e = env();
  if (!e.REPLIZ_BASE_URL || !e.REPLIZ_API_KEY) {
    return { updated: 0, skipped: 0 };
  }

  const db = getDb();
  const accounts = await db
    .select()
    .from(schema.tiktokAccounts)
    .where(eq(schema.tiktokAccounts.isActive, true));

  let updated = 0;
  let skipped = 0;
  for (const acct of accounts) {
    try {
      const res = await fetch(
        `${e.REPLIZ_BASE_URL.replace(/\/$/, '')}/accounts/${encodeURIComponent(acct.providerAccountId)}/stats`,
        { headers: { Authorization: `Bearer ${e.REPLIZ_API_KEY}` } },
      );
      if (!res.ok) {
        skipped++;
        continue;
      }
      const json = (await res.json()) as { followersCount?: number; likesCount?: number };
      await db
        .update(schema.tiktokAccounts)
        .set({
          followersCount: json.followersCount ?? acct.followersCount,
          likesCount: json.likesCount ?? acct.likesCount,
          lastSyncedAt: new Date(),
        })
        .where(eq(schema.tiktokAccounts.id, acct.id));
      updated++;
    } catch (err) {
      console.warn(`[refresh-tiktok-stats] ${acct.handle}:`, (err as Error).message);
      skipped++;
    }
  }
  return { updated, skipped };
}
