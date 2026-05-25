import { and, eq, lt, isNotNull } from 'drizzle-orm';
import { getDb, schema } from '../lib/db.js';

/**
 * Hourly cron: mark active subscriptions whose expires_at has passed as
 * `expired`. PRD §7: on expiry → block generation, keep history.
 */
export async function runSubscriptionExpiry(): Promise<{ expired: number }> {
  const db = getDb();
  const now = new Date();
  const result = await db
    .update(schema.user)
    .set({ subscriptionStatus: 'expired', updatedAt: now })
    .where(
      and(
        eq(schema.user.subscriptionStatus, 'active'),
        isNotNull(schema.user.subscriptionExpiresAt),
        lt(schema.user.subscriptionExpiresAt, now),
      ),
    )
    .returning({ id: schema.user.id });

  return { expired: result.length };
}
