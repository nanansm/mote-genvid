import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { transactions } from '@genvid/db';
import { activateTier } from '@/lib/subscription';
import { verifyCallbackSignature, type IpaymuCallbackPayload } from '@/lib/ipaymu';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * iPaymu posts callback as application/x-www-form-urlencoded.
 * status_code: "1" = success, "0" = pending, "-1" = failed.
 */
export async function POST(req: Request) {
  let payload: IpaymuCallbackPayload;
  const contentType = req.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    payload = (await req.json()) as IpaymuCallbackPayload;
  } else {
    const form = await req.formData();
    payload = {
      trx_id: String(form.get('trx_id') ?? ''),
      sid: String(form.get('sid') ?? ''),
      reference_id: String(form.get('reference_id') ?? ''),
      status: String(form.get('status') ?? ''),
      status_code: String(form.get('status_code') ?? ''),
      amount: Number(form.get('amount') ?? 0),
      signature: String(form.get('signature') ?? '') || undefined,
    };
  }

  if (!verifyCallbackSignature(payload)) {
    console.warn('[ipaymu callback] signature mismatch', payload);
    return NextResponse.json({ ok: false, error: 'signature mismatch' }, { status: 400 });
  }

  const referenceId = payload.reference_id || payload.sid;
  if (!referenceId) {
    return NextResponse.json({ ok: false, error: 'missing reference_id' }, { status: 400 });
  }

  const [tx] = await db
    .select()
    .from(transactions)
    .where(eq(transactions.id, referenceId))
    .limit(1);

  if (!tx) {
    return NextResponse.json({ ok: false, error: 'transaction not found' }, { status: 404 });
  }

  // Idempotency — if already paid, no-op.
  if (tx.status === 'paid') {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  if (payload.status_code === '1') {
    await db
      .update(transactions)
      .set({
        status: 'paid',
        ipaymuTransactionId: payload.trx_id,
        paidAt: new Date(),
      })
      .where(eq(transactions.id, tx.id));
    await activateTier(tx.userId, tx.tier);
    return NextResponse.json({ ok: true });
  }

  if (payload.status_code === '-1') {
    await db
      .update(transactions)
      .set({ status: 'failed', ipaymuTransactionId: payload.trx_id })
      .where(eq(transactions.id, tx.id));
    return NextResponse.json({ ok: true, status: 'failed' });
  }

  // pending or unknown — leave as pending
  return NextResponse.json({ ok: true, status: 'pending' });
}
