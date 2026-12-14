/**
 * Records real phone navigation at true 2x (860x1864) for the mobile insert.
 *
 * Playwright letterboxes a recordVideo frame larger than the viewport unless the
 * browser itself renders at 2x, hence --force-device-scale-factor=2.
 *
 * Tap targets are the real bottom tabs, so the recording shows the app's own
 * navigation rather than a scripted scroll.
 *
 * Usage: npx tsx scripts/demo/capture-mobile.ts [baseUrl]
 */

import { chromium } from 'playwright';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { glide, goto, installCursor, makeMarker, smoothScroll, wait } from './helpers';

const BASE = process.argv[2] ?? 'https://bountystacks.vercel.app';
const OUT = path.resolve('docs/demo/raw/mobile');

const tap = async (page: import('playwright').Page, label: string) => {
  const tab = page.locator(`nav[aria-label="Primary"] a[aria-label="${label}"]`).first();
  const box = await tab.boundingBox();
  if (!box) throw new Error(`tab ${label} not found`);
  await glide(page, box.x + box.width / 2, box.y + box.height / 2);
  await wait(180);
  await tab.click();
  await wait(2200);
  await installCursor(page);
};

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  await Promise.allSettled([fetch(`${BASE}/`), fetch(`${BASE}/bounties`)]);
  await wait(1200);

  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--force-device-scale-factor=2', '--hide-scrollbars'],
  });

  const context = await browser.newContext({
    viewport: { width: 430, height: 932 },
    recordVideo: { dir: OUT, size: { width: 860, height: 1864 } },
    locale: 'en-US',
    colorScheme: 'light',
    hasTouch: true,
  });

  const page = await context.newPage();
  const mark = makeMarker();

  mark('home');
  await goto(page, `${BASE}/`, { x: 215, y: 380 });
  await wait(2400);
  await smoothScroll(page, 380, 9, 46);
  await wait(1700);
  await smoothScroll(page, -380, 7, 40);
  await wait(1200);

  mark('explore');
  await tap(page, 'Explore');
  await page.getByText('View bounty').first().waitFor({ timeout: 20000 }).catch(() => {});
  await wait(1400);
  await smoothScroll(page, 300, 8, 46);
  await wait(1600);

  mark('bounty');
  await page.getByText('View bounty').first().click();
  await wait(2400);
  await installCursor(page);
  await smoothScroll(page, 560, 10, 46);
  await wait(2200);

  mark('post');
  await tap(page, 'Post');
  await wait(1200);
  await smoothScroll(page, 460, 9, 46);
  await wait(2000);

  mark('home-again');
  await tap(page, 'Home');
  await wait(1600);

  mark('done');
  await context.close();
  await browser.close();

  const files = await readdir(OUT);
  const webm = files.find((file) => file.endsWith('.webm'));
  if (!webm) throw new Error('Playwright did not write a recording');
  await rename(path.join(OUT, webm), path.join(OUT, 'capture.webm'));
  console.log(`recorded -> ${path.join(OUT, 'capture.webm')}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
