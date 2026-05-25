'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Acct {
  id: string;
  handle: string;
}

export function ScheduleForm({ jobId, accounts }: { jobId: string; accounts: Acct[] }) {
  const router = useRouter();
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id ?? '');
  const [caption, setCaption] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Default to "now + 1h" in WIB
  const defaultLocal = useMemo(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    // Format as YYYY-MM-DDTHH:mm in WIB
    const tz = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => tz.find((p) => p.type === t)?.value ?? '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  }, []);
  const [scheduledLocal, setScheduledLocal] = useState(defaultLocal);

  // Max 3 days ahead — for `max` attribute on input.
  const maxLocal = useMemo(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 - 60 * 60 * 1000);
    const tz = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => tz.find((p) => p.type === t)?.value ?? '00';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jobId,
          tiktokAccountId: accountId,
          caption,
          scheduledWib: scheduledLocal, // YYYY-MM-DDTHH:mm interpreted as WIB
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Gagal menjadwalkan');
        return;
      }
      router.push(`/dashboard/jobs/${jobId}?scheduled=1`);
    });
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Akun TikTok</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    @{a.handle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="caption">Caption</Label>
            <Textarea
              id="caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={2200}
              placeholder="Tulis caption + hashtag…"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="scheduled">Tanggal & jam (WIB)</Label>
            <Input
              id="scheduled"
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              max={maxLocal}
              required
            />
            <p className="text-xs text-muted-foreground">Maksimal 3 hari ke depan, dalam WIB.</p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="submit" disabled={pending || !accountId} className="w-full" size="lg">
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            Jadwalkan
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
