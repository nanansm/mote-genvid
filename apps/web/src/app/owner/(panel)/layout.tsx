import { requireOwner } from '@/lib/session';
import { OwnerSidebar } from '@/components/owner/owner-sidebar';
import { OwnerMobileNav } from '@/components/owner/owner-mobile-nav';

export default async function OwnerPanelLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed left-0 top-0 z-40 hidden h-dvh md:block">
        <OwnerSidebar />
      </aside>
      <OwnerMobileNav />
      <main className="min-h-dvh px-4 py-6 md:ml-64 md:px-8 md:py-10">{children}</main>
    </div>
  );
}
