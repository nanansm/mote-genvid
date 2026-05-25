import { requireOnboardedUser } from '@/lib/session';
import { AppShell } from '@/components/layout/app-shell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const u = await requireOnboardedUser();
  return (
    <AppShell
      user={{
        name: u.name,
        email: u.email,
        image: u.image ?? null,
        role: u.role,
      }}
    >
      {children}
    </AppShell>
  );
}
