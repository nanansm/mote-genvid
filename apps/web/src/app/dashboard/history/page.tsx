import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { jobs } from '@genvid/db';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateWIB } from '@/lib/format';

const STATUS_LABEL: Record<string, string> = {
  queued: 'Mengantri',
  generating_image: 'Membuat gambar',
  generating_video: 'Membuat video',
  processing: 'Memproses',
  done: 'Selesai',
  failed: 'Gagal',
};

export default async function HistoryPage() {
  const u = await requireOnboardedUser();
  const list = await db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, u.id))
    .orderBy(desc(jobs.createdAt))
    .limit(50);

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1>Riwayat</h1>
          <p className="mt-1 text-sm text-muted-foreground">50 video terakhir kamu.</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/generate">Buat baru</Link>
        </Button>
      </header>

      {list.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            Belum ada video.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {list.map((j) => (
            <Card key={j.id}>
              <CardContent className="flex items-center gap-4 p-4">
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
                      {formatDateWIB(j.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm">{j.prompt}</p>
                  {j.hookText && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      Hook: {j.hookText}
                    </p>
                  )}
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/dashboard/jobs/${j.id}`}>Buka</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
