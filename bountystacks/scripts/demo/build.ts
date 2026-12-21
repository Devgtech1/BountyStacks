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
 * The funding approval cannot be automated, so this script uses
 * docs/demo/raw/approval-funding.mp4 when it exists and skips that beat when it
 * does not. (docs/demo/raw/approval.mp4 is the teaser's Phantom sign-in clip.)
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

const VOICE_NAME = 'en-US-AvaNeural';
/** Slightly slower than default: calmer, less newsreader. */
const VOICE_RATE = '-5%';
const FORCE_VOICE = process.argv.includes('--voice');
const VOICE_ONLY = process.argv.includes('--voice-only');
/** `--captions` only rewrites the .srt from what is already rendered. */
const CAPTIONS_ONLY = process.argv.includes('--captions');
/** `--burn` also writes a copy with the captions drawn into the picture. */
const BURN = process.argv.includes('--burn');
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
      'Post a bounty in dollars. Coingecko prices one Solana coin right now, and that quote decides exactly how much is locked on chain before anyone starts. A buffer inside the escrow keeps the payout steady if the price dips.',
  },
  {
    id: 'theme',
    kind: 'clip',
    file: path.join(RAW, 'theme', 'capture.webm'),
    source: [2, 14.5],
    narration:
      'It ships light and dark. The dollar lock reads the same in both: the live rate, the buffer and the full escrow, all before you connect a wallet.',
  },
  {
    id: 'explore',
    kind: 'desktop',
    source: [19.2, 28],
    narration:
      'Every bounty here is already funded. Three are open right now, and you can search the board or filter it by category.',
  },
  {
    id: 'bounty',
    kind: 'desktop',
    source: [28, 39.1],
    narration:
      'This one is real: fifteen dollars, locked on devnet at the rate quoted when it was posted. One winner takes the whole escrow, submissions stay private, and an empty deadline refunds the poster.',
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
    // A funding approval, not the sign-in capture the teaser uses: the teaser's
    // docs/demo/raw/approval.mp4 shows Phantom's sign-in message, so the long
    // cut must not narrate that clip as "the escrow is funded".
    id: 'approval',
    kind: 'clip',
    file: path.join(RAW, 'approval-funding.mp4'),
    narration:
      'The wallet asks once, for this action only, and the escrow is funded.',
  },
  {
    id: 'verify',
    kind: 'desktop',
    source: [50.5, 60.9],
    narration:
      'A Solana program holds the escrow, not us. When the work is accepted, one instruction releases the entire escrow to the winner and writes a receipt anyone can check on chain.',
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

type Cue = { start: number; end: number; text: string };

/** One caption line should not wrap more than twice at 1080p. */
const CAPTION_WIDTH = 84;

function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Breaks a sentence into caption-sized cues. Greedy filling leaves one-word
 * orphans ("…anyone" / "can check on chain."), so this picks the split that
 * balances cue lengths and prefers breaking after punctuation.
 */
function splitCaption(text: string): string[] {
  if (text.length <= CAPTION_WIDTH) return [text];

  const words = text.split(/\s+/).filter(Boolean);
  const count = Math.min(words.length, Math.ceil(text.length / CAPTION_WIDTH));
  const target = text.length / count;

  const lengths = (from: number, to: number) => words.slice(from, to).join(' ').length;
  const penalty = (end: number) => {
    if (end === words.length) return 0;
    return /[.,;:!?]$/.test(words[end - 1]) ? 0 : 4000;
  };

  const best: number[][] = Array.from({ length: count + 1 }, () => Array(words.length + 1).fill(Number.POSITIVE_INFINITY));
  const back: number[][] = Array.from({ length: count + 1 }, () => Array(words.length + 1).fill(-1));
  best[0][0] = 0;

  for (let k = 1; k <= count; k += 1) {
    for (let to = k; to <= words.length; to += 1) {
      for (let from = k - 1; from < to; from += 1) {
        if (!Number.isFinite(best[k - 1][from])) continue;
        const length = lengths(from, to);
        const overflow = length > CAPTION_WIDTH + 20 ? 100000 : 0;
        const cost = (length - target) ** 2 + penalty(to) + overflow;
        const total = best[k - 1][from] + cost;
        if (total < best[k][to]) {
          best[k][to] = total;
          back[k][to] = from;
        }
      }
    }
  }

  const chunks: string[] = [];
  let at = words.length;
  for (let k = count; k >= 1; k -= 1) {
    const from = back[k][at];
    chunks.unshift(words.slice(from, at).join(' '));
    at = from;
  }
  return chunks;
}

/**
 * The voiceover is one paragraph per scene, so the sentence boundaries are not
 * known explicitly. TTS leaves a real pause between sentences, so the pauses in
 * the rendered audio are the boundaries. When the pause count does not match the
 * sentence count (rare: a colon read with no gap), fall back to weighting by
 * character length.
 */
async function sentenceWindows(voiceFile: string, sentences: string[]): Promise<Array<[number, number]>> {
  const total = await probeDuration(voiceFile);

  let stderr = '';
  try {
    const result = await run(FFMPEG, ['-i', voiceFile, '-af', 'silencedetect=noise=-32dB:d=0.14', '-f', 'null', '-'], {
      maxBuffer: 8 * 1024 * 1024,
    });
    stderr = result.stderr;
  } catch (error) {
    stderr = (error as { stderr?: string }).stderr ?? '';
  }

  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));

  const pauses: number[] = [];
  for (let i = 0; i < Math.min(starts.length, ends.length); i += 1) {
    const [from, to] = [starts[i], ends[i]];
    if (to - from < 0.12) continue;
    if (from < 0.25 || to > total - 0.25) continue;
    pauses.push((from + to) / 2);
  }

  if (pauses.length === sentences.length - 1) {
    const bounds = [0, ...pauses, total];
    return sentences.map((_, index) => [bounds[index], bounds[index + 1]] as [number, number]);
  }

  const weights = sentences.map((sentence) => sentence.length);
  const sum = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  return sentences.map((_, index) => {
    const from = at;
    at += (weights[index] / sum) * total;
    return [from, at] as [number, number];
  });
}

async function captionsFor(entry: { narration: string; voice: string; start: number }): Promise<Cue[]> {
  const sentences = splitSentences(entry.narration);
  const windows = await sentenceWindows(entry.voice, sentences);
  const cues: Cue[] = [];

  sentences.forEach((sentence, index) => {
    const [from, to] = windows[index];
    const chunks = splitCaption(sentence);
    const weight = chunks.reduce((a, b) => a + b.length, 0);
    let at = from;
    chunks.forEach((chunk) => {
      const span = ((to - from) * chunk.length) / weight;
      cues.push({ start: entry.start + at, end: entry.start + at + span, text: chunk });
      at += span;
    });
  });

  return cues;
}

function srtTime(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (value: number, width: number) => String(value).padStart(width, '0');
  return `${pad(Math.floor(ms / 3600000), 2)}:${pad(Math.floor(ms / 60000) % 60, 2)}:${pad(Math.floor(ms / 1000) % 60, 2)},${pad(ms % 1000, 3)}`;
}

async function writeCaptions(cues: Cue[]) {
  const out = path.join(ROOT, 'demo-video.srt');
  const body = cues
    .map((cue, index) => {
      // A hair of air at the end keeps consecutive cues from touching.
      const end = cue.end - 0.05;
      return `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(end > cue.start ? end : cue.end)}\n${cue.text}\n`;
    })
    .join('\n');
  await writeFile(out, body, 'utf8');
  console.log(`wrote ${path.relative(process.cwd(), out)}  (${cues.length} cues)`);
  return out;
}


async function ensureVoice(segment: Segment) {
  const dir = path.join(VOICE, segment.id);
  const file = path.join(dir, 'audio.wav');

  if (FORCE_VOICE) await rm(dir, { recursive: true, force: true });
  if (existsSync(file)) return file;
  await mkdir(dir, { recursive: true });

  // One request per paragraph keeps the intonation natural; the endpoint drops
  // requests often, so fall back to sentence-by-sentence with a short gap.
  try {
    const whole = await synthesize(segment.narration, path.join(dir, 'whole'), 3);
    await run(FFMPEG, [
      '-y', '-i', whole,
      '-ar', '48000', '-ac', '2', file,
    ]);
    console.log(`voice  ${segment.id} (one paragraph)`);
    return file;
  } catch {
    console.log(`voice  ${segment.id} (falling back to sentences)`);
  }

  const parts = segment.narration
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const gap = path.join(dir, 'gap.mp3');
  if (!existsSync(gap)) {
    await run(FFMPEG, ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '0.32', gap]);
  }

  const clips: string[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    const partDir = path.join(dir, String(index));
    const cached = path.join(partDir, 'audio.mp3');
    const clip =
      existsSync(cached) && statSync(cached).size > 1000 ? cached : await synthesize(parts[index], partDir);
    clips.push(clip);
    if (index < parts.length - 1) clips.push(gap);
    await wait(1200);
  }

  const listPath = path.join(dir, 'list.txt');
  await writeFile(listPath, clips.map((clip) => `file '${clip.replace(/\\/g, '/')}'`).join('\n'));
  await run(FFMPEG, [
    '-y', '-f', 'concat', '-safe', '0', '-i', listPath,
    '-ar', '48000', '-ac', '2', file,
  ]);

  console.log(`voice  ${segment.id} (${parts.length} sentences)`);
  return file;
}

/** A warm pad, alternating two chords, generated locally so it is unlicensed-free. */
async function buildMusic(duration: number) {
  const am = path.join(SEG, 'pad-am.wav');
  const f = path.join(SEG, 'pad-f.wav');
  const make = async (out: string, freqs: number[]) => {
    await run(FFMPEG, [
      '-y',
      ...freqs.flatMap((freq) => ['-f', 'lavfi', '-i', `sine=frequency=${freq}:duration=16`]),
      '-filter_complex',
      [
        '[0:a]volume=0.55[a0]',
        '[1:a]volume=0.34[a1]',
        '[2:a]volume=0.22[a2]',
        '[3:a]volume=0.15[a3]',
        '[a0][a1][a2][a3]amix=inputs=4:normalize=0,lowpass=f=850,' +
          'tremolo=f=0.11:d=0.28,aecho=0.8:0.55:150:0.22,afade=t=in:st=0:d=1.2,afade=t=out:st=14.8:d=1.2',
      ].join(';'),
      '-ar', '48000', '-ac', '2', out,
    ]);
  };
  await make(am, [110, 164.81, 220, 261.63]);
  await make(f, [87.31, 130.81, 174.61, 220]);

  const loops = Math.ceil(duration / 32) + 1;
  const list = path.join(SEG, 'music.txt');
  const lines: string[] = [];
  for (let i = 0; i < loops; i += 1) {
    lines.push(`file '${am.replace(/\\/g, '/')}'`, `file '${f.replace(/\\/g, '/')}'`);
  }
  await writeFile(list, lines.join('\n'));

  const out = path.join(SEG, 'music.wav');

  // A plucked arpeggio in A minor over the pad, plus a soft kick and hats, so
  // the bed has pulse instead of sitting still. Everything is generated, so
  // there is nothing to license.
  const arp =
    '0.42*sin(2*PI*if(lt(mod(t,1.2),0.3),220,if(lt(mod(t,1.2),0.6),261.63,if(lt(mod(t,1.2),0.9),329.63,440)))*t)*exp(-9*mod(t,0.3))';
  const kick = '0.85*sin(2*PI*52*t)*exp(-42*mod(t,0.6))';
  const hats = '0.06*random(1)*exp(-95*mod(t,0.3))';

  await run(FFMPEG, [
    '-y',
    '-f', 'concat', '-safe', '0', '-i', list,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${arp}':s=48000`,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${kick}':s=48000`,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${hats}':s=48000`,
    '-filter_complex',
    [
      '[0:a]volume=1.15[pad]',
      '[1:a]volume=0.9,aecho=0.8:0.4:180:0.2[arp]',
      '[2:a]volume=0.55[kick]',
      '[3:a]volume=1.0[hats]',
      '[pad][arp][kick][hats]amix=inputs=4:normalize=0,' +
        'lowpass=f=5200,volume=0.5,afade=t=in:st=0:d=2.5,' +
        `afade=t=out:st=${(duration - 3).toFixed(2)}:d=3`,
    ].join(';'),
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2', out,
  ]);
  return out;
}

async function synthesize(text: string, dir: string, attempts = 8): Promise<string> {
  const file = path.join(dir, 'audio.mp3');
  let lastError: unknown = null;
  const backoff = [1500, 3000, 6000, 12000, 20000, 30000, 30000, 30000];

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE_NAME, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      // The bundled types omit the prosody argument that the runtime accepts.
      await (
        tts as unknown as { toFile: (dir: string, text: string, options?: { rate: string }) => Promise<unknown> }
      ).toFile(dir, text, { rate: VOICE_RATE });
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

async function burnCaptions(srt: string) {
  const burned = path.join(ROOT, 'demo-video-captioned.mp4');
  // libass scales by frame height against a 288-unit script, so 11 here is
  // roughly 41px on a 1080p frame. BorderStyle=3 draws a solid box.
  const style =
    'FontName=Segoe UI,Bold=-1,FontSize=10,PrimaryColour=&H00FFFFFF,' +
    'OutlineColour=&H26000000,BorderStyle=3,Outline=5,Shadow=0,MarginV=24,Alignment=2';
  const escaped = srt.replace(/\\/g, '/').replace(/:/g, '\\:');
  await run(FFMPEG, [
    '-y',
    '-i', OUT,
    '-vf', `subtitles=filename='${escaped}':force_style='${style}'`,
    '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy',
    '-movflags', '+faststart',
    burned,
  ]);
  console.log(`wrote ${path.relative(process.cwd(), burned)}`);
  return burned;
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

  if (CAPTIONS_ONLY) {
    const cues: Cue[] = [];
    let at = 0;
    for (const segment of SEGMENTS) {
      const video = path.join(SEG, `${segment.id}.mp4`);
      const voice = path.join(VOICE, segment.id, 'audio.wav');
      if (!existsSync(video) || !existsSync(voice)) {
        console.log(`skip   ${segment.id} (not rendered)`);
        continue;
      }
      cues.push(...(await captionsFor({ narration: segment.narration, voice, start: at })));
      at += await probeDuration(video);
    }
    const srt = await writeCaptions(cues);
    if (BURN) await burnCaptions(srt);
    return;
  }

  const mobileReady =
    existsSync(CAPTURE_MOBILE) && existsSync(path.join(RAW, 'cards', 'phone-caption.png'));
  let cursor = 0;
  const videos: string[] = [];
  const audios: string[] = [];
  const timeline: string[] = [];
  const captionEntries: Array<{ narration: string; voice: string; start: number }> = [];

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
    captionEntries.push({ narration: segment.narration, voice: voiceFile, start: cursor });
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

  const bed = await buildMusic(cursor);

  await run(FFMPEG, [
    '-y',
    '-i', silent,
    '-i', narrationTrack,
    '-i', bed,
    '-filter_complex',
    `[1:a][2:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95,loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-shortest',
    '-movflags', '+faststart',
    OUT,
  ]);

  console.log(`\n${timeline.join('\n')}`);

  const cues: Cue[] = [];
  for (const entry of captionEntries) cues.push(...(await captionsFor(entry)));
  const srt = await writeCaptions(cues);

  if (BURN) await burnCaptions(srt);

  console.log(`\nwrote ${path.relative(process.cwd(), OUT)}  (${cursor.toFixed(1)}s)\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

