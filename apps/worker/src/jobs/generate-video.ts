import { eq, sql } from 'drizzle-orm';
import { join } from 'node:path';
import { getDb, schema } from '../lib/db.js';
import {
  composeImageFromReferences,
  generateImage,
  generateVideoFromImage,
} from '../lib/fal.js';
import { downloadToFile } from '../lib/download.js';
import { synthesizeIndonesianTTS } from '../lib/tts.js';
import { cleanupTempDir, composeVideo, ensureTempDir } from '../lib/ffmpeg.js';
import { getR2RetentionDays, uploadFileToR2 } from '../lib/r2.js';

const IMAGE_USD_PER_GEN = 0.05; // fal flux-2-pro approx (text-to-image fallback)
const EDIT_USD_PER_GEN = 0.04; // fal nano-banana/edit approx
const VIDEO_USD_PER_SECOND = 0.07; // Kling Turbo pro

// id-ID msedge-tts voices for the voiceover gender toggle.
const VOICE_BY_GENDER: Record<string, string> = {
  female: 'id-ID-GadisNeural',
  male: 'id-ID-ArdiNeural',
};

export async function processGenerateVideo(jobId: string): Promise<void> {
  const db = getDb();
  const tmp = await ensureTempDir(jobId);

  const log = (step: string, ...args: unknown[]) =>
    console.log(`[job ${jobId}] ${step}`, ...args);

  try {
    // 1. Load job + verify
    const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
    if (!job) throw new Error(`job ${jobId} not found`);
    if (job.status === 'done' || job.status === 'failed') {
      log('skip (terminal status)', job.status);
      return;
    }

    // 2. Generate image(s) — compose from references (preferred) or text-to-image (fallback)
    await setStatus(jobId, 'generating_image');
    const refs = job.referenceImageUrls ?? [];
    const usingRefs = refs.length >= 2;
    log(usingRefs ? 'composing from references' : 'generating image (text-to-image)');
    const clipCount =
      job.sceneMode === 'multi' ? Math.min(3, Math.ceil(job.durationSeconds / 5)) : 1;
    const images: string[] = [];
    for (let i = 0; i < clipCount; i++) {
      if (usingRefs) {
        const img = await composeImageFromReferences({
          referenceImageUrls: refs,
          instructionPrompt: job.prompt,
        });
        images.push(img.url);
      } else {
        const img = await generateImage(job.prompt);
        images.push(img.url);
      }
    }
    await db
      .update(schema.jobs)
      .set({ imageUrls: images, updatedAt: new Date() })
      .where(eq(schema.jobs.id, jobId));

    // 3. Generate video clips from images
    await setStatus(jobId, 'generating_video');
    log('generating video clips');
    const clipSeconds = (Math.min(job.durationSeconds, 15) / clipCount) as 5 | 10;
    const clipDuration: 5 | 10 = clipSeconds >= 10 ? 10 : 5;
    const remoteClips: string[] = [];
    for (const imgUrl of images) {
      const v = await generateVideoFromImage({
        imageUrl: imgUrl,
        motionPrompt: job.motionPrompt ?? 'subtle natural movement, cinematic',
        durationSeconds: clipDuration,
      });
      remoteClips.push(v.url);
    }
    await db
      .update(schema.jobs)
      .set({ clipUrls: remoteClips, updatedAt: new Date() })
      .where(eq(schema.jobs.id, jobId));

    // 4. Download clips locally (fal URLs are temporary)
    await setStatus(jobId, 'processing');
    log('downloading clips');
    const localClips: string[] = [];
    for (let i = 0; i < remoteClips.length; i++) {
      const dest = join(tmp, `clip-${i}.mp4`);
      await downloadToFile(remoteClips[i]!, dest);
      localClips.push(dest);
    }

    // 5. Generate voiceover narration ONLY when the user enabled it. The script
    //    is the user-written voiceover text — never derived from the motion
    //    prompt. When VO is off the video stays silent (clean for TikTok sounds).
    const voScript = job.voiceoverEnabled ? (job.voiceoverScript ?? '').trim() : '';
    const audioPath = join(tmp, 'narration.mp3');
    let hasAudio = false;
    if (voScript) {
      log('generating voiceover TTS');
      const voice = VOICE_BY_GENDER[job.voiceGender ?? 'female'] ?? VOICE_BY_GENDER.female;
      try {
        await synthesizeIndonesianTTS({ text: voScript, destPath: audioPath, voice });
        hasAudio = true;
      } catch (err) {
        console.warn(`[job ${jobId}] TTS failed, continuing silent:`, (err as Error).message);
      }
    }

    // 6. Compose final video (no subtitles; hook overlay only).
    log('composing final video');
    const finalPath = join(tmp, 'final.mp4');
    await composeVideo({
      clipPaths: localClips,
      audioPath: hasAudio ? audioPath : null,
      hookText: job.hookText ?? null,
      outputPath: finalPath,
      durationSeconds: Math.min(job.durationSeconds, 15),
      watermark: job.isTrial,
    });

    // 8. Upload to R2
    log('uploading to R2');
    const key = `jobs/${jobId}/final.mp4`;
    const uploaded = await uploadFileToR2({
      filePath: finalPath,
      key,
      contentType: 'video/mp4',
    });

    // 9. Compute cost + mark done
    const costUsd =
      images.length * (usingRefs ? EDIT_USD_PER_GEN : IMAGE_USD_PER_GEN) +
      remoteClips.length * clipDuration * VIDEO_USD_PER_SECOND;
    const retentionDays = await getR2RetentionDays();
    const r2ExpiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    await db
      .update(schema.jobs)
      .set({
        status: 'done',
        finalVideoR2Key: uploaded.key,
        finalVideoUrl: uploaded.url,
        r2ExpiresAt,
        costUsd: costUsd.toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(schema.jobs.id, jobId));
    log('done', { url: uploaded.url, costUsd });
  } catch (err) {
    const message = (err as Error).message ?? 'Unknown error';
    console.error(`[job ${jobId}] FAILED:`, err);
    await markFailedAndRefund(jobId, message);
    throw err;
  } finally {
    // PRD §11.7
    await cleanupTempDir(jobId).catch((err) =>
      console.warn(`[job ${jobId}] tmp cleanup failed:`, (err as Error).message),
    );
  }
}

async function setStatus(jobId: string, status: schema.JobStatus): Promise<void> {
  await getDb()
    .update(schema.jobs)
    .set({ status, updatedAt: new Date() })
    .where(eq(schema.jobs.id, jobId));
}

async function markFailedAndRefund(jobId: string, message: string): Promise<void> {
  const db = getDb();
  // Refund credit (PRD §7). Use a single SQL update with arithmetic to stay atomic.
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1);
  if (!job) return;
  await db
    .update(schema.jobs)
    .set({ status: 'failed', errorMessage: message.slice(0, 1000), updatedAt: new Date() })
    .where(eq(schema.jobs.id, jobId));
  await db
    .update(schema.user)
    .set({
      creditsRemaining: sql`${schema.user.creditsRemaining} + ${job.creditsCharged}`,
      updatedAt: new Date(),
    })
    .where(eq(schema.user.id, job.userId));
}
