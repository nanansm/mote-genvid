import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import {
  ArrowRight,
  Calendar,
  Clock,
  Coins,
  Image as ImageIcon,
  Palette,
  Sparkles,
} from 'lucide-react';
import { requireOnboardedUser } from '@/lib/session';
import { tierConfig } from '@/lib/credits';
import { db } from '@/lib/db';
import { jobs } from '@genvid/db';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateShort, formatDateWIB } from '@/lib/format';
import { env } from '@/lib/env';
import { TrialClaim } from '@/components/trial-claim';

const STATUS_LABEL: Record<string, string> = {
  queued: 'Mengantri',
  generating_image: 'Bikin gambar',
  generating_video: 'Render video',
  processing: 'Final touches',
  done: 'Selesai',
  failed: 'Gagal',
};

export default async function DashboardPage() {
  const u = await requireOnboardedUser();
  const tier = tierConfig(u.tier);
  const cycleEnd = u.subscriptionExpiresAt;

  const recent = await db
    .select({
      id: jobs.id,
      prompt: jobs.prompt,
      status: jobs.status,
      hookText: jobs.hookText,
      createdAt: jobs.createdAt,
    })
    .from(jobs)
    .where(eq(jobs.userId, u.id))
    .orderBy(desc(jobs.createdAt))
    .limit(3);

  const firstName = u.name.split(' ')[0];
  // Free-trial claim card: new (tier=none) users who haven't verified WhatsApp.
  const showTrialClaim = env().TRIAL_VIDEO_ENABLED && u.tier === 'none' && !u.phoneVerified;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          Halo, {firstName} 👋
        </h1>
        <p className="mt-1 text-muted-foreground">Yuk bikin video, biar TikTok-mu rame.</p>
      </header>

      {showTrialClaim && <TrialClaim initialPhone={u.phone} />}

      {/* Status row */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
              <Coins className="h-3.5 w-3.5" />
              Kredit
            </div>
            <div className="mt-2 text-3xl font-bold tracking-tight">{u.creditsRemaining}</div>
            <p className="mt-1 text-xs text-muted-foreground">1 kredit = 1 video</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              Paket
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold">
                {tier?.label ?? 'Belum aktif'}
              </span>
              <Badge variant={u.subscriptionStatus === 'active' ? 'success' : 'secondary'}>
                {u.subscriptionStatus === 'active'
                  ? 'Aktif'
                  : u.subscriptionStatus === 'expired'
                    ? 'Kedaluwarsa'
                    : 'Belum aktif'}
              </Badge>
            </div>
            {!tier && (
              <Button asChild size="sm" variant="outline" className="mt-3">
                <Link href="/settings/langganan">Pilih paket</Link>
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              Reset siklus
            </div>
            <div className="mt-2 text-lg font-semibold">
              {cycleEnd ? formatDateShort(cycleEnd) : '—'}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Kredit sisa di-reset tiap bulan.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Hero CTA */}
      <Card className="border-primary/40 bg-gradient-to-br from-primary/5 to-transparent">
        <CardContent className="flex flex-col items-start gap-4 p-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-md">
            <h2 className="text-xl font-bold tracking-tight">Bikin video baru</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload foto kamu &amp; produk, AI yang gabungin jadi video 9:16 siap upload.
            </p>
          </div>
          <Button asChild size="lg" disabled={u.creditsRemaining < 1} className="shrink-0">
            <Link href="/dashboard/generate">
              <Sparkles className="h-4 w-4" />
              Mulai Bikin
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* How-to (C4) — quick 4-step guide for new users */}
      <section>
        <h2 className="mb-3 text-base font-semibold">Cara bikin video</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Palette, step: '1', title: 'Pilih style', desc: 'OOTD, Beauty, Promo, atau Custom.' },
            { icon: ImageIcon, step: '2', title: 'Upload foto', desc: 'Min 2 foto: kamu + produk.' },
            { icon: Clock, step: '3', title: 'Atur durasi & hook', desc: 'Pilih 5–15s, tulis hook & voiceover.' },
            { icon: Sparkles, step: '4', title: 'Generate', desc: 'AI bikin video 9:16 siap upload.' },
          ].map(({ icon: Icon, step, title, desc }) => (
            <Card key={step}>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {step}
                  </span>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="text-sm font-semibold">{title}</div>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Recent */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Video terbaru</h2>
          <Button asChild variant="ghost" size="sm">
            <Link href="/dashboard/history">Lihat semua →</Link>
          </Button>
        </div>
        {recent.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Belum ada video — bikin yang pertama yuk!
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {recent.map((j) => (
              <Card key={j.id}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          j.status === 'done'
                            ? 'success'
                            : j.status === 'failed'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {STATUS_LABEL[j.status]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDateWIB(j.createdAt, 'd MMM HH:mm')}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm">{j.prompt}</p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/dashboard/jobs/${j.id}`}>Buka</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
