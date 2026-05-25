import { desc, eq } from 'drizzle-orm';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { tiktokAccounts } from '@genvid/db';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateWIB } from '@/lib/format';
import { ConnectTiktokButton } from './connect-button';

export default async function AkunTiktokPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  const u = await requireOnboardedUser();
  const params = await searchParams;
  const accounts = await db
    .select()
    .from(tiktokAccounts)
    .where(eq(tiktokAccounts.userId, u.id))
    .orderBy(desc(tiktokAccounts.connectedAt));

  return (
    <div className="space-y-6">
      <header>
        <h1>Akun TikTok</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hubungkan akun untuk auto-upload terjadwal. Bisa hubungkan beberapa akun.
        </p>
      </header>

      {params.status === 'connected' && (
        <Card className="border-emerald-300 bg-emerald-50">
          <CardContent className="p-4 text-sm text-emerald-900">
            Akun TikTok berhasil terhubung.
          </CardContent>
        </Card>
      )}
      {params.error && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive">
            Gagal menghubungkan akun: {params.error}
          </CardContent>
        </Card>
      )}

      <ConnectTiktokButton />

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            Belum ada akun TikTok yang dihubungkan.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {accounts.map((a) => (
            <Card key={a.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">@{a.handle}</span>
                    <Badge variant={a.isActive ? 'success' : 'secondary'}>
                      {a.isActive ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {a.followersCount != null && <>Followers: {a.followersCount.toLocaleString('id-ID')} · </>}
                    {a.likesCount != null && <>Likes: {a.likesCount.toLocaleString('id-ID')} · </>}
                    {a.lastSyncedAt && <>Sync: {formatDateWIB(a.lastSyncedAt)}</>}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
