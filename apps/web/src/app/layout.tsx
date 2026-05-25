import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: 'mote-genvid · Video TikTok dari Prompt',
  description:
    'Bikin video TikTok 9:16 dari prompt teks. Hook viral, subtitle otomatis, langsung jadi. Khusus affiliator Indonesia.',
  applicationName: 'mote-genvid',
  authors: [{ name: 'Mote Kreatif' }],
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/site.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable} suppressHydrationWarning>
      <body className="min-h-dvh bg-background font-sans antialiased">{children}</body>
    </html>
  );
}
