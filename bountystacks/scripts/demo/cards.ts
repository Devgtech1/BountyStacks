/**
 * Renders the intro and outro title cards to 1920x1080 PNGs that match the
 * site's type, colour and dotted background. build.ts animates them.
 *
 * Usage: npx tsx scripts/demo/cards.ts
 */

import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve('docs/demo/raw/cards');

const shell = (body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<style>
  :root { --bg:#f6f7f8; --text:#171a20; --muted:#737b87; --green:#087f55; --green-soft:#e3f7ef; }
  * { box-sizing: border-box; }
  body {
    margin:0; width:1920px; height:1080px; overflow:hidden;
    background:var(--bg); color:var(--text);
    font-family: Arial, Helvetica, sans-serif;
    background-image: radial-gradient(rgba(120,130,140,.14) .7px, transparent .7px);
    background-size: 22px 22px;
    display:flex; align-items:center; justify-content:center;
  }
  .wrap { width: 1180px; }
  .brand { display:flex; align-items:center; gap:16px; margin-bottom:64px; }
  .mark {
    width:64px; height:64px; border-radius:20px; background:var(--green); color:#062417;
    display:grid; place-items:center; font-weight:900; font-size:34px;
  }
  .word { font-size:40px; font-weight:900; letter-spacing:-.02em; }
  .kicker {
    font-size:19px; font-weight:900; letter-spacing:.2em; text-transform:uppercase;
    color:var(--green); margin-bottom:22px;
  }
  h1 { font-size:148px; line-height:.92; letter-spacing:-.045em; margin:0; font-weight:900; }
  p.sub { font-size:30px; line-height:1.5; color:var(--muted); margin:40px 0 0; max-width:980px; }
  .pill {
    display:inline-flex; align-items:center; gap:10px; margin-top:46px;
    border:1px solid #e5e8ec; background:#fff; border-radius:999px;
    padding:12px 20px; font-size:21px; font-weight:700; color:#171a20;
  }
  .dot { width:10px; height:10px; border-radius:50%; background:var(--green); }
  .url { font-size:44px; font-weight:900; letter-spacing:-.02em; margin-top:8px; }
  .fine { margin-top:34px; font-size:19px; color:var(--muted); }
</style></head>
<body><div class="wrap">${body}</div></body></html>`;

const intro = shell(`
  <div class="brand"><div class="mark">B</div><div class="word">BountyStacks</div></div>
  <div class="kicker">Good work deserves real pay</div>
  <h1>Do a thing.<br/>Get paid.</h1>
  <p class="sub">Bounties priced in dollars, locked on Solana, and paid the moment you approve.</p>
  <div class="pill"><span class="dot"></span> Dollar Lock &middot; live on devnet</div>
`);

const outro = shell(`
  <div class="brand"><div class="mark">B</div><div class="word">BountyStacks</div></div>
  <h1 style="font-size:112px">Do a thing.<br/>Get paid.</h1>
  <div class="url">bountystacks.vercel.app</div>
  <div class="fine">Dollar-priced bounties on Solana &middot; devnet only, test funds &middot; Powered by Coingecko API</div>
`);

const phoneCaption = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin:0; width:700px; height:600px; background:transparent;
    font-family: Arial, Helvetica, sans-serif; color:#171a20;
    display:flex; flex-direction:column; justify-content:center;
  }
  .kicker {
    font-size:17px; font-weight:900; letter-spacing:.2em; text-transform:uppercase;
    color:#087f55; margin-bottom:20px;
  }
  h2 { font-size:62px; line-height:1.02; letter-spacing:-.038em; margin:0; font-weight:900; }
  ul { list-style:none; margin:34px 0 0; padding:0; }
  li { font-size:23px; line-height:1.45; color:#4c5460; margin-top:14px; padding-left:30px; position:relative; }
  li::before {
    content:""; position:absolute; left:0; top:11px;
    width:13px; height:13px; border-radius:50%; background:#e3f7ef; border:3px solid #087f55;
  }
</style></head>
<body>
  <div class="kicker">Same app, one thumb</div>
  <h2>Full bounties<br/>on a phone.</h2>
  <ul>
    <li>Home, Explore, Post and Profile are real pages.</li>
    <li>The dollar price and the live rate, before you connect.</li>
    <li>One approval per action.</li>
  </ul>
</body></html>`;

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });

  for (const [name, html] of [
    ['intro', intro],
    ['outro', outro],
  ] as const) {
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log(`card -> ${path.join(OUT, `${name}.png`)}`);
  }

  // Transparent caption panel for the phone insert.
  await page.setViewportSize({ width: 700, height: 600 });
  await page.setContent(phoneCaption, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'phone-caption.png'), omitBackground: true });
  console.log(`card -> ${path.join(OUT, 'phone-caption.png')}`);

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
