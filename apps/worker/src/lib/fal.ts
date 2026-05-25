import { fal } from '@fal-ai/client';
import { resolveConfig, invalidateConfigCache } from '@genvid/db';
import { getDb } from './db.js';

let lastApiKey: string | null = null;

async function configure(): Promise<{
  imageModel: string;
  videoModel: string;
  editModel: string;
}> {
  const { config } = await resolveConfig(getDb(), 'falai');
  if (!config.apiKey) {
    throw new Error('fal.ai not configured — set FAL_KEY env or enable in /owner/settings');
  }
  if (config.apiKey !== lastApiKey) {
    fal.config({ credentials: config.apiKey });
    lastApiKey = config.apiKey;
  }
  return {
    imageModel: config.imageModel,
    videoModel: config.videoModel,
    editModel: config.editModel,
  };
}

export function invalidateFalCache(): void {
  lastApiKey = null;
  invalidateConfigCache('falai');
}

export interface FalImageResult {
  url: string;
  width?: number;
  height?: number;
}

/**
 * Text-to-image generation (legacy / fallback path).
 * Used when a job has no `referenceImageUrls`.
 */
export async function generateImage(prompt: string): Promise<FalImageResult> {
  const { imageModel } = await configure();
  const res = await fal.subscribe(imageModel, {
    input: { prompt, image_size: 'portrait_16_9', num_images: 1 },
    logs: false,
  });
  const data = res.data as { images?: Array<{ url: string; width?: number; height?: number }> };
  const img = data.images?.[0];
  if (!img?.url) throw new Error('fal.ai image generation returned no images');
  return { url: img.url, width: img.width, height: img.height };
}

/**
 * Multi-image composition via nano-banana/edit (or whatever editModel is set to).
 * Takes 2-5 reference image URLs + an instruction prompt; returns a single
 * composited image preserving identity from the refs.
 *
 * The composed image is then fed to Kling i2v in the next pipeline step.
 */
export async function composeImageFromReferences(opts: {
  referenceImageUrls: string[];
  instructionPrompt: string;
}): Promise<FalImageResult> {
  const { editModel } = await configure();
  if (opts.referenceImageUrls.length === 0) {
    throw new Error('composeImageFromReferences: no reference images provided');
  }
  const res = await fal.subscribe(editModel, {
    input: {
      image_urls: opts.referenceImageUrls,
      prompt: opts.instructionPrompt,
      num_images: 1,
      // nano-banana accepts aspect_ratio; default to portrait for TikTok.
      aspect_ratio: '9:16',
    },
    logs: false,
  });
  const data = res.data as { images?: Array<{ url: string; width?: number; height?: number }> };
  const img = data.images?.[0];
  if (!img?.url) throw new Error(`${editModel} returned no images`);
  return { url: img.url, width: img.width, height: img.height };
}

export interface FalVideoResult {
  url: string;
  durationSeconds: number;
}

export async function generateVideoFromImage(opts: {
  imageUrl: string;
  motionPrompt: string;
  durationSeconds: 5 | 10;
}): Promise<FalVideoResult> {
  const { videoModel } = await configure();
  const res = await fal.subscribe(videoModel, {
    input: {
      prompt: opts.motionPrompt,
      image_url: opts.imageUrl,
      duration: String(opts.durationSeconds),
      cfg_scale: 0.5,
    },
    logs: false,
  });
  const data = res.data as { video?: { url: string } };
  const url = data.video?.url;
  if (!url) throw new Error('fal.ai video generation returned no video');
  return { url, durationSeconds: opts.durationSeconds };
}
