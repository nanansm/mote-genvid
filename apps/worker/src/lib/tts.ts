import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { writeFile } from 'node:fs/promises';

/**
 * Generate Indonesian TTS audio (mp3) from text.
 * Uses Microsoft Edge's free TTS (no API key).
 */
export async function synthesizeIndonesianTTS(opts: {
  text: string;
  destPath: string;
  voice?: string;
}): Promise<void> {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(
    opts.voice ?? 'id-ID-ArdiNeural',
    OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
  );
  const { audioStream } = tts.toStream(opts.text);
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    audioStream.on('data', (c: Buffer) => chunks.push(c));
    audioStream.on('end', () => resolve());
    audioStream.on('error', reject);
  });
  await writeFile(opts.destPath, Buffer.concat(chunks));
}
