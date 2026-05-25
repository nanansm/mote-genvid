import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { jobs } from '@genvid/db';
import { getCurrentUser } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const { id } = await ctx.params;
  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, u.id)))
    .limit(1);

  if (!job) return NextResponse.json({ error: 'Tidak ditemukan' }, { status: 404 });

  return NextResponse.json({
    id: job.id,
    status: job.status,
    prompt: job.prompt,
    hookText: job.hookText,
    sceneMode: job.sceneMode,
    durationSeconds: job.durationSeconds,
    isTrial: job.isTrial,
    finalVideoUrl: job.finalVideoUrl,
    r2ExpiresAt: job.r2ExpiresAt,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  });
}
