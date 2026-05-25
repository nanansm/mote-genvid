import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { jobs, tiktokAccounts } from '@genvid/db';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScheduleForm } from './schedule-form';

export default async function SchedulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const u = await requireOnboardedUser();
  const { id } = await params;

  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, u.id)))
    .limit(1);
  if (!job) notFound();
  if (job.status !== 'done' || !job.finalVideoUrl) {
    return (
      <Card>
        <CardContent className="p-6 text-sm">
          Video belum siap. Tunggu sampai status <strong>Selesai</strong>.{' '}
          <Link className="underline" href={`/dashboard/jobs/${id}`}>
            Kembali
          </Link>
        </CardContent>
      </Card>
    );
  }

  const accounts = await db
    .select()
    .from(tiktokAccounts)
    .where(and(eq(tiktokAccounts.userId, u.id), eq(tiktokAccounts.isActive, true)));

  if (accounts.length === 0) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <h2 className="text-lg">Hubungkan akun TikTok dulu</h2>
          <p className="text-sm text-muted-foreground">
            Untuk auto-upload, kamu perlu hubungkan setidaknya 1 akun TikTok.
          </p>
          <Button asChild>
            <Link href="/settings/akun-tiktok">Hubungkan akun</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1>Jadwalkan Upload</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Maksimal 3 hari ke depan. Auto-upload tidak bisa pakai sound viral atau link produk
          (keterbatasan API TikTok).
        </p>
      </header>
      <ScheduleForm
        jobId={job.id}
        accounts={accounts.map((a) => ({ id: a.id, handle: a.handle }))}
      />
    </div>
  );
}
