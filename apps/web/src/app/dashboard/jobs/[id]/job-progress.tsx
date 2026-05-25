'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CheckCircle2,
  Download,
  Lightbulb,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateWIB } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { JobStatus } from '@genvid/db';

interface JobView {
  id: string;
  status: JobStatus;
  finalVideoUrl: string | null;
  r2ExpiresAt: string | null;
  errorMessage: string | null;
  prompt: string;
  hookText: string | null;
  durationSeconds: number;
  isTrial: boolean;
}

const PIPELINE: Array<{ key: JobStatus; label: string }> = [
  { key: 'generating_image', label: 'Gabungin foto kamu' },
  { key: 'generating_video', label: 'Render video motion' },
  { key: 'processing', label: 'Hook overlay & finishing' },
  { key: 'done', label: 'Upload final' },
];

// Tips shown on the RESULT screen (moved off the loading screen).
const RESULT_TIPS: string[] = [
  'Caption pakai 1-2 hashtag relevan + CTA. Jangan kebanyakan tag.',
  'Sound viral cuma bisa ditambahin di aplikasi TikTok setelah download.',
  'Posting jam 7-9 malam WIB biasanya retention tertinggi untuk affiliator.',
];

/**
 * Download behavior (C1): desktop opens the video in a new tab; mobile triggers
 * a file download via the download attribute.
 */
function handleDownload(url: string) {
  const isMobile =
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches));
  if (isMobile) {
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function JobProgress({
  jobId,
  initialStatus,
}: {
  jobId: string;
  initialStatus: JobStatus;
}) {
  const [job, setJob] = useState<JobView | null>(null);

  // Poll job status
  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const res = await fetch(`/api/jobs/${jobId}`, { cache: 'no-store' });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as JobView;
        if (!mounted) return;
        setJob(data);
        if (data.status !== 'done' && data.status !== 'failed') {
          timer = setTimeout(poll, 3000);
        }
      } catch {
        timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, [jobId]);

  const status = job?.status ?? initialStatus;
  const isTerminal = status === 'done' || status === 'failed';

  const order: JobStatus[] = ['queued', ...PIPELINE.map((p) => p.key)];
  const currentIdx = Math.max(0, order.indexOf(status));
  const currentLabel =
    PIPELINE.find((p) => p.key === status)?.label ??
    (status === 'queued' ? 'Mengantri…' : status === 'done' ? 'Selesai!' : 'Gagal');

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {status === 'done'
              ? 'Mantap, videomu siap!'
              : status === 'failed'
                ? 'Yah, gagal'
                : 'Lagi bikin video kamu…'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{currentLabel}</p>
        </div>
        <Badge
          variant={
            status === 'done' ? 'success' : status === 'failed' ? 'destructive' : 'secondary'
          }
        >
          {status === 'done' ? (
            <CheckCircle2 className="mr-1 h-3 w-3" />
          ) : status === 'failed' ? (
            <XCircle className="mr-1 h-3 w-3" />
          ) : (
            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
          )}
          {status}
        </Badge>
      </header>

      {/* Progress (no inaccurate countdown — neutral message instead) */}
      {!isTerminal && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Sedang diproses, biasanya 1–2 menit. Halaman ini update otomatis.
            </div>

            <ol className="space-y-1.5">
              {PIPELINE.map((step, i) => {
                const stepIdx = i + 1;
                const done = stepIdx < currentIdx;
                const active = stepIdx === currentIdx;
                return (
                  <li key={step.key} className="flex items-center gap-3 text-sm">
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]',
                        done && 'bg-primary text-primary-foreground',
                        active && 'bg-muted text-foreground ring-2 ring-primary',
                        !done && !active && 'bg-muted text-muted-foreground',
                      )}
                    >
                      {done ? <CheckCircle2 className="h-3 w-3" /> : i + 1}
                    </span>
                    <span
                      className={cn(
                        active && 'font-medium',
                        done && 'text-muted-foreground line-through',
                      )}
                    >
                      {step.label}
                    </span>
                    {active && <Loader2 className="ml-auto h-3 w-3 animate-spin" />}
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      )}

      {/* Failure */}
      {status === 'failed' && (
        <Card className="border-destructive/40">
          <CardContent className="space-y-2 p-5 text-sm">
            <p>
              <span className="font-semibold text-destructive">Error: </span>
              {job?.errorMessage ?? 'Tidak diketahui'}
            </p>
            <p className="text-muted-foreground">
              Kredit kamu sudah dikembalikan. Coba lagi dengan foto atau instruksi yang berbeda.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/generate">Coba lagi</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Result */}
      {status === 'done' && job?.finalVideoUrl && (
        <>
          <Card>
            <CardContent className="space-y-4 p-5">
              <video
                src={job.finalVideoUrl}
                controls
                playsInline
                className="mx-auto aspect-[9/16] max-h-[70vh] w-auto rounded-lg bg-black"
              />

              {/* Actions: trial = download only; paid = download or schedule */}
              <div className={cn('grid gap-2', !job.isTrial && 'sm:grid-cols-2')}>
                <Button size="lg" onClick={() => handleDownload(job.finalVideoUrl as string)}>
                  <Download className="h-4 w-4" />
                  Download
                </Button>
                {!job.isTrial && (
                  <Button asChild variant="outline" size="lg">
                    <Link href={`/dashboard/jobs/${jobId}/schedule`}>
                      <Calendar className="h-4 w-4" />
                      Jadwalkan
                    </Link>
                  </Button>
                )}
              </div>

              {job.isTrial && (
                <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                  Ini video trial (ada watermark, download saja).{' '}
                  <Link href="/settings/langganan" className="font-medium text-primary underline">
                    Upgrade
                  </Link>{' '}
                  untuk video tanpa watermark + auto-upload.
                </p>
              )}

              <p className="text-xs text-muted-foreground">
                Video tersimpan 3 hari. Download untuk simpan permanen.
                {job.r2ExpiresAt && <> Berakhir: {formatDateWIB(job.r2ExpiresAt)}.</>}
              </p>

              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link href="/dashboard/generate">
                  <Sparkles className="h-4 w-4" />
                  Bikin lagi
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Tips moved here from the loading screen */}
          <Card className="border-amber-300/40 bg-amber-50/40 dark:bg-amber-950/10">
            <CardContent className="space-y-2 p-4 text-sm">
              <div className="flex items-center gap-2 font-medium">
                <Lightbulb className="h-4 w-4 text-amber-500" /> Tips upload
              </div>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {RESULT_TIPS.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
