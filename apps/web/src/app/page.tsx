import Link from 'next/link';
import {
  ArrowRight,
  Sparkles,
  ImagePlus,
  Wand2,
  Download,
  Calendar,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Logo } from '@/components/brand/logo';
import { formatIDR } from '@/lib/format';
import { tierCatalog } from '@/lib/credits';
import { getServerSession } from '@/lib/session';
import { redirect } from 'next/navigation';

export default async function LandingPage() {
  const s = await getServerSession();
  if (s) redirect('/dashboard');

  const tiers = tierCatalog();

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top nav */}
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/">
            <Logo size={28} />
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Masuk</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/login?mode=signup">Daftar gratis</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 md:py-24">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3 w-3" />
            Khusus affiliator TikTok Indonesia
          </div>
          <h1 className="text-balance text-4xl font-bold tracking-tight md:text-6xl">
            Upload foto kamu, jadi video TikTok dalam{' '}
            <span className="text-primary">1 menit</span>.
          </h1>
          <p className="mt-6 text-balance text-lg text-muted-foreground md:text-xl">
            Gabungin foto wajah, outfit, dan produk kamu. AI yang racik jadi video 9:16 dengan
            hook overlay &amp; subtitle. Tinggal download atau jadwalin upload ke TikTok.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/login?mode=signup">
                Mulai Bikin <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="#harga">Lihat harga</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Tanpa kartu kredit · Daftar &lt; 30 detik
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-6xl px-4 py-12">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight">Cara kerjanya</h2>
          <p className="mt-1 text-muted-foreground">3 step, gak ribet.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              n: '1',
              icon: ImagePlus,
              title: 'Upload foto',
              desc: 'Foto wajah kamu + outfit/produk. 2-5 referensi.',
            },
            {
              n: '2',
              icon: Wand2,
              title: 'AI gabungin',
              desc: 'AI bikin gambar yang realistic, ke-mix wajah kamu.',
            },
            {
              n: '3',
              icon: Download,
              title: 'Jadi video',
              desc: 'Animated jadi video TikTok 9:16, download atau jadwalkan.',
            },
          ].map((f) => (
            <Card key={f.n}>
              <CardContent className="p-6">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {f.n}
                  </span>
                  <f.icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <h3 className="mb-1 font-semibold">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="harga" className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Harga simple</h2>
          <p className="mt-2 text-muted-foreground">
            Bayar bulanan. 1 video = 1 kredit. Reset tiap bulan.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {tiers.map((t) => (
            <Card
              key={t.id}
              className={
                t.id === 'pro'
                  ? 'border-primary ring-2 ring-primary/30'
                  : undefined
              }
            >
              <CardContent className="p-6">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-lg font-bold">{t.label}</h3>
                  {t.id === 'pro' && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                      Populer
                    </span>
                  )}
                </div>
                <div className="mb-4 text-3xl font-bold tracking-tight">
                  {formatIDR(t.priceIDR)}
                  <span className="text-base font-normal text-muted-foreground">/bln</span>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>{t.credits} video per bulan</li>
                  <li>{t.allowsMultiScene ? 'Single + multi-scene' : 'Single scene saja'}</li>
                  <li>Hook overlay + subtitle</li>
                  <li className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5" />
                    Jadwalkan upload TikTok
                  </li>
                </ul>
                <Button
                  asChild
                  className="mt-6 w-full"
                  variant={t.id === 'pro' ? 'default' : 'outline'}
                >
                  <Link href="/login?mode=signup">Pilih {t.label}</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Sound viral &amp; link produk ditambah manual di TikTok setelah download (keterbatasan
          API TikTok).
        </p>
      </section>

      <footer className="mt-auto border-t">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-6 text-sm text-muted-foreground">
          <span>© {new Date().getFullYear()} Mote Kreatif</span>
          <span>genvid.motekreatif.com</span>
        </div>
      </footer>
    </div>
  );
}
