import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { walk, edge, walkSpeed } from '../src/walking.js';
const person = { distance: 0, offset: 0, steps: 0 };
walk(person, 0.5, 0, 1, 1);
assert(Math.abs(person.steps - walkSpeed * 0.5) < 1e-6);
walk(person, 3, Math.PI / 2, 1, 0);
assert.equal(person.offset, -edge);
walk(person, 3, -Math.PI / 2, 1, 0);
assert.equal(person.offset, edge);
const b = await chromium.launch({ channel: 'chrome' });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(new URL('../Reef.html?inspect', import.meta.url).href);
  await p.waitForFunction(() => window.reef?.time > 0.1);
  for (const width of [320, 340, 390, 430, 501, 680]) {
    await p.setViewportSize({ width, height: 844 });
    assert(
      await p.evaluate(() => {
        const r = document.querySelector('nav').getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth + 0.01;
      }),
      String(width),
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  const box = await p.locator('#stick').boundingBox();
  assert(box);
  const client = await p.context().newCDPSession(p);
  const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  const left = { x: box.x + box.width / 2, y: box.y + 12, id: 1 };
  await touch('touchStart', [left]);
  await p.waitForTimeout(420);
  await touch('touchStart', [left, { x: 255, y: 305, id: 2 }]);
  await touch('touchMove', [left, { x: 335, y: 255, id: 2 }]);
  await p.waitForTimeout(420);
  await touch('touchEnd', []);
  const steps = await p.evaluate(() => reef.person.steps);
  assert(steps > 0.4);
  assert(await p.evaluate(() => Math.abs(reef.view.yaw) > 0.15));
  await p.waitForTimeout(350);
  assert.equal(await p.evaluate(() => reef.person.steps), steps);
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/touch.png' });
  await p.keyboard.down('w');
  await p.waitForTimeout(220);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  const stopped = await p.evaluate(() => reef.person.steps);
  await p.waitForTimeout(230);
  assert.equal(await p.evaluate(() => reef.person.steps), stopped);
  assert.deepEqual(errors, []);
  console.log('PASS diagonal speed, bounds, touch movement + look, release, blur and narrow screens');
} finally {
  await b.close();
}
