import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

/**
 * Download a remote URL (e.g. temporary fal.ai output) to a local file.
 * PRD §9: fal URLs are temporary — must download immediately.
 */
export async function downloadToFile(url: string, destPath: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`Download failed (${res.status}): ${url}`);
  }
  // Node Web ReadableStream -> Node stream
  const nodeReadable = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
  await pipeline(nodeReadable, createWriteStream(destPath));
}
