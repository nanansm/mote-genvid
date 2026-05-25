'use client';

import { useState, useTransition } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import type { HookNiche } from '@genvid/db';

interface HookRow {
  id: string;
  niche: HookNiche;
  label: string;
  pattern: string;
  isActive: boolean;
  createdAt: string;
}

const NICHES: HookNiche[] = ['affiliator', 'fnb', 'fashion', 'general'];

export function HooksAdmin({ initial }: { initial: HookRow[] }) {
  const [rows, setRows] = useState<HookRow[]>(initial);
  const [niche, setNiche] = useState<HookNiche>('affiliator');
  const [label, setLabel] = useState('');
  const [pattern, setPattern] = useState('');
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  function create() {
    setErr(null);
    startTransition(async () => {
      const res = await fetch('/api/owner/hooks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ niche, label, pattern }),
      });
      const data = (await res.json().catch(() => ({}))) as { hook?: HookRow; error?: string };
      if (!res.ok || !data.hook) {
        setErr(data.error ?? 'Gagal');
        return;
      }
      setRows((prev) => [data.hook!, ...prev]);
      setLabel('');
      setPattern('');
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await fetch(`/api/owner/hooks/${id}`, { method: 'DELETE' });
      if (res.ok) setRows((prev) => prev.filter((r) => r.id !== id));
    });
  }

  function toggle(id: string, isActive: boolean) {
    startTransition(async () => {
      const res = await fetch(`/api/owner/hooks/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive }),
      });
      if (res.ok)
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isActive } : r)));
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Niche</Label>
              <Select value={niche} onValueChange={(v) => setNiche(v as HookNiche)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NICHES.map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Label</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
            </div>
            <div className="space-y-1.5">
              <Label>Pattern</Label>
              <Input value={pattern} onChange={(e) => setPattern(e.target.value)} maxLength={160} />
            </div>
          </div>
          <Button onClick={create} disabled={pending || !label || !pattern}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Tambah
          </Button>
          {err && <p className="text-sm text-destructive">{err}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="min-w-full text-sm">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Niche</th>
                <th className="px-4 py-3">Label</th>
                <th className="px-4 py-3">Pattern</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-b-0">
                  <td className="px-4 py-3">{r.niche}</td>
                  <td className="px-4 py-3">{r.label}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.pattern}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggle(r.id, !r.isActive)}
                      className="cursor-pointer"
                      type="button"
                    >
                      <Badge variant={r.isActive ? 'success' : 'secondary'}>
                        {r.isActive ? 'aktif' : 'nonaktif'}
                      </Badge>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="icon" variant="ghost" onClick={() => remove(r.id)} aria-label="Hapus">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
