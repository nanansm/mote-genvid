import { eq } from 'drizzle-orm';
import { db } from './db';
import { user, type TierName } from '@genvid/db';
import { tierConfig } from './credits';
import { upsertUserRow } from './sheets';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const CYCLE_DAYS = 30;

/**
 * Activate (or upgrade) a user's subscription tier. Resets credits to the
 * tier's monthly allotment and sets a fresh 30-day cycle.
 *
 * PRD §7: on success → set tier, credits = tier credits, cycle start = now,
 * status = active, expires_at = +30 days.
 */
export async function activateTier(userId: string, tier: TierName): Promise<void> {
  const cfg = tierConfig(tier);
  if (!cfg) throw new Error(`activateTier: invalid tier ${tier}`);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + CYCLE_DAYS * ONE_DAY_MS);

  const [updated] = await db
    .update(user)
    .set({
      tier,
      creditsRemaining: cfg.credits,
      creditsCycleStart: now,
      subscriptionStatus: 'active',
      subscriptionExpiresAt: expiresAt,
      updatedAt: now,
    })
    .where(eq(user.id, userId))
    .returning();
  if (updated) {
    void upsertUserRow({
      email: updated.email,
      name: updated.name,
      phone: updated.phone,
      tier: updated.tier,
      creditsRemaining: updated.creditsRemaining,
      subscriptionStatus: updated.subscriptionStatus,
      subscriptionExpiresAt: updated.subscriptionExpiresAt,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });
  }
}

/**
 * Mark a user's subscription as expired. Keeps tier/credits-remaining for
 * display but flips status so generation is blocked (PRD §7).
 */
export async function expireSubscription(userId: string): Promise<void> {
  await db
    .update(user)
    .set({
      subscriptionStatus: 'expired',
      updatedAt: new Date(),
    })
    .where(eq(user.id, userId));
}
