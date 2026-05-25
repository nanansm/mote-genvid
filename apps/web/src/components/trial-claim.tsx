'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Gift, Loader2, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Free-trial claim: verify the user's WhatsApp number via OTP, then the server
 * grants 1 trial credit (once per phone number).
 */
export function TrialClaim({ initialPhone }: { initialPhone: string | null }) {
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send() {
    setError(null);
    setInfo(null);
    startTransition(async () => {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal mengirim OTP');
        return;
      }
      setSent(true);
      setInfo('Kode OTP dikirim ke WhatsApp kamu. Cek pesan masuk.');
    });
  }

  function verify() {
    setError(null);
    setInfo(null);
    startTransition(async () => {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone, code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        trialGranted?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? 'Verifikasi gagal');
        return;
      }
      setInfo(
        data.trialGranted
          ? 'Berhasil! 1 video gratis sudah masuk. Yuk bikin video.'
          : 'Nomor terverifikasi.',
      );
      router.refresh();
    });
  }

  return (
    <Card className="border-primary/40 bg-gradient-to-br from-primary/5 to-transparent">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight">Coba 1 video gratis</h2>
            <p className="text-sm text-muted-foreground">
              Verifikasi nomor WhatsApp kamu untuk klaim 1 video trial (5 detik). Gratis, tanpa
              kartu.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="trial-phone">Nomor WhatsApp</Label>
          <Input
            id="trial-phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="08123456789"
            disabled={sent || pending}
          />
        </div>

        {sent && (
          <div className="space-y-2">
            <Label htmlFor="trial-otp">Kode OTP (6 digit)</Label>
            <Input
              id="trial-otp"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
            />
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
        {info && <p className="text-sm text-primary">{info}</p>}

        <div className="flex flex-wrap items-center gap-2">
          {!sent ? (
            <Button onClick={send} disabled={pending || phone.trim().length < 8}>
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MessageCircle className="h-4 w-4" />
              )}
              Kirim OTP WhatsApp
            </Button>
          ) : (
            <>
              <Button onClick={verify} disabled={pending || code.length !== 6}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                Verifikasi
              </Button>
              <Button
                variant="ghost"
                onClick={send}
                disabled={pending}
                className="text-muted-foreground"
              >
                Kirim ulang
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
