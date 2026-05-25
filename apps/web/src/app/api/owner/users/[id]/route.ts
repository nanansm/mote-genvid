import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { user, TIER } from '@genvid/db';
import { requireOwnerApi } from '@/lib/owner-api';
import { activateTier } from '@/lib/subscription';

export const runtime = 'nodejs';

const schema = z.object({
  tier: z.enum(TIER).optional(),
  credits: z.number().int().min(0).max(10_000).optional(),
  featureMultiscene: z.boolean().optional(),
  featureDuration15s: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const ownerErr = await requireOwnerApi();
  if (ownerErr) return ownerErr;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input tidak valid' }, { status: 400 });
  }

  if (parsed.data.tier && parsed.data.tier !== 'none') {
    await activateTier(id, parsed.data.tier);
  } else if (parsed.data.tier === 'none') {
    await db
      .update(user)
      .set({
        tier: 'none',
        subscriptionStatus: 'inactive',
        creditsRemaining: 0,
        subscriptionExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(user.id, id));
  }

  if (typeof parsed.data.credits === 'number') {
    await db
      .update(user)
      .set({ creditsRemaining: parsed.data.credits, updatedAt: new Date() })
      .where(eq(user.id, id));
  }

  // Per-user feature flags.
  const flagUpdates: Partial<{ featureMultiscene: boolean; featureDuration15s: boolean }> = {};
  if (typeof parsed.data.featureMultiscene === 'boolean')
    flagUpdates.featureMultiscene = parsed.data.featureMultiscene;
  if (typeof parsed.data.featureDuration15s === 'boolean')
    flagUpdates.featureDuration15s = parsed.data.featureDuration15s;
  if (Object.keys(flagUpdates).length > 0) {
    await db
      .update(user)
      .set({ ...flagUpdates, updatedAt: new Date() })
      .where(eq(user.id, id));
  }

  return NextResponse.json({ ok: true });
}
