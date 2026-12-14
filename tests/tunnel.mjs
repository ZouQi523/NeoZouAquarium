import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { circuit, radius, eyeHeight, walkCamera } from '../src/walkway.js';
import * as T from 'three';
import path from 'node:path';
const c = new T.PerspectiveCamera(),
  view = { yaw: 0, pitch: 0, zoom: 1 };
walkCamera(c, 0, view);
const start = c.matrixWorld.clone();
walkCamera(c, circuit, view);
assert(c.matrixWorld.elements.every((n, i) => Math.abs(n - start.elements[i]) < 1e-10));
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });
try {
  const p = await b.newPage({ offline: true, viewport: { width: 1920, height: 1080 } });
  const errors = [],
    network = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION/.test(m.text())) errors.push(m.text());
  });
  p.on('request', (r) => {
    if (!r.url().startsWith('file:')) network.push(r.url());
  });
  const url = new URL(process.env.REEF_URL || new URL('../Reef.html', import.meta.url));
  url.searchParams.set('inspect', '1');
  const shot = async (name) => {
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
  };
  await p.goto(url.href);
  await p.waitForFunction(() => window.reef?.time > 0.1);
  await shot('entry');
  console.log(
    'Chrome',
    b.version(),
    await p.evaluate(() => [
      reef.tunnel,
      reef.sea.shark.group.name,
      reef.renderer.getContext().getParameter(reef.renderer.getContext().VERSION),
    ]),
  );
  const startTime = await p.evaluate(() => reef.time);
  await p.waitForTimeout(450);
  assert(
    await p.evaluate(
      (t) => reef.time > t && reef.person.steps === 0 && reef.jelly.animals.length === 80,
      startTime,
    ),
  );
  if (process.env.LAP) {
    await p.keyboard.down('w');
    const stats = await p.evaluate(
      async ({ radius, eyeHeight, circuit }) => {
        let last = reef.person.distance,
          t0 = reef.time,
          frames = 0,
          maxStep = 0,
          wrap = 0,
          dist = 0,
          lastFrame = performance.now(),
          times = [],
          quality = new Set();
        while (dist < circuit) {
          const now = await new Promise(requestAnimationFrame);
          const d = reef.person.distance;
          if (d < last) wrap++;
          const step = (d - last + circuit) % circuit;
          dist += step;
          maxStep = Math.max(maxStep, step);
          const v = reef.camera.position;
          if (Math.abs(Math.hypot(v.x, v.z) - radius) > 0.0001 || Math.abs(v.y - eyeHeight) > 0.0001)
            throw Error('camera left centreline');
          if (frames > 1) times.push(now - lastFrame);
          lastFrame = now;
          frames++;
          last = d;
          quality.add(reef.level);
        }
        const seconds = reef.time - t0;
        const fps = (1000 * times.length) / times.reduce((a, b) => a + b, 0);
        times.sort((a, b) => a - b);
        return {
          dist,
          seconds,
          frames,
          fps,
          p95: times[Math.floor(times.length * 0.95)],
          quality: [...quality],
          wrap,
          maxStep,
          gl: reef.renderer.getContext().getError(),
        };
      },
      { radius, eyeHeight, circuit },
    );
    await p.keyboard.up('w');
    console.log('lap', stats);
    assert.equal(stats.wrap, 1);
    assert(stats.maxStep < 0.134);
    assert.equal(stats.gl, 0);
  }
  await p.click('#pause');
  const d = await p.evaluate(() => reef.person.distance);
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => reef.person.distance), d);
  await p.click('#focus');
  await p.waitForFunction(() => reef.view.pitch > 1.05);
  await shot('ceiling');
  await p.click('#follow');
  await p.waitForTimeout(1100);
  const dot = await p.evaluate(() => {
    const c = reef.camera,
      v = c.position.clone();
    return c.getWorldDirection(v).dot(reef.sea.shark.group.position.clone().sub(c.position).normalize());
  });
  assert(dot > 0.995);
  await shot('shark');
  for (const [button, type] of [
    ['turtle', 'turtle'],
    ['ray', 'eagleRay'],
    ['jelly', 'jelly'],
  ]) {
    await p.click('#' + button);
    await p.waitForTimeout(900);
    assert(
      await p.evaluate((type) => {
        const c = reef.camera,
          v = c.getWorldDirection(c.position.clone());
        return (type === 'jelly' ? reef.jelly : reef.pelagic).animals.some(
          (f) => f.type === type && v.dot(f.group.position.clone().sub(c.position).normalize()) > 0.995,
        );
      }, type),
    );
    await shot(button);
  }
  await p.click('#reset');
  await p.click('#pause');
  await p.click('#settings');
  await p.click('[data-mode="low"]');
  await p.click('#settings');
  await p.waitForFunction(() => reef.level === 0);
  const hold = async (key, ms) => {
    await p.keyboard.down(key);
    await p.waitForTimeout(ms);
    await p.keyboard.up(key);
  };
  await hold('s', 420);
  assert(await p.evaluate(() => reef.person.distance > 73));
  await hold('w', 750);
  assert(await p.evaluate(() => reef.person.distance < 2));
  await p.keyboard.down('Shift');
  await hold('a', 960);
  assert(await p.evaluate(() => Math.abs(reef.person.offset - 2.14) < 0.001));
  await shot('outer');
  await hold('d', 1800);
  await p.keyboard.up('Shift');
  assert(await p.evaluate(() => Math.abs(reef.person.offset + 2.14) < 0.001));
  await shot('inner');
  const stopped = await p.evaluate(() => [reef.person.steps, reef.time]);
  await p.waitForTimeout(420);
  assert(await p.evaluate(([steps, t]) => reef.person.steps === steps && reef.time > t, stopped));
  await p.click('#reset');
  assert(await p.evaluate(() => !reef.person.steps && !reef.person.offset && !reef.person.distance));
  await p.mouse.move(540, 410);
  await p.mouse.down();
  await p.mouse.move(804, 515, { steps: 8 });
  await p.mouse.up();
  await p.mouse.wheel(0, -160);
  await p.waitForFunction(() => reef.view.yaw < -0.8 && reef.view.zoom > 1.15);
  await p.click('#reset');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(700);
  await shot('mobile');
  assert(await p.evaluate(() => document.querySelector('nav').getBoundingClientRect().left >= 0));
  await p.click('#switch');
  await p.waitForFunction(() => window.reef?.school?.fish.length > 0);
  assert.equal(await p.evaluate(() => reef.school.fish.filter((f) => f.species === 'shark').length), 1);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => reef.jelly.animals.length), 10);
  await shot('gallery');
  await p.click('#focus');
  await p.click('#feed');
  await p.waitForFunction(() => reef.view.close > 0.94 && reef.school.fish.some((f) => f.hunger > 0));
  await shot('near');
  await p.click('#switch');
  await p.waitForFunction(() => window.reef?.tunnel && reef.time > 0.15);
  const parade = await p.evaluate(() => {
    const { diveSite: dive, scene, camera, renderer } = reef;
    dive.enter();
    const head = dive.position.clone(), forward = head.clone().set(-Math.sin(1), 0, Math.cos(1));
    const loop = Array.from({ length: 48 }, (_, i) => {
      const a = i * Math.PI / 24;
      return head.clone().addScaledVector(forward, 0.8).add(head.clone().set(0.2 * Math.cos(a), 0.2 * Math.sin(a), 0));
    });
    dive.ready(loop, head);
    dive.cast('circle', head, forward);
    const gate = scene.getObjectByName('召鱼星光'), row = scene.getObjectByName('百鱼列队');
    const crossed = [], close = new Set();
    const originals = new Map([['shark', reef.sea.shark.group.scale.x],
      ['eagleRay', reef.sea.pelagic.animals.find(a => a.type === 'eagleRay').size],
      ['chromis', reef.sea.shoals[0].m.group.scale.x]]);
    for (const f of reef.sea.fish) if (!originals.has(f.type)) originals.set(f.type, f.m.group.scale.x);
    for (const s of reef.sea.pelagic.schools) if (!originals.has(s.type)) originals.set(s.type, s.members[0].size);
    camera.position.copy(head);
    camera.lookAt(head.clone().add(forward));
    const target = head.clone();
    for (let frame = 0; frame < 760; frame++) {
      dive.update(0.1, head, forward);
      if (frame === 55) {
        const fixed = [gate, ...row.children];
        const before = fixed.map(o => o.getWorldPosition(head.clone()));
        dive.update(0, head.clone().addScalar(0.45), forward.clone().negate());
        if (fixed.some((o, i) => o.getWorldPosition(target).distanceTo(before[i]) > 1e-8))
          throw Error('Moving the headset dragged the gate or the passing fish');
      }
      if (frame === 35) renderer.render(scene, camera);
      for (const fish of row.children) {
        if (!row.visible || !fish.visible) continue;
        const scale = fish.children[0].getWorldScale(target);
        if (Math.max(...scale.toArray().map(s => Math.abs(s - originals.get(fish.name)))) > 1e-6)
          throw Error('Fish resized: ' + fish.name);
        if (!crossed.includes(fish.name) && fish.position.z < 0 &&
            (Math.abs(fish.position.x) > 0.001 || Math.abs(fish.rotation.y + Math.PI / 2) > 0.01))
          throw Error('Queue lost its straight, head-on formation');
        fish.getWorldPosition(target);
        if (target.distanceTo(head) < 1.7) close.add(fish.name);
        if (target.distanceTo(gate.position) > 0.07 || crossed.includes(fish.name)) continue;
        if (!gate.visible) throw Error('Fish crossed after the ring vanished');
        crossed.push(fish.name);
      }
    }
    if (gate.visible || row.visible) throw Error('Parade did not end');
    dive.ready(loop, head);
    dive.cast('square', head, forward);
    dive.update(6, head, forward);
    renderer.render(scene, camera);
    if (!dive.stormActive) throw Error('Missing sardine storm');
    dive.cast('cancel', head, forward);
    if (dive.stormActive || gate.visible) throw Error('Cross did not cancel storm');
    dive.ready(loop, head);
    dive.cast('circle', head, forward);
    dive.cast('cancel', head, forward);
    if (row.visible || gate.visible) throw Error('Cross did not cancel queue and gate');
    dive.ready(loop, head);
    dive.cast('triangle', head, forward);
    const turtle = scene.getObjectByName('巡游坐骑海龟');
    for (let i = 0; i < 950; i++) {
      const previous = dive.position.clone();
      dive.advanceRide(0.1);
      if (previous.distanceTo(dive.position) > 0.16) throw Error('Ride jumped');
      if (i > 60 && (!dive.riding || turtle.position.distanceTo(dive.position) > 1))
        throw Error('Lost turtle during the ride');
    }
    const landing = dive.position.clone();
    dive.cast('cancel', head, forward);
    dive.advanceRide(1);
    if (!dive.riding || !landing.equals(dive.position)) throw Error('Cross must stop travel and leave B to dismount');
    dive.dismount();
    dive.advanceRide(0.5);
    dive.constrain(dive.position);
    if (dive.riding || !dive.active || landing.distanceTo(dive.position) > 1e-5 || landing.distanceTo(head) < 10)
      throw Error('Dismount must leave the diver in open water');
    dive.leave();
    return { crossed, close: close.size, cleared: !gate.visible && !row.visible && !turtle.visible,
      gl: renderer.getContext().getError() };
  });
  assert.equal(new Set(parade.crossed).size, 13);
  assert.equal(parade.crossed.at(-1), 'clown');
  assert.equal(parade.close, 13);
  assert(parade.cleared && !parade.gl);
  console.log('PASS original sizes, head-on queue, close passes, storm and turtle ride', parade.crossed);
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log('PASS offline, camera, controls, both exhibits, no WebGL errors');
} finally {
  await b.close();
}
