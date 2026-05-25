import { desc, eq } from 'drizzle-orm';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { transactions } from '@genvid/db';
import { tierConfig, tierCatalog } from '@/lib/credits';
import { formatIDR, formatDateWIB } from '@/lib/format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TierPicker } from './tier-picker';

const TRANSACTION_LABEL: Record<string, string> = {
  pending: 'Menunggu',
  paid: 'Lunas',
  failed: 'Gagal',
  expired: 'Kedaluwarsa',
};

export default async function LangganannPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; ref?: string }>;
}) {
  const u = await requireOnboardedUser();
  const params = await searchParams;
  const currentTier = tierConfig(u.tier);
  const catalog = tierCatalog();

  const history = await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, u.id))
    .orderBy(desc(transactions.createdAt))
    .limit(20);

  return (
    <div className="space-y-8">
      <header>
        <h1>Langganan</h1>
        <p className="mt-1 text-muted-foreground">
          Kelola paket kamu. Pembayaran via iPaymu (terbuka di tab baru).
        </p>
      </header>

      {params.status === 'paid' && (
        <Card className="border-emerald-300 bg-emerald-50">
          <CardContent className="p-4 text-sm text-emerald-900">
            Pembayaran sedang diverifikasi. Halaman akan auto-update setelah konfirmasi.
          </CardContent>
        </Card>
      )}
      {params.status === 'cancel' && (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            Pembayaran dibatalkan. Tidak ada perubahan.
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Paket aktif</CardTitle>
          <CardDescription>
            {currentTier
              ? `${currentTier.label} · ${formatIDR(currentTier.priceIDR)}/bulan`
              : 'Belum berlangganan'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Status</span>
            <Badge variant={u.subscriptionStatus === 'active' ? 'success' : 'secondary'}>
              {u.subscriptionStatus === 'active'
                ? 'Aktif'
                : u.subscriptionStatus === 'expired'
                  ? 'Kedaluwarsa'
                  : 'Belum aktif'}
            </Badge>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Kredit tersisa</span>
            <span>{u.creditsRemaining}</span>
          </div>
          {u.subscriptionExpiresAt && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Berlaku sampai</span>
              <span>{formatDateWIB(u.subscriptionExpiresAt)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <section>
        <h2 className="mb-3 text-lg">{currentTier ? 'Ganti paket' : 'Pilih paket'}</h2>
        <TierPicker tiers={catalog} currentTier={u.tier} />
      </section>

      <section>
        <h2 className="mb-3 text-lg">Riwayat pembayaran</h2>
        {history.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Belum ada transaksi.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {history.map((t) => (
              <Card key={t.id}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <div className="text-sm font-medium">
                      {tierConfig(t.tier)?.label ?? t.tier} · {formatIDR(t.amount)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateWIB(t.createdAt)}
                    </div>
                  </div>
                  <Badge
                    variant={
                      t.status === 'paid'
                        ? 'success'
                        : t.status === 'failed' || t.status === 'expired'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {TRANSACTION_LABEL[t.status]}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
