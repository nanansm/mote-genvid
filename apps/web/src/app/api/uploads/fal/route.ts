/**
 * Server proxy: client uploads a (resized) image as multipart, we forward to
 * fal.storage with the server-side FAL_KEY and return the public URL.
 *
 * Why proxy instead of direct upload from browser:
 *   - FAL_KEY must NOT be exposed to the browser.
 *   - Lets us enforce auth + size + count limits per user.
 *
 * Cap: 8 MB per file (client should resize to ~1.5 MB before sending).
 */
import { NextResponse } from 'next/server';
import { fal } from '@fal-ai/client';
import { resolveConfig } from '@genvid/db';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

let configured = false;
async function ensureFal() {
  if (configured) return;
  const { config } = await resolveConfig(db, 'falai');
  if (!config.apiKey) throw new Error('fal.ai not configured');
  fal.config({ credentials: config.apiKey });
  configured = true;
}

export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: 'Tidak terautentikasi' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'File hilang' }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: 'Tipe file tidak didukung (JPEG/PNG/WEBP saja)' },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `Ukuran > ${(MAX_BYTES / 1024 / 1024).toFixed(0)} MB` },
      { status: 413 },
    );
  }

  try {
    await ensureFal();
    const url = await fal.storage.upload(file);
    return NextResponse.json({ url });
  } catch (err) {
    console.error('[uploads/fal] failed:', err);
    return NextResponse.json(
      { error: (err as Error).message ?? 'Upload gagal' },
      { status: 502 },
    );
  }
}
