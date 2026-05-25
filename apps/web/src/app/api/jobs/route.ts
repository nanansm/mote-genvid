import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { jobs, user, hookTemplates, type SceneMode } from '@genvid/db';
import { getCurrentUser } from '@/lib/session';
import { enqueueGenerateVideo } from '@/lib/queue';
import { tierConfig } from '@/lib/credits';
import { env } from '@/lib/env';
import { STYLE_PRESETS, type StylePresetId } from '@/lib/style-presets';

export const runtime = 'nodejs';

// fal.storage URLs look like https://v3.fal.media/files/<hash>/<filename>
const FAL_URL_RX = /^https:\/\/[^/]*fal\.(?:media|run|ai)\//;

const createJobSchema = z.object({
  style: z.enum(['ootd', 'beauty', 'promo', 'custom']).nullable().optional(),
  /**
   * Final composition instruction sent to nano-banana/edit.
   * Pre-filled from style preset template, user can edit.
   */
  instructionPrompt: z
    .string()
    .trim()
    .min(20, 'Instruksi minimal 20 karakter')
    .max(1200, 'Instruksi terlalu panjang'),
  motionPrompt: z.string().trim().max(400).optional(),
  referenceImageUrls: z
    .array(z.string().url().regex(FAL_URL_RX, 'URL referensi harus dari fal.storage'))
    .min(2, 'Upload minimal 2 foto referensi')
    .max(5, 'Maksimal 5 foto'),
  hookTemplateId: z.string().uuid().nullable().optional(),
  hookText: z.string().trim().max(160).optional(),
  sceneMode: z.enum(['single', 'multi']).default('single'),
  durationSeconds: z.union([z.literal(5), z.literal(10), z.literal(15)]).default(10),
  // Voiceover (default off). Script is user-written; voice is a gender toggle.
  voiceoverEnabled: z.boolean().default(false),
  voiceGender: z.enum(['female', 'male']).optional(),
  voiceoverScript: z.string().trim().max(600).optional(),
});

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });
  if (!u.phone) return NextResponse.json({ error: 'Lengkapi profil dulu' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = createJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data tidak valid' },
      { status: 400 },
    );
  }

  // Access gating — active paid subscription OR free trial (tier=none, WA verified).
  const tier = tierConfig(u.tier);
  const isActivePaid = !!tier && u.subscriptionStatus === 'active';
  const trialEnabled = env().TRIAL_VIDEO_ENABLED;
  const isTrial = !isActivePaid && u.tier === 'none' && trialEnabled && u.phoneVerified;

  if (!isActivePaid && !isTrial) {
    if (u.tier === 'none' && trialEnabled && !u.phoneVerified) {
      return NextResponse.json(
        { error: 'Verifikasi WhatsApp dulu untuk klaim video gratis' },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: 'Langganan tidak aktif. Pilih paket dulu.' },
      { status: 402 },
    );
  }

  let sceneMode: SceneMode = parsed.data.sceneMode;
  let durationSeconds: 5 | 10 | 15 = parsed.data.durationSeconds;

  if (isTrial) {
    // Trial videos are hard-capped at 5s / single scene. Reject bypass attempts.
    if (durationSeconds !== 5) {
      return NextResponse.json({ error: 'Video trial hanya 5 detik' }, { status: 403 });
    }
    if (sceneMode !== 'single') {
      return NextResponse.json({ error: 'Video trial hanya 1 scene' }, { status: 403 });
    }
    sceneMode = 'single';
    durationSeconds = 5;
  } else {
    // Paid: per-user feature flags gate multi-scene and 15s. Reject API bypass.
    if (sceneMode === 'multi' && !u.featureMultiscene) {
      return NextResponse.json(
        { error: 'Mode Multi-scene belum diaktifkan untuk akun kamu' },
        { status: 403 },
      );
    }
    if (durationSeconds === 15 && !u.featureDuration15s) {
      return NextResponse.json(
        { error: 'Durasi 15 detik belum diaktifkan untuk akun kamu' },
        { status: 403 },
      );
    }
  }

  // Resolve hook text (if template chosen and no override)
  let hookText = parsed.data.hookText ?? null;
  if (!hookText && parsed.data.hookTemplateId) {
    const [tmpl] = await db
      .select({ pattern: hookTemplates.pattern })
      .from(hookTemplates)
      .where(eq(hookTemplates.id, parsed.data.hookTemplateId))
      .limit(1);
    hookText = tmpl?.pattern ?? null;
  }
  // Hook is mandatory and must have every {placeholder} filled in — otherwise
  // the raw token would be burned into the video.
  hookText = hookText?.trim() || null;
  if (!hookText) {
    return NextResponse.json({ error: 'Hook wajib diisi' }, { status: 400 });
  }
  if (/[{}]/.test(hookText)) {
    return NextResponse.json(
      { error: 'Lengkapi bagian dalam kurung { } pada hook dulu' },
      { status: 400 },
    );
  }

  // Voiceover: only keep script/voice when enabled.
  const voiceoverEnabled = parsed.data.voiceoverEnabled;
  const voiceoverScript = voiceoverEnabled ? (parsed.data.voiceoverScript?.trim() || null) : null;
  const voiceGender = voiceoverEnabled ? (parsed.data.voiceGender ?? 'female') : null;
  if (voiceoverEnabled && !voiceoverScript) {
    return NextResponse.json({ error: 'Naskah voiceover wajib diisi' }, { status: 400 });
  }

  // Style preset → motion prompt fallback
  const style = (parsed.data.style ?? null) as StylePresetId | null;
  const motionPrompt =
    parsed.data.motionPrompt ??
    (style ? STYLE_PRESETS[style]?.motionPromptDefault : null) ??
    'subtle natural movement, cinematic';

  // Atomic credit deduction
  const deducted = await db
    .update(user)
    .set({
      creditsRemaining: sql`${user.creditsRemaining} - 1`,
      updatedAt: new Date(),
    })
    .where(and(eq(user.id, u.id), sql`${user.creditsRemaining} > 0`))
    .returning({ creditsRemaining: user.creditsRemaining });

  if (deducted.length === 0) {
    return NextResponse.json({ error: 'Kredit habis' }, { status: 402 });
  }

  const [created] = await db
    .insert(jobs)
    .values({
      userId: u.id,
      status: 'queued',
      prompt: parsed.data.instructionPrompt,
      motionPrompt,
      style,
      referenceImageUrls: parsed.data.referenceImageUrls,
      hookTemplateId: parsed.data.hookTemplateId ?? null,
      hookText,
      voiceoverEnabled,
      voiceGender,
      voiceoverScript,
      sceneMode,
      durationSeconds,
      isTrial,
      creditsCharged: 1,
    })
    .returning({ id: jobs.id });

  if (!created) {
    await db
      .update(user)
      .set({
        creditsRemaining: sql`${user.creditsRemaining} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(user.id, u.id));
    return NextResponse.json({ error: 'Gagal membuat job' }, { status: 500 });
  }

  try {
    await enqueueGenerateVideo(created.id);
  } catch (err) {
    console.error('[jobs] enqueue failed:', err);
    await db
      .update(jobs)
      .set({ status: 'failed', errorMessage: 'Gagal antri ke worker', updatedAt: new Date() })
      .where(eq(jobs.id, created.id));
    await db
      .update(user)
      .set({
        creditsRemaining: sql`${user.creditsRemaining} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(user.id, u.id));
    return NextResponse.json({ error: 'Worker tidak tersedia' }, { status: 503 });
  }

  return NextResponse.json({ id: created.id });
}
