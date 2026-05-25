import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { tiktokAccounts } from '@genvid/db';
import { completeTiktokOAuth } from '@/lib/repliz';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state'); // userId
  const error = url.searchParams.get('error');

  if (error) {
    return NextResponse.redirect(new URL(`/settings/akun-tiktok?error=${error}`, req.url));
  }
  if (!code || !state) {
    return NextResponse.redirect(new URL('/settings/akun-tiktok?error=missing_code', req.url));
  }

  try {
    const account = await completeTiktokOAuth({ code, state });

    // Upsert by provider account id.
    const [existing] = await db
      .select()
      .from(tiktokAccounts)
      .where(eq(tiktokAccounts.providerAccountId, account.providerAccountId))
      .limit(1);

    if (existing) {
      await db
        .update(tiktokAccounts)
        .set({
          userId: state,
          handle: account.handle,
          displayName: account.displayName,
          followersCount: account.followersCount ?? null,
          likesCount: account.likesCount ?? null,
          lastSyncedAt: new Date(),
          isActive: true,
        })
        .where(eq(tiktokAccounts.id, existing.id));
    } else {
      await db.insert(tiktokAccounts).values({
        userId: state,
        providerAccountId: account.providerAccountId,
        handle: account.handle,
        displayName: account.displayName,
        followersCount: account.followersCount ?? null,
        likesCount: account.likesCount ?? null,
        lastSyncedAt: new Date(),
        isActive: true,
      });
    }

    return NextResponse.redirect(new URL('/settings/akun-tiktok?status=connected', req.url));
  } catch (err) {
    console.error('[tiktok callback] failed:', err);
    return NextResponse.redirect(new URL('/settings/akun-tiktok?error=connect_failed', req.url));
  }
}
