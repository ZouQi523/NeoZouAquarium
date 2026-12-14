import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--autoplay-policy=user-gesture-required'] });
try {
  const p = await browser.newPage({ offline: true, viewport: { width: 960, height: 640 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const url = new URL('../Reef.html?inspect=1#tunnel', import.meta.url);
  await p.goto(url.href);
  await p.waitForFunction(() => window.reef?.time > 0.1);
  assert.equal(await p.evaluate(() => reef.audio.state.state), 'locked');
  await p.keyboard.down('w');
  await p.waitForFunction(() => reef.audio.state.events >= 2);
  await p.keyboard.up('w');
  await p.evaluate(() => {
    const out = reef.audio.output, analyser = out.context.createAnalyser();
    out.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    window.level = () => {
      analyser.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length);
    };
  });
  await p.waitForFunction(() => level() > 0.003);
  await p.click('#settings');
  await p.locator('#volume').fill('54');
  await p.click('#mute');
  await p.waitForFunction(() => reef.audio.state.state === 'suspended');
  assert(await p.evaluate(() => reef.audio.state.silent && level() < 0.001));
  await p.keyboard.press('m');
  await p.waitForFunction(() => reef.audio.state.state === 'running' && level() > 0.003);
  await p.click('#settings');
  await p.click('#pause');
  await p.waitForFunction(() => reef.audio.state.state === 'suspended');
  await p.click('#pause');
  await p.waitForFunction(() => reef.audio.state.state === 'running');
  const count = await p.evaluate(() => {
    const n = reef.audio.state.events;
    reef.diveSite.enter();
    // A desktop page has no tracked XR frames to advance the regulator.
    const head = reef.diveSite.position, forward = head.clone().set(0, 0, -1);
    for (let i = 0; i < 54; i++) reef.diveSite.update(0.05, head, forward);
    return n;
  });
  assert(await p.evaluate(n => reef.audio.state.events >= n + 3, count));
  // Wait for the audio thread to render after resuming the context.
  await p.waitForFunction(() => level() > 0.003, null, { timeout: 3000 });
  await p.evaluate(() => {
    reef.diveSite.leave();
    reef.audio.xrVisibility(true);
  });
  await p.waitForFunction(() => reef.audio.state.state === 'suspended');
  await p.evaluate(() => reef.audio.xrVisibility(false));
  await p.waitForFunction(() => reef.audio.state.state === 'running' && level() > 0.003);
  await p.click('#switch');
  await p.waitForFunction(() => window.reef && !reef.tunnel && reef.time > 0.05);
  assert.equal(await p.evaluate(() => reef.audio.state.volume), 0.54);
  await p.click('#feed');
  await p.waitForFunction(() => reef.audio.state.events > 0 && reef.audio.state.state === 'running');
  assert.deepEqual(errors, []);
  console.log('PASS offline audio unlock, footsteps, output samples, mute, pause, breathing, XR visibility, volume persistence and gallery feeding');
} finally {
  await browser.close();
}
