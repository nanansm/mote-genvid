'use client';

import { useTransition, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ConnectTiktokButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onClick() {
    setError(null);
    startTransition(async () => {
      const res = await fetch('/api/tiktok/connect', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? 'Gagal memulai koneksi');
        return;
      }
      window.location.href = data.url;
    });
  }

  return (
    <div>
      <Button onClick={onClick} disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Hubungkan akun TikTok
      </Button>
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
