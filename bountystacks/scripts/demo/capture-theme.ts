/**
 * Records the light/dark theme switch on the real landing page.
 *
 * Usage: npx tsx scripts/demo/capture-theme.ts [baseUrl]
 */

import { chromium } from 'playwright';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { glide, goto, makeMarker, smoothScroll, wait } from './helpers';

const BASE = process.argv[2] ?? 'https://bountystacks.vercel.app';
const OUT = path.resolve('docs/demo/raw/theme');

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  await Promise.allSettled([fetch(`${BASE}/`), fetch(`${BASE}/api/price`)]);
  await wait(1000);

  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--hide-scrollbars', '--force-color-profile=srgb'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
    locale: 'en-US',
    colorScheme: 'light',
  });

  const page = await context.newPage();
  const mark = makeMarker();

  mark('theme');
  await goto(page, `${BASE}/`, { x: 1200, y: 300 });
  await page.getByText('Agreed price').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(2200);

  const toggle = page.locator('button[aria-label="Toggle theme"]:visible').first();
  const box = await toggle.boundingBox();
  if (box) {
    await glide(page, box.x + box.width / 2, box.y + box.height / 2);
    await wait(300);
    await toggle.click();
  }
  await wait(2600);
  await smoothScroll(page, 420, 8);
  await wait(1800);

  const back = await toggle.boundingBox();
  if (back) {
    await glide(page, back.x + back.width / 2, back.y + back.height / 2);
    await wait(250);
    await toggle.click();
  }
  await wait(2200);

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
