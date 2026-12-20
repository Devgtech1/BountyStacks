/**
 * Builds docs/demo/social-teaser.mp4: a 1080x1920 vertical cut for TikTok.
 *
 * The full demo is a 16:9 walkthrough; a feed needs a hook in the first two
 * seconds, big type that reads with the sound off, and a cut under a minute.
 * This reuses the same real captures, never a mock-up:
 *
 *   card  - animated gradient background, text comes from the ASS overlay
 *   panel - a 16:9 segment of the app over a blurred copy of itself
 *   phone - the real 430px mobile capture, full height
 *
 * Usage:
 *   npx tsx scripts/demo/social.ts            # rebuild, reuse cached voice
 *   npx tsx scripts/demo/social.ts --voice     # regenerate the narration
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
  MsEdgeTTS: new () => {
    setMetadata: (voice: string, format: string) => Promise<void>;
    toFile: (dir: string, text: string, options?: { rate: string }) => Promise<unknown>;
    close: () => void;
  };
  OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: string };
};

const run = promisify(execFile);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ROOT = path.resolve('docs/demo');
const RAW = path.join(ROOT, 'raw');
const SOCIAL = path.join(RAW, 'social');
const VOICE = path.join(SOCIAL, 'voice');
const SCENES = path.join(SOCIAL, 'scenes');
const OUT = path.join(ROOT, 'social-teaser.mp4');
const SRT = path.join(ROOT, 'social-teaser.srt');

const SEG = path.join(RAW, 'segments');
const MOBILE = path.join(RAW, 'mobile', 'capture.webm');

const W = 1080;
const H = 1920;
const FPS = 30;

const VOICE_NAME = 'en-US-AvaNeural';
/** A touch quicker than the long-form cut: feeds reward momentum. */
const VOICE_RATE = '+2%';
const FORCE_VOICE = process.argv.includes('--voice');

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

type Scene = {
  id: string;
  /** `clip` is hand-recorded footage of any aspect (the wallet approval). */
  kind: 'card' | 'panel' | 'phone' | 'clip';
  /** Rendered 16:9 segment for panel scenes, or the raw mobile capture. */
  file?: string;
  source?: [number, number];
  /** Crop of the 1920x1080 source, in source pixels, to zoom the key element. */
  roi?: [number, number, number, number];
  /** Planned seconds; the scene stretches if the narration needs longer. */
  seconds: number;
  headline: string;
  brand?: string;
  sub?: string;
  footnote?: string;
  narration: string;
};

const SCENE_LIST: Scene[] = [
  {
    id: 'hook',
    kind: 'card',
    seconds: 4.6,
    headline: 'Your bounty\nlost a third.',
    sub: 'It was priced in SOL.',
    narration: 'A bounty priced in crypto can lose a third of its value before you ever get paid.',
  },
  {
    id: 'dollar',
    kind: 'panel',
    file: path.join(SEG, 'landing.mp4'),
    source: [4.5, 12.5],
    roi: [1020, 170, 540, 272],
    seconds: 7.4,
    headline: 'So price it\nin dollars.',
    sub: 'The number on the post is the number you get.',
    narration: 'So we price it in dollars. The number on the post is the number you get.',
  },
  {
    id: 'quote',
    kind: 'panel',
    file: path.join(SEG, 'create.mp4'),
    source: [0.5, 9.5],
    roi: [380, 740, 720, 320],
    seconds: 7.8,
    headline: 'Coingecko quotes\nSOL live.',
    sub: 'That quote sets the escrow. Plus a buffer for dips.',
    narration:
      'Coingecko quotes Solana live, and that sets the escrow, with a buffer so a dip never eats your pay.',
  },
  {
    id: 'wallet',
    kind: 'clip',
    file: path.join(RAW, 'approval.mp4'),
    seconds: 6.2,
    headline: 'One tap.\nFunded.',
    sub: 'One approval, for this action only.',
    narration: 'One tap in your wallet, and the escrow is funded.',
  },
  {
    id: 'theme',
    kind: 'panel',
    file: path.join(SEG, 'theme.mp4'),
    source: [4.2, 9.2],
    roi: [250, 80, 1400, 860],
    seconds: 4.4,
    headline: 'Light. Dark.',
    sub: 'The dollar lock reads the same.',
    narration: 'Light or dark, it reads the same.',
  },
  {
    id: 'phone',
    kind: 'phone',
    file: MOBILE,
    source: [14, 21],
    seconds: 6.6,
    headline: 'And it runs\non your phone.',
    sub: 'Home. Explore. Post. Profile.',
    narration: 'And it runs on your phone.',
  },
  {
    id: 'verify',
    kind: 'panel',
    file: path.join(SEG, 'verify.mp4'),
    source: [0.5, 8.5],
    roi: [565, 385, 790, 390],
    seconds: 7.6,
    headline: 'One winner.\nFull escrow.',
    sub: 'With a receipt anyone can check on chain.',
    narration: 'One winner takes the whole escrow, with a receipt anyone can check on chain.',
  },
  {
    id: 'end',
    kind: 'card',
    seconds: 4.2,
    brand: 'BountyStacks',
    headline: 'Do a thing.\nGet paid.',
    sub: 'bountystacks.vercel.app',
    footnote: 'Powered by Coingecko API · Solana devnet demo',
    narration: 'BountyStacks. Do a thing. Get paid.',
  },
];

async function probeDuration(file: string) {
  try {
    const { stderr } = await run(FFMPEG, ['-i', file], { maxBuffer: 8 * 1024 * 1024 });
    return parseDuration(stderr);
  } catch (error) {
    const parsed = parseDuration((error as { stderr?: string }).stderr ?? '');
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    throw new Error(`Could not read the duration of ${file}`);
  }
}

function parseDuration(text: string) {
  const match = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(text);
  if (!match) return Number.NaN;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

async function synthesize(text: string, dir: string, attempts = 8): Promise<string> {
  const file = path.join(dir, 'audio.mp3');
  const backoff = [1500, 3000, 6000, 12000, 20000, 30000, 30000, 30000];
  let lastError: unknown = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(VOICE_NAME, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      await tts.toFile(dir, text, { rate: VOICE_RATE });
      if (existsSync(file) && statSync(file).size > 1000) return file;
      lastError = new Error('empty audio file');
    } catch (error) {
      lastError = error;
    } finally {
      try {
        tts.close();
      } catch {
        // already closed
      }
    }

    console.log(`  retry ${attempt + 1} in ${backoff[attempt] / 1000}s`);
    await wait(backoff[attempt]);
  }

  throw new Error(`Voiceover failed for "${text.slice(0, 40)}…": ${String(lastError)}`);
}

async function ensureVoice(scene: Scene) {
  const dir = path.join(VOICE, scene.id);
  const file = path.join(dir, 'audio.wav');

  if (FORCE_VOICE) await rm(dir, { recursive: true, force: true });
  if (existsSync(file)) return file;
  await mkdir(dir, { recursive: true });

  const mp3 = await synthesize(scene.narration, dir);
  await run(FFMPEG, ['-y', '-i', mp3, '-ar', '48000', '-ac', '2', file]);
  console.log(`voice  ${scene.id}`);
  return file;
}

/** Animated gradient plate for the text-only scenes. */
async function encodeCard(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const source =
    `gradients=s=${W}x${H}:c0=0x0a0c10:c1=0x10362a:c2=0x07130f` +
    `:x0=540:y0=1250:x1=980:y1=180:speed=0.012:duration=${duration.toFixed(2)}:rate=${FPS}`;

  await run(FFMPEG, [
    '-y',
    '-f', 'lavfi', '-i', source,
    '-t', duration.toFixed(2),
    '-vf', `format=yuv420p,fps=${FPS}`,
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** The app over a blurred, darkened copy of itself. */
async function encodePanel(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];

  const cardW = 1000;
  const aspect = scene.roi ? scene.roi[2] / scene.roi[3] : 16 / 9;
  // Keep the height even: yuv420p rejects odd dimensions.
  const cardH = 2 * Math.round(cardW / aspect / 2);
  const cardY = Math.round(950 - cardH / 2);
  const crop = scene.roi
    ? `crop=${scene.roi[2]}:${scene.roi[3]}:${scene.roi[0]}:${scene.roi[1]},`
    : '';

  await run(FFMPEG, [
    '-y',
    '-ss', String(start), '-t', String(Math.max(0.1, end - start)),
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[0:v]fps=${FPS},trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,split=2[bg][fg]`,
      `[bg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` +
        'boxblur=30:2,eq=brightness=-0.68:contrast=1.08:saturation=0.28[back]',
      `[fg]${crop}zoompan=z='min(1+0.0005*on,1.06)':d=1:` +
        `x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${cardW}x${cardH}:fps=${FPS},setsar=1[card]`,
      `[back]drawbox=x=44:y=${cardY + 10}:w=${cardW}:h=${cardH}:color=0x000000@0.5:t=fill[shaded]`,
      `[shaded][card]overlay=x=40:y=${cardY}:shortest=1,` +
        `drawbox=x=38:y=${cardY - 2}:w=${cardW + 4}:h=${cardH + 4}:color=0x39414d@1:t=2,format=yuv420p[v]`,
    ].join(';'),
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** Real phone capture, full height, with blurred sides. */
async function encodePhone(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];

  await run(FFMPEG, [
    '-y',
    '-ss', String(start), '-t', String(Math.max(0.1, end - start)),
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[0:v]fps=${FPS},trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,split=2[bg][p]`,
      `[bg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` +
        'boxblur=30:2,eq=brightness=-0.68:saturation=0.28[back]',
      '[p]scale=-2:1520,setsar=1,format=yuv420p[phone]',
      '[back][phone]overlay=x=(W-w)/2:y=340:shortest=1,' +
        'drawbox=x=182:y=334:w=716:h=1532:color=0x39414d@1:t=2,format=yuv420p[v]',
    ].join(';'),
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** Hand-recorded footage of any aspect: fit it, keep the sides blurred. */
async function encodeClip(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];
  const slice =
    end > start ? ['-ss', String(start), '-t', String(end - start)] : [];

  await run(FFMPEG, [
    '-y',
    ...slice,
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[0:v]fps=${FPS},trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,split=2[bg][fg]`,
      `[bg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` +
        'boxblur=26:2,eq=brightness=-0.68:saturation=0.3[back]',
      '[fg]scale=1000:1400:force_original_aspect_ratio=decrease,setsar=1,format=yuv420p[shot]',
      '[back][shot]overlay=x=(W-w)/2:y=(H-h)/2:shortest=1,format=yuv420p[v]',
    ].join(';'),
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

async function encodeSceneAudio(voiceFile: string, duration: number, id: string) {
  const out = path.join(SCENES, `${id}.wav`);
  await run(FFMPEG, [
    '-y', '-i', voiceFile,
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,apad',
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2',
    out,
  ]);
  return out;
}

/** Bed: 112 BPM, pad + arp + kick + hats, all generated locally. */
async function buildMusic(duration: number) {
  const beat = 60 / 112;
  const arp =
    `0.40*sin(2*PI*if(lt(mod(t,${(beat * 2).toFixed(4)}),${beat.toFixed(4)}),220,` +
    `if(lt(mod(t,${(beat * 2).toFixed(4)}),${(beat * 2).toFixed(4)}),329.63,440))*t)` +
    `*exp(-11*mod(t,${beat.toFixed(4)}))`;
  const kick = `0.9*sin(2*PI*54*t)*exp(-40*mod(t,${beat.toFixed(4)}))`;
  const hats = `0.07*random(1)*exp(-90*mod(t,${(beat / 2).toFixed(4)}))`;
  const pad = `0.5*sin(2*PI*110*t)+0.3*sin(2*PI*164.81*t)+0.2*sin(2*PI*261.63*t)`;

  const out = path.join(SCENES, 'music.wav');
  await run(FFMPEG, [
    '-y',
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${pad}':s=48000`,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${arp}':s=48000`,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${kick}':s=48000`,
    '-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${hats}':s=48000`,
    '-filter_complex',
    [
      '[0:a]volume=0.9,lowpass=f=780,tremolo=f=0.12:d=0.22[pad]',
      '[1:a]volume=0.85,aecho=0.8:0.35:170:0.18[arp]',
      '[2:a]volume=0.6[kick]',
      '[3:a]volume=1.0[hats]',
      '[pad][arp][kick][hats]amix=inputs=4:normalize=0,lowpass=f=6000,volume=0.42,' +
        `afade=t=in:st=0:d=1.2,afade=t=out:st=${(duration - 1.6).toFixed(2)}:d=1.6`,
    ].join(';'),
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2', out,
  ]);
  return out;
}

function assTime(seconds: number) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${pad(Math.floor(cs / 6000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Balanced word wrap: greedy filling leaves one-word orphans on a phone. */
function wrapBalanced(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const words = text.split(/\s+/);
  const count = Math.min(words.length, Math.ceil(text.length / max));
  const target = text.length / count;

  const best: number[][] = Array.from({ length: count + 1 }, () => Array(words.length + 1).fill(Number.POSITIVE_INFINITY));
  const back: number[][] = Array.from({ length: count + 1 }, () => Array(words.length + 1).fill(-1));
  best[0][0] = 0;

  for (let k = 1; k <= count; k += 1) {
    for (let to = k; to <= words.length; to += 1) {
      for (let from = k - 1; from < to; from += 1) {
        if (!Number.isFinite(best[k - 1][from])) continue;
        const length = words.slice(from, to).join(' ').length;
        const overflow = length > max + 6 ? 100000 : 0;
        const total = best[k - 1][from] + (length - target) ** 2 + overflow;
        if (total < best[k][to]) {
          best[k][to] = total;
          back[k][to] = from;
        }
      }
    }
  }

  const lines: string[] = [];
  let at = words.length;
  for (let k = count; k >= 1; k -= 1) {
    const from = back[k][at];
    lines.unshift(words.slice(from, at).join(' '));
    at = from;
  }
  return lines;
}

/** Short clauses read better than one long wrapped block on a phone. */
function captionClauses(text: string, max = 38): string[] {
  const parts = text.split(/(?<=[,;:])\s+/).map((part) => part.trim()).filter(Boolean);
  const merged: string[] = [];
  let line = '';
  for (const part of parts) {
    if (!line) line = part;
    else if (`${line} ${part}`.length <= max) line += ` ${part}`;
    else {
      merged.push(line);
      line = part;
    }
  }
  if (line) merged.push(line);
  return merged.flatMap((chunkText) => (chunkText.length <= max ? [chunkText] : wrapBalanced(chunkText, max - 2)));
}

type Cue = { start: number; end: number; text: string; style: string; tag?: string };

function buildAss(cues: Cue[]) {
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Head,Segoe UI,78,&H00FFFFFF,&H00FFFFFF,&H00120F0F,&H00000000,-1,0,0,0,100,100,0,0,1,4,2,5,70,70,0,1',
    'Style: Sub,Segoe UI,40,&H0016C784,&H0016C784,&H00120F0F,&H00000000,-1,0,0,0,100,100,0,0,1,3,1,5,80,80,0,1',
    'Style: Brand,Segoe UI,48,&H0016C784,&H0016C784,&H00120F0F,&H00000000,-1,0,0,0,100,100,0,0,1,2,0,5,60,60,0,1',
    'Style: Cap,Segoe UI,44,&H00FFFFFF,&H00FFFFFF,&H00260000,&H00260000,-1,0,0,0,100,100,0,0,3,14,0,5,80,80,0,1',
    'Style: End,Segoe UI,96,&H00FFFFFF,&H00FFFFFF,&H00120F0F,&H00000000,-1,0,0,0,100,100,0,0,1,5,2,5,60,60,0,1',
    'Style: Foot,Segoe UI,26,&H00B4BCC6,&H00B4BCC6,&H00120F0F,&H00000000,0,0,0,0,100,100,0,0,1,2,0,5,60,60,0,1',
    'Style: Foot,Segoe UI,26,&H00B4BCC6,&H00B4BCC6,&H00120F0F,&H00000000,0,0,0,0,100,100,0,0,1,2,0,5,60,60,0,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = cues.map((cue) => {
    const text = cue.text.replace(/\n/g, '\\N');
    return `Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},${cue.style},,0,0,0,,${cue.tag ?? ''}${text}`;
  });

  return [...header, ...events, ''].join('\n');
}

function layoutFor(scene: Scene) {
  if (scene.kind === 'card') return { headY: 820, subY: 1000 };
  if (scene.kind === 'phone') return { headY: 132, subY: 226 };
  return { headY: 330, subY: 470 };
}

function srtTime(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const p = (value: number, width: number) => String(value).padStart(width, '0');
  return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)},${p(ms % 1000, 3)}`;
}

function srtText(cues: Cue[]) {
  return cues
    .filter((cue) => cue.style === 'Cap')
    .map((cue, index) => `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`)
    .join('\n');
}

async function main() {
  await mkdir(VOICE, { recursive: true });
  await mkdir(SCENES, { recursive: true });

  const videos: string[] = [];
  const audios: string[] = [];
  const cues: Cue[] = [];
  const lines: string[] = [];
  let cursor = 0;

  for (const scene of SCENE_LIST.filter((item) => !item.file || existsSync(item.file))) {
    const voiceFile = await ensureVoice(scene);
    const narration = await probeDuration(voiceFile);
    const duration = Math.max(scene.seconds, narration + 0.55);

    const video =
      scene.kind === 'card'
        ? await encodeCard(scene, duration)
        : scene.kind === 'phone'
          ? await encodePhone(scene, duration)
          : scene.kind === 'clip'
            ? await encodeClip(scene, duration)
            : await encodePanel(scene, duration);
    const audio = await encodeSceneAudio(voiceFile, duration, scene.id);

    videos.push(video);
    audios.push(audio);
    lines.push(
      `${scene.id.padEnd(7)} ${duration.toFixed(1)}s  narration ${narration.toFixed(1)}s  starts ${cursor.toFixed(1)}s`,
    );

    const { headY, subY } = layoutFor(scene);
    const headStyle = scene.kind === 'card' ? 'End' : 'Head';
    const headSize = scene.kind === 'card' ? 96 : 78;
    cues.push({
      start: cursor + 0.12,
      end: cursor + duration - 0.08,
      text: scene.headline,
      style: headStyle,
      tag: `{\\an5\\pos(${W / 2},${headY})\\fs${headSize}\\fad(170,140)\\fscx94\\fscy94\\t(0,280,\\fscx100\\fscy100)}`,
    });

    if (scene.brand) {
      cues.push({
        start: cursor + 0.12,
        end: cursor + duration - 0.08,
        text: scene.brand,
        style: 'Brand',
        tag: `{\\an5\\pos(${W / 2},660)\\fad(220,150)}`,
      });
    }

    if (scene.sub) {
      cues.push({
        start: cursor + 0.32,
        end: cursor + duration - 0.08,
        text: scene.sub,
        style: 'Sub',
        tag: `{\\an5\\pos(${W / 2},${subY})\\fad(260,160)}`,
      });
    }

    if (scene.footnote) {
      cues.push({
        start: cursor + 0.5,
        end: cursor + duration - 0.05,
        text: scene.footnote,
        style: 'Foot',
        tag: `{\\an5\\pos(${W / 2},1600)\\fad(300,200)}`,
      });
    }

    // Captions: one cue per clause, weighted by length across the sentence.
    const sentences = scene.narration.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
    const weights = sentences.map((sentence) => sentence.length);
    const total = weights.reduce((a, b) => a + b, 0);
    let at = cursor + 0.1;
    for (let index = 0; index < sentences.length; index += 1) {
      const span = ((narration - 0.1) * weights[index]) / total;
      const clauses = captionClauses(sentences[index]);
      const clauseWeight = clauses.reduce((a, b) => a + b.length, 0);
      let clauseAt = at;
      for (const clause of clauses) {
        const clauseSpan = (span * clause.length) / clauseWeight;
        cues.push({
          start: clauseAt,
          end: clauseAt + clauseSpan,
          text: clause,
          style: 'Cap',
          tag: `{\\an5\\pos(${W / 2},1440)\\fad(90,70)}`,
        });
        clauseAt += clauseSpan;
      }
      at += span;
    }

    cursor += duration;
  }

  await writeFile(path.join(SCENES, 'video.txt'), videos.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));
  await writeFile(path.join(SCENES, 'audio.txt'), audios.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));

  const silent = path.join(SCENES, 'silent.mp4');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SCENES, 'video.txt'), '-c', 'copy', silent]);

  const narrationTrack = path.join(SCENES, 'narration.wav');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SCENES, 'audio.txt'), '-c', 'copy', narrationTrack]);

  const assFile = path.join(SCENES, 'overlay.ass');
  await writeFile(assFile, buildAss(cues), 'utf8');

  const bed = await buildMusic(cursor);
  const escapedAss = assFile.replace(/\\/g, '/').replace(/:/g, '\\:');

  await run(FFMPEG, [
    '-y',
    '-i', silent,
    '-i', narrationTrack,
    '-i', bed,
    '-filter_complex',
    [
      `[0:v]ass=filename='${escapedAss}',format=yuv420p[v]`,
      '[1:a][2:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95,' +
        'loudnorm=I=-15:TP=-1.2:LRA=10[a]',
    ].join(';'),
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-shortest', '-movflags', '+faststart',
    OUT,
  ]);

  await writeFile(SRT, srtText(cues), 'utf8');

  console.log(`\n${lines.join('\n')}`);
  console.log(`\nwrote ${path.relative(process.cwd(), OUT)}  (${cursor.toFixed(1)}s)`);
  console.log(`wrote ${path.relative(process.cwd(), SRT)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
