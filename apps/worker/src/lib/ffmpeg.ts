import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const FFMPEG_BIN = process.env.FFMPEG_BIN ?? 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_BIN ?? 'ffprobe';

// Output canvas (TikTok vertical).
const OUT_W = 1080;
const OUT_H = 1920;

// Hook overlay layout.
const SAFE_MARGIN_RATIO = 0.08; // >=8% of width kept clear on each side
const HOOK_TOP_RATIO = 0.08; // box top position (top-center)
const HOOK_PAD_H = 40; // horizontal padding inside box
const HOOK_PAD_V = 30; // vertical padding inside box
const HOOK_RADIUS = 28; // rounded-corner radius
const HOOK_FONT_MAX = 64;
const HOOK_FONT_MIN = 34;
const HOOK_MAX_LINES = 3;
// Bold sans average glyph advance as a fraction of font size (over-estimated so
// we wrap early and never overflow the box).
const CHAR_W_RATIO = 0.55;
const LINE_HEIGHT_RATIO = 1.32;
const HOOK_END_S = 3; // overlay visible for the first 3 seconds

export async function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-2000)}`));
    });
  });
}

/** Probe media duration (seconds) via ffprobe. Returns null on failure. */
export async function probeDurationSeconds(path: string): Promise<number | null> {
  return new Promise((resolve) => {
    const proc = spawn(
      FFPROBE_BIN,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    proc.stdout.on('data', (d) => {
      out += d.toString();
    });
    proc.on('error', () => resolve(null));
    proc.on('close', () => {
      const n = Number.parseFloat(out.trim());
      resolve(Number.isFinite(n) && n > 0 ? n : null);
    });
  });
}

export async function ensureTempDir(jobId: string): Promise<string> {
  const dir = join('/tmp/genvid', jobId);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function cleanupTempDir(jobId: string): Promise<void> {
  // PRD §11.7: aggressive /tmp cleanup.
  await rm(join('/tmp/genvid', jobId), { recursive: true, force: true });
}

/**
 * Resolve a bold sans-serif font file for the hook overlay. Prefers
 * HOOK_FONT_FILE env; otherwise the first existing well-known bold font
 * (DejaVu in the Linux container, Arial/Helvetica on macOS dev). Returns null
 * to let ffmpeg fall back to its default font.
 */
function resolveHookFontFile(): string | null {
  const candidates = [
    process.env.HOOK_FONT_FILE,
    '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
  ].filter(Boolean) as string[];
  return candidates.find((p) => existsSync(p)) ?? null;
}

interface HookLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  boxW: number;
  boxH: number;
  boxX: number;
  boxY: number;
}

/**
 * Greedy word-wrap + font auto-fit so the hook text never overflows the safe
 * area. Shrinks the font until it fits within HOOK_MAX_LINES, then hard-wraps
 * as a last resort at the minimum size.
 */
function layoutHook(text: string): HookLayout {
  const clean = text.replace(/\s+/g, ' ').trim();
  const marginX = Math.round(OUT_W * SAFE_MARGIN_RATIO);
  const maxBoxW = OUT_W - 2 * marginX;
  const maxTextW = maxBoxW - 2 * HOOK_PAD_H;
  const words = clean.split(' ');

  function wrap(maxChars: number): string[] {
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const candidate = cur ? `${cur} ${w}` : w;
      if (candidate.length <= maxChars || !cur) cur = candidate;
      else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  let chosen: { fontSize: number; lines: string[] } | null = null;
  for (let fs = HOOK_FONT_MAX; fs >= HOOK_FONT_MIN; fs -= 2) {
    const charW = fs * CHAR_W_RATIO;
    const maxChars = Math.max(1, Math.floor(maxTextW / charW));
    const longestWord = words.reduce((m, w) => Math.max(m, w.length), 0);
    if (longestWord > maxChars) continue; // a word can't fit on a line yet
    const lines = wrap(maxChars);
    if (lines.length <= HOOK_MAX_LINES) {
      chosen = { fontSize: fs, lines };
      break;
    }
  }
  if (!chosen) {
    // Hard fallback: wrap by characters at the minimum size, cap line count.
    const charW = HOOK_FONT_MIN * CHAR_W_RATIO;
    const maxChars = Math.max(1, Math.floor(maxTextW / charW));
    const all = wrap(maxChars);
    chosen = { fontSize: HOOK_FONT_MIN, lines: all.slice(0, HOOK_MAX_LINES) };
  }

  const { fontSize, lines } = chosen;
  const charW = fontSize * CHAR_W_RATIO;
  const lineHeight = Math.round(fontSize * LINE_HEIGHT_RATIO);
  const longestLineChars = lines.reduce((m, l) => Math.max(m, l.length), 1);
  const textW = Math.ceil(longestLineChars * charW);
  const boxW = Math.min(maxBoxW, textW + 2 * HOOK_PAD_H);
  const boxH = lines.length * lineHeight + 2 * HOOK_PAD_V;
  const boxX = Math.round((OUT_W - boxW) / 2);
  const boxY = Math.round(OUT_H * HOOK_TOP_RATIO);
  return { lines, fontSize, lineHeight, boxW, boxH, boxX, boxY };
}

/**
 * Render a solid white rounded-rectangle PNG (rgba) used as the hook card
 * background. Corner rounding done with a geq alpha mask.
 */
async function renderHookBox(w: number, h: number, destPng: string): Promise<void> {
  const r = HOOK_RADIUS;
  // alpha=255 inside the rounded rect, 0 outside (corner test).
  const alpha =
    `255*lte(` +
    `pow(max(0\\,${r}-min(X\\,W-1-X))\\,2)+pow(max(0\\,${r}-min(Y\\,H-1-Y))\\,2)` +
    `\\,${r}*${r})`;
  await runFfmpeg([
    '-y',
    '-f',
    'lavfi',
    '-i',
    `color=c=black:s=${w}x${h}`,
    '-frames:v',
    '1',
    '-update',
    '1',
    '-vf',
    `format=rgba,geq=r=255:g=255:b=255:a='${alpha}'`,
    destPng,
  ]);
}

/**
 * Stitch one or more input video clips into a single mp4, normalize to
 * 1080x1920 H.264 30fps, optionally mux narration audio, and burn the hook
 * overlay (white rounded box + bold black text, first 3s). No subtitles.
 */
export interface ComposeVideoOptions {
  clipPaths: string[];
  audioPath: string | null;
  hookText: string | null;
  outputPath: string;
  durationSeconds: number;
  /** Burn a small "dibuat dengan Genvid" watermark (trial videos). */
  watermark?: boolean;
}

export async function composeVideo(opts: ComposeVideoOptions): Promise<void> {
  const { clipPaths, audioPath, hookText, outputPath, durationSeconds, watermark } = opts;
  if (clipPaths.length === 0) throw new Error('composeVideo: no input clips');

  const duration = Math.min(durationSeconds, 15);
  const workDir = dirname(outputPath);
  const fontFile = resolveHookFontFile();
  const fontArg = fontFile ? `fontfile='${fontFile}':` : '';

  const args: string[] = ['-y'];

  // Input 0 — video (single clip or concat demuxer list).
  if (clipPaths.length === 1) {
    args.push('-i', clipPaths[0]!);
  } else {
    const listPath = join(workDir, 'concat.txt');
    await writeFile(listPath, clipPaths.map((p) => `file '${p}'`).join('\n'));
    args.push('-f', 'concat', '-safe', '0', '-i', listPath);
  }

  // Build the hook overlay (box PNG + per-line drawtext) if there's text.
  const filters: string[] = [
    `[0:v]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=increase,` +
      `crop=${OUT_W}:${OUT_H},fps=30[v0]`,
  ];
  let videoLabel = '[v0]';
  let boxInputIdx: number | null = null;

  const hook = hookText?.trim() ? layoutHook(hookText.trim()) : null;
  if (hook) {
    const boxPng = join(workDir, 'hookbox.png');
    await renderHookBox(hook.boxW, hook.boxH, boxPng);
    boxInputIdx = 1; // box is the next input after the video
    args.push('-i', boxPng);

    const enable = `enable='between(t,0,${HOOK_END_S})'`;
    filters.push(`[${boxInputIdx}:v]format=rgba[box]`);
    filters.push(`${videoLabel}[box]overlay=x=${hook.boxX}:y=${hook.boxY}:${enable}[vbox]`);
    videoLabel = '[vbox]';

    const draws = hook.lines.map((line, i) => {
      const textPath = join(workDir, `hookline-${i}.txt`);
      // textfile avoids all in-graph escaping of the user text.
      return { textPath, line, i };
    });
    // Write line files (sequentially below, after we assemble the graph).
    await Promise.all(draws.map((d) => writeFile(d.textPath, d.line)));
    const drawChain = draws
      .map(({ textPath, i }) => {
        const y = hook.boxY + HOOK_PAD_V + i * hook.lineHeight;
        return (
          `drawtext=${fontArg}textfile='${textPath}':fontcolor=black:` +
          `fontsize=${hook.fontSize}:x=(w-text_w)/2:y=${y}:${enable}`
        );
      })
      .join(',');
    filters.push(`${videoLabel}${drawChain}[vout]`);
    videoLabel = '[vout]';
  } else {
    filters.push(`${videoLabel}null[vout]`);
    videoLabel = '[vout]';
  }

  // Trial watermark — small semi-transparent text, bottom-right, full duration.
  if (watermark) {
    filters.push(
      `${videoLabel}drawtext=${fontArg}text='dibuat dengan Genvid':` +
        `fontcolor=white@0.55:fontsize=30:x=w-text_w-30:y=h-text_h-40:` +
        `shadowcolor=black@0.5:shadowx=2:shadowy=2[vwm]`,
    );
    videoLabel = '[vwm]';
  }

  // Input N — optional narration audio, time-fitted to the video.
  let audioLabel: string | null = null;
  if (audioPath) {
    const audioIdx = boxInputIdx === null ? 1 : 2;
    args.push('-i', audioPath);
    const audioDur = await probeDurationSeconds(audioPath);
    if (audioDur && audioDur > duration + 0.15) {
      // Speed up slightly to fit (atempo valid range 0.5–2.0; cap at 1.5 so it
      // stays natural). Any remaining overflow is cut by -shortest.
      const factor = Math.min(1.5, audioDur / duration);
      filters.push(`[${audioIdx}:a]atempo=${factor.toFixed(3)}[aout]`);
      audioLabel = '[aout]';
    } else {
      filters.push(`[${audioIdx}:a]anull[aout]`);
      audioLabel = '[aout]';
    }
  }

  args.push('-filter_complex', filters.join(';'));
  args.push('-map', videoLabel);
  if (audioLabel) args.push('-map', audioLabel);

  args.push(
    '-t',
    String(duration),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
  );

  if (audioLabel) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-shortest');
  } else {
    args.push('-an');
  }

  args.push('-movflags', '+faststart', outputPath);

  await runFfmpeg(args);
}
