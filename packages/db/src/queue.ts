/**
 * BullMQ queue names + payload types — shared between producer (web) and
 * consumer (worker).
 */
export const QUEUE_PREFIX = 'genvid:';

export const QUEUES = {
  generateVideo: 'generate-video',
  publishSchedule: 'publish-schedule',
  r2Cleanup: 'r2-cleanup',
  refreshTiktokStats: 'refresh-tiktok-stats',
  subscriptionExpiry: 'subscription-expiry',
} as const;

export interface GenerateVideoPayload {
  jobId: string;
}

export interface PublishSchedulePayload {
  scheduleId: string;
}

export interface R2CleanupPayload {
  /* daily cron, no payload */
}
