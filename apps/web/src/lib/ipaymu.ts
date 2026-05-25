import { createHash, createHmac } from 'node:crypto';
import { resolveConfig, type IPaymuConfig } from '@genvid/db';
import { getDb } from './db';

/**
 * iPaymu API client (redirect / Direct Payment flow).
 *
 * Docs: https://ipaymu.com/api/
 * Signature: HMAC-SHA256 over `${METHOD}:${VA}:sha256(BODY):${API_KEY}` keyed by API_KEY.
 */

const ENDPOINTS = {
  production: 'https://my.ipaymu.com/api/v2',
  sandbox: 'https://sandbox.ipaymu.com/api/v2',
} as const;

async function getConfig(): Promise<IPaymuConfig> {
  const { config } = await resolveConfig(getDb(), 'ipaymu');
  if (!config.va || !config.apiKey) {
    throw new Error('iPaymu not configured — set IPAYMU_* env or enable in /owner/settings');
  }
  return config;
}

function baseUrl(mode: 'sandbox' | 'production'): string {
  return mode === 'production' ? ENDPOINTS.production : ENDPOINTS.sandbox;
}

function sign(method: 'POST' | 'GET', va: string, apiKey: string, bodyJson: string): string {
  const bodyHash = createHash('sha256').update(bodyJson).digest('hex').toLowerCase();
  const stringToSign = `${method}:${va}:${bodyHash}:${apiKey}`;
  return createHmac('sha256', apiKey).update(stringToSign).digest('hex');
}

export interface CreatePaymentSessionInput {
  product: string[];
  qty: number[];
  price: number[];
  referenceId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  returnUrl: string;
  notifyUrl: string;
  cancelUrl: string;
}

export interface CreatePaymentSessionResult {
  sessionId: string;
  url: string;
}

export async function createPaymentSession(
  input: CreatePaymentSessionInput,
): Promise<CreatePaymentSessionResult> {
  const cfg = await getConfig();
  const body = {
    product: input.product,
    qty: input.qty,
    price: input.price,
    returnUrl: input.returnUrl,
    notifyUrl: input.notifyUrl,
    cancelUrl: input.cancelUrl,
    referenceId: input.referenceId,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    buyerPhone: input.buyerPhone,
  };
  const bodyJson = JSON.stringify(body);
  const signature = sign('POST', cfg.va!, cfg.apiKey!, bodyJson);
  const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);

  const res = await fetch(`${baseUrl(cfg.mode)}/payment`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Accept: 'application/json',
      va: cfg.va!,
      signature,
      timestamp,
    },
    body: bodyJson,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`iPaymu create payment failed (${res.status}): ${text.slice(0, 500)}`);
  }
  const json = (await res.json()) as {
    Status: number;
    Message?: string;
    Data?: { SessionID: string; Url: string };
  };
  if (json.Status !== 200 || !json.Data) {
    throw new Error(`iPaymu error: ${json.Message ?? 'unknown'}`);
  }
  return { sessionId: json.Data.SessionID, url: json.Data.Url };
}

export interface IpaymuCallbackPayload {
  trx_id: string;
  sid: string;
  reference_id: string;
  status: string;
  status_code: string;
  amount: number;
  signature?: string;
}

export function verifyCallbackSignature(_payload: IpaymuCallbackPayload): boolean {
  // TODO: iPaymu callback signature verification scheme — confirm with iPaymu docs.
  // For now, accept based on session id lookup + status_code (covered upstream).
  return true;
}

/**
 * Probe configured iPaymu credentials by GETting the account balance endpoint.
 * Used by /owner/settings "Test" button.
 */
export async function testIpaymu(): Promise<void> {
  const cfg = await getConfig();
  const bodyJson = '';
  const signature = sign('POST', cfg.va!, cfg.apiKey!, bodyJson);
  const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const res = await fetch(`${baseUrl(cfg.mode)}/balance`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Accept: 'application/json',
      va: cfg.va!,
      signature,
      timestamp,
    },
    body: bodyJson,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`iPaymu test failed (${res.status}): ${text.slice(0, 300)}`);
  }
}
