/**
 * Config resolver — DB-override-then-env-fallback for runtime-editable settings.
 *
 * Critical credentials (DATABASE_URL, BETTER_AUTH_SECRET, GOOGLE_*) are NOT
 * resolved here — env-only. Resolver covers SMTP, R2, iPaymu, fal.ai, Repliz.
 *
 * Memoized 30s. Invalidate manually after admin updates a category.
 */
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { appSettings, type AppSettingCategory } from './schema.js';
import { decrypt } from './encryption.js';

// ---------- Per-category config shapes ----------

export interface SmtpConfig {
  host: string | null;
  port: number;
  user: string | null;
  pass: string | null;
  secure: boolean;
  fromName: string | null;
  fromEmail: string | null;
}

export interface R2Config {
  accountId: string | null;
  accessKeyId: string | null;
  secretAccessKey: string | null;
  bucket: string | null;
  publicUrl: string | null;
  retentionDays: number;
}

export interface IPaymuConfig {
  mode: 'sandbox' | 'production';
  va: string | null;
  apiKey: string | null;
  callbackUrl: string | null;
}

export interface FalAiConfig {
  apiKey: string | null;
  imageModel: string;
  videoModel: string;
  editModel: string;
}

export interface ReplizConfig {
  baseUrl: string | null;
  apiKey: string | null;
  username: string | null;
  password: string | null;
  defaultAccountId: string | null;
}

export type ConfigMap = {
  smtp: SmtpConfig;
  r2: R2Config;
  ipaymu: IPaymuConfig;
  falai: FalAiConfig;
  repliz: ReplizConfig;
};

export type ResolvedConfig<C extends AppSettingCategory> = {
  source: 'database' | 'environment';
  config: ConfigMap[C];
};

// ---------- Env readers ----------

function readSmtpFromEnv(): SmtpConfig {
  return {
    host: process.env.SMTP_HOST ?? null,
    port: parseInt(process.env.SMTP_PORT ?? '587', 10),
    user: process.env.SMTP_USER ?? null,
    pass: process.env.SMTP_PASSWORD ?? null,
    secure: (process.env.SMTP_SECURE ?? '').toLowerCase() === 'true',
    fromName: process.env.SMTP_FROM_NAME ?? null,
    fromEmail: process.env.SMTP_FROM_EMAIL ?? null,
  };
}

function readR2FromEnv(): R2Config {
  return {
    accountId: process.env.R2_ACCOUNT_ID ?? null,
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? null,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? null,
    bucket: process.env.R2_BUCKET ?? null,
    publicUrl: process.env.R2_PUBLIC_URL ?? null,
    retentionDays: parseInt(process.env.R2_RETENTION_DAYS ?? '4', 10),
  };
}

function readIPaymuFromEnv(): IPaymuConfig {
  const mode = (process.env.IPAYMU_MODE ?? 'production') as 'sandbox' | 'production';
  return {
    mode,
    va: process.env.IPAYMU_VA ?? null,
    apiKey: process.env.IPAYMU_API_KEY ?? null,
    callbackUrl: process.env.IPAYMU_CALLBACK_URL ?? null,
  };
}

function readFalAiFromEnv(): FalAiConfig {
  return {
    apiKey: process.env.FAL_KEY ?? null,
    imageModel: process.env.FAL_IMAGE_MODEL ?? 'fal-ai/flux-2-pro',
    videoModel:
      process.env.FAL_VIDEO_MODEL ?? 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video',
    editModel: process.env.FAL_EDIT_MODEL ?? 'fal-ai/nano-banana/edit',
  };
}

function readReplizFromEnv(): ReplizConfig {
  return {
    baseUrl: process.env.REPLIZ_BASE_URL ?? null,
    apiKey: process.env.REPLIZ_API_KEY ?? null,
    username: process.env.REPLIZ_USERNAME ?? null,
    password: process.env.REPLIZ_PASSWORD ?? null,
    defaultAccountId: process.env.REPLIZ_DEFAULT_ACCOUNT_ID ?? null,
  };
}

function readFromEnv<C extends AppSettingCategory>(category: C): ConfigMap[C] {
  if (category === 'smtp') return readSmtpFromEnv() as ConfigMap[C];
  if (category === 'r2') return readR2FromEnv() as ConfigMap[C];
  if (category === 'ipaymu') return readIPaymuFromEnv() as ConfigMap[C];
  if (category === 'falai') return readFalAiFromEnv() as ConfigMap[C];
  return readReplizFromEnv() as ConfigMap[C];
}

// ---------- Resolver core ----------

const CACHE_TTL_MS = 30_000;
const cache: Partial<
  Record<AppSettingCategory, { resolved: ResolvedConfig<AppSettingCategory>; at: number }>
> = {};

export function invalidateConfigCache(category?: AppSettingCategory): void {
  if (category) delete cache[category];
  else for (const k of Object.keys(cache)) delete cache[k as AppSettingCategory];
}

export async function resolveConfig<C extends AppSettingCategory>(
  db: NodePgDatabase<Record<string, never>> | NodePgDatabase<Record<string, unknown>>,
  category: C,
): Promise<ResolvedConfig<C>> {
  const cached = cache[category];
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.resolved as ResolvedConfig<C>;
  }

  let resolved: ResolvedConfig<C>;
  try {
    const [row] = await db.select().from(appSettings).where(eq(appSettings.id, category)).limit(1);
    if (row?.enabled && row.configEncrypted) {
      try {
        const stored = JSON.parse(decrypt(row.configEncrypted)) as Partial<ConfigMap[C]>;
        // Merge over env so unset fields fall back to env automatically.
        const envCfg = readFromEnv(category) as unknown as Record<string, unknown>;
        const merged = { ...envCfg, ...(stored as Record<string, unknown>) };
        resolved = { source: 'database', config: merged as unknown as ConfigMap[C] };
      } catch (err) {
        console.warn(`[config-resolver] decrypt failed for ${category}; using env:`, err);
        resolved = { source: 'environment', config: readFromEnv(category) };
      }
    } else {
      resolved = { source: 'environment', config: readFromEnv(category) };
    }
  } catch (err) {
    console.warn(`[config-resolver] DB lookup failed for ${category}; using env:`, err);
    resolved = { source: 'environment', config: readFromEnv(category) };
  }

  cache[category] = { resolved: resolved as ResolvedConfig<AppSettingCategory>, at: Date.now() };
  return resolved;
}

/**
 * Returns true if a category has the minimum fields set (from either env or DB).
 * Used for graceful UI degradation (e.g. disable "Generate" if fal.ai unset).
 */
export async function isConfigured(
  db: NodePgDatabase<Record<string, never>> | NodePgDatabase<Record<string, unknown>>,
  category: AppSettingCategory,
): Promise<boolean> {
  const { config } = await resolveConfig(db, category);
  if (category === 'smtp') {
    const c = config as SmtpConfig;
    return Boolean(c.host && c.user && c.pass && c.fromEmail);
  }
  if (category === 'r2') {
    const c = config as R2Config;
    return Boolean(c.accountId && c.accessKeyId && c.secretAccessKey && c.bucket && c.publicUrl);
  }
  if (category === 'ipaymu') {
    const c = config as IPaymuConfig;
    return Boolean(c.va && c.apiKey);
  }
  if (category === 'falai') {
    const c = config as FalAiConfig;
    return Boolean(c.apiKey);
  }
  const c = config as ReplizConfig;
  return Boolean(c.baseUrl && (c.apiKey || c.password));
}
