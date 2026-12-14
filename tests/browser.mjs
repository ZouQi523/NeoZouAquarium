// Run npm run build && npm test. Requires a local Google Chrome installation.
// Set REEF_URL to test the source server, SHOTS to an existing screenshot directory.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
const browser = await chromium.launch({
  channel: 'chrome',
  headless: !process.env.HEADED,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  console.log('Chrome', browser.version());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [],
    network = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID|shader error/i.test(m.text()))
      errors.push(m.text());
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  const url = new URL(process.env.REEF_URL || new URL('../Reef.html', import.meta.url));
  url.searchParams.set('inspect', '1');
  url.hash = 'wall';
  await page.goto(url.href);
  await page.waitForFunction(() => window.reef?.time > 0.05);
  const shot = async (name) => {
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
  };
  await shot('front');
  const size = () => page.evaluate(() => reef.scene.getObjectByName('clown').parent.scale.x);
  const before = await size();
  await page.click('#follow');
  await page.waitForFunction(() => reef.view.macro > 0.999);
  assert.equal(await size(), before);
  await shot('clown');
  await page.click('#follow');
  await page.waitForFunction(() => reef.view.macro < 0.001);
  console.log(
    await page.evaluate(() => {
      const g = reef.renderer.getContext(),
        e = g.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: e && g.getParameter(e.UNMASKED_RENDERER_WEBGL),
        fish: reef.school.fish.map((f) => f.species),
      };
    }),
  );
  assert.equal(await page.evaluate(() => reef.school.fish.length), 44);
  const newcomers = ['crucian', 'catfish', 'seabass'];
  const initial = await page.evaluate(
    (types) =>
      types.map((type) =>
        reef.school.fish.filter((f) => f.species === type).map((f) => f.position.toArray()),
      ),
    newcomers,
  );
  for (const group of initial) assert.equal(group.length, 1);
  await page.click('#pause');
  const t = await page.evaluate(() => reef.time);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => reef.time), t);
  await page.mouse.move(610, 425);
  await page.mouse.down();
  await page.mouse.move(465, 500, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -160);
  await page.waitForFunction(() => reef.view.yaw > 0.5 && reef.view.zoom > 1.18);
  await page.waitForTimeout(550);
  await shot('orbit');
  await page.click('#reset');
  await page.waitForFunction(
    () => Math.abs(reef.view.yaw) < 0.001 && Math.abs(reef.view.zoom - 1) < 0.001,
  );
  await page.click('#feed');
  await page.waitForFunction(() => !reef.paused && reef.school.fish.some((f) => f.hunger > 0));
  await page.waitForTimeout(3200);
  await shot('feeding');
  for (const [i, type] of newcomers.entries()) {
    const state = await page.evaluate((type) => {
      const f = reef.school.fish.find((f) => f.species === type);
      return [f.hunger, ...f.position.toArray()];
    }, type);
    assert(state[0] > 0 && state.slice(1).every(Number.isFinite));
    assert.notDeepEqual(state.slice(1), initial[i][0]);
  }
  await page.mouse.click(1100, 380);
  await page.keyboard.press('Space');
  assert(await page.evaluate(() => reef.paused));
  await page.keyboard.press('Space');
  assert(!(await page.evaluate(() => reef.paused)));
  await page.keyboard.press('h');
  assert(!(await page.locator('nav').isVisible()));
  await page.keyboard.press('h');
  await page.click('#full');
  await page.waitForFunction(
    () => !!document.fullscreenElement || document.body.classList.contains('immersive'),
  );
  console.log(
    'Display mode:',
    await page.evaluate(() => (document.fullscreenElement ? 'native fullscreen' : 'immersive fallback')),
  );
  await page.waitForTimeout(750);
  await page.click('#full');
  await page.waitForFunction(
    () => !document.fullscreenElement && !document.body.classList.contains('immersive'),
  );
  await page.waitForTimeout(450);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await shot('phone');
  assert(
    await page.evaluate(
      () => innerWidth === 390 && document.querySelector('nav').getBoundingClientRect().left > 0,
    ),
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const mode of ['high', 'low']) {
    await page.click('#settings');
    await page.click('[data-mode=' + mode + ']');
    await page.click('#settings');
    await page.waitForTimeout(2300);
    const result = await page.evaluate(async () => {
      const frames = [];
      let start = 0,
        last = 0;
      await new Promise((done) =>
        requestAnimationFrame(function tick(now) {
          if (!start) start = now;
          else frames.push(now - last);
          last = now;
          if (now - start < 10000) requestAnimationFrame(tick);
          else done();
        }),
      );
      frames.sort((a, b) => a - b);
      const c = reef.renderer.domElement;
      return {
        mode: reef.mode,
        buffer: [c.width, c.height],
        frames: frames.length,
        seconds: (last - start) / 1000,
        fps: +((1000 * frames.length) / (last - start)).toFixed(2),
        p95ms: +frames[Math.floor(frames.length * 0.95)].toFixed(2),
        glError: reef.renderer.getContext().getError(),
      };
    });
    console.log(JSON.stringify(result));
    assert.equal(result.glError, 0);
    assert.equal(result.mode, mode);
    await shot(mode);
  }
  await page.click('#settings');
  await page.click('[data-mode=auto]');
  assert.equal(await page.evaluate(() => reef.mode), 'auto');
  if (url.protocol === 'file:') assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log('PASS: controls, rendering, resize and console checks. HTTP requests:', network.length);
} finally {
  await browser.close();
}
