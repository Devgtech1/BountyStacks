/**
 * Records a focused scene of writing a bounty brief on the post page.
 *
 * No wallet is connected, so nothing can be funded or approved here: the clip
 * shows the form, the live dollar quote and the buffer, and stops.
 *
 * Usage: npx tsx scripts/demo/capture-form.ts [baseUrl]
 */

import { chromium } from 'playwright';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { glide, goto, installCursor, makeMarker, smoothScroll, wait } from './helpers';

const BASE = process.argv[2] ?? 'https://bountystacks.vercel.app';
const OUT = path.resolve('docs/demo/raw/form');

async function type(page: import('playwright').Page, x: number, y: number, text: string, delay = 42) {
  await glide(page, x, y);
  await page.mouse.click(x, y);
  await wait(160);
  await page.keyboard.type(text, { delay });
}

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  await Promise.allSettled([fetch(`${BASE}/`), fetch(`${BASE}/bounties/create`), fetch(`${BASE}/api/price`)]);
  await wait(1200);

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

  mark('form');
  await goto(page, `${BASE}/bounties/create`, { x: 900, y: 520 });
  await page.getByText('Reward (USD)').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(1600);
  await smoothScroll(page, 300, 7);
  await wait(700);

  const title = page.getByLabel('Title', { exact: true });
  const titleBox = await title.boundingBox();
  if (titleBox) {
    await type(page, titleBox.x + 80, titleBox.y + titleBox.height / 2, 'Polish the mobile tab bar transitions');
  }
  await wait(500);

  const summary = page.getByLabel('Short summary', { exact: true });
  const summaryBox = await summary.boundingBox();
  if (summaryBox) {
    await type(page, summaryBox.x + 80, summaryBox.y + summaryBox.height / 2, 'Smooth the tab switch on small screens');
  }
  await wait(500);

  await smoothScroll(page, 380, 8);
  await wait(600);

  const description = page.getByLabel('Description', { exact: true });
  const descriptionBox = await description.boundingBox();
  if (descriptionBox) {
    await type(
      page,
      descriptionBox.x + 90,
      descriptionBox.y + 26,
      'The tab bar jumps between pages. Add a short cross-fade and keep focus visible.',
    );
  }
  await wait(600);

  const criteria = page.getByLabel(/Acceptance criteria/).first();
  const criteriaBox = await criteria.boundingBox();
  if (criteriaBox) {
    await type(page, criteriaBox.x + 90, criteriaBox.y + 26, 'No layout shift between tabs', 34);
    await page.keyboard.press('Enter');
    await page.keyboard.type('Focus ring stays visible', { delay: 30 });
  }
  await wait(900);

  await smoothScroll(page, 320, 7);
  await wait(500);

  const reward = page.getByLabel(/Reward \(USD\)/).first();
  const rewardBox = await reward.boundingBox();
  if (rewardBox) {
    await type(page, rewardBox.x + 70, rewardBox.y + rewardBox.height / 2, '12', 150);
  }

  await page.getByText('Winner receives · full escrow').first().waitFor({ timeout: 20000 }).catch(() => {});
  await wait(1400);
  const quote = page.getByText('Winner receives · full escrow').first();
  const quoteBox = await quote.boundingBox();
  if (quoteBox) await glide(page, quoteBox.x + quoteBox.width / 2, quoteBox.y + quoteBox.height / 2);
  await wait(2400);

  mark('done');
  await context.close();
  await browser.close();

  const files = await readdir(OUT);
  const webm = files.find((file) => file.endsWith('.webm'));
  if (!webm) throw new Error('Playwright did not write a recording');
  await rename(path.join(OUT, webm), path.join(OUT, 'capture.webm'));
  console.log(`recorded -> ${path.join(OUT, 'capture.webm')}`);

  void installCursor;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
