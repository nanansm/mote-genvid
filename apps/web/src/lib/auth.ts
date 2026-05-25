import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { getDb } from './db';
import * as schema from '@genvid/db';
import { env } from './env';
import { sendVerificationEmail, sendResetPasswordEmail } from './email';

const e = env();

export const auth = betterAuth({
  appName: 'genvid',
  baseURL: e.BETTER_AUTH_URL,
  secret: e.BETTER_AUTH_SECRET,

  database: drizzleAdapter(getDb(), {
    provider: 'pg',
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false, // don't block login on unverified
    autoSignIn: true,
    minPasswordLength: 6,
    sendResetPassword: async ({ user, url }) => {
      await sendResetPasswordEmail({ to: user.email, name: user.name, url });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail({ to: user.email, name: user.name, url });
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh once a day
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 min
    },
  },

  user: {
    additionalFields: {
      phone: { type: 'string', required: true, input: true },
      role: { type: 'string', required: false, defaultValue: 'user', input: false },
      tier: { type: 'string', required: false, defaultValue: 'none', input: false },
      creditsRemaining: { type: 'number', required: false, defaultValue: 0, input: false },
      subscriptionStatus: {
        type: 'string',
        required: false,
        defaultValue: 'inactive',
        input: false,
      },
    },
  },

  advanced: {
    cookiePrefix: 'genvid',
    useSecureCookies: e.NODE_ENV === 'production',
  },

  plugins: [nextCookies()],
});

export type Auth = typeof auth;
export type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;
