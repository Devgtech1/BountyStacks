/**
 * Renders the YouTube thumbnail (1280x720) in the site's type and colours.
 *
 * Usage: npx tsx scripts/demo/thumbnail.ts
 */

import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve('docs/demo/thumbnail.png');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin:0; width:1280px; height:720px; overflow:hidden;
    background:#0b0d10; color:#f4f6f8;
    font-family: Arial, Helvetica, sans-serif;
    background-image:
      radial-gradient(760px 520px at 82% 18%, rgba(22,199,132,.30), transparent 62%),
      radial-gradient(620px 460px at 12% 96%, rgba(22,199,132,.14), transparent 60%),
      radial-gradient(rgba(255,255,255,.05) .7px, transparent .7px);
    background-size: auto, auto, 24px 24px;
    position:relative;
  }
  .wrap { position:absolute; left:72px; top:96px; width:760px; }
  .brand { display:flex; align-items:center; gap:14px; margin-bottom:38px; }
  .mark {
    width:54px; height:54px; border-radius:17px; background:#16c784; color:#062417;
    display:grid; place-items:center; font-weight:900; font-size:30px;
  }
  .word { font-size:33px; font-weight:900; letter-spacing:-.02em; }
  h1 { font-size:112px; line-height:.9; letter-spacing:-.045em; margin:0; font-weight:900; }
  .sub { margin-top:30px; font-size:31px; font-weight:700; color:#9aa2ad; }
  .badge {
    display:inline-flex; align-items:center; gap:12px; margin-top:40px;
    background:rgba(22,199,132,.14); border:1px solid rgba(22,199,132,.45);
    border-radius:999px; padding:13px 24px; font-size:24px; font-weight:800; color:#16c784;
  }
  .dot { width:12px; height:12px; border-radius:50%; background:#16c784; }
  .card {
    position:absolute; right:58px; top:190px; width:372px;
    background:#171a20; border:1px solid #272c35; border-radius:26px;
    padding:30px 30px 34px; box-shadow:0 30px 70px rgba(0,0,0,.55);
  }
  .tag { font-size:16px; font-weight:900; letter-spacing:.16em; text-transform:uppercase; color:#9aa2ad; }
  .amt { font-size:92px; font-weight:900; letter-spacing:-.04em; margin-top:14px; color:#fff; }
  .amt small { font-size:28px; font-weight:800; color:#9aa2ad; letter-spacing:0; }
  .lock {
    margin-top:18px; display:inline-block; font-size:19px; font-weight:800; color:#16c784;
    background:rgba(22,199,132,.12); border-radius:999px; padding:9px 16px;
  }
  .paid { margin-top:22px; font-size:20px; font-weight:700; color:#f4f6f8; }
  .paid span { color:#16c784; }
</style></head>
<body>
  <div class="wrap">
    <div class="brand"><div class="mark">B</div><div class="word">BountyStacks</div></div>
    <h1>Do a thing.<br/>Get paid.</h1>
    <div class="sub">Bounties priced in dollars, locked on Solana.</div>
    <div class="badge"><span class="dot"></span> Long Tail Hackathon &middot; Consumer Apps</div>
  </div>
  <div class="card">
    <div class="tag">Bug fix</div>
    <div class="amt">$10 <small>locked</small></div>
    <div class="lock">11% buffer inside</div>
    <div class="paid">Winner paid <span>the full escrow</span></div>
  </div>
</body></html>`;

async function main() {
  await mkdir(path.dirname(OUT), { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT });
  await browser.close();
  console.log(`thumbnail -> ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
