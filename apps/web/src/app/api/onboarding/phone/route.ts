import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getServerSession } from '@/lib/session';
import { db } from '@/lib/db';
import { user } from '@genvid/db';

export const runtime = 'nodejs';

const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, 'Nomor HP minimal 8 digit')
    .max(20, 'Nomor HP terlalu panjang')
    .regex(/^[+0-9\s-]+$/, 'Nomor HP hanya boleh berisi angka'),
});

export async function POST(req: Request) {
  const s = await getServerSession();
  if (!s) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = phoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Format nomor HP salah' },
      { status: 400 },
    );
  }

  const normalized = parsed.data.phone.replace(/\s|-/g, '');
  const [updated] = await db
    .update(user)
    .set({ phone: normalized, updatedAt: new Date() })
    .where(eq(user.id, s.user.id))
    .returning();

  if (updated) {
    const { upsertUserRow } = await import('@/lib/sheets');
    void upsertUserRow({
      email: updated.email,
      name: updated.name,
      phone: updated.phone,
      tier: updated.tier,
      creditsRemaining: updated.creditsRemaining,
      subscriptionStatus: updated.subscriptionStatus,
      subscriptionExpiresAt: updated.subscriptionExpiresAt,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    });
  }

  return NextResponse.json({ ok: true });
}
