/**
 * Browser-side image resize + upload to /api/uploads/fal.
 *
 * Resize keeps the longest side ≤ 1920px and re-encodes as JPEG q=0.85 so
 * a typical 5 MB phone photo lands at ~600-900 KB before upload.
 */

const MAX_DIMENSION = 1920;
const QUALITY = 0.85;

export async function resizeImage(file: File): Promise<File> {
  if (file.type === 'image/gif') return file; // don't recode animations
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const longest = Math.max(img.width, img.height);
  if (longest <= MAX_DIMENSION && file.size < 1_500_000) return file;

  const scale = MAX_DIMENSION / longest;
  const w = Math.round(img.width * Math.min(1, scale));
  const h = Math.round(img.height * Math.min(1, scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, w, h);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', QUALITY),
  );
  if (!blob) return file;
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg' });
}

export async function uploadToFalStorage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/uploads/fal', { method: 'POST', body: fd });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Upload gagal (${res.status})`);
  }
  const data = (await res.json()) as { url: string };
  return data.url;
}
