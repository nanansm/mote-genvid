import { randomInt } from 'node:crypto';
import { getRedis } from './redis';
import { env } from './env';

/**
 * WhatsApp OTP module — intentionally provider-agnostic.
 *
 * The OTP lifecycle (generate, store, rate-limit, verify) lives here and only
 * touches Redis. The actual WhatsApp delivery is isolated in `sendWhatsApp`
 * (the Evolution API adapter), so swapping providers later means editing that
 * single function — nothing else.
 *
 * Redis keys (raw client has no keyPrefix, so we include `genvid:` ourselves):
 *   genvid:otp:{phone}      → { code, attempts }   TTL 5 min
 *   genvid:otp:rl:{phone}   → send counter          TTL 1 hour
 */

const OTP_TTL_S = 300; // 5 minutes
const MAX_VERIFY_ATTEMPTS = 3;
const MAX_SENDS_PER_HOUR = 3;
const RL_WINDOW_S = 3600;
const CODE_LENGTH = 6;

export type OtpErrorCode =
  | 'rate_limited'
  | 'not_configured'
  | 'provider_unreachable'
  | 'provider_error';

export class OtpError extends Error {
  constructor(
    message: string,
    public readonly code: OtpErrorCode,
  ) {
    super(message);
    this.name = 'OtpError';
  }
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'expired' | 'too_many' | 'wrong'; attemptsLeft?: number };

const otpKey = (phone: string) => `genvid:otp:${phone}`;
const rlKey = (phone: string) => `genvid:otp:rl:${phone}`;

/**
 * Canonical WhatsApp number: digits only, Indonesian country code, no '+'/'0'.
 * Used as the WA recipient, the Redis key, and the trial-claim ledger key so a
 * number maps to exactly one identity regardless of how it was typed.
 */
export function toWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

/** Generate + store an OTP and deliver it over WhatsApp. */
export async function sendOtp(rawPhone: string): Promise<void> {
  const phone = toWaNumber(rawPhone);
  const redis = getRedis();

  // Rate limit: max 3 sends per number per hour.
  const sends = await redis.incr(rlKey(phone));
  if (sends === 1) await redis.expire(rlKey(phone), RL_WINDOW_S);
  if (sends > MAX_SENDS_PER_HOUR) {
    throw new OtpError('Terlalu banyak permintaan OTP. Coba lagi dalam 1 jam.', 'rate_limited');
  }

  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
  await redis.set(otpKey(phone), JSON.stringify({ code, attempts: 0 }), 'EX', OTP_TTL_S);

  try {
    await sendWhatsApp(
      phone,
      `Kode OTP Genvid kamu: ${code}. Berlaku 5 menit. Jangan bagikan ke siapa pun.`,
    );
  } catch (err) {
    // Roll back the rate-limit increment so a delivery failure doesn't burn an
    // attempt, and clear the unsent code.
    await redis.decr(rlKey(phone)).catch(() => {});
    await redis.del(otpKey(phone)).catch(() => {});
    throw err;
  }
}

/** Verify a submitted code. Consumes the OTP on success. */
export async function verifyOtp(rawPhone: string, code: string): Promise<VerifyResult> {
  const phone = toWaNumber(rawPhone);
  const redis = getRedis();
  const raw = await redis.get(otpKey(phone));
  if (!raw) return { ok: false, reason: 'expired' };

  let data: { code: string; attempts: number };
  try {
    data = JSON.parse(raw);
  } catch {
    await redis.del(otpKey(phone));
    return { ok: false, reason: 'expired' };
  }

  if (data.attempts >= MAX_VERIFY_ATTEMPTS) {
    await redis.del(otpKey(phone));
    return { ok: false, reason: 'too_many' };
  }

  if (data.code !== code.trim()) {
    data.attempts += 1;
    const ttl = await redis.ttl(otpKey(phone));
    await redis.set(otpKey(phone), JSON.stringify(data), 'EX', ttl > 0 ? ttl : OTP_TTL_S);
    return { ok: false, reason: 'wrong', attemptsLeft: MAX_VERIFY_ATTEMPTS - data.attempts };
  }

  await redis.del(otpKey(phone));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Provider adapter — Evolution API (WhatsApp). Swap this single function to
// change providers.
// ---------------------------------------------------------------------------
async function sendWhatsApp(phone: string, text: string): Promise<void> {
  const { EVOLUTION_BASE_URL, EVOLUTION_API_KEY, EVOLUTION_INSTANCE } = env();
  if (!EVOLUTION_BASE_URL || !EVOLUTION_API_KEY || !EVOLUTION_INSTANCE) {
    throw new OtpError('Layanan OTP WhatsApp belum dikonfigurasi.', 'not_configured');
  }

  const url = `${EVOLUTION_BASE_URL.replace(/\/$/, '')}/message/sendText/${EVOLUTION_INSTANCE}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ number: phone, text }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error('[otp] Evolution unreachable:', (err as Error).message);
    throw new OtpError(
      'Gagal terhubung ke layanan WhatsApp. Coba lagi sebentar.',
      'provider_unreachable',
    );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error('[otp] Evolution send failed:', res.status, body.slice(0, 300));
    throw new OtpError(
      'Gagal mengirim OTP WhatsApp. Pastikan nomor benar dan coba lagi.',
      'provider_error',
    );
  }
}
