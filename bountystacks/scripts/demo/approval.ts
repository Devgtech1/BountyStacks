/**
 * Builds docs/demo/raw/approval.mp4 from the two recordings capture-wallet.ts
 * made: the real app page and the real Phantom sign-in popup.
 *
 * Both recordings are real pixels. They are laid out on an ink stage and cut
 * to the beats that matter:
 *
 *   1. a close-up of the app header chip with its "Sign in" button, right
 *      after Phantom reconnects
 *   2. the app beside Phantom's real "Sign Message" window, held on the
 *      Confirm click
 *   3. a close-up of the app chip after the signature verifies
 *      ("Disconnect"), held so the result is readable
 *
 * The trim points come from wallet-timeline.json (capture-wallet.ts marks),
 * so re-running a fresh capture rebuilds the clip without hand-timing.
 *
 * Usage: npx tsx scripts/demo/approval.ts
 */

import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = path.resolve('docs/demo/raw');
const CLIPS = path.join(ROOT, 'wallet-clips');
const TIMELINE = path.join(ROOT, 'wallet-timeline.json');
const OUT = path.join(ROOT, 'approval.mp4');

const FFMPEG = (() => {
  const { readdirSync } = require('node:fs') as typeof import('node:fs');
  const stack = [path.resolve('tools')];
  while (stack.length) {
    const dir = stack.pop() as string;
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === 'ffmpeg.exe') return full;
    }
  }
  return 'ffmpeg';
})();

type Timeline = {
  appVideo: string;
  popupVideo: string;
  marks: Array<{ label: string; ms: number }>;
};

async function probeDuration(file: string) {
  try {
    const { stderr } = await run(FFMPEG, ['-hide_banner', '-i', file], { maxBuffer: 8 * 1024 * 1024 });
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

async function main() {
  if (!existsSync(TIMELINE)) throw new Error(`Missing ${TIMELINE}: run capture-wallet.ts first`);
  const timeline = JSON.parse(readFileSync(TIMELINE, 'utf8')) as Timeline;
  const appFile = timeline.appVideo && existsSync(timeline.appVideo) ? timeline.appVideo : findClip('app');
  const popupFile = timeline.popupVideo && existsSync(timeline.popupVideo) ? timeline.popupVideo : findClip('popup');
  if (!appFile || !popupFile) throw new Error(`Could not find the two recordings in ${CLIPS}`);

  const marks = new Map(timeline.marks.map((mark) => [mark.label, mark.ms]));
  const need = (label: string) => {
    const value = marks.get(label);
    if (value === undefined) throw new Error(`Timeline is missing the "${label}" mark`);
    return value / 1000;
  };

  const appDur = await probeDuration(appFile);
  const popupDur = await probeDuration(popupFile);
  // Playwright starts each video when its page opens and stops when it closes;
  // anchoring on the last mark recovers the wall-clock origin of each file.
  const appOrigin = need('closed') - appDur;
  const popupOrigin = need('popup-closed') - popupDur;
  const appAt = (label: string) => Math.max(0, need(label) - appOrigin);
  const popupAt = (label: string) => Math.max(0, need(label) - popupOrigin);

  // 1. The connected chip showing "Sign in" (a beat after Phantom reconnects).
  const a1Start = appAt('connected') + 0.35;
  const a1End = appAt('clicked-sign-in') - 0.05;
  const segA = Math.max(1.0, a1End - a1Start);

  // 2. Phantom's Sign Message request, held on the Confirm click.
  const confirm = popupAt('confirm-click');
  const segB = 2.95;
  const popupStart = Math.max(0, confirm - segB + 0.05);
  const a2Start = appAt('clicked-sign-in');

  // 3. The app after the signature verifies: the chip shows "Disconnect".
  const a3Start = Math.max(0, appAt('signed-in') - 0.35);
  const segC = 3.0;

  await mkdir(CLIPS, { recursive: true });
  const total = segA + segB + segC;
  console.log(
    `app ${appDur.toFixed(2)}s @${appOrigin.toFixed(2)}  popup ${popupDur.toFixed(2)}s @${popupOrigin.toFixed(2)}\n` +
      `seg A app ${a1Start.toFixed(2)}-${a1End.toFixed(2)} (${segA.toFixed(2)}s)\n` +
      `seg B app ${a2Start.toFixed(2)}+${segB.toFixed(2)} / popup ${popupStart.toFixed(2)}+${segB.toFixed(2)}\n` +
      `seg C app ${a3Start.toFixed(2)}+${segC.toFixed(2)}\n` +
      `total ${total.toFixed(2)}s`,
  );

  const bg = 'color=c=0x0A0E10:s=1920x1080:r=30';
  await run(FFMPEG, [
    '-y',
    '-f', 'lavfi', '-i', `${bg}:d=${segA.toFixed(3)}`,
    '-i', appFile,
    '-f', 'lavfi', '-i', `${bg}:d=${segB.toFixed(3)}`,
    '-i', popupFile,
    '-f', 'lavfi', '-i', `${bg}:d=${segC.toFixed(3)}`,
    '-filter_complex',
    [
      // Beats A and C are close-ups of the real header chip ("5x1d…Gg5F — SOL
      // Sign in" and later "0.000 SOL Disconnect"): at full-page scale the chip
      // is too small to read on a phone. Beat B keeps the whole app beside the
      // Phantom popup so the click and the message stay in context.
      '[1:v]fps=30,split=3[apps1][apps2][apps3]',
      // 400x150 source strip holding just the theme toggle and wallet chip
      // (source x 1195-1595, y 0-150), enlarged 2.67x so the chip reads big.
      '[apps1]crop=400:150:1195:0,scale=1067:400:flags=lanczos,setsar=1[a1c]',
      '[apps2]crop=1188:760:372:0,scale=1080:691,setsar=1[a2c]',
      '[apps3]crop=400:150:1195:0,scale=1067:400:flags=lanczos,setsar=1[a3c]',
      `[a1c]trim=start=${a1Start.toFixed(3)}:end=${(a1Start + segA).toFixed(3)},setpts=PTS-STARTPTS[a1]`,
      `[a2c]trim=start=${a2Start.toFixed(3)}:end=${(a2Start + segB).toFixed(3)},setpts=PTS-STARTPTS[a2]`,
      `[a3c]trim=start=${a3Start.toFixed(3)}:end=${(a3Start + segC).toFixed(3)},setpts=PTS-STARTPTS[a3]`,
      '[0:v][a1]overlay=426:340:shortest=1,format=yuv420p[s1]',
      '[2:v][a2]overlay=48:194[bg2]',
      // The popup page renders its 480px window into a 1920x1080 canvas at
      // roughly 680x1072, so crop the window itself (not a 640 slice) or the
      // right edge of the message and the Confirm button get shaved off.
      `[3:v]fps=30,crop=680:1080:0:0,scale=620:984,setsar=1,trim=start=${popupStart.toFixed(3)}:end=${(popupStart + segB).toFixed(3)},setpts=PTS-STARTPTS[pop]`,
      '[bg2][pop]overlay=1252:48:shortest=1,format=yuv420p[s2]',
      '[4:v][a3]overlay=426:340:shortest=1,format=yuv420p[s3]',
      '[s1][s2][s3]concat=n=3:v=1:a=0,format=yuv420p[v]',
    ].join(';'),
    '-map', '[v]',
    '-t', total.toFixed(2),
    '-r', '30',
    '-an', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    OUT,
  ]);
  console.log(`wrote ${path.relative(process.cwd(), OUT)}`);
}

/** If the timeline's absolute paths have moved, pick the newest videos. */
function findClip(kind: 'app' | 'popup') {
  return kind === 'app'
    ? path.join(CLIPS, 'app.webm')
    : path.join(CLIPS, 'popup.webm');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
