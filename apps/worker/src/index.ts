import 'dotenv/config';
import { Worker } from 'bullmq';
import { env } from './lib/env.js';
import { getRedis } from './lib/redis.js';
import { installGlobalErrorHandlers } from './lib/process-handlers.js';
import { startKeepAlive } from './lib/keepalive.js';
import { Queue } from 'bullmq';
import { QUEUES, QUEUE_PREFIX, type GenerateVideoPayload, type R2CleanupPayload } from '@genvid/db';
import { processGenerateVideo } from './jobs/generate-video.js';
import { runR2Cleanup } from './jobs/r2-cleanup.js';
import { runSubscriptionExpiry } from './jobs/subscription-expiry.js';
import { runRefreshTiktokStats } from './jobs/refresh-tiktok-stats.js';

installGlobalErrorHandlers('worker');

const e = env();
console.log(`[worker] starting (concurrency=${e.WORKER_CONCURRENCY})`);

const videoWorker = new Worker<GenerateVideoPayload>(
  QUEUES.generateVideo,
  async (job) => {
    console.log(`[worker] received bullmq ${job.id} → jobId=${job.data.jobId}`);
    await processGenerateVideo(job.data.jobId);
    return { ok: true };
  },
  {
    connection: getRedis(),
    prefix: QUEUE_PREFIX,
    concurrency: e.WORKER_CONCURRENCY,
  },
);

videoWorker.on('completed', (job) => {
  console.log(`[worker] job ${job.id} completed`);
});
videoWorker.on('failed', (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err.message);
});

// Daily R2 cleanup cron (PRD §9)
const r2CleanupWorker = new Worker<R2CleanupPayload>(
  QUEUES.r2Cleanup,
  async () => {
    console.log('[worker] running R2 cleanup');
    const res = await runR2Cleanup();
    console.log('[worker] R2 cleanup done:', res);
    return res;
  },
  { connection: getRedis(), prefix: QUEUE_PREFIX, concurrency: 1 },
);

// Hourly subscription expiry cron (PRD §7)
const expiryWorker = new Worker(
  QUEUES.subscriptionExpiry,
  async () => {
    const res = await runSubscriptionExpiry();
    if (res.expired > 0) console.log(`[worker] expired ${res.expired} subscriptions`);
    return res;
  },
  { connection: getRedis(), prefix: QUEUE_PREFIX, concurrency: 1 },
);

// TikTok stats refresh cron (PRD §13)
const statsWorker = new Worker(
  QUEUES.refreshTiktokStats,
  async () => {
    const res = await runRefreshTiktokStats();
    console.log('[worker] tiktok stats refresh:', res);
    return res;
  },
  { connection: getRedis(), prefix: QUEUE_PREFIX, concurrency: 1 },
);

// Schedule the crons
(async () => {
  const r2Queue = new Queue(QUEUES.r2Cleanup, { connection: getRedis(), prefix: QUEUE_PREFIX });
  await r2Queue.upsertJobScheduler('daily-r2-cleanup', { pattern: '0 20 * * *' }, { name: 'daily' });
  const expiryQueue = new Queue(QUEUES.subscriptionExpiry, {
    connection: getRedis(),
    prefix: QUEUE_PREFIX,
  });
  await expiryQueue.upsertJobScheduler(
    'hourly-subscription-expiry',
    { pattern: '7 * * * *' },
    { name: 'hourly' },
  );
  const statsQueue = new Queue(QUEUES.refreshTiktokStats, {
    connection: getRedis(),
    prefix: QUEUE_PREFIX,
  });
  await statsQueue.upsertJobScheduler(
    'tiktok-stats-refresh',
    { pattern: '13 */6 * * *' },
    { name: 'periodic' },
  );
})().catch((err) => console.error('[worker] failed to schedule crons:', err));

// PRD §11.6: delay any heavy warmup ~10s after boot.
setTimeout(() => {
  startKeepAlive();
  console.log('[worker] keepalive started');
}, 10_000);

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} received — closing worker…`);
  await Promise.allSettled([
    videoWorker.close(),
    r2CleanupWorker.close(),
    expiryWorker.close(),
    statsWorker.close(),
  ]);
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
