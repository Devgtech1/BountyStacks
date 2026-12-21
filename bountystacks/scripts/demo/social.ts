/**
 * Builds docs/demo/social-teaser.mp4: the 1080x1920 vertical cut for TikTok,
 * Reels and X.
 *
 * The look is a poster, not a screen recording: a deep green / oxblood / ink
 * plate, oversized stacked Arial Black headlines that pop in line by line,
 * pin-style sticker pills overlapping the type, one lime accent, and the real
 * app framed like a tilted print with a hard shadow. Every cut lands on the
 * 132 BPM grid, spoken captions pop in a bold pill, a ticker runs along the
 * bottom, a whoosh marks each cut and a pop marks each card. All footage is
 * the real captured app; nothing is drawn to look like the product.
 *
 * Usage:
 *   npx tsx scripts/demo/social.ts            # rebuild, reuse cached voice
 *   npx tsx scripts/demo/social.ts --voice     # regenerate the narration
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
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
    toFile: (dir: string, text: string, options?: { rate: string; pitch: string }) => Promise<unknown>;
    close: () => void;
  };
  OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: string };
};
const QRCode = require('qrcode') as {
  toFile: (file: string, text: string, options?: Record<string, unknown>) => Promise<void>;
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

const BPM = 132;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

/** Warm, conversational male read. The lines are written to be spoken, not read. */
const VOICE_NAME = 'en-US-AndrewMultilingualNeural';
/**
 * A relaxed, unhurried read. Faster settings (+38%) started to outrun the
 * picture, so the lines were shortened instead and the voice slowed down.
 */
const VOICE_RATE = '+24%';
const VOICE_PITCH = '-2Hz';
const FORCE_VOICE = process.argv.includes('--voice');
/** A breath of air before each spoken line so the cuts have a pocket. */
const VO_DELAY = 0.18;
/** Room left after the last word so the next cut never clips a consonant. */
const VO_TAIL = 0.32;

// Poster palette. ASS colours are &HAABBGGRR.
const LIME = '&H003DFFC6'; // #C6FF3D
const INK = '&H00100E0A'; // #0A0E10
const WHITE = '&H00FFFFFF';
const SUB = '&H00D2DAD4';
const FOOT = '&H00A7B0AA';
const CREAM_HEX = '0xF8F9F8';

const HEAVY = 'Arial Black';
const BODY = 'Arial';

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

type SceneKind = 'card' | 'panel' | 'phone' | 'clip';
type Plate = 'green' | 'berry' | 'ink';

type Sticker = {
  text: string;
  x: number;
  y: number;
  rot?: number;
  tone?: 'lime' | 'white' | 'ink';
  size?: number;
};

type Scene = {
  id: string;
  kind: SceneKind;
  /** Rendered 16:9 segment for panel scenes, raw mobile capture, or a clip. */
  file?: string;
  source?: [number, number];
  /** Crop of the 1920x1080 source, in source pixels, to zoom the key element. */
  roi?: [number, number, number, number];
  /** Planned length in bars; the scene grows in whole bars if the line needs it. */
  bars: number;
  plate?: Plate;
  /** `*word*` marks the text that lands in lime. One line per `\n`. */
  headline: string;
  /** Vertical centre of the headline block; defaults by scene kind. */
  headY?: number;
  /** Top of the tilted footage card; defaults by scene kind. */
  cardTop?: number;
  brand?: string;
  brandY?: number;
  sub?: string;
  subY?: number;
  footnote?: string;
  narration: string;
  stickers?: Sticker[];
  /** Suppress the spoken caption pill (cards/phone carry their own copy). */
  noCaptions?: boolean;
};

const SCENE_LIST: Scene[] = [
  {
    id: 'hook',
    kind: 'card',
    plate: 'berry',
    bars: 2,
    headline: 'YOUR\nBOUNTY\nLOST *33%*.',
    headY: 790,
    narration: 'Your bounty just lost a third. Priced in SOL.',
    stickers: [
      { text: '-33%', x: 838, y: 705, rot: 9, tone: 'lime', size: 58 },
      { text: 'PRICED IN SOL', x: 300, y: 1178, rot: -6, tone: 'white', size: 50 },
    ],
  },
  {
    id: 'dollar',
    kind: 'panel',
    plate: 'green',
    file: path.join(SEG, 'landing.mp4'),
    source: [5.0, 8.5],
    roi: [1002, 140, 580, 304],
    cardTop: 680,
    bars: 3,
    headline: 'SO PRICE\nIT IN\n*DOLLARS*.',
    narration: 'Price it in dollars. The post says what you get — locked in escrow before anyone starts.',
    stickers: [
      { text: 'LOCKED', x: 900, y: 374, rot: 8, tone: 'lime', size: 48 },
      { text: 'NO INVOICES', x: 172, y: 384, rot: -6, tone: 'white', size: 42 },
    ],
  },
  {
    id: 'quote',
    kind: 'panel',
    plate: 'green',
    file: path.join(SEG, 'create.mp4'),
    source: [2.6, 9.0],
    roi: [400, 740, 700, 325],
    cardTop: 680,
    bars: 3,
    headline: 'COINGECKO\nQUOTES\n*LIVE*.',
    narration: 'CoinGecko quotes Solana live, plus a buffer — so a dip still pays in full.',
    stickers: [
      { text: 'LIVE', x: 842, y: 520, rot: 8, tone: 'lime', size: 56 },
      { text: 'COINGECKO API', x: 232, y: 628, rot: -5, tone: 'white', size: 44 },
    ],
  },
  {
    id: 'steps',
    kind: 'card',
    plate: 'green',
    bars: 3,
    headline: 'POST.\n*FUND*.\nPAY.',
    headY: 800,
    sub: 'ONE POST. ONE ESCROW. ONE PAYOUT.',
    subY: 1280,
    narration: "Post it, fund it, pay it. Approve, and you're paid. No invoices, no chasing.",
    stickers: [
      { text: 'NO INVOICES', x: 236, y: 1444, rot: -5, tone: 'white', size: 44 },
      { text: 'NO CHASING', x: 792, y: 1432, rot: 5, tone: 'lime', size: 44 },
      { text: 'NO 30-DAY TERMS', x: 512, y: 1586, rot: -3, tone: 'white', size: 44 },
    ],
  },
  {
    id: 'wallet',
    kind: 'clip',
    plate: 'green',
    file: path.join(RAW, 'approval.mp4'),
    bars: 4,
    cardTop: 690,
    headline: 'CONNECT.\n*SIGN IN*.',
    narration:
      'Connect Phantom or Solflare, sign in, approve the message — no email, no account, just your wallet.',
    stickers: [
      { text: 'PHANTOM OR SOLFLARE', x: 372, y: 646, rot: -4, tone: 'lime', size: 42 },
      { text: 'NO SIGN-UP', x: 806, y: 1322, rot: 6, tone: 'white', size: 46 },
    ],
  },
  {
    id: 'theme',
    kind: 'panel',
    plate: 'ink',
    file: path.join(SEG, 'theme.mp4'),
    source: [4.4, 7.2],
    roi: [1002, 140, 580, 304],
    cardTop: 680,
    bars: 2,
    headline: 'LIGHT.\n*DARK*.',
    headY: 380,
    narration: 'Light or dark, the dollar lock reads the same.',
    stickers: [
      { text: 'LIGHT MODE', x: 262, y: 174, rot: -6, tone: 'white', size: 46 },
      { text: 'DARK MODE', x: 806, y: 530, rot: 7, tone: 'lime', size: 48 },
    ],
  },
  {
    id: 'phone',
    kind: 'phone',
    plate: 'green',
    file: MOBILE,
    source: [14, 23],
    bars: 2,
    headline: 'RUNS ON\nYOUR *PHONE*.',
    headY: 235,
    sub: 'HOME. EXPLORE. POST. PROFILE.',
    subY: 392,
    narration: 'Home, Explore, Post, Profile. All on your phone.',
    noCaptions: true,
    stickers: [{ text: 'MOBILE READY', x: 796, y: 528, rot: 7, tone: 'lime', size: 46 }],
  },
  {
    id: 'verify',
    kind: 'panel',
    plate: 'green',
    file: path.join(SEG, 'verify.mp4'),
    source: [0.5, 9.5],
    roi: [565, 380, 800, 410],
    cardTop: 680,
    bars: 3,
    headline: 'ONE\nWINNER.\nFULL *ESCROW*.',
    narration: 'One winner takes the full escrow, and anyone can check the receipt on-chain.',
    stickers: [
      { text: 'PAID IN FULL', x: 806, y: 652, rot: -5, tone: 'lime', size: 46 },
      { text: 'ON-CHAIN', x: 214, y: 232, rot: -6, tone: 'white', size: 44 },
    ],
  },
  {
    id: 'end',
    kind: 'card',
    plate: 'ink',
    bars: 4,
    brand: 'BOUNTYSTACKS',
    brandY: 408,
    headline: 'DO A THING.\nGET *PAID*.',
    headY: 640,
    footnote: 'Browse free, no wallet  ·  Powered by Coingecko API\nSolana devnet demo  ·  No real money',
    narration: 'BountyStacks. Do a thing, get paid. Browse without a wallet. No real money — devnet.',
    stickers: [
      { text: 'REAL DEVNET', x: 290, y: 1516, rot: -6, tone: 'lime', size: 48 },
      { text: 'NO MOCKUPS', x: 768, y: 1606, rot: 5, tone: 'white', size: 48 },
    ],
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
      await tts.toFile(dir, text, { rate: VOICE_RATE, pitch: VOICE_PITCH });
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
  // The line itself, the voice, rate and processing are all part of the cached
  // read: a clip made from another script or speed would use the wrong words
  // or the wrong timing for these captions.
  const stamp = path.join(dir, 'meta.txt');
  const hash = createHash('sha1').update(scene.narration).digest('hex').slice(0, 12);
  const meta = `${VOICE_NAME} ${VOICE_RATE} ${VOICE_PITCH} ${hash}`;
  if (existsSync(file) && existsSync(stamp)) {
    const { readFile } = await import('node:fs/promises');
    if ((await readFile(stamp, 'utf8')).trim() === meta) return file;
  }

  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const mp3 = await synthesize(scene.narration, dir);
  // Give the read a close-mic, spoken feel: clear the rumble, add a little
  // chest and presence, tighten it with a gentle compressor and a touch of
  // short room so it sits in the mix instead of sounding like a flat file.
  const voiceChain =
    'highpass=f=75,' +
    'equalizer=f=210:t=q:w=1:g=2,' +
    'equalizer=f=3100:t=q:w=1.1:g=2,' +
    'acompressor=threshold=0.12:ratio=2.5:attack=8:release=120,' +
    'aecho=0.8:0.82:16:0.055,' +
    'alimiter=limit=0.95';
  await run(FFMPEG, ['-y', '-i', mp3, '-af', voiceChain, '-ar', '48000', '-ac', '2', file]);
  await writeFile(stamp, meta, 'utf8');
  console.log(`voice  ${scene.id}`);
  return file;
}

/**
 * The poster plate: a slow colour drift, a faint dot grid, film grain and a
 * vignette. It is the background for every scene, so the footage cards look
 * pasted onto one sheet instead of floating in blur.
 *   green  - BountyStacks forest, for the product beats
 *   berry  - oxblood, the reference-pin plate, for the problem
 *   ink    - near-black, for the dark-mode beat and the sign-off
 */
const PLATES: Record<Plate, string> = {
  green: 'c0=0x060F0C:c1=0x10402C:c2=0x040809:x0=880:y0=220:x1=160:y1=1700',
  berry: 'c0=0x1A0408:c1=0x5B0E1D:c2=0x120305:x0=860:y0=260:x1=160:y1=1680',
  ink: 'c0=0x050709:c1=0x102B21:c2=0x030405:x0=860:y0=240:x1=180:y1=1680',
};

async function ensurePoster(plate: Plate, duration: number) {
  const out = path.join(SCENES, `poster-${plate}-${duration.toFixed(2)}.mp4`);
  if (!existsSync(out)) {
    const source =
      `gradients=s=${W}x${H}:${PLATES[plate]}` +
      `:speed=0.02:duration=${duration.toFixed(2)}:rate=${FPS}`;
    await run(FFMPEG, [
      '-y',
      '-f', 'lavfi', '-i', source,
      '-vf',
      `drawgrid=w=40:h=40:t=1:c=0xFFFFFF@0.028,` +
        `noise=alls=4:allf=t,vignette=PI/5,format=yuv420p,fps=${FPS}`,
      '-t', duration.toFixed(2),
      '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
      out,
    ]);
  }
  return out;
}

async function ensureQr() {
  const out = path.join(SCENES, 'qr.png');
  await QRCode.toFile(out, 'https://bountystacks.vercel.app', {
    margin: 2,
    width: 300,
    color: { dark: '#0A0E10', light: '#F8F9F8' },
  });
  return out;
}

/** A poster card: the plate, and the QR on the sign-off. */
async function encodeCard(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const poster = await ensurePoster(scene.plate ?? 'green', duration);

  if (scene.id !== 'end') {
    await run(FFMPEG, ['-y', '-i', poster, '-c', 'copy', out]);
    return out;
  }

  const qr = await ensureQr();
  await run(FFMPEG, [
    '-y',
    '-i', poster,
    '-i', qr,
    '-filter_complex',
    `[0:v][1:v]overlay=x=${Math.round(W / 2 - 150)}:y=946,format=yuv420p[v]`,
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** Rotate a framed card on a transparent canvas and drop a hard ink shadow. */
function tiltedCard(
  label: string,
  frameW: number,
  frameH: number,
  angle: number,
  centerX: number,
  centerY: number,
  border: number,
) {
  const rad = (Math.abs(angle) * Math.PI) / 180;
  const rw = Math.ceil(frameW * Math.cos(rad) + frameH * Math.sin(rad)) + 6;
  const rh = Math.ceil(frameH * Math.cos(rad) + frameW * Math.sin(rad)) + 6;
  const ox = Math.round(centerX - rw / 2);
  const oy = Math.round(centerY - rh / 2);
  return {
    w: rw,
    h: rh,
    filter:
      `pad=${frameW}:${frameH}:${border}:${border}:color=${CREAM_HEX},format=rgba,` +
      `rotate=${angle}*PI/180:ow=${rw}:oh=${rh}:c=none[rot${label}];` +
      `[rot${label}]split[fg${label}][sh${label}];` +
      `[sh${label}]colorchannelmixer=rr=0:rg=0:rb=0:gr=0:gg=0:gb=0:br=0:bg=0:bb=0:aa=0.55[shd${label}];` +
      `[0:v][shd${label}]overlay=x=${ox + 14}:y=${oy + 20}:format=auto[t${label}];` +
      `[t${label}][fg${label}]overlay=x=${ox}:y=${oy}:format=auto,format=yuv420p[v]`,
  };
}

/** The app on the plate: a tilted print with a cream border and hard shadow. */
async function encodePanel(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];
  const poster = await ensurePoster(scene.plate ?? 'green', duration);

  const innerW = 1030;
  const aspect = scene.roi ? scene.roi[2] / scene.roi[3] : 16 / 9;
  // Keep the height even: yuv420p rejects odd dimensions.
  const innerH = 2 * Math.round(innerW / aspect / 2);
  const B = 10;
  const frameW = innerW + 2 * B;
  const frameH = innerH + 2 * B;
  const cardTop = scene.cardTop ?? 680;
  const card = tiltedCard('card', frameW, frameH, -2.0, W / 2, cardTop + frameH / 2, B);
  const crop = scene.roi
    ? `crop=${scene.roi[2]}:${scene.roi[3]}:${scene.roi[0]}:${scene.roi[1]},`
    : '';

  await run(FFMPEG, [
    '-y',
    '-i', poster,
    '-ss', String(start), '-t', String(Math.max(0.1, end - start)),
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[1:v]fps=${FPS},tpad=stop_mode=clone:stop_duration=10,trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,` +
        `${crop}zoompan=z='min(if(lt(on,10),1.0+0.06*on/10,1.06+0.00032*(on-10)),1.14)':d=1:` +
        `x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${innerW}x${innerH}:fps=${FPS},setsar=1[card]`,
      `[card]${card.filter}`,
    ].join(';'),
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** Real phone capture on the plate, in a tilted cream-edged phone frame. */
async function encodePhone(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];
  const poster = await ensurePoster(scene.plate ?? 'green', duration);
  const phoneH = 1250;
  const B = 10;
  const phoneW = 2 * Math.round(((phoneH * 860) / 1864) / 2); // 860x1864 capture
  const cardTop = 432;
  const card = tiltedCard('phone', phoneW + 2 * B, phoneH + 2 * B, 1.8, W / 2, cardTop + phoneH / 2 + B, B);

  await run(FFMPEG, [
    '-y',
    '-i', poster,
    '-ss', String(start), '-t', String(Math.max(0.1, end - start)),
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[1:v]fps=${FPS},tpad=stop_mode=clone:stop_duration=10,trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,` +
        `scale=-2:${phoneH},setsar=1[phone]`,
      `[phone]${card.filter}`,
    ].join(';'),
    '-map', '[v]',
    '-t', duration.toFixed(2),
    '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium',
    out,
  ]);
  return out;
}

/** Hand-recorded wallet footage: fit it on the plate, keep the cream edge. */
async function encodeClip(scene: Scene, duration: number) {
  const out = path.join(SCENES, `${scene.id}.mp4`);
  const [start, end] = scene.source ?? [0, 0];
  const poster = await ensurePoster(scene.plate ?? 'green', duration);
  const slice = end > start ? ['-ss', String(start), '-t', String(end - start)] : [];

  const innerW = 1010;
  const innerH = 578;
  const B = 10;
  const cardTop = scene.cardTop ?? 690;
  const card = tiltedCard('clip', innerW + 2 * B, innerH + 2 * B, -1.6, W / 2, cardTop + innerH / 2 + B, B);

  await run(FFMPEG, [
    '-y',
    '-i', poster,
    ...slice,
    '-i', scene.file as string,
    '-filter_complex',
    [
      `[1:v]fps=${FPS},tpad=stop_mode=clone:stop_duration=10,trim=duration=${duration.toFixed(2)},setpts=PTS-STARTPTS,` +
        `scale=${innerW}:${innerH}:force_original_aspect_ratio=decrease,pad=${innerW}:${innerH}:(ow-iw)/2:(oh-ih)/2:color=0x0A0E10,setsar=1[shot]`,
      `[shot]${card.filter}`,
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
  const delay = Math.round(VO_DELAY * 1000);
  await run(FFMPEG, [
    '-y', '-i', voiceFile,
    // loudnorm re-times its output through an internal 192k pass; reset the
    // timestamps before apad or -t trims each scene a few ms short and the
    // narration track drifts ahead of the beat grid by the end of the cut.
    '-af', `adelay=${delay}|${delay},loudnorm=I=-16:TP=-1.5:LRA=11,asetpts=N/SR/TB,apad`,
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2',
    out,
  ]);
  return out;
}

/** 132 BPM: pad, arp, bass, four-on-the-floor kick, claps, hats. Generated locally. */
async function buildMusic(duration: number) {
  const b = (value: number) => value.toFixed(5);
  const pad = `0.5*sin(2*PI*110*t)+0.33*sin(2*PI*164.81*t)+0.22*sin(2*PI*261.63*t)+0.12*sin(2*PI*329.63*t)`;
  const arp =
    `0.36*sin(2*PI*if(lt(mod(t,${b(BEAT)}),${b(BEAT / 2)}),440,261.63)*t)` +
    `*exp(-9*mod(t,${b(BEAT)}))`;
  const bass =
    `0.55*sin(2*PI*if(lt(mod(t,${b(BEAT * 2)}),${b(BEAT)}),55,65.41)*t)` +
    `*exp(-3*mod(t,${b(BEAT)}))`;
  const kick = `0.95*sin(2*PI*54*t)*exp(-38*mod(t,${b(BEAT)}))`;
  const clap = `0.32*random(0)*exp(-58*mod(t-${b(BEAT)},${b(BEAT * 2)}))`;
  const hats = `0.11*random(0)*exp(-95*mod(t-${b(BEAT / 2)},${b(BEAT)}))`;

  const out = path.join(SCENES, 'music.wav');
  const inputs = [pad, arp, bass, kick, clap, hats];
  await run(FFMPEG, [
    '-y',
    ...inputs.flatMap((expr) => ['-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc='${expr}':s=48000`]),
    '-filter_complex',
    [
      '[0:a]volume=0.5,lowpass=f=760,tremolo=f=0.12:d=0.25[pad]',
      '[1:a]volume=0.55,aecho=0.8:0.35:170:0.18[arp]',
      '[2:a]volume=0.62[bass]',
      '[3:a]volume=0.78[kick]',
      '[4:a]volume=0.6[clap]',
      '[5:a]volume=0.9[hats]',
      '[pad][arp][bass][kick][clap][hats]amix=inputs=6:normalize=0,lowpass=f=6800,volume=0.9,' +
        `afade=t=in:st=0:d=0.06,afade=t=out:st=${(duration - 1.4).toFixed(2)}:d=1.4`,
    ].join(';'),
    '-t', duration.toFixed(2),
    '-ar', '48000', '-ac', '2', out,
  ]);
  return out;
}

type SfxKind = 'whoosh' | 'pop' | 'ding' | 'riser' | 'boom';

async function makeSfx(kind: SfxKind) {
  const out = path.join(SCENES, `sfx-${kind}.wav`);
  if (existsSync(out)) return out;

  if (kind === 'ding') {
    await run(FFMPEG, [
      '-y',
      '-f', 'lavfi', '-i', 'sine=frequency=1318.5:duration=0.5:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=1975.5:duration=0.5:sample_rate=48000',
      '-filter_complex',
      '[0:a][1:a]amix=inputs=2:normalize=0,afade=t=out:st=0.03:d=0.47:curve=exp,volume=0.2[a]',
      '-map', '[a]', '-t', '0.5', '-ar', '48000', '-ac', '2', out,
    ]);
    return out;
  }

  if (kind === 'riser') {
    await run(FFMPEG, [
      '-y',
      '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=1.35:sample_rate=48000',
      '-af', 'highpass=f=500,lowpass=f=9000,afade=t=in:st=0:d=1.25:curve=exp,volume=0.3',
      '-t', '1.35', '-ar', '48000', '-ac', '2', out,
    ]);
    return out;
  }

  if (kind === 'boom') {
    await run(FFMPEG, [
      '-y',
      '-f', 'lavfi', '-i', 'sine=frequency=52:duration=0.7:sample_rate=48000',
      '-f', 'lavfi', '-i', 'anoisesrc=color=brown:duration=0.18:sample_rate=48000',
      '-filter_complex',
      '[0:a]afade=t=out:st=0.04:d=0.66:curve=exp,volume=0.55[a0];' +
        '[1:a]lowpass=f=900,afade=t=out:st=0:d=0.18:curve=exp,volume=0.18[a1];' +
        '[a0][a1]amix=inputs=2:normalize=0[a]',
      '-map', '[a]', '-t', '0.7', '-ar', '48000', '-ac', '2', out,
    ]);
    return out;
  }

  const source =
    kind === 'whoosh'
      ? ['-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=0.34:sample_rate=48000']
      : ['-f', 'lavfi', '-i', 'sine=frequency=880:duration=0.1:sample_rate=48000'];
  const af =
    kind === 'whoosh'
      ? 'highpass=f=500,lowpass=f=4600,afade=t=in:st=0:d=0.15:curve=exp,afade=t=out:st=0.15:d=0.19:curve=exp,volume=0.42'
      : 'afade=t=out:st=0.015:d=0.085:curve=exp,volume=0.34';

  await run(FFMPEG, [
    '-y', ...source,
    '-af', af,
    '-t', kind === 'whoosh' ? '0.34' : '0.1',
    '-ar', '48000', '-ac', '2', out,
  ]);
  return out;
}

async function buildSfx(duration: number, marks: Array<{ at: number; kind: SfxKind }>) {
  const out = path.join(SCENES, 'sfx.wav');
  const usable = marks.filter((mark) => mark.at >= 0 && mark.at < duration - 0.05);
  if (!usable.length) {
    await run(FFMPEG, ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', duration.toFixed(2), out]);
    return out;
  }

  const files: string[] = [];
  for (const mark of usable) files.push(await makeSfx(mark.kind));

  const args: string[] = ['-y'];
  usable.forEach((mark, index) => args.push('-i', files[index]));

  const chain = usable.map((mark, index) => {
    const ms = Math.round(mark.at * 1000);
    return `[${index}:a]adelay=${ms}|${ms}[s${index}]`;
  });
  const labels = usable.map((_, index) => `[s${index}]`).join('');
  args.push(
    '-filter_complex',
    `${chain.join(';')};${labels}amix=inputs=${usable.length}:normalize=0:duration=longest,apad[s]`,
    '-map', '[s]', '-t', duration.toFixed(2), '-ar', '48000', '-ac', '2', out,
  );
  await run(FFMPEG, args);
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

/** Word captions: two or three words per pop, so the eye always has a beat. */
function captionChunks(sentence: string, maxChars = 18, maxWords = 3): string[] {
  const words = sentence
    .replace(/[.!?]+$/, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .split(/\s+/)
    .filter(Boolean);
  const chunks: string[] = [];
  let line = '';
  for (const word of words) {
    const clean = word.replace(/[,;:]+/g, '');
    if (!clean) continue;
    if (!line) line = clean;
    else if ((line + ' ' + clean).length <= maxChars && line.split(' ').length < maxWords) line += ` ${clean}`;
    else {
      chunks.push(line);
      line = clean;
    }
  }
  if (line) chunks.push(line);
  return chunks;
}

const EMPHASIS =
  /[$]|%|dollars?|coingecko|escrow|buffer|winner|chain|paid|live|locked|full|gas|phone|dip|phantom|solflare|wallet|sign|approve|devnet/i;

type Cue = { layer?: number; start: number; end: number; text: string; style: string; tag?: string };

function buildAss(cues: Cue[]) {
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Head,${HEAVY},160,${WHITE},${WHITE},${INK},&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,40,40,0,1`,
    `Style: HeadLime,${HEAVY},160,${LIME},${LIME},${INK},&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,40,40,0,1`,
    `Style: Sub,${BODY},36,${SUB},${SUB},${INK},&H00000000,0,0,0,0,100,100,4,0,1,0,0,5,40,40,0,1`,
    `Style: Pill,${BODY},20,${WHITE},${WHITE},${INK},&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1`,
    `Style: Sticker,${BODY},52,${INK},${INK},${INK},&H00000000,-1,0,0,0,100,100,2,0,1,0,0,5,0,0,0,1`,
    `Style: Cap,${HEAVY},60,${WHITE},${WHITE},${INK},&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,40,40,0,1`,
    `Style: Brand,${HEAVY},46,${LIME},${LIME},${INK},&H00000000,-1,0,0,0,100,100,10,0,1,0,0,5,60,60,0,1`,
    `Style: Foot,${BODY},26,${FOOT},${FOOT},${INK},&H00000000,0,0,0,0,100,100,1,0,1,0,0,5,60,60,0,1`,
    `Style: Ticker,${HEAVY},34,${WHITE},${WHITE},${INK},&H00000000,-1,0,0,0,100,100,2,0,1,0,0,5,0,0,0,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = cues.map((cue) => {
    const text = cue.text.replace(/\n/g, '\\N');
    return `Dialogue: ${cue.layer ?? 0},${assTime(cue.start)},${assTime(cue.end)},${cue.style},,0,0,0,,${cue.tag ?? ''}${text}`;
  });

  return [...header, ...events, ''].join('\n');
}

/**
 * Advance-width estimate in pixels. It only needs to be close: pills get
 * generous padding and lines are auto-shrunk to fit.
 */
function measure(text: string, size: number, weight: 'black' | 'bold' = 'black') {
  let units = 0;
  for (const ch of text) {
    if (weight === 'bold') {
      if (ch === ' ') units += 0.28;
      else if ('MW'.includes(ch)) units += 0.9;
      else if (ch === 'I') units += 0.28;
      else if (ch === 'J') units += 0.5;
      else if ('.,:;!|\'’'.includes(ch)) units += 0.3;
      else if ('-–—'.includes(ch)) units += 0.34;
      else if (ch === '$' || /\d/.test(ch)) units += 0.56;
      else units += 0.7;
    } else {
      if (ch === ' ') units += 0.3;
      else if ('MW'.includes(ch)) units += 0.9;
      else if (ch === 'I') units += 0.3;
      else if (ch === 'J') units += 0.52;
      else if ('.,:;!|\'’'.includes(ch)) units += 0.3;
      else if ('-–—'.includes(ch)) units += 0.38;
      else if (ch === '$') units += 0.62;
      else units += 0.68;
    }
  }
  return units * size;
}

/**
 * Split a headline line into lime/non-lime runs. A `*word*` run also absorbs
 * punctuation that follows it, so "LOST *33%*." ends in one lime block.
 */
function segmentsOf(line: string) {
  const out: Array<{ text: string; lime: boolean }> = [];
  for (const word of line.trim().split(/\s+/)) {
    const match = /^\*([^*]+)\*([.,!?:;]*)$/.exec(word);
    const part = match ? { text: match[1] + match[2], lime: true } : { text: word.replace(/\*/g, ''), lime: false };
    const last = out[out.length - 1];
    if (last && last.lime === part.lime) last.text += ` ${part.text}`;
    else out.push({ ...part });
  }
  return out;
}

function roundedRect(x0: number, y0: number, w: number, h: number, r: number) {
  const x1 = x0 + w;
  const y1 = y0 + h;
  const k = 0.5523 * r;
  return [
    `m ${x0 + r} ${y0}`,
    `l ${x1 - r} ${y0}`,
    `b ${x1 - r + k} ${y0} ${x1} ${y0 + r - k} ${x1} ${y0 + r}`,
    `l ${x1} ${y1 - r}`,
    `b ${x1} ${y1 - r + k} ${x1 - r + k} ${y1} ${x1 - r} ${y1}`,
    `l ${x0 + r} ${y1}`,
    `b ${x0 + r - k} ${y1} ${x0} ${y1 - r + k} ${x0} ${y1 - r}`,
    `l ${x0} ${y0 + r}`,
    `b ${x0} ${y0 + r - k} ${x0 + r - k} ${y0} ${x0 + r} ${y0}`,
  ].join(' ');
}

const TONES = {
  lime: { bg: LIME, fg: INK },
  white: { bg: WHITE, fg: INK },
  ink: { bg: INK, fg: WHITE },
};

/** A tilted sticker pill: a vector shape drawn from 0,0 so \an5 centres it on \pos. */
function stickerCues(sticker: Sticker, cursor: number, duration: number): Cue[] {
  const size = sticker.size ?? 50;
  const tone = TONES[sticker.tone ?? 'lime'];
  const rot = sticker.rot ?? 0;
  const w = Math.round(measure(sticker.text, size, 'bold') * 1.05 + size * 1.55);
  const h = Math.round(size * 1.78);
  const r = h / 2;
  const start = cursor + 0.34;
  const end = cursor + duration - 0.04;
  const pop = `\\fad(50,70)\\fscx58\\fscy58\\t(0,140,\\fscx108\\fscy108)\\t(140,280,\\fscx100\\fscy100)`;
  const settle = `\\frz${rot + (rot >= 0 ? 5 : -5)}\\t(0,280,\\frz${rot})`;
  const base = `\\an5\\pos(${sticker.x},${sticker.y})\\org(${sticker.x},${sticker.y})${settle}${pop}`;

  return [
    {
      layer: 2,
      start,
      end,
      style: 'Pill',
      tag: `{${base}\\1c${tone.bg}\\bord0\\shad9\\4c&H000000&\\4a&H58&}`,
      text: `{\\p1}${roundedRect(0, 0, w, h, r)}{\\p0}`,
    },
    {
      layer: 3,
      start,
      end,
      style: 'Sticker',
      tag: `{${base}\\fs${size}\\1c${tone.fg}}`,
      text: sticker.text,
    },
  ];
}

const CAP_Y = 1480;

type Layout = { cx: number; cy: number; size: number; maxWidth: number };

function layoutFor(scene: Scene): Layout {
  if (scene.kind === 'card') {
    const base = scene.id === 'steps' ? 220 : scene.id === 'end' ? 170 : 200;
    return { cx: W / 2, cy: scene.headY ?? 800, size: base, maxWidth: 1000 };
  }
  if (scene.kind === 'phone') return { cx: W / 2, cy: scene.headY ?? 235, size: 160, maxWidth: 990 };
  return { cx: W / 2, cy: scene.headY ?? 375, size: 205, maxWidth: 985 };
}

function lineWidth(segments: Array<{ text: string; lime: boolean }>, size: number) {
  return segments.reduce((sum, seg, index) => sum + measure(seg.text, size) + (index > 0 ? measure(' ', size) : 0), 0);
}

function headlineCues(scene: Scene, cursor: number, duration: number): Cue[] {
  const layout = layoutFor(scene);
  const lines = scene.headline.split('\n').map(segmentsOf);
  let size = layout.size;
  const widest = Math.max(...lines.map((segs) => lineWidth(segs, size)));
  if (widest > layout.maxWidth) size = Math.floor((size * layout.maxWidth) / widest);

  const lineH = size * 0.95;
  const top = layout.cy - ((lines.length - 1) * lineH) / 2;
  const cues: Cue[] = [];

  lines.forEach((segs, lineIndex) => {
    const total = lineWidth(segs, size);
    let x = layout.cx - total / 2;
    const y = top + lineIndex * lineH;
    segs.forEach((seg, segIndex) => {
      const width = measure(seg.text, size);
      const cx = x + width / 2;
      const delay = lineIndex * 110 + segIndex * 65;
      cues.push({
        layer: 6,
        start: cursor + 0.05 + delay / 1000,
        end: cursor + duration - 0.05,
        text: seg.text,
        style: seg.lime ? 'HeadLime' : 'Head',
        tag:
          `{\\an5\\pos(${cx.toFixed(1)},${y.toFixed(1)})\\fs${size}` +
          `\\fad(60,80)\\fscx72\\fscy72\\frz${seg.lime ? 4 : -3}` +
          `\\t(0,150,\\fscx107\\fscy107)\\t(150,280,\\fscx100\\fscy100)` +
          `\\t(0,280,\\frz${seg.lime ? 3 : 0})}`,
      });
      x += width + measure(' ', size);
    });
  });

  return cues;
}

function captionCues(scene: Scene, cursor: number): Cue[] {
  const cues: Cue[] = [];
  const capSize = 64;
  const sentences = scene.narration.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  const weights = sentences.map((sentence) => sentence.length);
  const total = weights.reduce((a, b) => a + b, 0);
  const pop = `\\fad(30,40)\\fscx84\\fscy84\\t(0,110,\\fscx105\\fscy105)\\t(110,210,\\fscx100\\fscy100)`;
  const pin = `\\an5\\pos(${W / 2},${CAP_Y})\\org(${W / 2},${CAP_Y})`;
  let at = cursor + VO_DELAY;

  for (let index = 0; index < sentences.length; index += 1) {
    const span = (narrationLength(scene) * weights[index]) / total;
    const chunks = captionChunks(sentences[index]);
    const chunkWeight = chunks.reduce((a, b) => a + b.length, 0);
    let chunkAt = at;
    for (const chunk of chunks) {
      const chunkSpan = (span * chunk.length) / chunkWeight;
      const w = Math.round(measure(chunk, capSize) + capSize * 1.5);
      const h = Math.round(capSize * 1.66);
      cues.push({
        layer: 4,
        start: chunkAt,
        end: chunkAt + chunkSpan,
        style: 'Pill',
        tag: `{${pin}\\1c${INK}\\bord0\\shad0${pop}}`,
        text: `{\\p1}${roundedRect(0, 0, w, h, h / 2)}{\\p0}`,
      });
      const colour = EMPHASIS.test(chunk) ? `{\\c${LIME}}` : '';
      cues.push({
        layer: 5,
        start: chunkAt,
        end: chunkAt + chunkSpan,
        style: 'Cap',
        tag: `{${pin}\\fs${capSize}${pop}}${colour}`,
        text: chunk,
      });
      chunkAt += chunkSpan;
    }
    at += span;
  }
  return cues;
}

function sceneCues(scene: Scene, cursor: number, duration: number): Cue[] {
  const cues = headlineCues(scene, cursor, duration);
  const layout = layoutFor(scene);

  if (scene.brand) {
    cues.push({
      layer: 6,
      start: cursor + 0.08,
      end: cursor + duration - 0.06,
      text: scene.brand,
      style: 'Brand',
      tag: `{\\an5\\pos(${W / 2},${scene.brandY ?? 420})\\fad(160,120)\\fscx88\\fscy88\\t(0,220,\\fscx100\\fscy100)}`,
    });
  }

  if (scene.sub) {
    const sub = wrapBalanced(scene.sub.toUpperCase(), 42).join('\n');
    cues.push({
      layer: 6,
      start: cursor + 0.32,
      end: cursor + duration - 0.06,
      text: sub,
      style: 'Sub',
      tag: `{\\an5\\pos(${W / 2},${scene.subY ?? layout.cy + 420})\\fad(200,120)}`,
    });
  }

  if (scene.id === 'end') {
    cues.push(
      ...stickerCues({ text: 'bountystacks.vercel.app', x: W / 2, y: 872, rot: -3, tone: 'white', size: 40 }, cursor, duration),
    );
  }

  if (scene.footnote) {
    cues.push({
      layer: 6,
      start: cursor + 0.5,
      end: cursor + duration - 0.05,
      text: scene.footnote,
      style: 'Foot',
      tag: `{\\an5\\pos(${W / 2},1334)\\fad(260,180)}`,
    });
  }

  for (const sticker of scene.stickers ?? []) {
    cues.push(...stickerCues(sticker, cursor, duration));
  }

  if (!scene.noCaptions && scene.kind !== 'card' && scene.kind !== 'phone') {
    cues.push(...captionCues(scene, cursor));
  }

  return cues;
}

/** The narration length is measured once per scene in main(); cache it here. */
const narrationCache = new Map<string, number>();
function narrationLength(scene: Scene) {
  return narrationCache.get(scene.id) ?? 2;
}

/**
 * One continuous bottom ticker for the whole cut. It runs on its own layer so
 * it never stops at a cut, and it is decorative: no essential copy lives here.
 */
function tickerCues(total: number): Cue[] {
  const size = 34;
  const y = 1800;
  const parts: Array<{ text: string; lime: boolean }> = [
    { text: 'BOUNTYSTACKS', lime: true },
    { text: 'DO A THING. GET PAID.', lime: false },
    { text: 'PRICED IN DOLLARS', lime: false },
    { text: 'LOCKED IN ESCROW', lime: false },
    { text: 'PAID ON APPROVAL', lime: false },
    { text: 'POWERED BY COINGECKO API', lime: true },
    { text: 'SOLANA DEVNET DEMO · NO REAL MONEY', lime: false },
  ];
  const sep = '   •   ';
  const plain = parts.map((part) => part.text).join(sep);
  // The estimator runs a little wide for Arial Black; trim it so the line is
  // still crossing the band when the end card lands.
  const tw = Math.round((measure(plain, size, 'black') + plain.length * 2 + 24) * 0.86);
  const body = parts
    .map((part) => `${part.lime ? `{\\c${LIME}}` : `{\\c${WHITE}}`}${part.text}`)
    .join(`{\\c${LIME}}${sep}`);
  const x0 = W + 12;
  const x1 = -tw - 12;

  return [
    {
      layer: 0,
      start: 0,
      end: total,
      style: 'Pill',
      tag: `{\\an7\\pos(0,1764)\\1c${INK}\\1a&H08&\\bord0\\shad0}`,
      text: `{\\p1}m 0 0 l ${W} 0 l ${W} 74 l 0 74{\\p0}`,
    },
    {
      layer: 7,
      start: 0,
      end: total,
      style: 'Pill',
      tag: `{\\an7\\pos(0,1764)\\1c${LIME}\\bord0\\shad0}`,
      text: `{\\p1}m 0 0 l ${W} 0 l ${W} 3 l 0 3{\\p0}`,
    },
    {
      layer: 7,
      start: 0,
      end: total,
      style: 'Pill',
      tag: `{\\an7\\pos(0,1835)\\1c${LIME}\\bord0\\shad0}`,
      text: `{\\p1}m 0 0 l ${W} 0 l ${W} 3 l 0 3{\\p0}`,
    },
    {
      layer: 1,
      start: 0,
      end: total,
      style: 'Ticker',
      tag: `{\\an4\\move(${x0},${y},${x1},${y},0,${Math.round(total * 1000)})}`,
      text: body,
    },
  ];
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
  const sfxMarks: Array<{ at: number; kind: SfxKind }> = [];
  let cursor = 0;
  let sceneIndex = 0;

  const active = SCENE_LIST.filter((item) => !item.file || existsSync(item.file));

  for (const scene of active) {
    const voiceFile = await ensureVoice(scene);
    const narration = await probeDuration(voiceFile);
    narrationCache.set(scene.id, narration);
    const planned = scene.bars * BAR;
    const needed = VO_DELAY + narration + VO_TAIL;
    // Grow in whole bars so every cut still lands on the beat grid.
    const duration = Math.max(planned, Math.ceil(needed / BAR) * BAR);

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
      `${scene.id.padEnd(7)} ${duration.toFixed(2)}s (${(duration / BAR).toFixed(0)} bars)  narration ${narration.toFixed(1)}s  starts ${cursor.toFixed(2)}s`,
    );

    if (sceneIndex > 0) sfxMarks.push({ at: Math.max(0.01, cursor - 0.14), kind: 'whoosh' });
    if (sceneIndex === 0) sfxMarks.push({ at: 0.08, kind: 'pop' });
    if (scene.id === 'verify') sfxMarks.push({ at: cursor + 1.1, kind: 'ding' });
    if (scene.stickers?.length) {
      sfxMarks.push({ at: cursor + 0.36, kind: 'pop' });
      if (scene.stickers.length > 1) sfxMarks.push({ at: cursor + 0.5, kind: 'pop' });
    }
    if (scene.id === 'end') {
      sfxMarks.push({ at: cursor + 0.02, kind: 'boom' });
      sfxMarks.push({ at: Math.max(0, cursor - 1.35), kind: 'riser' });
    }

    cues.push(...sceneCues(scene, cursor, duration));

    cursor += duration;
    sceneIndex += 1;
  }

  cues.push(...tickerCues(cursor));

  // A lime progress bar across the top, like a story.
  cues.push({
    layer: 8,
    start: 0,
    end: cursor,
    style: 'Pill',
    tag: `{\\an7\\pos(0,0)\\org(0,0)\\p1\\1c&H00000000&\\1a&H60&\\bord0\\shad0}`,
    text: `{\\p1}m 0 0 l ${W} 0 l ${W} 8 l 0 8{\\p0}`,
  });
  cues.push({
    layer: 9,
    start: 0,
    end: cursor,
    style: 'Pill',
    tag: `{\\an7\\pos(0,0)\\org(0,0)\\1c${LIME}\\bord0\\shad0\\fscx0.4\\t(0,${Math.round(cursor * 1000)},\\fscx100)}`,
    text: `{\\p1}m 0 0 l ${W} 0 l ${W} 8 l 0 8{\\p0}`,
  });

  await writeFile(path.join(SCENES, 'video.txt'), videos.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));
  await writeFile(path.join(SCENES, 'audio.txt'), audios.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));

  const silent = path.join(SCENES, 'silent.mp4');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SCENES, 'video.txt'), '-c', 'copy', silent]);

  const narrationTrack = path.join(SCENES, 'narration.wav');
  await run(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(SCENES, 'audio.txt'), '-c', 'copy', narrationTrack]);

  const assFile = path.join(SCENES, 'overlay.ass');
  await writeFile(assFile, buildAss(cues), 'utf8');

  const bed = await buildMusic(cursor);
  const sfx = await buildSfx(cursor, sfxMarks);
  const escapedAss = assFile.replace(/\\/g, '/').replace(/:/g, '\\:');

  await run(FFMPEG, [
    '-y',
    '-i', silent,
    '-i', narrationTrack,
    '-i', bed,
    '-i', sfx,
    '-filter_complex',
    [
      `[0:v]ass=filename='${escapedAss}',format=yuv420p[v]`,
      '[1:a]volume=1.0[vo]',
      '[2:a]volume=0.95[music]',
      '[3:a]volume=0.85[fx]',
      '[vo][music][fx]amix=inputs=3:normalize=0:duration=first,' +
        'alimiter=limit=0.95,loudnorm=I=-14:TP=-1.2:LRA=9[a]',
    ].join(';'),
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-shortest', '-movflags', '+faststart',
    OUT,
  ]);

  await writeFile(SRT, srtText(cues), 'utf8');

  console.log(`\n${lines.join('\n')}`);
  console.log(`\nwrote ${path.relative(process.cwd(), OUT)}  (${cursor.toFixed(2)}s = ${(cursor / BAR).toFixed(0)} bars @ ${BPM} BPM)`);
  console.log(`wrote ${path.relative(process.cwd(), SRT)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
