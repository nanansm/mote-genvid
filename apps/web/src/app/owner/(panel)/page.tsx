import { count, sum, eq, desc, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { user, jobs, transactions, tiktokAccounts } from '@genvid/db';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Users as UsersIcon,
  Heart,
  Activity,
  Sparkles,
  TrendingUp,
  DollarSign,
  Clapperboard,
  AtSign,
} from 'lucide-react';
import { formatIDR, formatDateWIB } from '@/lib/format';

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('id-ID');
}

export default async function OwnerOverview() {
  // Parallelize all aggregates for fast render.
  const [
    [usersTotal],
    usersByTier,
    [jobsAgg],
    [revenueAgg],
    [tiktokAgg],
    recentUsers,
    recentJobs,
  ] = await Promise.all([
    db.select({ count: count() }).from(user),
    db.select({ tier: user.tier, count: count() }).from(user).groupBy(user.tier),
    db
      .select({ total: count(), cogsUsd: sum(jobs.costUsd) })
      .from(jobs),
    db
      .select({ totalIDR: sum(transactions.amount) })
      .from(transactions)
      .where(eq(transactions.status, 'paid')),
    db
      .select({
        accounts: count(),
        followers: sum(tiktokAccounts.followersCount),
        likes: sum(tiktokAccounts.likesCount),
      })
      .from(tiktokAccounts)
      .where(eq(tiktokAccounts.isActive, true)),
    db.select().from(user).orderBy(desc(user.createdAt)).limit(5),
    db
      .select({
        id: jobs.id,
        prompt: jobs.prompt,
        status: jobs.status,
        userEmail: user.email,
        createdAt: jobs.createdAt,
      })
      .from(jobs)
      .innerJoin(user, eq(jobs.userId, user.id))
      .orderBy(desc(jobs.createdAt))
      .limit(5),
  ]);

  const totalRevenue = Number(revenueAgg?.totalIDR ?? 0);
  const totalCogsUsd = Number(jobsAgg?.cogsUsd ?? 0);
  const totalFollowers = Number(tiktokAgg?.followers ?? 0);
  const totalLikes = Number(tiktokAgg?.likes ?? 0);
  const totalAccounts = Number(tiktokAgg?.accounts ?? 0);

  const tierMap: Record<string, number> = {};
  for (const row of usersByTier) tierMap[row.tier] = Number(row.count);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">Metrik bisnis &amp; aktivitas Genvid.</p>
      </header>

      {/* Primary KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title="Total User"
          value={formatNumber(Number(usersTotal?.count ?? 0))}
          icon={<UsersIcon className="h-4 w-4" />}
          sub={`${tierMap.starter ?? 0} Starter · ${tierMap.pro ?? 0} Pro · ${tierMap.business ?? 0} Business`}
        />
        <StatCard
          title="Revenue Total"
          value={formatIDR(totalRevenue)}
          icon={<TrendingUp className="h-4 w-4" />}
          sub="dari transaksi lunas"
        />
        <StatCard
          title="Video Dibuat"
          value={formatNumber(Number(jobsAgg?.total ?? 0))}
          icon={<Clapperboard className="h-4 w-4" />}
          sub={`COGS $${totalCogsUsd.toFixed(2)}`}
        />
        <StatCard
          title="Net Margin (≈)"
          value={
            totalRevenue > 0
              ? `${(((totalRevenue - totalCogsUsd * 16500) / totalRevenue) * 100).toFixed(0)}%`
              : '—'
          }
          icon={<DollarSign className="h-4 w-4" />}
          sub="revenue - (COGS × 16500)"
        />
      </section>

      {/* TikTok aggregate */}
      <section>
        <h2 className="mb-3 text-base font-semibold">TikTok yang terhubung</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <StatCard
            title="Total akun"
            value={formatNumber(totalAccounts)}
            icon={<AtSign className="h-4 w-4" />}
          />
          <StatCard
            title="Total followers"
            value={formatNumber(totalFollowers)}
            icon={<UsersIcon className="h-4 w-4" />}
            sub={
              totalAccounts > 0
                ? `rata-rata ${formatNumber(Math.round(totalFollowers / totalAccounts))}/akun`
                : undefined
            }
          />
          <StatCard
            title="Total likes"
            value={formatNumber(totalLikes)}
            icon={<Heart className="h-4 w-4" />}
            sub={
              totalAccounts > 0
                ? `rata-rata ${formatNumber(Math.round(totalLikes / totalAccounts))}/akun`
                : undefined
            }
          />
        </div>
      </section>

      {/* Recent activity */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-semibold">Pendaftaran terbaru</CardTitle>
            <Sparkles className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {recentUsers.length === 0 && (
                <div className="px-6 py-6 text-sm text-muted-foreground">Belum ada user.</div>
              )}
              {recentUsers.map((u) => (
                <div key={u.id} className="flex items-center gap-3 px-6 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{u.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{u.email}</div>
                  </div>
                  <Badge variant="outline">{u.tier}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatDateWIB(u.createdAt, 'd MMM')}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-semibold">Video terbaru</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {recentJobs.length === 0 && (
                <div className="px-6 py-6 text-sm text-muted-foreground">Belum ada job.</div>
              )}
              {recentJobs.map((j) => (
                <div key={j.id} className="flex items-center gap-3 px-6 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{j.prompt}</div>
                    <div className="truncate text-xs text-muted-foreground">{j.userEmail}</div>
                  </div>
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
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
  sub,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  sub?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </CardTitle>
        <span className="text-muted-foreground">{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tracking-tight">{value}</div>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

// Suppress unused (kept import for future use)
void sql;
