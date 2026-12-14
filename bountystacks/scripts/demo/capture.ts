/**
 * Records a silent, 1080p walkthrough of the real app with Playwright.
 *
 * - No wallet is connected: the run stops before any approval, so nothing is
 *   fabricated. The two approval moments are recorded by hand and spliced in
 *   by `scripts/demo/build.ts` when it finds docs/demo/raw/approval.mp4.
 * - Output: docs/demo/raw/capture.webm
 *
 * Usage:
 *   npx tsx scripts/demo/capture.ts [baseUrl]
 */

import { chromium } from 'playwright';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { glide, goto, hoverText, makeMarker, smoothScroll, wait } from './helpers';

const BASE = process.argv[2] ?? 'https://bountystacks.vercel.app';
const COMPLETED = 'Fspaq8t4Zgc9eaQZ1wg32auY2PZnhzJJDvtXH6i31zNK';
const OUT = path.resolve('docs/demo/raw');

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  // Warm the serverless functions first: a cold Vercel start would otherwise
  // eat 20-30 seconds at the top of the recording.
  await Promise.allSettled([
    fetch(`${BASE}/`),
    fetch(`${BASE}/bounties`),
    fetch(`${BASE}/bounties/create`),
    fetch(`${BASE}/api/price`),
    fetch(`${BASE}/verify?bountyId=${COMPLETED}`),
    fetch(`${BASE}/api/verify/${COMPLETED}`),
  ]);
  await wait(1500);

  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--hide-scrollbars', '--force-color-profile=srgb'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
    locale: 'en-US',
    colorScheme: 'light',
  });

  const page = await context.newPage();
  const mark = makeMarker();

  // 1 — Landing page: the promise, then the dollar-lock panel.
  mark('segment 1');
  await goto(page, `${BASE}/`);
  await wait(1400);
  await page.getByText('Agreed price').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(1200);
  await glide(page, 1180, 300);
  await wait(600);
  await smoothScroll(page, 900, 14);
  await wait(700);
  await hoverText(page, 'Agreed price');
  await wait(900);
  await hoverText(page, 'Winner receives');
  await wait(1400);
  await smoothScroll(page, 320, 8);
  await wait(1200);

  // 2 — Explore: real, funded bounties priced in dollars.
  mark('segment 2');
  await goto(page, `${BASE}/bounties`);
  await page.getByText('View bounty').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(1500);
  await hoverText(page, 'Countdown timer component');
  await wait(1100);
  await smoothScroll(page, 620, 10);
  await wait(1500);

  // 3 — One bounty: the Dollar Lock line and the escrow account.
  mark('segment 3');
  await goto(page, `${BASE}/bounties/45VeGtGEmpYMPnVzsF3HTgMb6aKQTXsiw7XcnYDruJr1`);
  await page.getByText('Funded on-chain').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(1200);
  await hoverText(page, 'Acceptance criteria');
  await wait(700);
  await smoothScroll(page, 700, 11);
  await wait(600);
  await hoverText(page, 'Escrow account on Solana Explorer');
  await wait(1600);
  await smoothScroll(page, 220, 6);
  await wait(1200);

  // 4 — Post: a dollar reward, the live quote and the buffer, before any approval.
  mark('segment 4');
  await goto(page, `${BASE}/bounties/create`);
  await page.getByText('Reward (USD)').first().waitFor({ timeout: 30000 }).catch(() => {});
  await wait(1800);
  await smoothScroll(page, 420, 9);
  await wait(600);

  const reward = page.getByLabel('Reward (USD)');
  const rewardBox = await reward.boundingBox();
  if (rewardBox) {
    await glide(page, rewardBox.x + 60, rewardBox.y + rewardBox.height / 2);
    await reward.click();
    await wait(200);
    await reward.fill('');
    await reward.type('10', { delay: 140 });
  }
  await page.getByText('Winner receives · full escrow').first().waitFor({ timeout: 20000 }).catch(() => {});
  await wait(1200);
  await hoverText(page, 'Winner receives · full escrow');
  await wait(2400);

  // 5 — The public receipt of a real settlement.
  mark('segment 5');
  await goto(page, `${BASE}/verify?bountyId=${COMPLETED}`);
  await page.getByText('DOLLAR LOCK RECEIPT').first().waitFor({ timeout: 45000 }).catch(() => {});
  await wait(1500);
  await smoothScroll(page, 260, 7);
  await wait(700);
  await hoverText(page, 'View the settlement transaction on Solana Explorer');
  await wait(2600);
  await wait(1200);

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
