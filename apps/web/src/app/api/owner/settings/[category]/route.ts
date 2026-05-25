/**
 * GET    /api/owner/settings/[category] — return effective config (DB or env),
 *        masked, plus enabled flag + last test result.
 * PUT    /api/owner/settings/[category] — encrypt + save. Body: `{ enabled, config }`.
 *        Merges into existing so masked fields can stay unchanged.
 * DELETE /api/owner/settings/[category] — clear DB override (reverts to env).
 * POST   /api/owner/settings/[category]/test → handled by sibling /test route.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import {
  APP_SETTING_CATEGORY,
  appSettings,
  decrypt,
  encrypt,
  invalidateConfigCache,
  maskSecret,
  resolveConfig,
  type AppSettingCategory,
} from '@genvid/db';
import { db } from '@/lib/db';
import { requireOwnerApi } from '@/lib/owner-api';
import { invalidateSmtpCache } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SECRET_FIELDS: Record<AppSettingCategory, string[]> = {
  smtp: ['pass'],
  r2: ['secretAccessKey'],
  ipaymu: ['apiKey'],
  falai: ['apiKey'],
  repliz: ['apiKey', 'password'],
};

const smtpSchema = z.object({
  host: z.string().nullable().optional(),
  port: z.number().int().min(1).max(65535).optional(),
  user: z.string().nullable().optional(),
  pass: z.string().nullable().optional(),
  secure: z.boolean().optional(),
  fromName: z.string().nullable().optional(),
  fromEmail: z.string().nullable().optional(),
});
const r2Schema = z.object({
  accountId: z.string().nullable().optional(),
  accessKeyId: z.string().nullable().optional(),
  secretAccessKey: z.string().nullable().optional(),
  bucket: z.string().nullable().optional(),
  publicUrl: z.string().nullable().optional(),
  retentionDays: z.number().int().min(1).max(365).optional(),
});
const ipaymuSchema = z.object({
  mode: z.enum(['sandbox', 'production']).optional(),
  va: z.string().nullable().optional(),
  apiKey: z.string().nullable().optional(),
  callbackUrl: z.string().nullable().optional(),
});
const falaiSchema = z.object({
  apiKey: z.string().nullable().optional(),
  imageModel: z.string().optional(),
  videoModel: z.string().optional(),
});
const replizSchema = z.object({
  baseUrl: z.string().nullable().optional(),
  apiKey: z.string().nullable().optional(),
  username: z.string().nullable().optional(),
  password: z.string().nullable().optional(),
  defaultAccountId: z.string().nullable().optional(),
});

const putSchema = z.object({
  enabled: z.boolean(),
  config: z.record(z.string(), z.unknown()),
});

function validateCategory(c: string): AppSettingCategory {
  if (!APP_SETTING_CATEGORY.includes(c as AppSettingCategory)) {
    throw new Error(`Invalid category: ${c}`);
  }
  return c as AppSettingCategory;
}

function maskConfig(
  category: AppSettingCategory,
  config: Record<string, unknown>,
): Record<string, unknown> {
  const masked = { ...config };
  for (const field of SECRET_FIELDS[category] ?? []) {
    const v = masked[field];
    if (typeof v === 'string') {
      masked[field] = maskSecret(v);
    }
  }
  return masked;
}

function validateConfig(
  category: AppSettingCategory,
  raw: unknown,
): Record<string, unknown> {
  const map = {
    smtp: smtpSchema,
    r2: r2Schema,
    ipaymu: ipaymuSchema,
    falai: falaiSchema,
    repliz: replizSchema,
  } as const;
  return map[category].parse(raw) as Record<string, unknown>;
}

export async function GET(_req: Request, ctx: { params: Promise<{ category: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  try {
    const { category: raw } = await ctx.params;
    const category = validateCategory(raw);

    const [row] = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, category))
      .limit(1);

    let storedConfig: Record<string, unknown> | null = null;
    if (row?.configEncrypted) {
      try {
        storedConfig = JSON.parse(decrypt(row.configEncrypted));
      } catch (err) {
        console.warn(`[owner/settings] decrypt failed for ${category}:`, err);
      }
    }

    const resolved = await resolveConfig(db, category);

    return NextResponse.json({
      category,
      enabled: row?.enabled ?? false,
      storedConfig: storedConfig ? maskConfig(category, storedConfig) : null,
      effectiveSource: resolved.source,
      effectiveMasked: maskConfig(category, resolved.config as unknown as Record<string, unknown>),
      lastTestedAt: row?.lastTestedAt ?? null,
      lastTestStatus: row?.lastTestStatus ?? null,
      lastTestError: row?.lastTestError ?? null,
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ category: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  try {
    const { category: raw } = await ctx.params;
    const category = validateCategory(raw);
    const body = putSchema.parse(await req.json());
    const validated = validateConfig(category, body.config);

    // Merge into existing — skip masked placeholders so secrets persist
    // unless explicitly replaced.
    const [existing] = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, category))
      .limit(1);
    let merged: Record<string, unknown> = {};
    if (existing?.configEncrypted) {
      try {
        merged = JSON.parse(decrypt(existing.configEncrypted));
      } catch {
        merged = {};
      }
    }
    const secretFields = new Set(SECRET_FIELDS[category] ?? []);
    for (const [k, v] of Object.entries(validated)) {
      if (v === undefined) continue;
      // Skip masked secret placeholder e.g. "abcdef…wxyz"
      if (secretFields.has(k) && typeof v === 'string' && /…/.test(v)) continue;
      merged[k] = v;
    }

    const ciphertext = encrypt(JSON.stringify(merged));
    const now = new Date();

    await db
      .insert(appSettings)
      .values({
        id: category,
        category,
        configEncrypted: ciphertext,
        enabled: body.enabled,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: {
          configEncrypted: ciphertext,
          enabled: body.enabled,
          updatedAt: now,
        },
      });

    invalidateConfigCache(category);
    if (category === 'smtp') invalidateSmtpCache();
    // R2 + fal.ai caches live in worker — they refresh on next call (30s TTL).

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ category: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  try {
    const { category: raw } = await ctx.params;
    const category = validateCategory(raw);
    await db
      .update(appSettings)
      .set({
        configEncrypted: null,
        enabled: false,
        lastTestedAt: null,
        lastTestStatus: null,
        lastTestError: null,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, category));
    invalidateConfigCache(category);
    if (category === 'smtp') invalidateSmtpCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
