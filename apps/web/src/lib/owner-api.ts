import { NextResponse } from 'next/server';
import { getCurrentUser } from './session';

/**
 * Guard for /api/owner/* routes. Returns a NextResponse to short-circuit if
 * unauthorized, otherwise null.
 */
export async function requireOwnerApi(): Promise<NextResponse | null> {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });
  if (u.role !== 'owner') return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  return null;
}
