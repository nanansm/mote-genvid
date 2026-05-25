/**
 * POST /api/owner/settings/[category]/test — run a connectivity probe against
 * the currently configured credentials and update last_test_* fields.
 */
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { APP_SETTING_CATEGORY, appSettings, type AppSettingCategory } from '@genvid/db';
import { db } from '@/lib/db';
import { requireOwnerApi } from '@/lib/owner-api';
import { sendTestEmail } from '@/lib/email';
import { testIpaymu } from '@/lib/ipaymu';
import { testRepliz } from '@/lib/repliz';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

function validateCategory(c: string): AppSettingCategory {
  if (!APP_SETTING_CATEGORY.includes(c as AppSettingCategory)) {
    throw new Error(`Invalid category: ${c}`);
  }
  return c as AppSettingCategory;
}

async function runProbe(category: AppSettingCategory): Promise<void> {
  if (category === 'smtp') {
    await sendTestEmail(env().OWNER_EMAIL);
    return;
  }
  if (category === 'ipaymu') {
    await testIpaymu();
    return;
  }
  if (category === 'repliz') {
    await testRepliz();
    return;
  }
  if (category === 'r2') {
    // R2 + fal.ai live in the worker — return a clear "tested via worker" notice.
    throw new Error('R2 connectivity is verified by the worker on next upload');
  }
  if (category === 'falai') {
    throw new Error('fal.ai is verified by the worker on next generation');
  }
}

export async function POST(_req: Request, ctx: { params: Promise<{ category: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  let category: AppSettingCategory;
  try {
    const { category: raw } = await ctx.params;
    category = validateCategory(raw);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }

  let status: 'success' | 'failed' = 'success';
  let errorMessage: string | null = null;
  try {
    await runProbe(category);
  } catch (err) {
    status = 'failed';
    errorMessage = (err as Error).message ?? 'unknown error';
  }

  await db
    .update(appSettings)
    .set({
      lastTestedAt: new Date(),
      lastTestStatus: status,
      lastTestError: errorMessage,
    })
    .where(eq(appSettings.id, category));

  return NextResponse.json({ status, error: errorMessage });
}
