'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(searchParams.get('mode') === 'signup' ? 'signup' : 'signin');
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === 'signup') {
      const normalizedPhone = phone.replace(/\s|-/g, '');
      if (normalizedPhone.length < 8) {
        setError('Nomor HP minimal 8 digit');
        return;
      }
      startTransition(async () => {
        const res = await authClient.signUp.email({
          email: email.trim().toLowerCase(),
          password,
          name: name.trim(),
          phone: normalizedPhone,
        });
        if (res.error) {
          setError(translateError(res.error.message));
          return;
        }
        setInfo('Pendaftaran berhasil. Cek email kamu untuk verifikasi.');
        router.push('/dashboard');
        router.refresh();
      });
      return;
    }

    startTransition(async () => {
      const res = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });
      if (res.error) {
        setError(translateError(res.error.message));
        return;
      }
      router.push('/dashboard');
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">
          {mode === 'signin' ? 'Masuk ke akun kamu' : 'Daftar akun baru'}
        </CardTitle>
        <CardDescription>
          {mode === 'signin'
            ? 'Pakai email dan password.'
            : 'Lengkapi data untuk mulai bikin video.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Tab switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
                setInfo(null);
              }}
              className={cn(
                'rounded-md py-1.5 transition-colors',
                mode === m
                  ? 'bg-background font-medium text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m === 'signin' ? 'Masuk' : 'Daftar'}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          {mode === 'signup' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="name">Nama lengkap</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Nomor HP</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  placeholder="08123456789"
                  autoComplete="tel"
                />
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
            {mode === 'signup' && (
              <p className="text-xs text-muted-foreground">Minimal 6 karakter.</p>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {info && <p className="text-sm text-emerald-600">{info}</p>}

          <Button type="submit" disabled={pending} className="w-full" size="lg">
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'signin' ? 'Masuk' : 'Daftar'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function translateError(msg: string | undefined): string {
  if (!msg) return 'Terjadi kesalahan';
  const lower = msg.toLowerCase();
  if (lower.includes('invalid') && lower.includes('password')) return 'Email atau password salah';
  if (lower.includes('user') && lower.includes('exists')) return 'Email sudah terdaftar';
  if (lower.includes('user not found')) return 'Akun tidak ditemukan';
  if (lower.includes('too many')) return 'Terlalu banyak percobaan. Coba lagi nanti.';
  return msg;
}
