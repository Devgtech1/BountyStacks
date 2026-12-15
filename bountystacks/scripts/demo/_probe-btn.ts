import { chromium } from 'playwright';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('https://bountystacks.vercel.app/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3500);
  const labels = await p.evaluate(() =>
    Array.from(document.querySelectorAll('button')).map((el) => ({
      label: el.getAttribute('aria-label'),
      cls: el.className.slice(0, 30),
      vis: !!(el as HTMLElement).offsetParent,
    })),
  );
  console.log(JSON.stringify(labels, null, 1));
  await b.close();
})();
