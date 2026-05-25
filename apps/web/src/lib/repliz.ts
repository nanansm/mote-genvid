import { resolveConfig, type ReplizConfig } from '@genvid/db';
import { getDb } from './db';

/**
 * Repliz API client — TikTok publishing partner used for schedule + push-to-draft.
 *
 * PRD §17 open item: exact endpoints + auth scheme TBD. Stub supports both
 * Bearer (REPLIZ_API_KEY) and Basic Auth (REPLIZ_USERNAME/REPLIZ_PASSWORD).
 */

async function getConfig(): Promise<ReplizConfig & { authHeader: string; base: string }> {
  const { config } = await resolveConfig(getDb(), 'repliz');
  if (!config.baseUrl) {
    throw new Error('Repliz not configured — set REPLIZ_* env or enable in /owner/settings');
  }
  let authHeader: string;
  if (config.apiKey && !config.username) {
    authHeader = `Bearer ${config.apiKey}`;
  } else if (config.username && config.password) {
    const basic = Buffer.from(`${config.username}:${config.password}`).toString('base64');
    authHeader = `Basic ${basic}`;
  } else if (config.apiKey) {
    authHeader = `Bearer ${config.apiKey}`;
  } else {
    throw new Error('Repliz credentials missing');
  }
  return { ...config, authHeader, base: config.baseUrl.replace(/\/$/, '') };
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const cfg = await getConfig();
  const res = await fetch(`${cfg.base}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      Accept: 'application/json',
      Authorization: cfg.authHeader,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Repliz ${path} ${res.status}: ${text.slice(0, 500)}`);
  }
  return (await res.json()) as T;
}

export interface ReplizAuthStart {
  url: string;
}

export async function startTiktokOAuth(opts: {
  state: string;
  redirectUri: string;
}): Promise<ReplizAuthStart> {
  return call<ReplizAuthStart>('/oauth/tiktok/start', {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}

export interface ReplizAccountInfo {
  providerAccountId: string;
  handle: string;
  displayName: string;
  followersCount?: number;
  likesCount?: number;
}

export async function completeTiktokOAuth(opts: {
  code: string;
  state: string;
}): Promise<ReplizAccountInfo> {
  return call<ReplizAccountInfo>('/oauth/tiktok/complete', {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}

export interface ReplizSchedulePost {
  providerAccountId: string;
  videoUrl: string;
  caption: string;
  scheduledAtUtc: string;
}

export interface ReplizScheduleResult {
  scheduleId: string;
}

export async function schedulePost(opts: ReplizSchedulePost): Promise<ReplizScheduleResult> {
  return call<ReplizScheduleResult>('/posts/schedule', {
    method: 'POST',
    body: JSON.stringify(opts),
  });
}

export async function refreshAccountStats(providerAccountId: string): Promise<{
  followersCount?: number;
  likesCount?: number;
}> {
  return call(`/accounts/${encodeURIComponent(providerAccountId)}/stats`);
}

/**
 * Probe Repliz auth — used by /owner/settings "Test" button. Falls back to
 * base URL if `/me` is unavailable (any 2xx = pass).
 */
export async function testRepliz(): Promise<void> {
  const cfg = await getConfig();
  const res = await fetch(`${cfg.base}/me`, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: cfg.authHeader },
  }).catch(() => null);
  if (!res || !res.ok) {
    const status = res?.status ?? 'no-response';
    throw new Error(`Repliz test failed (${status})`);
  }
}
