'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatIDR } from '@/lib/format';
import type { TierConfig } from '@/lib/credits';
import type { TierName } from '@genvid/db';

export function TierPicker({
  tiers,
  currentTier,
}: {
  tiers: TierConfig[];
  currentTier: TierName;
}) {
  const [pending, startTransition] = useTransition();
  const [submittingTier, setSubmittingTier] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pickTier(tier: 'starter' | 'pro' | 'business') {
    setError(null);
    setSubmittingTier(tier);
    startTransition(async () => {
      const res = await fetch('/api/payment/ipaymu/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tier }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      setSubmittingTier(null);
      if (!res.ok || !data.url) {
        setError(data.error ?? 'Gagal memulai pembayaran');
        return;
      }
      // PRD §10: open iPaymu in NEW TAB.
      window.open(data.url, '_blank', 'noopener,noreferrer');
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        {tiers.map((t) => {
          const isCurrent = currentTier === t.id;
          return (
            <Card key={t.id} className={isCurrent ? 'border-foreground' : undefined}>
              <CardContent className="p-5">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-base font-semibold">{t.label}</h3>
                  {isCurrent && (
                    <span className="rounded-full bg-foreground px-2 py-0.5 text-xs text-background">
                      Aktif
                    </span>
                  )}
                </div>
                <div className="mb-3 text-2xl font-semibold">
                  {formatIDR(t.priceIDR)}
                  <span className="text-sm font-normal text-muted-foreground">/bln</span>
                </div>
                <ul className="mb-4 space-y-1 text-sm text-muted-foreground">
                  <li>{t.credits} video / bulan</li>
                  <li>{t.allowsMultiScene ? 'Single + multi-scene' : 'Single only'}</li>
                </ul>
                <Button
                  onClick={() => pickTier(t.id)}
                  disabled={pending}
                  className="w-full"
                  variant={isCurrent ? 'outline' : 'default'}
                >
                  {submittingTier === t.id && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isCurrent ? 'Perpanjang' : `Pilih ${t.label}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        Setelah klik, pembayaran iPaymu akan terbuka di tab baru. Selesaikan pembayaran lalu kembali
        ke sini — paket otomatis aktif setelah dikonfirmasi.
      </p>
    </div>
  );
}
