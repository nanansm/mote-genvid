import { NextResponse } from 'next/server';
import { pingDb } from '@/lib/db';

/**
 * Health endpoint — PRD §11.8.
 * Returns 200 only when DB is reachable. Used by Easypanel healthcheck and the
 * internal KeepAlive ping.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const ok = await pingDb();
  if (!ok) {
    return NextResponse.json({ status: 'unhealthy', db: 'down' }, { status: 503 });
  }
  return NextResponse.json({ status: 'ok', db: 'up', ts: new Date().toISOString() });
}
