import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { transactions } from '@genvid/db';
import { getCurrentUser } from '@/lib/session';
import { createPaymentSession } from '@/lib/ipaymu';
import { tierConfig } from '@/lib/credits';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

const schema = z.object({
  tier: z.enum(['starter', 'pro', 'business']),
});

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });
  if (!u.phone) return NextResponse.json({ error: 'Lengkapi profil dulu' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Tier tidak valid' }, { status: 400 });
  }
  const cfg = tierConfig(parsed.data.tier);
  if (!cfg) return NextResponse.json({ error: 'Tier tidak valid' }, { status: 400 });

  // Create pending transaction first
  const [tx] = await db
    .insert(transactions)
    .values({
      userId: u.id,
      tier: cfg.id,
      amount: cfg.priceIDR,
      status: 'pending',
    })
    .returning({ id: transactions.id });

  if (!tx) return NextResponse.json({ error: 'Gagal membuat transaksi' }, { status: 500 });

  const e = env();
  const baseUrl = e.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');

  try {
    const session = await createPaymentSession({
      product: [`Langganan ${cfg.label}`],
      qty: [1],
      price: [cfg.priceIDR],
      referenceId: tx.id,
      buyerName: u.name,
      buyerEmail: u.email,
      buyerPhone: u.phone,
      returnUrl: `${baseUrl}/settings/langganan?status=paid&ref=${tx.id}`,
      cancelUrl: `${baseUrl}/settings/langganan?status=cancel&ref=${tx.id}`,
      notifyUrl: e.IPAYMU_CALLBACK_URL ?? `${baseUrl}/api/payment/ipaymu/callback`,
    });

    await db
      .update(transactions)
      .set({ ipaymuSessionId: session.sessionId })
      .where(eq(transactions.id, tx.id));

    return NextResponse.json({ url: session.url, sessionId: session.sessionId });
  } catch (err) {
    console.error('[ipaymu] create session failed:', err);
    return NextResponse.json(
      { error: 'Gagal memulai pembayaran. Coba lagi.' },
      { status: 502 },
    );
  }
}
