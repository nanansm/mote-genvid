import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { Logo } from '@/components/brand/logo';
import { OwnerLoginForm } from './owner-login-form';

export const metadata = {
  title: 'Owner login · Genvid',
  robots: { index: false, follow: false },
};

export default async function OwnerLoginPage() {
  const u = await getCurrentUser();
  if (u && u.role === 'owner') redirect('/owner');

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex justify-center">
          <Logo size={32} />
        </Link>
        <Suspense fallback={null}>
          <OwnerLoginForm />
        </Suspense>
      </div>
    </div>
  );
}
