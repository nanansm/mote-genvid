import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/session';
import { startTiktokOAuth } from '@/lib/repliz';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

export async function POST() {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });
  if (!u.phone) return NextResponse.json({ error: 'Lengkapi profil dulu' }, { status: 403 });

  const e = env();
  const redirectUri = `${e.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}/api/tiktok/callback`;

  try {
    const { url } = await startTiktokOAuth({ state: u.id, redirectUri });
    return NextResponse.json({ url });
  } catch (err) {
    console.error('[tiktok connect] failed:', err);
    return NextResponse.json(
      { error: 'Repliz belum dikonfigurasi atau tidak tersedia' },
      { status: 503 },
    );
  }
}
