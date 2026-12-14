// With npm start running, render the real animated meshes into an ID buffer.
// Count only first hits. Reflections, surface, glass, food, UI and particles are excluded.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.goto((process.env.REEF_URL || 'http://127.0.0.1:4178/') + '#wall');
  await p.waitForSelector('#status', { state: 'hidden' });
  await p.click('#pause');
  const result = await p.evaluate(async () => {
    const T = await import('three');
    const { aim, home, fov, limits } = await import('./src/camera.js');
    const { createReef } = await import('./src/reef.js');
    const { createSchool } = await import('./src/swim.js');
    const { migration } = await import('./src/migration.js');
    const { createFish } = await import('./src/fish.js');
    const scene = new T.Scene(),
      reef = createReef(scene),
      school = createSchool(reef.obstacles);
    const r = new T.WebGLRenderer(),
      w = 1920,
      h = 1080;
    const rt = new T.WebGLRenderTarget(w, h),
      pixels = new Uint8Array(w * h * 4);
    r.setRenderTarget(rt);
    function tag(mesh, id) {
      const m = mesh.material,
        orig = m.onBeforeCompile;
      m.customProgramCacheKey = () => 'id-buffer-' + id + '-' + m.uuid;
      m.onBeforeCompile = function (shader, renderer) {
        orig.call(this, shader, renderer);
        shader.fragmentShader = 'void main(){gl_FragColor=vec4(' + id + '.0/255.,0.,0.,1.);}';
      };
    }
    const clock = { value: 0 },
      extras = migration(scene, clock, false),
      tagged = new Set();
    scene.traverse((o) => {
      if (o.isMesh && !tagged.has(o.material)) {
        tag(o, 0);
        tagged.add(o.material);
      }
    });
    const models = school.fish.map((f, i) => {
      const m = createFish(f.species, f.seed);
      m.group.scale.setScalar(f.length);
      m.group.traverse((o) => {
        if (o.isMesh) tag(o, i + 1);
      });
      scene.add(m.group);
      return m;
    });
    const views = [
      home,
      { ...home, zoom: 1.5 },
      ...limits.yaw.flatMap((yaw) => limits.pitch.map((pitch) => ({ yaw, pitch, zoom: 1.5 }))),
    ];
    const cameras = views.map((v) => {
      const c = new T.PerspectiveCamera(fov, w / h);
      aim(c, v, 1920, 1080);
      return c;
    });
    let samples = 0,
      min = 99,
      noClown = 0,
      carpVisible = 0,
      catfishVisible = 0,
      bassVisible = 0,
      sharkVisible = 0;
    for (let t = 0; t <= 120; t += 2) {
      if (t) school.update(2);
      if (t % 6 === 0) school.feed(Math.floor(t / 18) % 2 ? 8.7 : -8.7, 0.9);
      reef.update(t);
      clock.value = t;
      extras.update(t, cameras[0], false, school.fish.at(-1).position);
      models.forEach((m, i) => {
        const f = school.fish[i];
        m.group.position.copy(f.position);
        m.group.quaternion.copy(f.quaternion);
        m.animate(t, f.phase, f.effort, f.turn);
      });
      for (const c of cameras) {
        r.render(scene, c);
        r.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
        const counts = new Uint32Array(school.fish.length + 1);
        for (let j = 0; j < pixels.length; j += 4) counts[pixels[j]]++;
        const visible = school.fish.filter((f, i) => counts[i + 1] >= 32);
        if (visible.some((f) => f.species === 'crucian')) carpVisible++;
        if (visible.some((f) => f.species === 'catfish')) catfishVisible++;
        if (visible.some((f) => f.species === 'seabass')) bassVisible++;
        if (visible.some((f) => f.species === 'shark')) sharkVisible++;
        min = Math.min(
          min,
          visible.filter((f) => !['crucian', 'catfish', 'seabass', 'shark'].includes(f.species)).length,
        );
        samples++;
        if (!visible.some((f) => f.species === 'clown')) noClown++;
      }
    }
    return {
      samples,
      min,
      noClown,
      carpVisible,
      bassVisible,
      sharkVisible,
      catfishVisible,
      glError: r.getContext().getError(),
    };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.equal(result.glError, 0);
  assert(result.sharkVisible > 0);
  assert(result.min >= 5);
  assert(result.carpVisible > 0 && result.catfishVisible > 0 && result.bassVisible > 0);
  assert.equal(result.noClown, 0);
} finally {
  await browser.close();
}
