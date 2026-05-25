import { notFound } from 'next/navigation';
import { eq, desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { user, tiktokAccounts, jobs, transactions } from '@genvid/db';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateWIB, formatIDR } from '@/lib/format';
import { UserAdminActions } from './user-actions';

export default async function OwnerUserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [u] = await db.select().from(user).where(eq(user.id, id)).limit(1);
  if (!u) notFound();

  const [accounts, recentJobs, txs] = await Promise.all([
    db.select().from(tiktokAccounts).where(eq(tiktokAccounts.userId, id)),
    db.select().from(jobs).where(eq(jobs.userId, id)).orderBy(desc(jobs.createdAt)).limit(10),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, id))
      .orderBy(desc(transactions.createdAt))
      .limit(10),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <h1>{u.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {u.email} · {u.phone ?? 'belum isi HP'}
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Langganan &amp; fitur</CardTitle>
          <CardDescription>Override manual + feature flag per user.</CardDescription>
        </CardHeader>
        <CardContent>
          <UserAdminActions
            userId={u.id}
            currentTier={u.tier}
            currentCredits={u.creditsRemaining}
            currentFeatureMultiscene={u.featureMultiscene}
            currentFeatureDuration15s={u.featureDuration15s}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Akun TikTok</CardTitle>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada akun terhubung.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between">
                  <span>
                    @{a.handle} · {a.followersCount?.toLocaleString('id-ID') ?? '—'} followers ·{' '}
                    {a.likesCount?.toLocaleString('id-ID') ?? '—'} likes
                  </span>
                  <Badge variant={a.isActive ? 'success' : 'secondary'}>
                    {a.isActive ? 'aktif' : 'nonaktif'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>10 video terakhir</CardTitle>
        </CardHeader>
        <CardContent>
          {recentJobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada video.</p>
          ) : (
            <ul className="divide-y text-sm">
              {recentJobs.map((j) => (
                <li key={j.id} className="flex items-center justify-between py-2">
                  <span className="truncate">{j.prompt.slice(0, 80)}</span>
                  <Badge
                    variant={
                      j.status === 'done'
                        ? 'success'
                        : j.status === 'failed'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {j.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>10 transaksi terakhir</CardTitle>
        </CardHeader>
        <CardContent>
          {txs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada transaksi.</p>
          ) : (
            <ul className="divide-y text-sm">
              {txs.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2">
                  <span>
                    {t.tier} · {formatIDR(t.amount)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateWIB(t.createdAt)} · {t.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
