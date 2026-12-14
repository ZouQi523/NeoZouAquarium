// Artificially limit animation callbacks. Verify both downgrade steps independently
// of the machine's GPU. This test is not included in the performance benchmark.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });
try {
  const p = await browser.newPage();
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => setTimeout(() => cb(t), 45));
  });
  await p.goto(new URL('../Reef.html?inspect', import.meta.url).href);
  for (const level of [2, 1, 0]) {
    await p.waitForFunction((n) => window.reef?.level === n, level);
    console.log(await p.evaluate(() => [reef.mode, reef.level, reef.renderer.domElement.width]));
  }
  assert.equal(await p.evaluate(() => reef.mode), 'auto');
} finally {
  await browser.close();
}
