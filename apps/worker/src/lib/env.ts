import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  // Required so the worker can decrypt app_settings entries written by web.
  BETTER_AUTH_SECRET: z.string().min(16),
  ENCRYPTION_KEY: z.string().min(16).optional(),

  // Integration credentials are NOT required at boot — resolver falls back to
  // env if the DB row isn't enabled. Real runtime gating happens per-job.
  FAL_KEY: z.string().optional(),
  FAL_IMAGE_MODEL: z.string().default('fal-ai/flux-2-pro'),
  FAL_VIDEO_MODEL: z.string().default('fal-ai/kling-video/v2.5-turbo/pro/image-to-video'),
  FAL_EDIT_MODEL: z.string().default('fal-ai/nano-banana/edit'),

  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_PUBLIC_URL: z.string().url().optional(),
  R2_RETENTION_DAYS: z.coerce.number().int().positive().default(4),

  REPLIZ_BASE_URL: z.string().url().optional(),
  REPLIZ_API_KEY: z.string().optional(),

  WEB_INTERNAL_URL: z.string().url().default('http://genvid-app:3015'),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(1),
});

export type WorkerEnv = z.infer<typeof envSchema>;

let cached: WorkerEnv | undefined;
export function env(): WorkerEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`[worker env] Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
