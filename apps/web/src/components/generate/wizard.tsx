'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Loader2, Mic, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  STYLE_PRESETS,
  PRESET_ORDER,
  type StylePresetId,
  type StylePreset,
} from '@/lib/style-presets';
import { EMPTY_SLOT, PhotoSlot, type SlotState } from './photo-slot';
import { StepProgress } from './step-progress';

interface HookTemplate {
  id: string;
  niche: string;
  label: string;
  pattern: string;
}

interface Props {
  hooks: HookTemplate[];
  /** Owner-enabled per-user flags. Hidden by default. */
  allowMultiScene: boolean;
  allowDuration15s: boolean;
  /** Trial video: locked to 5s / single scene / download-only. */
  trial?: boolean;
  creditsRemaining: number;
}

const NICHE_LABEL: Record<string, string> = {
  affiliator: 'Affiliator',
  fnb: 'F&B',
  fashion: 'Fashion',
  general: 'Umum',
};
// Preferred display order for grouped hook dropdown; unknown niches appended after.
const NICHE_ORDER = ['affiliator', 'fnb', 'fashion', 'general'];

const TOTAL_STEPS = 5;
type Step = 1 | 2 | 3 | 4 | 5;
type VoiceGender = 'female' | 'male';

// Approx speaking rate ~3 words/sec.
const WORDS_PER_SECOND = 3;

function hasBraces(text: string): boolean {
  return /[{}]/.test(text);
}
function extractPlaceholders(text: string): string[] {
  return Array.from(text.matchAll(/\{([^}]*)\}/g), (m) => m[1]?.trim() || '').filter(Boolean);
}
function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function GenerateWizard({
  hooks,
  allowMultiScene,
  allowDuration15s,
  trial = false,
  creditsRemaining,
}: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [style, setStyle] = useState<StylePresetId | null>(null);
  const [slots, setSlots] = useState<SlotState[]>(Array.from({ length: 5 }, () => EMPTY_SLOT));
  const [instruction, setInstruction] = useState('');
  const [hookTemplateId, setHookTemplateId] = useState<string>('');
  const [hookText, setHookText] = useState('');
  const [sceneMode, setSceneMode] = useState<'single' | 'multi'>('single');
  const [duration, setDuration] = useState<5 | 10 | 15>(trial ? 5 : 10);
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(false);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('female');
  const [voiceoverScript, setVoiceoverScript] = useState('');
  const [submitting, startSubmit] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const preset: StylePreset | null = style ? STYLE_PRESETS[style] : null;
  const visibleSlots = preset?.slots ?? [];

  // Duration options: trial locked to 5s; else owner flag adds 15s (5/10 default).
  const durationOptions: Array<5 | 10 | 15> = trial
    ? [5]
    : allowDuration15s
      ? [5, 10, 15]
      : [5, 10];

  const slotsValid = useMemo(() => {
    if (!preset) return false;
    return preset.slots.every((slot, i) => (slot.required ? !!slots[i]?.url : true));
  }, [preset, slots]);

  const filledSlotsCount = useMemo(() => slots.filter((s) => s.url).length, [slots]);

  // Hooks grouped by niche for the Step 4 dropdown (known niches first).
  const hookGroups = useMemo(() => {
    const byNiche = new Map<string, HookTemplate[]>();
    for (const h of hooks) {
      const list = byNiche.get(h.niche);
      if (list) list.push(h);
      else byNiche.set(h.niche, [h]);
    }
    const niches = [
      ...NICHE_ORDER.filter((n) => byNiche.has(n)),
      ...[...byNiche.keys()].filter((n) => !NICHE_ORDER.includes(n)),
    ];
    return niches.map((n) => ({
      niche: n,
      label: NICHE_LABEL[n] ?? n,
      items: byNiche.get(n) ?? [],
    }));
  }, [hooks]);

  // Step 2 slots split: required ones primary, optional ones secondary.
  const indexedSlots = useMemo(
    () => visibleSlots.map((slot, i) => ({ slot, i })),
    [visibleSlots],
  );
  const requiredSlots = indexedSlots.filter(({ slot }) => slot.required);
  const optionalSlots = indexedSlots.filter(({ slot }) => !slot.required);

  // Hook validity: must be non-empty and have no unresolved {placeholder}.
  const hookPlaceholders = useMemo(() => extractPlaceholders(hookText), [hookText]);
  const hookHasBraces = hasBraces(hookText);
  const hookValid = hookText.trim().length > 0 && !hookHasBraces;

  // Voiceover word budget + warning.
  const wordLimit = duration * WORDS_PER_SECOND;
  const voWords = countWords(voiceoverScript);
  const voOverLimit = voiceoverEnabled && voWords > wordLimit;
  const voValid = !voiceoverEnabled || voiceoverScript.trim().length > 0;

  function pickStyle(id: StylePresetId) {
    setStyle(id);
    setSlots(Array.from({ length: 5 }, () => EMPTY_SLOT));
    setInstruction(STYLE_PRESETS[id].instructionTemplate);
  }

  function pickHook(id: string) {
    setHookTemplateId(id);
    const tmpl = hooks.find((h) => h.id === id);
    if (tmpl) setHookText(tmpl.pattern);
  }

  function canAdvance(): boolean {
    if (step === 1) return style !== null;
    if (step === 2) return slotsValid && instruction.trim().length >= 20 && filledSlotsCount >= 2;
    if (step === 3) return true; // duration always set, mode defaults to single
    if (step === 4) return hookValid && voValid;
    return true;
  }

  const canGenerate = hookValid && voValid && creditsRemaining >= 1;

  function next() {
    if (!canAdvance()) return;
    if (step < TOTAL_STEPS) setStep((step + 1) as Step);
  }
  function back() {
    if (step > 1) setStep((step - 1) as Step);
  }

  async function submit() {
    setSubmitError(null);
    const refUrls = slots.filter((s) => s.url).map((s) => s.url as string);
    if (refUrls.length < 2) {
      setSubmitError('Upload minimal 2 foto referensi');
      return;
    }
    if (!hookValid) {
      setSubmitError('Lengkapi hook dulu (jangan ada tanda kurung { })');
      return;
    }
    startSubmit(async () => {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style,
          instructionPrompt: instruction.trim(),
          referenceImageUrls: refUrls,
          hookTemplateId: hookTemplateId || null,
          hookText: hookText.trim(),
          sceneMode,
          durationSeconds: duration,
          voiceoverEnabled,
          voiceGender: voiceoverEnabled ? voiceGender : undefined,
          voiceoverScript: voiceoverEnabled ? voiceoverScript.trim() : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setSubmitError(data.error ?? 'Gagal membuat job');
        return;
      }
      router.push(`/dashboard/jobs/${data.id}`);
    });
  }

  return (
    <div className="space-y-6 pb-32">
      {/* Header */}
      <header>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Buat Video</h1>
          <Badge variant="outline">{creditsRemaining} kredit · 1 video = 1 kredit</Badge>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <StepProgress current={step} total={TOTAL_STEPS} />
          <span className="text-xs text-muted-foreground">
            Step {step} / {TOTAL_STEPS}
          </span>
        </div>
      </header>

      {/* Step 1 — Style */}
      {step === 1 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Pilih style</h2>
            <p className="text-sm text-muted-foreground">
              Style menentukan slot foto yang perlu kamu upload.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {PRESET_ORDER.map((id) => {
              const p = STYLE_PRESETS[id];
              const active = style === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => pickStyle(id)}
                  className={cn(
                    'group relative flex flex-col items-start gap-1 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/60',
                    active ? 'border-primary bg-primary/5 ring-2 ring-primary/30' : 'border-input',
                  )}
                >
                  <div className="text-2xl">{p.emoji}</div>
                  <div className="font-semibold">{p.title}</div>
                  <div className="text-xs text-muted-foreground">{p.blurb}</div>
                  {active && <Check className="absolute right-3 top-3 h-4 w-4 text-primary" />}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Step 2 — Photos + instruction */}
      {step === 2 && preset && (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Upload foto referensi</h2>
            <p className="text-sm text-muted-foreground">
              Style: <span className="font-medium text-foreground">{preset.title}</span> · Min 2
              foto, max 5.
            </p>
          </div>

          <div className="max-w-sm space-y-4">
            {/* Primary: required slots (orang + produk) */}
            <div className="grid grid-cols-2 gap-3">
              {requiredSlots.map(({ slot, i }) => (
                <PhotoSlot
                  key={i}
                  index={i}
                  label={slot.label}
                  hint={slot.hint}
                  required={slot.required}
                  state={slots[i] ?? EMPTY_SLOT}
                  onChange={(nextSlot) =>
                    setSlots((prev) => prev.map((s, idx) => (idx === i ? nextSlot : s)))
                  }
                />
              ))}
            </div>

            {/* Secondary: optional slots (setting/lokasi) — visually toned down */}
            {optionalSlots.length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-xs font-medium text-muted-foreground">Opsional</p>
                <div className="grid grid-cols-3 gap-2">
                  {optionalSlots.map(({ slot, i }) => (
                    <PhotoSlot
                      key={i}
                      index={i}
                      label={slot.label}
                      hint={slot.hint}
                      required={slot.required}
                      state={slots[i] ?? EMPTY_SLOT}
                      onChange={(nextSlot) =>
                        setSlots((prev) => prev.map((s, idx) => (idx === i ? nextSlot : s)))
                      }
                      compact
                    />
                  ))}
                </div>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Opsional — biasanya cukup tulis setting di langkah komposisi (mis.
                  &quot;background kafe minimalis&quot;).
                </p>
              </div>
            )}
          </div>

          <Card>
            <CardContent className="space-y-2 p-4">
              <Label htmlFor="instr">Instruksi komposisi</Label>
              <Textarea
                id="instr"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                rows={5}
                maxLength={1200}
              />
              <p className="text-xs text-muted-foreground">
                {instruction.length}/1200 · Edit instruksi sesuai foto yang kamu upload. Sebut
                posisi foto pakai &quot;foto pertama&quot;, &quot;foto kedua&quot;, dst.
              </p>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Step 3 — Duration & Mode */}
      {step === 3 && (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Durasi &amp; mode</h2>
            <p className="text-sm text-muted-foreground">
              Pilih durasi video. Naskah voiceover nanti dibatasi sesuai durasi ini.
            </p>
          </div>

          {trial && (
            <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              🎁 Mode trial: 5 detik, 1 scene, download saja. Upgrade untuk durasi & fitur penuh.
            </p>
          )}

          <div className="space-y-3">
            <Label>Durasi</Label>
            <div
              className={cn(
                'grid gap-2',
                durationOptions.length === 3
                  ? 'grid-cols-3'
                  : durationOptions.length === 1
                    ? 'grid-cols-1'
                    : 'grid-cols-2',
              )}
            >
              {durationOptions.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={cn(
                    'rounded-lg border py-3 font-semibold transition-colors',
                    duration === d
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                      : 'border-input bg-card hover:border-primary/40',
                  )}
                >
                  {d}s
                </button>
              ))}
            </div>
          </div>

          {allowMultiScene && (
            <div className="space-y-3">
              <Label>Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                {(['single', 'multi'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSceneMode(m)}
                    className={cn(
                      'rounded-lg border py-3 text-sm transition-colors',
                      sceneMode === m
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                        : 'border-input bg-card hover:border-primary/40',
                    )}
                  >
                    {m === 'single' ? 'Single (1 scene)' : 'Multi (s/d 3 scene)'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Step 4 — Hook & Voiceover */}
      {step === 4 && (
        <section className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold">Hook &amp; voiceover</h2>
            <p className="text-sm text-muted-foreground">
              Hook = tulisan overlay 3 detik pertama (wajib). Voiceover opsional.
            </p>
          </div>

          {/* Hook */}
          <div className="space-y-2">
            <Label>Pilih hook</Label>
            <Select value={hookTemplateId} onValueChange={pickHook}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih hook dari daftar" />
              </SelectTrigger>
              <SelectContent>
                {hookGroups.map((g) => (
                  <SelectGroup key={g.niche}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.items.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.pattern}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Pilih template hook, lalu sesuaikan teksnya di bawah.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="hooktext">
              Isi hook {hookHasBraces && <span className="text-destructive">*wajib diganti</span>}
            </Label>
            <Input
              id="hooktext"
              value={hookText}
              onChange={(e) => setHookText(e.target.value)}
              placeholder="Tulisan overlay 3 detik pertama"
              maxLength={160}
              className={cn(hookHasBraces && 'border-destructive focus-visible:ring-destructive')}
            />
            {hookHasBraces ? (
              <p className="text-xs text-destructive">
                Ganti bagian dalam kurung:{' '}
                <span className="font-medium">
                  {hookPlaceholders.map((p) => `{${p}}`).join(', ')}
                </span>{' '}
                — contoh: ganti <code>{'{produk}'}</code> jadi nama produk kamu.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {hookText.trim().length === 0
                  ? 'Hook wajib diisi sebelum lanjut.'
                  : 'Singkat & nampol. Maks 160 karakter.'}
              </p>
            )}
          </div>

          {/* Voiceover */}
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    <Mic className="h-4 w-4" /> Voiceover (narasi suara)
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Default mati — video tanpa suara, enak buat tambah sound viral di TikTok.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={voiceoverEnabled}
                  onClick={() => setVoiceoverEnabled((v) => !v)}
                  className={cn(
                    'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                    voiceoverEnabled ? 'bg-primary' : 'bg-muted',
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
                      voiceoverEnabled ? 'left-[22px]' : 'left-0.5',
                    )}
                  />
                </button>
              </div>

              {voiceoverEnabled && (
                <div className="space-y-4 border-t pt-4">
                  <div className="space-y-2">
                    <Label>Pilih suara</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['female', 'male'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setVoiceGender(g)}
                          className={cn(
                            'rounded-lg border py-2.5 text-sm transition-colors',
                            voiceGender === g
                              ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                              : 'border-input bg-card hover:border-primary/40',
                          )}
                        >
                          {g === 'female' ? 'Wanita' : 'Pria'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="voscript">Naskah voiceover</Label>
                    <Textarea
                      id="voscript"
                      value={voiceoverScript}
                      onChange={(e) => setVoiceoverScript(e.target.value)}
                      rows={4}
                      maxLength={600}
                      placeholder="Tulis naskah narasi sendiri di sini…"
                    />
                    <p
                      className={cn(
                        'text-xs',
                        voOverLimit ? 'text-amber-600' : 'text-muted-foreground',
                      )}
                    >
                      {voWords}/{wordLimit} kata (≈{duration}s).{' '}
                      {voOverLimit
                        ? 'Agak panjang — narasi akan sedikit dipercepat agar pas.'
                        : 'Sekitar 3 kata per detik.'}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Step 5 — Summary & Generate */}
      {step === 5 && preset && (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Ringkasan</h2>
            <p className="text-sm text-muted-foreground">Cek dulu sebelum generate.</p>
          </div>

          <Card>
            <CardContent className="space-y-1.5 p-4 text-sm">
              <Row label="Style" value={`${preset.emoji} ${preset.title}`} />
              <Row label="Foto referensi" value={`${filledSlotsCount} foto`} />
              <Row label="Durasi" value={`${duration} detik`} />
              <Row label="Mode" value={sceneMode === 'multi' ? 'Multi scene' : 'Single scene'} />
              <Row label="Hook" value={hookText || '—'} />
              <Row
                label="Voiceover"
                value={
                  voiceoverEnabled
                    ? `${voiceGender === 'female' ? 'Wanita' : 'Pria'} · ${voWords} kata`
                    : 'Tanpa suara'
                }
              />
            </CardContent>
          </Card>

          {!hookValid && (
            <p className="text-sm text-destructive">
              Hook belum lengkap — kembali ke step 4 dan ganti bagian dalam kurung.
            </p>
          )}
          {submitError && <p className="text-sm text-destructive">{submitError}</p>}
        </section>
      )}

      {/* Sticky footer */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 px-4 py-3 backdrop-blur md:left-64 md:px-8">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3">
          <Button type="button" variant="ghost" onClick={back} disabled={step === 1 || submitting}>
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Button>
          {step < TOTAL_STEPS && (
            <Button
              type="button"
              onClick={next}
              disabled={!canAdvance()}
              className="ml-auto"
              size="lg"
            >
              Lanjut <ArrowRight className="h-4 w-4" />
            </Button>
          )}
          {step === TOTAL_STEPS && (
            <Button
              type="button"
              onClick={submit}
              disabled={submitting || !canGenerate}
              className="ml-auto"
              size="lg"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate · 1 kredit
            </Button>
          )}
        </div>
      </footer>

      {/* Empty-credit upsell */}
      {creditsRemaining < 1 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="space-y-2 p-4 text-sm">
            <div className="font-semibold text-destructive">Kredit habis</div>
            <p className="text-muted-foreground">Beli paket dulu untuk lanjut generate.</p>
            <Button asChild size="sm">
              <Link href="/settings/langganan">Pilih paket</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b py-1.5 last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
