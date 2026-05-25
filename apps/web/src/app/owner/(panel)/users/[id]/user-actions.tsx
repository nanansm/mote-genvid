'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { TierName } from '@genvid/db';

export function UserAdminActions({
  userId,
  currentTier,
  currentCredits,
  currentFeatureMultiscene,
  currentFeatureDuration15s,
}: {
  userId: string;
  currentTier: TierName;
  currentCredits: number;
  currentFeatureMultiscene: boolean;
  currentFeatureDuration15s: boolean;
}) {
  const router = useRouter();
  const [tier, setTier] = useState<TierName>(currentTier);
  const [credits, setCredits] = useState<number>(currentCredits);
  const [featureMultiscene, setFeatureMultiscene] = useState(currentFeatureMultiscene);
  const [featureDuration15s, setFeatureDuration15s] = useState(currentFeatureDuration15s);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    setMsg(null);
    startTransition(async () => {
      const res = await fetch(`/api/owner/users/${userId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tier, credits, featureMultiscene, featureDuration15s }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMsg(data.error ?? 'Gagal menyimpan');
        return;
      }
      setMsg('Tersimpan.');
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Tier</Label>
          <Select value={tier} onValueChange={(v) => setTier(v as TierName)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">none</SelectItem>
              <SelectItem value="starter">starter</SelectItem>
              <SelectItem value="pro">pro</SelectItem>
              <SelectItem value="business">business</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Kredit</Label>
          <Input
            type="number"
            min={0}
            max={1000}
            value={credits}
            onChange={(e) => setCredits(Number(e.target.value))}
          />
        </div>
      </div>

      {/* Per-user feature flags */}
      <div className="space-y-3 border-t pt-4">
        <FeatureToggle
          label="Aktifkan Multi-scene"
          description="Izinkan user pilih mode Multi (s/d 3 scene)."
          checked={featureMultiscene}
          onChange={setFeatureMultiscene}
        />
        <FeatureToggle
          label="Aktifkan durasi 15 detik"
          description="Munculkan opsi durasi 15s di wizard user."
          checked={featureDuration15s}
          onChange={setFeatureDuration15s}
        />
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Simpan
        </Button>
        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      </div>
    </div>
  );
}

function FeatureToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
          checked ? 'bg-primary' : 'bg-muted',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
            checked ? 'left-[22px]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  );
}
