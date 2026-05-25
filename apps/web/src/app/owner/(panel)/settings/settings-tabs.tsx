'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Save, ShieldCheck, ShieldOff, TestTube2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Category = 'smtp' | 'r2' | 'ipaymu' | 'falai' | 'repliz';

interface SettingsState {
  category: Category;
  enabled: boolean;
  storedConfig: Record<string, unknown> | null;
  effectiveSource: 'database' | 'environment';
  effectiveMasked: Record<string, unknown>;
  lastTestedAt: string | null;
  lastTestStatus: 'success' | 'failed' | null;
  lastTestError: string | null;
}

interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'password' | 'number' | 'select' | 'switch';
  options?: string[];
  placeholder?: string;
  help?: string;
  secret?: boolean;
}

const CATEGORIES: Array<{
  id: Category;
  title: string;
  description: string;
  fields: FieldDef[];
  testable: boolean;
}> = [
  {
    id: 'smtp',
    title: 'SMTP Email',
    description: 'Verifikasi email + reset password + notifikasi system.',
    fields: [
      { key: 'host', label: 'Host', placeholder: 'smtp.gmail.com' },
      { key: 'port', label: 'Port', type: 'number', placeholder: '587' },
      { key: 'secure', label: 'TLS langsung (port 465)', type: 'switch' },
      { key: 'user', label: 'Username', placeholder: 'user@gmail.com' },
      { key: 'pass', label: 'Password / App Password', type: 'password', secret: true },
      { key: 'fromName', label: 'From name', placeholder: 'Genvid Motekreatif' },
      { key: 'fromEmail', label: 'From email', placeholder: 'no-reply@motekreatif.com' },
    ],
    testable: true,
  },
  {
    id: 'r2',
    title: 'Cloudflare R2 Storage',
    description: 'Penyimpanan final video & cleanup harian.',
    fields: [
      { key: 'accountId', label: 'Account ID' },
      { key: 'accessKeyId', label: 'Access Key ID' },
      { key: 'secretAccessKey', label: 'Secret Access Key', type: 'password', secret: true },
      { key: 'bucket', label: 'Bucket name', placeholder: 'genvid' },
      { key: 'publicUrl', label: 'Public URL', placeholder: 'https://genvid-cdn.motekreatif.com' },
      { key: 'retentionDays', label: 'Retention days', type: 'number', placeholder: '4' },
    ],
    testable: false,
  },
  {
    id: 'ipaymu',
    title: 'iPaymu Payment',
    description: 'Subscription tier (Starter / Pro / Business).',
    fields: [
      { key: 'mode', label: 'Mode', type: 'select', options: ['sandbox', 'production'] },
      { key: 'va', label: 'Virtual Account (VA)' },
      { key: 'apiKey', label: 'API Key', type: 'password', secret: true },
      { key: 'callbackUrl', label: 'Callback URL' },
    ],
    testable: true,
  },
  {
    id: 'falai',
    title: 'fal.ai (AI Generation)',
    description: 'Image generation + Kling video.',
    fields: [
      { key: 'apiKey', label: 'API Key', type: 'password', secret: true },
      { key: 'imageModel', label: 'Image model', placeholder: 'fal-ai/flux-2-pro' },
      {
        key: 'videoModel',
        label: 'Video model',
        placeholder: 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video',
      },
    ],
    testable: false,
  },
  {
    id: 'repliz',
    title: 'Repliz (TikTok Publishing)',
    description: 'OAuth + scheduling auto-upload.',
    fields: [
      { key: 'baseUrl', label: 'Base URL', placeholder: 'https://api.repliz.com' },
      { key: 'apiKey', label: 'API Key (Bearer)', type: 'password', secret: true },
      { key: 'username', label: 'Username (Basic auth)' },
      { key: 'password', label: 'Password (Basic auth)', type: 'password', secret: true },
      { key: 'defaultAccountId', label: 'Default Account ID' },
    ],
    testable: true,
  },
];

export function SettingsTabs() {
  const [active, setActive] = useState<Category>('smtp');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setActive(c.id)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm transition-colors',
              active === c.id
                ? 'bg-background font-medium text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {c.title}
          </button>
        ))}
      </div>
      {CATEGORIES.map((c) =>
        active === c.id ? <CategoryPanel key={c.id} def={c} /> : null,
      )}
    </div>
  );
}

function CategoryPanel({
  def,
}: {
  def: (typeof CATEGORIES)[number];
}) {
  const [state, setState] = useState<SettingsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function load() {
    setLoading(true);
    setMessage(null);
    const res = await fetch(`/api/owner/settings/${def.id}`, { cache: 'no-store' });
    if (!res.ok) {
      setLoading(false);
      setMessage({ kind: 'err', text: 'Gagal memuat' });
      return;
    }
    const data = (await res.json()) as SettingsState;
    setState(data);
    setEnabled(data.enabled);
    setForm({ ...(data.storedConfig ?? data.effectiveMasked ?? {}) });
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [def.id]);

  async function save() {
    setSaving(true);
    setMessage(null);
    const res = await fetch(`/api/owner/settings/${def.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled, config: form }),
    });
    setSaving(false);
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setMessage({ kind: 'err', text: d.error ?? 'Gagal menyimpan' });
      return;
    }
    setMessage({ kind: 'ok', text: 'Tersimpan' });
    void load();
  }

  async function reset() {
    if (!confirm('Hapus override DB? Sistem akan kembali pakai env.')) return;
    setResetting(true);
    setMessage(null);
    const res = await fetch(`/api/owner/settings/${def.id}`, { method: 'DELETE' });
    setResetting(false);
    if (!res.ok) {
      setMessage({ kind: 'err', text: 'Gagal reset' });
      return;
    }
    setMessage({ kind: 'ok', text: 'Direset ke env' });
    void load();
  }

  async function test() {
    setTesting(true);
    setMessage(null);
    const res = await fetch(`/api/owner/settings/${def.id}/test`, { method: 'POST' });
    setTesting(false);
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      error?: string | null;
    };
    if (data.status === 'success') {
      setMessage({ kind: 'ok', text: 'Test berhasil' });
    } else {
      setMessage({ kind: 'err', text: data.error ?? 'Test gagal' });
    }
    void load();
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center p-12 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memuat…
        </CardContent>
      </Card>
    );
  }
  if (!state) return null;

  return (
    <Card>
      <CardContent className="space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{def.title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{def.description}</p>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs">
            <Badge variant={state.effectiveSource === 'database' ? 'default' : 'outline'}>
              source: {state.effectiveSource}
            </Badge>
            {state.lastTestedAt && (
              <span
                className={cn(
                  'text-xs',
                  state.lastTestStatus === 'success' ? 'text-emerald-600' : 'text-destructive',
                )}
              >
                last test: {state.lastTestStatus} ·{' '}
                {new Date(state.lastTestedAt).toLocaleString('id-ID')}
              </span>
            )}
          </div>
        </div>

        {/* Enable toggle */}
        <label className="flex items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4"
          />
          <span className="font-medium">Aktifkan override DB</span>
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            {enabled ? <ShieldCheck className="h-3 w-3" /> : <ShieldOff className="h-3 w-3" />}
            {enabled ? 'pakai nilai DB' : 'pakai env'}
          </span>
        </label>

        {/* Fields */}
        <div className="grid gap-4 md:grid-cols-2">
          {def.fields.map((f) => (
            <Field
              key={f.key}
              field={f}
              value={form[f.key]}
              onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
            />
          ))}
        </div>

        {message && (
          <p
            className={cn(
              'text-sm',
              message.kind === 'ok' ? 'text-emerald-600' : 'text-destructive',
            )}
          >
            {message.text}
          </p>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Simpan
          </Button>
          {def.testable && (
            <Button onClick={test} variant="outline" disabled={testing}>
              {testing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <TestTube2 className="h-4 w-4" />
              )}
              Test
            </Button>
          )}
          <Button onClick={reset} variant="ghost" disabled={resetting}>
            {resetting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Reset (env)
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  field,
  value,
  onChange,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (field.type === 'switch') {
    return (
      <label className="col-span-2 flex items-center gap-2 text-sm md:col-span-1">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4"
        />
        <span>{field.label}</span>
      </label>
    );
  }
  if (field.type === 'select') {
    return (
      <div className="space-y-1.5">
        <Label>{field.label}</Label>
        <select
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">—</option>
          {field.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (field.type === 'number') {
    return (
      <div className="space-y-1.5">
        <Label>{field.label}</Label>
        <Input
          type="number"
          value={typeof value === 'number' ? value : (value as string) ?? ''}
          onChange={(e) =>
            onChange(e.target.value === '' ? undefined : Number(e.target.value))
          }
          placeholder={field.placeholder}
        />
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label>{field.label}</Label>
      <Input
        type={field.type === 'password' ? 'password' : 'text'}
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder}
        autoComplete="off"
      />
      {field.help && <p className="text-xs text-muted-foreground">{field.help}</p>}
    </div>
  );
}
