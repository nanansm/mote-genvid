import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { requireOnboardedUser } from '@/lib/session';
import { db } from '@/lib/db';
import { jobs } from '@genvid/db';
import { JobProgress } from './job-progress';

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireOnboardedUser();
  const { id } = await params;
  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, u.id)))
    .limit(1);
  if (!job) notFound();
  return <JobProgress jobId={job.id} initialStatus={job.status} />;
}
