import { and, isNotNull, lt, eq, ne } from 'drizzle-orm';
import { getDb, schema } from '../lib/db.js';
import { deleteFromR2 } from '../lib/r2.js';

/**
 * Daily cron: delete R2 objects whose r2_expires_at has passed AND which are
 * not still referenced by a pending/scheduled (unpublished) schedule row.
 */
export async function runR2Cleanup(): Promise<{ deleted: number; skipped: number }> {
  const db = getDb();
  const now = new Date();

  // Candidate expired jobs
  const expired = await db
    .select()
    .from(schema.jobs)
    .where(
      and(
        isNotNull(schema.jobs.finalVideoR2Key),
        isNotNull(schema.jobs.r2ExpiresAt),
        lt(schema.jobs.r2ExpiresAt, now),
      ),
    );

  let deleted = 0;
  let skipped = 0;

  for (const job of expired) {
    // Skip if any not-yet-published schedule still references this job.
    const heldByPending = await db
      .select({ id: schema.schedules.id })
      .from(schema.schedules)
      .where(
        and(eq(schema.schedules.jobId, job.id), ne(schema.schedules.status, 'published')),
      )
      .limit(1);
    if (heldByPending.length > 0) {
      skipped++;
      continue;
    }

    if (!job.finalVideoR2Key) continue;
    try {
      await deleteFromR2(job.finalVideoR2Key);
      await db
        .update(schema.jobs)
        .set({
          finalVideoR2Key: null,
          finalVideoUrl: null,
          r2ExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.jobs.id, job.id));
      deleted++;
    } catch (err) {
      console.error(`[r2-cleanup] failed to delete ${job.finalVideoR2Key}:`, err);
    }
  }
  return { deleted, skipped };
}
