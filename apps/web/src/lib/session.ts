import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { auth } from './auth';
import { db } from './db';
import { user as userTable, type User } from '@genvid/db';

export async function getServerSession() {
  return auth.api.getSession({ headers: await headers() });
}

/**
 * Loads the full user row (with product columns) from DB by session id.
 * Returns null if no session.
 */
export async function getCurrentUser(): Promise<User | null> {
  const s = await getServerSession();
  if (!s) return null;
  const rows = await db.select().from(userTable).where(eq(userTable.id, s.user.id)).limit(1);
  return rows[0] ?? null;
}

export async function requireUser(redirectTo = '/login'): Promise<User> {
  const u = await getCurrentUser();
  if (!u) redirect(redirectTo);
  return u;
}

export async function requireOnboardedUser(): Promise<User> {
  const u = await requireUser();
  if (!u.phone || u.phone.trim().length === 0) redirect('/onboarding');
  return u;
}

export async function requireOwner(): Promise<User> {
  const s = await getServerSession();
  if (!s) redirect('/owner/login');
  const u = await getCurrentUser();
  if (!u) redirect('/owner/login');
  // Non-owner users are denied with a deliberate redirect to /owner/login (not
  // /dashboard) so the URL alone doesn't reveal that you've successfully logged
  // in as a non-owner.
  if (u.role !== 'owner') redirect('/owner/login?error=forbidden');
  return u;
}
