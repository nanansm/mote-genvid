import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { hookTemplates, HOOK_NICHE } from '@genvid/db';
import { requireOwnerApi } from '@/lib/owner-api';

export const runtime = 'nodejs';

const patchSchema = z.object({
  niche: z.enum(HOOK_NICHE).optional(),
  label: z.string().trim().min(1).max(60).optional(),
  pattern: z.string().trim().min(1).max(160).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input tidak valid' }, { status: 400 });
  }
  await db
    .update(hookTemplates)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(hookTemplates.id, id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerApi();
  if (guard) return guard;
  const { id } = await ctx.params;
  await db.delete(hookTemplates).where(eq(hookTemplates.id, id));
  return NextResponse.json({ ok: true });
}
