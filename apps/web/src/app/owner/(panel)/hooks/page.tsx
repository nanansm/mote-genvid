import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { hookTemplates } from '@genvid/db';
import { HooksAdmin } from './hooks-admin';

export default async function OwnerHooksPage() {
  const list = await db.select().from(hookTemplates).orderBy(desc(hookTemplates.createdAt));
  return (
    <div className="space-y-4">
      <header>
        <h1>Hook Templates</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Template hook viral per niche. Bisa edit, hapus, atau tambah baru.
        </p>
      </header>
      <HooksAdmin initial={list.map((h) => ({ ...h, createdAt: h.createdAt.toISOString() }))} />
    </div>
  );
}
