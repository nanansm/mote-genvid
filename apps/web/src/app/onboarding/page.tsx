import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/session';
import { PhoneForm } from './phone-form';

export default async function OnboardingPage() {
  const u = await requireUser();
  // If phone already set, no need to onboard again.
  if (u.phone && u.phone.trim().length > 0) redirect('/dashboard');

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Selangkah lagi, {u.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Masukkan nomor HP-mu untuk melengkapi pendaftaran.
          </p>
        </div>
        <PhoneForm />
      </div>
    </div>
  );
}
