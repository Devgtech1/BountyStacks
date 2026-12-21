/**
 * Records a real Phantom sign-in approval on the devnet app for the demo clips.
 *
 * It drives the isolated demo browser profile (a throwaway devnet wallet in
 * `docs/demo/raw/wallet-profile`, with the Phantom extension loaded into Edge),
 * opens the app, and records:
 *
 *   - the app page (1920x1080) as the wallet connects and the header changes
 *   - the Phantom popup (480x760 viewport, recorded on a 1920x1080 canvas)
 *     as it unlocks and shows the real "Sign Message" request, then Confirm
 *
 * plus `wallet-timeline.json` with the wall-clock offsets used to line the two
 * recordings up. `scripts/demo/approval.ts` turns them into approval.mp4.
 *
 * Nothing is mocked: the connection and signature come from the Phantom
 * extension and every page is the real app. This is the sign-in message (it
 * sends no transaction); the throwaway wallet holds no real funds.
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
  const root = path.join(
    process.env.LOCALAPPDATA ?? '',
    'Google',
    'Chrome',
    'User Data',
    'Default',
    'Extensions',
    'bfnaelmomeimhlpmgjnjophhpkkoljpa',
  );
  const versions = readdirSync(root).sort().reverse();
  for (const version of versions) {
    const dir = path.join(root, version);
    if (existsSync(path.join(dir, 'manifest.json'))) return dir;
  }
  throw new Error(`Phantom extension not found under ${root}`);
})();

type Mark = { label: string; at: number };
const marks: Mark[] = [];
const start = Date.now();
const mark = (label: string) => {
  marks.push({ label, at: Date.now() });
  console.log(`[${((Date.now() - start) / 1000).toFixed(2)}s] ${label}`);
};

async function headerButtons(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('header button'))
      .map((b) => ({ text: (b.innerText || '').trim(), disabled: (b as HTMLButtonElement).disabled }))
      .filter((b) => b.text && b.text !== '◐'),
  );
}

async function clickByText(page: Page, re: RegExp) {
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
  if (!hit) return null;
  await page.mouse.move(hit.x, hit.y);
  await page.waitForTimeout(90);
  await page.mouse.click(hit.x, hit.y);
  return hit.text;
}

async function bodyText(page: Page) {
  return (await page.evaluate(() => document.body.innerText || '')).replace(/\s+/g, ' ').trim();
}

/** Wait for the popup content to mount. Phantom's popup sometimes mounts late
 *  or blank until its window is sized; a nudge fixes it. */
async function waitForPopup(note: Page, want: 'unlock' | 'sign') {
  for (let i = 0; i < 36; i += 1) {
    const state = await note
      .evaluate(() => ({
        password: document.querySelectorAll('input[type=password]').length,
        buttons: Array.from(document.querySelectorAll('button')).map((b) => (b.innerText || '').trim()),
      }))
      .catch(() => ({ password: 0, buttons: [] as string[] }));
    if (want === 'unlock' && state.password > 0) return;
    if (want === 'sign' && state.buttons.some((text) => /^Confirm$/i.test(text))) return;
    await note.waitForTimeout(500);
    if (i === 5) await note.setViewportSize({ width: 480, height: 761 }).catch(() => {});
    if (i === 9) await note.setViewportSize({ width: 480, height: 760 }).catch(() => {});
  }
  throw new Error(`Phantom popup never showed ${want}: ${(await bodyText(note)).slice(0, 140)}`);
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
  mark('context');

  const app = ctx.pages()[0] ?? (await ctx.newPage());
  await app.setViewportSize({ width: 1920, height: 1080 });
  mark('app-open');
  await app.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await app.waitForTimeout(2500);
  mark('app-loaded');

  // 1. The provider reconnects an installed wallet on load. Wait for the chip
  // ("Sign in"), or connect from the picker if this profile has forgotten it.
  let connected = false;
  for (let i = 0; i < 40; i += 1) {
    const buttons = await headerButtons(app);
    const signIn = buttons.find((b) => /^Sign in$/i.test(b.text));
    const disconnect = buttons.find((b) => /^Disconnect$/i.test(b.text));
    const waiting = buttons.find((b) => /Waiting for wallet/i.test(b.text));
    const connect = buttons.find((b) => /^Connect wallet$/i.test(b.text) && !b.disabled);
    if (signIn || disconnect) {
      connected = true;
      console.log('   wallet chip:', (await app.evaluate(() => (document.querySelector('.wallet-chip') as HTMLElement | null)?.innerText ?? '')).replace(/\n/g, ' | '));
      break;
    }
    if (connect && i > 4) {
      console.log('   connecting from the picker');
      await clickByText(app, /^Connect wallet$/);
      await app.waitForTimeout(900);
      const picked = await clickByText(app, /Phantom/);
      console.log('   picker click:', picked ?? '(no picker entry - silent connect)');
      for (let j = 0; j < 20; j += 1) {
        await app.waitForTimeout(500);
        const next = await headerButtons(app);
        if (next.some((b) => /^(Sign in|Disconnect)$/i.test(b.text))) break;
      }
      break;
    }
    if (waiting) console.log(`   waiting for wallet (${i + 1})`);
    await app.waitForTimeout(500);
  }
  if (!connected) {
    const buttons = await headerButtons(app);
    if (!buttons.some((b) => /^(Sign in|Disconnect)$/i.test(b.text))) {
      throw new Error(`App never connected to Phantom: ${JSON.stringify(buttons)}`);
    }
  }
  mark('connected');
  await app.waitForTimeout(1500);

  // 2. Sign in -> Phantom popup with the real message-signature request.
  const popupPromise = ctx.waitForEvent('page', {
    timeout: 25_000,
    predicate: (p) => p.url().includes('notification.html'),
  });
  const clicked = await clickByText(app, /^Sign in$/);
  if (!clicked) throw new Error('No Sign in button on the wallet chip');
  mark('clicked-sign-in');
  const note = await popupPromise;
  await note.setViewportSize({ width: 480, height: 760 });
  mark('popup-open');
  await waitForPopup(note, 'unlock');
  mark('popup-unlock-ready');
  // Hold the unlock screen briefly so the take shows the real extension.
  await note.waitForTimeout(1400);

  const pw = note.locator('input[type=password]').first();
  await pw.click();
  await pw.fill(PHANTOM_PASSWORD);
  await note.waitForTimeout(250);
  mark('typed-password');
  await note.locator('button', { hasText: /^Unlock$/i }).first().click();
  mark('clicked-unlock');

  await waitForPopup(note, 'sign');
  mark('sign-ready');
  console.log('   popup says:', (await bodyText(note)).slice(0, 260));
  // Let the Sign Message request sit on screen for about three seconds.
  await note.waitForTimeout(3000);
  mark('confirm-click');

  const closed = note.waitForEvent('close', { timeout: 20_000 }).catch(() => null);
  await note.locator('button', { hasText: /^Confirm$/i }).first().click();
  await closed;
  mark('popup-closed');

  // 3. The app should now show the signed-in state (Disconnect on the chip).
  for (let i = 0; i < 24; i += 1) {
    await app.waitForTimeout(400);
    const buttons = await headerButtons(app);
    if (buttons.some((b) => /^Disconnect$/i.test(b.text))) break;
  }
  mark('signed-in');
  console.log('   app chip after sign-in:', (await app.evaluate(() => (document.querySelector('.wallet-chip') as HTMLElement | null)?.innerText ?? '')).replace(/\n/g, ' | '));
  await app.waitForTimeout(2200);
  mark('end');

  const appVideo = app.video();
  const popupVideo = note.video();
  const appPath = appVideo ? await appVideo.path().catch(() => null) : null;
  const popupPath = popupVideo ? await popupVideo.path().catch(() => null) : null;
  await ctx.close();
  mark('closed');

  writeFileSync(
    path.join(RAW, 'wallet-timeline.json'),
    JSON.stringify(
      {
        base: BASE,
        startedAt: start,
        appVideo: appPath,
        popupVideo: popupPath,
        marks: marks.map((item) => ({ label: item.label, ms: item.at - start })),
      },
      null,
      2,
    ),
  );
  console.log('app video:', appPath);
  console.log('popup video:', popupPath);
  console.log('files in', PAIRS, readdirSync(PAIRS));
}

main().catch((error) => {
  console.error(String(error).slice(0, 900));
  process.exit(1);
});
