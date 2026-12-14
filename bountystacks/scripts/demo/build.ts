/**
 * Builds docs/demo/demo-video.mp4 from the Playwright captures.
 *
 * 1. Generates the voiceover (msedge-tts, en-US-AndrewNeural) one segment at a
 *    time, unless a matching mp3 already exists.
 * 2. Measures each narration clip and trims or holds the matching video segment
 *    to that length, so the words and the picture land together by construction.
 * 3. Concatenates title card + segments + optional approval clip + outro, then
 *    muxes the narration.
 *
 * The two wallet approvals cannot be automated, so this script uses
 * docs/demo/raw/approval.mp4 when it exists and skips that beat when it does not.
 *
 * Usage:
 *   npx tsx scripts/demo/build.ts            # rebuild with existing audio
 *   npx tsx scripts/demo/build.ts --voice     # regenerate the voiceover too
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { statSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts') as {
  MsEdgeTTS: new () => { setMetadata: (voice: string, format: string) => Promise<void>; toFile: (dir: string, text: string) => Promise<unknown> };
  OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: string };
};

const run = promisify(execFile);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ROOT = path.resolve('docs/demo');
const RAW = path.join(ROOT, 'raw');
const VOICE = path.join(RAW, 'voice');
const SEG = path.join(RAW, 'segments');
const OUT = path.join(ROOT, 'demo-video.mp4');

const VOICE_NAME = 'en-US-AndrewNeural';
const FORCE_VOICE = process.argv.includes('--voice');
const VOICE_ONLY = process.argv.includes('--voice-only');
/** `--only phone,verify` re-encodes just those segments and reuses the rest. */
const ONLY = (() => {
  const index = process.argv.indexOf('--only');
  if (index === -1) return null;
  return (process.argv[index + 1] ?? '').split(',').map((id) => id.trim()).filter(Boolean);
})();

const FFMPEG = (() => {
  const toolsDir = path.resolve('tools');
  if (existsSync(toolsDir)) {
    const { readdirSync } = require('node:fs') as typeof import('node:fs');
    const stack = [toolsDir];
    while (stack.length) {
      const dir = stack.pop() as string;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.name === 'ffmpeg.exe') return full;
      }
    }
  }
  return 'ffmpeg';
})();

type Segment = {
  id: string;
  /** Spoken narration. Keep the wording free of long numbers. */
  narration: string;
  /**
   * `card` animates a still, `desktop` cuts from capture.webm, `phone` cuts from
   * mobile/capture.webm, `clip` uses an arbitrary file (the approval footage).
   */
  kind: 'card' | 'desktop' | 'phone' | 'clip';
  source?: [number, number];
  file?: string;
};

const SEGMENTS: Segment[] = [
  {
    id: 'intro',
    kind: 'card',
    file: path.join(RAW, 'cards', 'intro.png'),
    narration:
      'A bounty paid in crypto can lose a third of its value before the work is even paid for. BountyStacks fixes that by pricing the reward in dollars.',
  },
  {
    id: 'landing',
    kind: 'desktop',
    source: [0, 19.2],
    narration:
      'Post a bounty in dollars. The money is locked before anyone starts, and it is paid the moment you approve. Coingecko quotes the live rate, and a buffer inside the escrow keeps the payout steady when the price dips.',
  },
  {
    id: 'explore',
    kind: 'desktop',
    source: [19.2, 28],
    narration:
      'Every bounty here is already funded. Three are open right now, at fifteen, ten and eight dollars.',
  },
  {
    id: 'bounty',
    kind: 'desktop',
    source: [28, 39.1],
    narration:
      'This one is real: fifteen dollars, locked on devnet at the rate quoted when it was posted. One winner receives the whole escrow.',
  },
  {
    id: 'phone',
    kind: 'phone',
    source: [14, 29],
    narration:
      'The same app on a phone, with Home, Explore, Post and Profile as real tabs. The dollar price, the live rate and the full escrow are all visible before you connect a wallet.',
  },
  {
    id: 'form',
    kind: 'clip',
    file: path.join(RAW, 'form', 'capture.webm'),
    source: [10, 28],
    narration:
      'Writing the brief is the whole spec: what you want, and the criteria you will judge it by. The quote updates as you set the reward, and the buffer is shown before anything is signed.',
  },
  {
    id: 'create',
    kind: 'desktop',
    source: [39.1, 50.5],
    narration:
      'Name a dollar amount. The quote updates live, and the buffer and the full escrow are shown before you sign. One approval funds it on chain.',
  },
  {
    id: 'approval',
    kind: 'clip',
    file: path.join(RAW, 'approval.mp4'),
    narration:
      'The wallet asks once, for this action only, and the escrow is funded.',
  },
  {
    id: 'verify',
    kind: 'desktop',
    source: [50.5, 60.9],
    narration:
      'When the work is accepted, the program pays the entire escrow in one transaction and writes a public receipt anyone can check.',
  },
  {
    id: 'outro',
    kind: 'card',
    file: path.join(RAW, 'cards', 'outro.png'),
    narration: 'BountyStacks. Do a thing. Get paid.',
  },
];

const CAPTURE = path.join(RAW, 'capture.webm');
const CAPTURE_MOBILE = path.join(RAW, 'mobile', 'capture.webm');

async function probeDuration(file: string) {
  try {
    const { stderr } = await run(FFMPEG, ['-i', file], { maxBuffer: 8 * 1024 * 1024 });
    return parseDuration(stderr);
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? '';
    const parsed = parseDuration(stderr);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    throw new Error(`Could not read the duration of ${file}`);
  }
}

function parseDuration(text: string) {
  const match = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(text);
  if (!match) return Number.NaN;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

async function ensureVoice(segment: Segment) {
  const dir = path.join(VOICE, segment.id);
  const file = path.join(dir, 'audio.wav');

  if (FORCE_VOICE) await rm(dir, { recursive: true, force: true });
  if (existsSync(file)) return file;
  await mkdir(dir, { recursive: true });

  // Long single requests get dropped by the endpoint, so each sentence is its
  // own request with retries, then the parts are concatenated. Finished
  // sentences are cached, so a run that hits the rate limit resumes later
  // instead of starting over.
  const parts = segment.narration
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const clips: string[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    const partDir = path.join(dir, String(index));
    const cached = path.join(partDir, 'audio.mp3');
    const clip =
      existsSync(cached) && statSync(cached).size > 1000 ? cached : await synthesize(parts[index], partDir);
    clips.push(clip);
    await wait(1200);
  }

  const listPath = path.join(dir, 'list.txt');
  await writeFile(listPath, clips.map((clip) => `file '${clip.replace(/\\/g, '/')}'`).join('\n'));
  await run(FFMPEG, [
    '-y', '-f', 'concat', '-safe', '0', '-i', listPath,
    '-ar', '48000', '-ac', '2', file,
  ]);

  console.log(`voice  ${segment.id} (${clips.length} sentence${clips.length === 1 ? '' : 's'})`);
  return file;
}

async function synthesize(text: string, dir: string): Promise<string> {
  const file = path.join(dir, 'audio.mp3');
  let lastError: unknown = null;
  const backoff = [1500, 3000, 6000, 12000, 20000, 30000, 30000, 30000];

  for (let attempt = 0; attempt < backoff.length; attempt += 1) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE_NAME, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      await tts.toFile(dir, text);
      if (existsSync(file) && statSync(file).size > 1000) return file;
      lastError = new Error('empty audio file');
    } catch (error) {
      lastError = error;
    } finally {
      // Leaving the socket open makes the next sentence get dropped, so every
      // attempt ends by closing it.
      try {
        (tts as unknown as { close: () => void }).close();
      } catch {
        // ignore a socket that is already gone
      }
    }

    console.log(`  retry ${attempt + 1} in ${backoff[attempt] / 1000}s: ${text.slice(0, 48)}…`);
    await wait(backoff[attempt]);
  }

  throw new Error(`Voiceover failed for "${text.slice(0, 40)}…": ${String(lastError)}`);
}

async function encodeSegment(segment: Segment, duration: number) {
  const out = path.join(SEG, `${segment.id}.mp4`);

  if (segment.kind === 'card') {
    const fadeOut = Math.max(0, duration - 0.5).toFixed(2);
    await run(FFMPEG, [
      '-y',
      '-loop', '1',
      '-i', segment.file as string,
      '-t', duration.toFixed(2),
      '-vf', `scale=1920:1080,setsar=1,fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOut}:d=0.45,fps=25,format=yuv420p`,
      '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
      out,
    ]);
    return out;
  }

  if (segment.kind === 'desktop') {
    const [start, end] = segment.source as [number, number];
    await run(FFMPEG, [
      '-y',
      '-ss', String(start),
      '-t', String(end - start),
      '-i', CAPTURE,
      '-vf', `tpad=stop_mode=clone:stop_duration=8,setsar=1,fps=25,format=yuv420p`,
      '-t', duration.toFixed(2),
      '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
      out,
    ]);
    return out;
  }

  if (segment.kind === 'phone') {
    // Real phone navigation, 860x1864, next to a caption panel. The phone is
    // drawn at its true 452x980 so nothing is stretched.
    const [start, end] = segment.source as [number, number];
    const caption = path.join(RAW, 'cards', 'phone-caption.png');
    const fadeOut = Math.max(0, duration - 0.4).toFixed(2);

    await run(FFMPEG, [
      '-y',
      '-loop', '1', '-t', duration.toFixed(2), '-i', caption,
      '-ss', String(start), '-t', String(end - start), '-i', CAPTURE_MOBILE,
      '-f', 'lavfi', '-t', duration.toFixed(2), '-i', 'color=c=0xeef2f0:s=1920x1080:r=25',
      '-filter_complex',
      [
        '[1:v]scale=452:980,setsar=1,fps=25[phone]',
        '[2:v][0:v]overlay=x=324:y=240[stage]',
        '[stage][phone]overlay=x=1144:y=50[withphone]',
        '[withphone]drawbox=x=1143:y=49:w=454:h=982:color=0xd5dcd8@1:t=2,' +
          `fade=t=in:st=0:d=0.4,fade=t=out:st=${fadeOut}:d=0.4,` +
          'format=yuv420p',
      ].join(';'),
      '-t', duration.toFixed(2),
      '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
      out,
    ]);
    return out;
  }

  // clip: hand-recorded footage, optionally a slice of it.
  const [clipStart, clipEnd] = (segment.source ?? [0, 0]) as [number, number];
  const slice = clipEnd > clipStart ? ['-ss', String(clipStart), '-t', String(clipEnd - clipStart)] : [];
  await run(FFMPEG, [
    '-y',
    ...slice,
    '-i', segment.file as string,
    '-vf',
    `scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0xeef2f0,tpad=stop_mode=clone:stop_duration=6,setsar=1,fps=25,format=yuv420p`,
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
    out,
  ]);
  return out;
}

async function encodeAudio(voiceFile: string, duration: number, id: string) {
  const out = path.join(SEG, `${id}.wav`);
  await run(FFMPEG, [
    '-y',
    '-i', voiceFile,
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,apad',
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2',
    out,
  ]);
  return out;
}

async function main() {
  if (!existsSync(CAPTURE)) throw new Error('Run scripts/demo/capture.ts first');
  if (!existsSync(path.join(RAW, 'cards', 'intro.png'))) throw new Error('Run scripts/demo/cards.ts first');

  await mkdir(SEG, { recursive: true });
  await mkdir(VOICE, { recursive: true });

  if (VOICE_ONLY) {
    for (const segment of SEGMENTS) {
      if (segment.kind === 'clip' && !existsSync(segment.file as string)) continue;
      await ensureVoice(segment);
    }
    console.log('voiceover complete');
    return;
  }

  const mobileReady =
    existsSync(CAPTURE_MOBILE) && existsSync(path.join(RAW, 'cards', 'phone-caption.png'));
  let cursor = 0;
  const videos: string[] = [];
  const audios: string[] = [];
  const timeline: string[] = [];

  for (const segment of SEGMENTS) {
    if (segment.kind === 'clip' && !existsSync(segment.file as string)) {
      console.log(`skip   ${segment.id} (no ${path.relative(process.cwd(), segment.file as string)})`);
      continue;
    }
    if (segment.kind === 'phone' && !mobileReady) {
      console.log('skip   phone (run capture-mobile-shots.ts first)');
      continue;
    }

    const voiceFile = await ensureVoice(segment);
    const narration = await probeDuration(voiceFile);
    const available =
      segment.kind === 'desktop' || segment.kind === 'phone'
        ? (segment.source as [number, number])[1] - (segment.source as [number, number])[0]
        : segment.kind === 'clip'
          ? segment.source
            ? segment.source[1] - segment.source[0]
            : await probeDuration(segment.file as string)
          : 0;

    const duration = Math.max(available, narration + 0.6);
    const reuse = ONLY !== null && !ONLY.includes(segment.id);
    const video = reuse
      ? path.join(SEG, `${segment.id}.mp4`)
      : await encodeSegment(segment, duration);
    const audio = await encodeAudio(voiceFile, duration, segment.id);

    // Reusing a segment means its length is whatever was already rendered, so
    // trust the file rather than the recomputed value.
    const actual = reuse ? await probeDuration(video) : duration;

    videos.push(video);
    audios.push(audio);
    timeline.push(`${segment.id.padEnd(9)} video ${actual.toFixed(1)}s  narration ${narration.toFixed(1)}s  starts ${cursor.toFixed(1)}s`);
    cursor += actual;

  }

  await writeFile(path.join(SEG, 'video.txt'), videos.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));
  await writeFile(path.join(SEG, 'audio.txt'), audios.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));

  const silent = path.join(SEG, 'silent.mp4');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SEG, 'video.txt'), '-c', 'copy', silent]);

  const narrationTrack = path.join(SEG, 'narration.wav');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SEG, 'audio.txt'), '-c', 'copy', narrationTrack]);

  // The narration must be as long as the picture. A mismatch here silently
  // truncates the film with -shortest, so fail loudly instead.
  const [picture, sound] = [await probeDuration(silent), await probeDuration(narrationTrack)];
  if (Math.abs(picture - sound) > 1) {
    throw new Error(`Picture is ${picture.toFixed(1)}s but narration is ${sound.toFixed(1)}s`);
  }

  await run(FFMPEG, [
    '-y',
    '-i', silent,
    '-i', narrationTrack,
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    OUT,
  ]);

  console.log(`\n${timeline.join('\n')}`);
  console.log(`\nwrote ${path.relative(process.cwd(), OUT)}  (${cursor.toFixed(1)}s)\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

