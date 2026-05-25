import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/session';
import { db } from '@/lib/db';
import { user } from '@genvid/db';
import { sendOtp, OtpError } from '@/lib/otp';

export const runtime = 'nodejs';

const schema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, 'Nomor HP minimal 8 digit')
    .max(20, 'Nomor HP terlalu panjang')
    .regex(/^[+0-9\s-]+$/, 'Nomor HP hanya boleh berisi angka'),
});

const STATUS_BY_CODE: Record<string, number> = {
  rate_limited: 429,
  not_configured: 503,
  provider_unreachable: 503,
  provider_error: 502,
};

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Format nomor HP salah' },
      { status: 400 },
    );
  }

  const normalized = parsed.data.phone.replace(/\s|-/g, '');
  // Persist the phone the user is verifying so the trial claim ties to it.
  await db
    .update(user)
    .set({ phone: normalized, updatedAt: new Date() })
    .where(eq(user.id, u.id));

  try {
    await sendOtp(normalized);
  } catch (err) {
    if (err instanceof OtpError) {
      return NextResponse.json({ error: err.message }, { status: STATUS_BY_CODE[err.code] ?? 502 });
    }
    console.error('[otp/send] unexpected:', err);
    return NextResponse.json({ error: 'Gagal mengirim OTP. Coba lagi.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
