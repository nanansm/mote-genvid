import Link from 'next/link';
import { requireOnboardedUser } from '@/lib/session';
import { tierConfig } from '@/lib/credits';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatIDR, formatDateShort } from '@/lib/format';

export default async function SettingsPage() {
  const u = await requireOnboardedUser();
  const tier = tierConfig(u.tier);

  return (
    <div className="space-y-8">
      <header>
        <h1>Pengaturan</h1>
        <p className="mt-1 text-muted-foreground">Profil, akun TikTok, dan langganan.</p>
      </header>

      {/* Profil */}
      <Card>
        <CardHeader>
          <CardTitle>Profil</CardTitle>
          <CardDescription>Info akun dari Google.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label="Nama" value={u.name} />
          <Row label="Email" value={u.email} />
          <Row label="Nomor HP" value={u.phone ?? '—'} />
        </CardContent>
      </Card>

      {/* TikTok */}
      <Card>
        <CardHeader>
          <CardTitle>Akun TikTok</CardTitle>
          <CardDescription>
            Hubungkan akun saat kamu mau jadwalkan upload. Tidak perlu sekarang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings/akun-tiktok">Kelola akun TikTok</Link>
          </Button>
        </CardContent>
      </Card>

      {/* Langganan */}
      <Card>
        <CardHeader>
          <CardTitle>Langganan</CardTitle>
          <CardDescription>Paket aktif dan kredit kamu.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <Row
            label="Paket"
            value={
              <span className="flex items-center gap-2">
                {tier?.label ?? 'Belum berlangganan'}
                <Badge variant={u.subscriptionStatus === 'active' ? 'success' : 'secondary'}>
                  {u.subscriptionStatus === 'active'
                    ? 'Aktif'
                    : u.subscriptionStatus === 'expired'
                      ? 'Kedaluwarsa'
                      : 'Belum aktif'}
                </Badge>
              </span>
            }
          />
          {tier && <Row label="Harga" value={`${formatIDR(tier.priceIDR)} / bulan`} />}
          <Row label="Kredit tersisa" value={`${u.creditsRemaining}`} />
          {u.subscriptionExpiresAt && (
            <Row label="Berlaku sampai" value={formatDateShort(u.subscriptionExpiresAt)} />
          )}
          <div className="pt-2">
            <Button asChild>
              <Link href="/settings/langganan">Kelola langganan</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b py-2 last:border-b-0 md:flex-row md:items-center md:justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
