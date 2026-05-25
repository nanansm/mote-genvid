/**
 * Drizzle schema — Postgres schema `genvid`.
 *
 * Hard rule (PRD §5): only ADD columns/tables, never modify/rename/drop.
 *
 * Tables:
 *   - better-auth core: user, session, account, verification
 *   - product: tiktok_accounts, jobs, schedules, hook_templates, transactions
 */
import {
  pgSchema,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  numeric,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const genvid = pgSchema('genvid');

// ---------- Enums (as text + check is left to app; Drizzle pgEnum tied to public schema is messy) ----------

export const USER_ROLE = ['user', 'owner'] as const;
export type UserRole = (typeof USER_ROLE)[number];

export const TIER = ['none', 'starter', 'pro', 'business'] as const;
export type TierName = (typeof TIER)[number];

export const SUBSCRIPTION_STATUS = ['inactive', 'active', 'expired'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUS)[number];

export const JOB_STATUS = [
  'queued',
  'generating_image',
  'generating_video',
  'processing',
  'done',
  'failed',
] as const;
export type JobStatus = (typeof JOB_STATUS)[number];

export const SCENE_MODE = ['single', 'multi'] as const;
export type SceneMode = (typeof SCENE_MODE)[number];

export const SCHEDULE_STATUS = ['pending', 'scheduled', 'published', 'failed'] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUS)[number];

export const HOOK_NICHE = ['affiliator', 'fnb', 'fashion', 'general'] as const;
export type HookNiche = (typeof HOOK_NICHE)[number];

export const TRANSACTION_STATUS = ['pending', 'paid', 'failed', 'expired'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUS)[number];

export const APP_SETTING_CATEGORY = ['smtp', 'r2', 'ipaymu', 'falai', 'repliz'] as const;
export type AppSettingCategory = (typeof APP_SETTING_CATEGORY)[number];

export const APP_SETTING_TEST_STATUS = ['success', 'failed'] as const;
export type AppSettingTestStatus = (typeof APP_SETTING_TEST_STATUS)[number];

// ---------- better-auth tables ----------

export const user = genvid.table(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),

    // Product extensions (PRD §5)
    phone: text('phone'),
    role: text('role', { enum: USER_ROLE }).notNull().default('user'),
    tier: text('tier', { enum: TIER }).notNull().default('none'),
    creditsRemaining: integer('credits_remaining').notNull().default(0),
    creditsCycleStart: timestamp('credits_cycle_start', { withTimezone: true }),
    subscriptionStatus: text('subscription_status', { enum: SUBSCRIPTION_STATUS })
      .notNull()
      .default('inactive'),
    subscriptionExpiresAt: timestamp('subscription_expires_at', { withTimezone: true }),

    // Per-user feature flags (owner-controlled). Hidden by default; multi-scene
    // and 15s duration only appear when the owner enables them for this user.
    featureMultiscene: boolean('feature_multiscene').notNull().default(false),
    featureDuration15s: boolean('feature_duration15s').notNull().default(false),

    // WhatsApp phone verification (used to gate the free trial).
    phoneVerified: boolean('phone_verified').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('user_email_unique').on(t.email)],
);

export const session = genvid.table(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('session_token_unique').on(t.token), index('session_user_idx').on(t.userId)],
);

export const account = genvid.table(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('account_user_idx').on(t.userId),
    uniqueIndex('account_provider_account_unique').on(t.providerId, t.accountId),
  ],
);

export const verification = genvid.table('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Product tables ----------

export const tiktokAccounts = genvid.table(
  'tiktok_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    providerAccountId: text('provider_account_id').notNull(),
    handle: text('handle').notNull(),
    displayName: text('display_name').notNull(),
    followersCount: integer('followers_count'),
    likesCount: integer('likes_count'),
    connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    index('tiktok_accounts_user_idx').on(t.userId),
    uniqueIndex('tiktok_accounts_provider_unique').on(t.providerAccountId),
  ],
);

export const hookTemplates = genvid.table(
  'hook_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    niche: text('niche', { enum: HOOK_NICHE }).notNull(),
    label: text('label').notNull(),
    pattern: text('pattern').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('hook_templates_niche_idx').on(t.niche)],
);

export const jobs = genvid.table(
  'jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status', { enum: JOB_STATUS }).notNull().default('queued'),
    prompt: text('prompt').notNull(),
    motionPrompt: text('motion_prompt'),
    hookTemplateId: uuid('hook_template_id').references(() => hookTemplates.id, {
      onDelete: 'set null',
    }),
    hookText: text('hook_text'),
    // Trial jobs (free trial credit) get a small watermark and are capped at
    // 5s/single/download-only.
    isTrial: boolean('is_trial').notNull().default(false),
    // Voiceover (added): off by default; script is user-written, voice is the
    // id-ID gender toggle ('female' | 'male').
    voiceoverEnabled: boolean('voiceover_enabled').notNull().default(false),
    voiceGender: text('voice_gender'),
    voiceoverScript: text('voiceover_script'),
    sceneMode: text('scene_mode', { enum: SCENE_MODE }).notNull().default('single'),
    durationSeconds: integer('duration_seconds').notNull().default(5),
    // User-provided reference photos (fal.storage URLs) — empty for legacy
    // text-only jobs, 2–5 items for image-composition jobs.
    referenceImageUrls: jsonb('reference_image_urls').$type<string[]>(),
    // Optional preset id ('ootd' | 'beauty' | 'promo' | 'custom' | null).
    style: text('style'),
    imageUrls: jsonb('image_urls').$type<string[]>(),
    clipUrls: jsonb('clip_urls').$type<string[]>(),
    finalVideoR2Key: text('final_video_r2_key'),
    finalVideoUrl: text('final_video_url'),
    r2ExpiresAt: timestamp('r2_expires_at', { withTimezone: true }),
    costUsd: numeric('cost_usd', { precision: 10, scale: 4 }),
    creditsCharged: integer('credits_charged').notNull().default(1),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('jobs_user_idx').on(t.userId),
    index('jobs_status_idx').on(t.status),
    index('jobs_created_idx').on(t.createdAt),
  ],
);

export const schedules = genvid.table(
  'schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    tiktokAccountId: uuid('tiktok_account_id')
      .notNull()
      .references(() => tiktokAccounts.id, { onDelete: 'cascade' }),
    caption: text('caption').notNull().default(''),
    scheduledAtWib: timestamp('scheduled_at_wib', { withTimezone: false }).notNull(),
    scheduledAtUtc: timestamp('scheduled_at_utc', { withTimezone: true }).notNull(),
    replizScheduleId: text('repliz_schedule_id'),
    status: text('status', { enum: SCHEDULE_STATUS }).notNull().default('pending'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('schedules_job_idx').on(t.jobId),
    index('schedules_account_idx').on(t.tiktokAccountId),
    index('schedules_scheduled_utc_idx').on(t.scheduledAtUtc),
  ],
);

export const transactions = genvid.table(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    tier: text('tier', { enum: TIER }).notNull(),
    amount: integer('amount').notNull(),
    ipaymuSessionId: text('ipaymu_session_id'),
    ipaymuTransactionId: text('ipaymu_transaction_id'),
    status: text('status', { enum: TRANSACTION_STATUS }).notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [
    index('transactions_user_idx').on(t.userId),
    index('transactions_status_idx').on(t.status),
    uniqueIndex('transactions_ipaymu_session_unique').on(t.ipaymuSessionId),
  ],
);

// ---------- Trial claim ledger (1 free trial per phone number) ----------

export const trialClaimedPhones = genvid.table('trial_claimed_phones', {
  // Normalized phone (digits, country code, no '+') as the natural key so a
  // number can only ever claim the trial once.
  phone: text('phone').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- App settings (encrypted overrides for SMTP/R2/iPaymu/fal.ai/Repliz) ----------

export const appSettings = genvid.table('app_settings', {
  // PK = the category id so there's exactly one row per category.
  id: text('id').primaryKey(), // 'smtp' | 'r2' | 'ipaymu' | 'falai' | 'repliz'
  category: text('category', { enum: APP_SETTING_CATEGORY }).notNull(),
  configEncrypted: text('config_encrypted'),
  enabled: boolean('enabled').notNull().default(false),
  lastTestedAt: timestamp('last_tested_at', { withTimezone: true }),
  lastTestStatus: text('last_test_status', { enum: APP_SETTING_TEST_STATUS }),
  lastTestError: text('last_test_error'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
});

// ---------- Type exports ----------

export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;
export type TiktokAccount = typeof tiktokAccounts.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type Schedule = typeof schedules.$inferSelect;
export type HookTemplate = typeof hookTemplates.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type AppSetting = typeof appSettings.$inferSelect;
export type TrialClaimedPhone = typeof trialClaimedPhones.$inferSelect;
