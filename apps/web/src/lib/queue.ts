import { Queue } from 'bullmq';
import { QUEUES, QUEUE_PREFIX, type GenerateVideoPayload } from '@genvid/db';
import { getRedis } from './redis';

const QUEUE_KEY = Symbol.for('genvid.web.queues');
type G = typeof globalThis & {
  [QUEUE_KEY]?: { generateVideo: Queue<GenerateVideoPayload> };
};
const g = globalThis as G;

function getQueues() {
  if (g[QUEUE_KEY]) return g[QUEUE_KEY];
  const connection = getRedis();
  g[QUEUE_KEY] = {
    generateVideo: new Queue<GenerateVideoPayload>(QUEUES.generateVideo, {
      connection,
      prefix: QUEUE_PREFIX,
      defaultJobOptions: {
        attempts: 1, // we handle retries via UI re-submit; preserve user intent
        removeOnComplete: { age: 24 * 3600, count: 1000 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    }),
  };
  return g[QUEUE_KEY];
}

export async function enqueueGenerateVideo(jobId: string): Promise<void> {
  await getQueues().generateVideo.add(
    'generate',
    { jobId },
    { jobId: `genvid-${jobId}` }, // idempotency
  );
}
