import type { Page } from 'playwright';

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A visible pointer, because Playwright video does not capture the OS cursor. */
export async function installCursor(page: Page) {
  await page.evaluate(() => {
    document.querySelector('#__cursor')?.remove();
    document.querySelector('#__cursor-style')?.remove();

    const style = document.createElement('style');
    style.id = '__cursor-style';
    style.textContent = `
      #__cursor {
        position: fixed; left: 0; top: 0; width: 16px; height: 16px;
        margin: -8px 0 0 -8px; border-radius: 50%;
        background: #0f7a57; box-shadow: 0 0 0 7px rgba(15,122,87,.16), 0 1px 3px rgba(0,0,0,.35);
        z-index: 2147483647; pointer-events: none;
      }
      #__ripple {
        position: fixed; width: 12px; height: 12px; margin: -6px 0 0 -6px;
        border-radius: 50%; border: 2px solid #0f7a57; opacity: .85;
        z-index: 2147483646; pointer-events: none;
        transition: transform .45s ease-out, opacity .45s ease-out;
      }
      #__ripple.out { transform: scale(4.5); opacity: 0; }
    `;
    document.head.appendChild(style);

    const dot = document.createElement('div');
    dot.id = '__cursor';
    document.body.appendChild(dot);

    window.addEventListener('mousemove', (event) => {
      dot.style.left = `${event.clientX}px`;
      dot.style.top = `${event.clientY}px`;
    });

    window.addEventListener('mousedown', (event) => {
      const ripple = document.createElement('div');
      ripple.id = '__ripple';
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;
      document.body.appendChild(ripple);
      requestAnimationFrame(() => ripple.classList.add('out'));
      setTimeout(() => ripple.remove(), 500);
    });
  });
}

export async function smoothScroll(page: Page, totalDelta: number, steps = 12, stepMs = 38) {
  const per = Math.round(totalDelta / steps);
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.wheel(0, per);
    await wait(stepMs);
  }
  await wait(250);
}

export async function glide(page: Page, x: number, y: number) {
  await page.mouse.move(x, y, { steps: 22 });
  await wait(120);
}

export async function hoverText(page: Page, text: string) {
  const target = page.getByText(text, { exact: false }).first();
  const box = await target.boundingBox().catch(() => null);
  if (!box) return;
  await glide(page, box.x + box.width / 2, box.y + box.height / 2);
}

export async function goto(page: Page, url: string, park: { x: number; y: number } = { x: 860, y: 420 }) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await wait(1200);
  await installCursor(page);
  await glide(page, park.x, park.y);
}

/** Elapsed-time logger, so segment lengths are tunable without guessing. */
export function makeMarker() {
  const started = Date.now();
  return (step: string) => {
    const seconds = ((Date.now() - started) / 1000).toFixed(1).padStart(5, ' ');
    console.log(`[${seconds}s] ${step}`);
  };
}
