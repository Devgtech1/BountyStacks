/**
 * Records the real wallet approvals for the demo clips (Phantom on devnet).
 *
 * It drives the isolated demo browser profile (a throwaway devnet wallet in
 * `docs/demo/raw/wallet-profile`, loaded into Edge in a temp Edge profile
 * together with the Phantom extension), opens the app, and records:
 *
 *   - `wallet-app.webm`    1920x1080  the app page as the approvals happen
 *   - `wallet-phantom.webm` 1920x1080 canvas with the 480x760 Phantom popup
 *                                     in its top-left corner (native pixels)
 * plus `wallet-timeline.json` with the wall-clock marks used to cut them.
 *
 * Nothing is mocked: every signature comes from the Phantom extension and
 * every page is the real app. The throwaway wallet holds no real funds.
 *
 * Usage: npx tsx scripts/demo/capture-wallet.ts [baseUrl]
 */

import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const RAW = path.resolve('docs/demo/raw');
const PROFILE = path.join(RAW, 'wallet-profile');
const PAIRS = path.join(RAW, 'wallet-clips');
const PHANTOM_PASSWORD = process.env.PHANTOM_PASSWORD ?? 'PhantomDevDemo!42';

const EXT_DIR = (() => {
  const root = path.join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'User Data', 'Default', 'Extensions', 'bfnaelmomeimhlpmgjnjophhpkkoljpa');
  const versions = readdirSync(root).sort().reverse();
  for (const version of versions) {
    const dir = path.join(root, version);
    if (existsSync(path.join(dir, 'manifest.json'))) return dir;
  }
  throw new Error(`Phantom extension not found under ${root}`);
})();

type Mark = { label: string; at: number };
const marks: Mark[] = [];
const mark = (label: string) => {
  marks.push({ label, at: Date.now() });
  console.log(`[${((Date.now() - start) / 1000).toFixed(2)}s] ${label}`);
};

const start = Date.now();

async function clickByText(page: Page, re: RegExp, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    const hit = await page.evaluate((pattern) => {
      const rx = new RegExp(pattern, 'i');
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('button, a, [role="button"]'));
      for (const el of nodes) {
        const text = (el.innerText || el.getAttribute('aria-label') || '').trim();
        const rect = el.getBoundingClientRect();
        if (!text || !rx.test(text) || rect.width === 0 || rect.height === 0) continue;
        if ((el as HTMLButtonElement).disabled) continue;
        return { text, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }
      return null;
    }, re.source);
    if (hit) {
      await page.mouse.move(hit.x, hit.y);
      await page.waitForTimeout(120);
      await page.mouse.click(hit.x, hit.y);
      console.log(`   clicked "${hit.text.trim().slice(0, 40)}"`);
      return hit.text;
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`No clickable element matching ${re}`);
}

async function bodyText(page: Page) {
  return (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim();
}

async function unlockIfNeeded(note: Page) {
  const pw = note.locator('input[type=password]').first();
  for (let i = 0; i < 24; i += 1) {
    if ((await pw.count()) > 0) break;
    await note.waitForTimeout(250);
  }
  if ((await pw.count()) === 0) return;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      console.log('   unlock screen:', (await bodyText(note)).slice(0, 90));
      await pw.click({ timeout: 2000 });
      await pw.fill(PHANTOM_PASSWORD, { timeout: 2000 });
      await note.waitForTimeout(350);
      const btn = note.locator('button', { hasText: /^Unlock$/i }).first();
      if ((await btn.count()) > 0) await btn.click({ timeout: 2500 });
      else await note.keyboard.press('Enter');
      await note.waitForTimeout(1600);
      if ((await note.locator('input[type=password]').count()) === 0) return;
    } catch (error) {
      console.log(`   unlock attempt ${attempt + 1} retry: ${String(error).slice(0, 80)}`);
    }
    await note.waitForTimeout(500);
  }
  throw new Error('Phantom stayed locked after 4 unlock attempts');
}

async function main() {
  if (!existsSync(PROFILE)) throw new Error(`Missing demo wallet profile at ${PROFILE}`);
  rmSync(PAIRS, { recursive: true, force: true });
  mkdirSync(PAIRS, { recursive: true });

  const ctx: BrowserContext = await chromium.launchPersistentContext(PROFILE, {
    channel: 'msedge',
    headless: false,
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: PAIRS, size: { width: 1920, height: 1080 } },
    args: [
      `--disable-extensions-except=${EXT_DIR}`,
      `--load-extension=${EXT_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-position=0,0',
      '--window-size=1936,1176',
    ],
  });

  const app = ctx.pages()[0] ?? (await ctx.newPage());
  await app.setViewportSize({ width: 1920, height: 1080 });
  mark('app-open');
  await app.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await app.waitForTimeout(3000);
  mark('app-loaded');

  // Make sure the header is in its logged-out state.
  const connectedAlready = await app.evaluate(() => Boolean((window as unknown as { phantom?: { solana?: { publicKey?: unknown } } }).phantom?.solana?.publicKey));
  console.log('   phantom reports connected before we click:', connectedAlready);

  // 1. Connect wallet -> picker -> Phantom, unless this browser profile already
  // holds the connection (Phantom remembers trusted origins, and the header
  // then shows "Sign in" straight away). On this build connect is silent.
  const hasSignIn = await app.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('button, a, [role="button"]')).some((el) => {
      const rect = el.getBoundingClientRect();
      return /^Sign in$/i.test((el.innerText || '').trim()) && rect.width > 0 && rect.height > 0;
    }),
  );
  if (hasSignIn) {
    console.log('   already connected: header shows Sign in');
    mark('already-connected');
  } else {
    await clickByText(app, /^Connect wallet$/);
    await app.waitForTimeout(900);
    const popupPromise = ctx
      .waitForEvent('page', {
        timeout: 6000,
        predicate: (p) => p.url().includes('notification.html'),
      })
      .catch(() => null);
    await clickByText(app, /Phantom/i);
    mark('clicked-phantom-in-picker');
    const connectNote = await popupPromise;
    if (connectNote) {
      await connectNote.setViewportSize({ width: 480, height: 760 });
      await connectNote.waitForTimeout(1300);
      mark('connect-popup-open');
      console.log('   connect popup:', (await bodyText(connectNote)).slice(0, 140));
      await unlockIfNeeded(connectNote);
      await connectNote.waitForTimeout(1200);
      mark('connect-popup-ready');
      const connectClosed = connectNote.waitForEvent('close', { timeout: 30_000 });
      await clickByText(connectNote, /^Connect$/);
      mark('clicked-connect');
      await connectClosed;
    } else {
      console.log('   connected without a popup');
      mark('connected-silently');
    }
  }
  await app.waitForTimeout(1500);
  mark('connected');
  console.log('   app chip:', (await bodyText(app)).match(/[A-Za-z0-9]{3,6}…?[A-Za-z0-9]{3,6}.*?SOL.*?(Sign in|Disconnect)/i)?.[0] ?? '(chip not parsed)');

  // 2. Sign in -> Phantom popup asking for a signature (gasless).
  const signPromise = ctx.waitForEvent('page', {
    timeout: 25_000,
    predicate: (p) => p.url().includes('notification.html'),
  });
  await clickByText(app, /^Sign in$/);
  mark('clicked-sign-in');
  const signNote = await signPromise;
  await signNote.setViewportSize({ width: 480, height: 760 });
  await signNote.waitForTimeout(1300);
  mark('sign-popup-open');
  console.log('   sign popup:', (await bodyText(signNote)).slice(0, 220));
  await unlockIfNeeded(signNote);
  await signNote.waitForTimeout(1400);
  mark('sign-popup-ready');
  console.log('   sign popup text:', (await bodyText(signNote)).slice(0, 260));
  console.log('   sign popup buttons:', await signNote.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => (b.innerText || '').trim()).filter(Boolean).join(' | ')));
  const signClosed = signNote.waitForEvent('close', { timeout: 30_000 });
  await clickByText(signNote, /^(Approve|Confirm|Sign|Sign message|Submit|Continue)$/);
  mark('clicked-sign');
  await signClosed;
  await app.waitForTimeout(1000);
  mark('signed-in');
  const header = (await bodyText(app)).slice(0, 300);
  console.log('   app after sign-in:', header.match(/.{0,60}(Sign in|Disconnect).{0,30}/)?.[0] ?? '(no header match)');

  const signVideo = signNote.video();
  const signPath = signVideo ? await signVideo.path().catch(() => null) : null;

  // 3. Show what signing in unlocks: the post screen.
  await app.goto(`${BASE}/bounties/create`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await app.waitForTimeout(1500);
  mark('create-page');
  await app.mouse.wheel(0, 420);
  await app.waitForTimeout(2500);
  mark('create-scrolled');
  await app.mouse.wheel(0, -420);
  await app.waitForTimeout(1500);
  mark('end');
  const appVideo = app.video();
  await ctx.close();
  const appPath = appVideo ? await appVideo.path() : null;
  console.log('app video:', appPath);
  console.log('sign popup video:', signPath);

  writeFileSync(
    path.join(RAWS(), 'wallet-timeline.json'),
    JSON.stringify({ base: BASE, startedAt: start, appVideo: appPath, signVideo: signPath, marks }, null, 2)
  );
  console.log('videos in', PAIRS, readdirSync(PAIRS));
}

function RAWS() {
  return RAW;
}

main().catch((error) => {
  console.error(String(error).slice(0, 700));
  process.exit(1);
});
