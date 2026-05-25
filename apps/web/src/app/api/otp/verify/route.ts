import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/session';
import { db } from '@/lib/db';
import { user, trialClaimedPhones } from '@genvid/db';
import { verifyOtp, toWaNumber } from '@/lib/otp';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

const schema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit'),
  phone: z.string().trim().optional(),
});

const REASON_MSG: Record<string, string> = {
  expired: 'Kode OTP kedaluwarsa. Minta kode baru.',
  too_many: 'Terlalu banyak percobaan. Minta kode baru.',
  wrong: 'Kode OTP salah.',
};

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Input tidak valid' },
      { status: 400 },
    );
  }

  const phone = (parsed.data.phone?.replace(/\s|-/g, '') || u.phone || '').trim();
  if (!phone) return NextResponse.json({ error: 'Nomor HP belum diisi' }, { status: 400 });

  const result = await verifyOtp(phone, parsed.data.code);
  if (!result.ok) {
    const msg =
      result.reason === 'wrong' && typeof result.attemptsLeft === 'number'
        ? `Kode OTP salah. Sisa ${result.attemptsLeft} percobaan.`
        : (REASON_MSG[result.reason] ?? 'Verifikasi gagal');
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Verified. Claim the free trial if eligible (1 per phone number).
  let trialGranted = false;
  const { TRIAL_VIDEO_ENABLED, TRIAL_CREDITS } = env();
  if (TRIAL_VIDEO_ENABLED && u.tier === 'none' && TRIAL_CREDITS > 0) {
    const canonical = toWaNumber(phone);
    // onConflictDoNothing makes the claim atomic — only the first insert for a
    // given phone returns a row, so the trial can't be granted twice.
    const inserted = await db
      .insert(trialClaimedPhones)
      .values({ phone: canonical, userId: u.id })
      .onConflictDoNothing()
      .returning({ phone: trialClaimedPhones.phone });

    if (inserted.length > 0) {
      await db
        .update(user)
        .set({
          phoneVerified: true,
          creditsRemaining: sql`${user.creditsRemaining} + ${TRIAL_CREDITS}`,
          updatedAt: new Date(),
        })
        .where(eq(user.id, u.id));
      trialGranted = true;
    }
  }

  if (!trialGranted) {
    await db
      .update(user)
      .set({ phoneVerified: true, updatedAt: new Date() })
      .where(eq(user.id, u.id));
  }

  return NextResponse.json({ ok: true, trialGranted });
}
