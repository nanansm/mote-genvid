import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { hookTemplates, HOOK_NICHE } from '@genvid/db';
import { requireOwnerApi } from '@/lib/owner-api';

export const runtime = 'nodejs';

const schema = z.object({
  niche: z.enum(HOOK_NICHE),
  label: z.string().trim().min(1).max(60),
  pattern: z.string().trim().min(1).max(160),
});

export async function POST(req: Request) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input tidak valid' }, { status: 400 });
  }
  const [hook] = await db
    .insert(hookTemplates)
    .values({ ...parsed.data, isActive: true })
    .returning();
  return NextResponse.json({
    hook: hook && {
      ...hook,
      createdAt: hook.createdAt.toISOString(),
    },
  });
}
