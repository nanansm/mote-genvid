import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { jobs, schedules, tiktokAccounts } from '@genvid/db';
import { getCurrentUser } from '@/lib/session';
import { wibToUtc, validateScheduleWindow } from '@/lib/wib';
import { schedulePost } from '@/lib/repliz';

export const runtime = 'nodejs';

const schema = z.object({
  jobId: z.string().uuid(),
  tiktokAccountId: z.string().uuid(),
  caption: z.string().trim().max(2200).default(''),
  scheduledWib: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
});

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data tidak valid' }, { status: 400 });
  }

  // Verify job belongs to user + is done.
  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, parsed.data.jobId), eq(jobs.userId, u.id)))
    .limit(1);
  if (!job) return NextResponse.json({ error: 'Job tidak ditemukan' }, { status: 404 });
  if (job.status !== 'done' || !job.finalVideoUrl) {
    return NextResponse.json({ error: 'Video belum siap' }, { status: 400 });
  }
  if (job.isTrial) {
    return NextResponse.json(
      { error: 'Video trial hanya bisa di-download, tidak bisa dijadwalkan. Upgrade dulu.' },
      { status: 403 },
    );
  }

  // Verify account belongs to user.
  const [acct] = await db
    .select()
    .from(tiktokAccounts)
    .where(and(eq(tiktokAccounts.id, parsed.data.tiktokAccountId), eq(tiktokAccounts.userId, u.id)))
    .limit(1);
  if (!acct) return NextResponse.json({ error: 'Akun TikTok tidak valid' }, { status: 400 });

  // WIB → UTC + validate window
  const scheduledUtc = wibToUtc(parsed.data.scheduledWib);
  const windowError = validateScheduleWindow(scheduledUtc);
  if (windowError) return NextResponse.json({ error: windowError }, { status: 400 });

  // Push to Repliz first; only persist schedule if Repliz accepts.
  let replizScheduleId: string | null = null;
  try {
    const res = await schedulePost({
      providerAccountId: acct.providerAccountId,
      videoUrl: job.finalVideoUrl,
      caption: parsed.data.caption,
      scheduledAtUtc: scheduledUtc.toISOString(),
    });
    replizScheduleId = res.scheduleId;
  } catch (err) {
    console.error('[schedules] repliz failed:', err);
    return NextResponse.json(
      { error: 'Gagal kirim ke penjadwal. Coba lagi atau hubungi admin.' },
      { status: 502 },
    );
  }

  const [created] = await db
    .insert(schedules)
    .values({
      jobId: job.id,
      tiktokAccountId: acct.id,
      caption: parsed.data.caption,
      scheduledAtWib: new Date(parsed.data.scheduledWib),
      scheduledAtUtc: scheduledUtc,
      replizScheduleId,
      status: 'scheduled',
    })
    .returning({ id: schedules.id });

  return NextResponse.json({ id: created?.id });
}
