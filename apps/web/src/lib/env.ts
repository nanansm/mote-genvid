import { z } from 'zod';

/**
 * Server-only environment schema.
 *
 * Hard requirements (process won't boot without these):
 *   - DATABASE_URL, REDIS_URL
 *   - BETTER_AUTH_SECRET, BETTER_AUTH_URL (sessions + encryption key)
 *   - OWNER_EMAIL, OWNER_PASSWORD (seed reference)
 *   - NEXT_PUBLIC_APP_URL, APP_PORT
 *
 * Everything else is optional — the config resolver falls back to env when DB
 * override is disabled, and integration clients throw "not configured" at call
 * time rather than at boot. This lets the app start with a fresh .env and have
 * the owner finish configuration in /owner/settings.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_PORT: z.coerce.number().int().positive().default(3015),
  NEXT_PUBLIC_APP_URL: z.string().url(),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  // Optional separate encryption key — falls back to BETTER_AUTH_SECRET.
  ENCRYPTION_KEY: z.string().min(16).optional(),
  OWNER_EMAIL: z.string().email(),
  OWNER_PASSWORD: z.string().min(8),

  // SMTP — optional; resolver falls back to env, settings UI can override later.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .union([z.boolean(), z.string()])
    .default(false)
    .transform((v) => v === true || (typeof v === 'string' && v.toLowerCase() === 'true')),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM_NAME: z.string().default('Genvid Motekreatif'),
  SMTP_FROM_EMAIL: z.string().email().optional(),

  // fal.ai — optional at boot
  FAL_KEY: z.string().optional(),
  FAL_IMAGE_MODEL: z.string().default('fal-ai/flux-2-pro'),
  FAL_VIDEO_MODEL: z.string().default('fal-ai/kling-video/v2.5-turbo/pro/image-to-video'),
  FAL_EDIT_MODEL: z.string().default('fal-ai/nano-banana/edit'),

  // Cloudflare R2 — optional at boot
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_PUBLIC_URL: z.string().url().optional(),
  R2_RETENTION_DAYS: z.coerce.number().int().positive().default(4),

  // iPaymu — optional at boot
  IPAYMU_VA: z.string().optional(),
  IPAYMU_API_KEY: z.string().optional(),
  IPAYMU_MODE: z.enum(['sandbox', 'production']).default('production'),
  IPAYMU_CALLBACK_URL: z.string().url().optional(),

  // Google Sheets sync — optional
  GOOGLE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  GENVID_USERS_SHEET_ID: z.string().optional(),

  // Evolution API (WhatsApp OTP) — optional at boot; OTP send throws "not
  // configured" at call time if these are unset. Use an instance SEPARATE from
  // any other WhatsApp integration.
  // Empty string in .env (placeholder) is treated as unset.
  EVOLUTION_BASE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().url().optional(),
  ),
  EVOLUTION_API_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  EVOLUTION_INSTANCE: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),

  // Free trial — on by default, 1 credit.
  TRIAL_VIDEO_ENABLED: z
    .union([z.boolean(), z.string()])
    .default(true)
    .transform((v) => v === true || (typeof v === 'string' && v.toLowerCase() === 'true')),
  TRIAL_CREDITS: z.coerce.number().int().min(0).default(1),

  // Repliz — optional at boot
  REPLIZ_BASE_URL: z.string().url().optional(),
  REPLIZ_API_KEY: z.string().optional(),
  REPLIZ_USERNAME: z.string().optional(),
  REPLIZ_PASSWORD: z.string().optional(),
  REPLIZ_DEFAULT_ACCOUNT_ID: z.string().optional(),

  // Pricing / credits — hardcoded defaults so app boots without setting these.
  TIER_STARTER_PRICE: z.coerce.number().int().positive().default(300000),
  TIER_STARTER_CREDITS: z.coerce.number().int().positive().default(12),
  TIER_PRO_PRICE: z.coerce.number().int().positive().default(900000),
  TIER_PRO_CREDITS: z.coerce.number().int().positive().default(25),
  TIER_BUSINESS_PRICE: z.coerce.number().int().positive().default(1900000),
  TIER_BUSINESS_CREDITS: z.coerce.number().int().positive().default(55),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`[env] Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
