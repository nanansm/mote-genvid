'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Sparkles,
  Settings2,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';

const ITEMS = [
  { label: 'Overview', href: '/owner', icon: LayoutDashboard },
  { label: 'Users', href: '/owner/users', icon: Users },
  { label: 'Hook Templates', href: '/owner/hooks', icon: Sparkles },
  { label: 'Settings', href: '/owner/settings', icon: Settings2 },
];

export function OwnerSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  async function handleSignOut() {
    await authClient.signOut().catch(() => null);
    window.location.href = '/owner/login';
  }

  return (
    <aside className="flex h-full w-64 flex-col border-r bg-card">
      <div className="border-b px-6 py-5">
        <Link href="/owner" onClick={onNavigate} className="flex items-center gap-2.5">
          <Image src="/logogramsquare.webp" alt="Mote" width={28} height={28} priority />
          <span className="text-lg font-bold tracking-tight">Genvid Admin</span>
          <ShieldCheck className="ml-auto h-4 w-4 text-primary" />
        </Link>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {ITEMS.map((item) => {
          const active =
            pathname === item.href || (item.href !== '/owner' && pathname?.startsWith(item.href));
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
      </nav>

      <div className="border-t p-3">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <LogOut size={18} />
          Keluar
        </button>
      </div>
    </aside>
  );
}
