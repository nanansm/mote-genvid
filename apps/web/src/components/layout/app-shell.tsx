'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Menu,
  X,
  LayoutDashboard,
  History,
  Settings,
  LogOut,
  ShieldCheck,
  PlusCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { authClient } from '@/lib/auth-client';

interface AppShellProps {
  user: {
    name: string;
    email: string;
    image: string | null;
    role: 'user' | 'owner';
  };
  children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const items = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/dashboard/generate', label: 'Buat Video', icon: PlusCircle },
    { href: '/dashboard/history', label: 'Riwayat', icon: History },
    { href: '/settings', label: 'Pengaturan', icon: Settings },
  ] as const;

  async function handleSignOut() {
    await authClient.signOut();
    window.location.href = '/';
  }

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed left-0 top-0 z-40 hidden h-dvh md:block">
        <SidebarBody
          items={items}
          pathname={pathname}
          user={user}
          onSignOut={handleSignOut}
        />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="absolute left-0 top-0 h-dvh w-72 max-w-[85%]">
            <SidebarBody
              items={items}
              pathname={pathname}
              user={user}
              onSignOut={handleSignOut}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </div>
      )}

      <div className="md:ml-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Image src="/logogramsquare.webp" alt="Mote" width={24} height={24} priority />
            <span className="font-bold tracking-tight">Genvid</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
            className="rounded-md p-2 hover:bg-secondary"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-10">{children}</main>
      </div>
    </div>
  );
}

function SidebarBody({
  items,
  pathname,
  user,
  onSignOut,
  onNavigate,
}: {
  items: ReadonlyArray<{
    href: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }>;
  pathname: string;
  user: AppShellProps['user'];
  onSignOut: () => void;
  onNavigate?: () => void;
}) {
  return (
    <aside className="flex h-full w-64 flex-col border-r bg-card">
      <div className="border-b px-6 py-5">
        <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5">
          <Image src="/logogramsquare.webp" alt="Mote" width={28} height={28} priority />
          <span className="text-lg font-bold tracking-tight">Genvid</span>
          <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
            beta
          </span>
        </Link>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname?.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              <Icon size={18} />
              {item.label}
            </Link>
          );
        })}
        {user.role === 'owner' && (
          <Link
            href="/owner"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10"
          >
            <ShieldCheck size={18} />
            Owner Panel
          </Link>
        )}
      </nav>

      <div className="border-t p-3">
        <div className="mb-2 px-2">
          <div className="truncate text-sm font-medium">{user.name}</div>
          <div className="truncate text-xs text-muted-foreground">{user.email}</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <LogOut size={18} />
          Keluar
        </button>
      </div>
    </aside>
  );
}
