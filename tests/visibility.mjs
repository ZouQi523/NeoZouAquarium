// Run with node tests/visibility.mjs. The result is a sampled visibility estimate,
// not pixel readback. Optional env SECONDS, HZ, ZOOM, FILL, HUD, SCREENS, DENSE, REPEAT, ONLYMAX.
// Example: ZOOM=1.3 SCREENS=1920x1080,1440x900 node tests/visibility.mjs
// Full endpoint stress: DENSE=1 REPEAT=6 ONLYMAX=1 SECONDS=300 SCREENS=390x844,1920x1080,1024x768 node tests/visibility.mjs
import * as T from 'three';
import { createReef } from '../src/reef.js';
import { createSchool } from '../src/swim.js';
import { aim, home, limits, fov } from '../src/camera.js';
const {
  yaw: [minYaw, maxYaw],
  pitch: [minPitch, maxPitch],
  zoom: [minZoom, maxZoom],
} = limits;
const {
  SECONDS = 120,
  HZ = 5,
  ZOOM = maxZoom,
  FILL = 0.5,
  HUD = 0,
  SCREENS = '1920x1080,1440x900,390x844',
} = process.env;
const V = T.Vector3;

const { obstacles } = createReef(new T.Scene());
const school = createSchool(obstacles);
const dots = [];
for (let y = -3; y <= 3; y++)
  for (let x = -3; x <= 3; x++) if (x * x + y * y <= 11) dots.push([x / 3.4, y / 3.4]);
// Approximate the projected silhouette by a 2D ellipse. The axes come from
// the Jacobian of the projective camera at the volume centre, so head-on
// silhouettes narrow, and diagonal or banked fish rotate on screen.
const center = new V(),
  d = new V(),
  zero = new T.Quaternion();
function ellipse(cam, p, q, rx, ry, rz, id) {
  center.copy(p).applyMatrix4(cam.matrixWorldInverse);
  const depth = -center.z,
    x = (center.x / depth) * cam.projectionMatrix.elements[0],
    y = (center.y / depth) * cam.projectionMatrix.elements[5];
  let xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < 3; i++) {
    d.set(i === 0 ? rx : 0, i === 1 ? ry : 0, i === 2 ? rz : 0).applyQuaternion(q);
    const m = cam.matrixWorldInverse.elements;
    const dx = m[0] * d.x + m[4] * d.y + m[8] * d.z,
      dy = m[1] * d.x + m[5] * d.y + m[9] * d.z,
      dz = m[2] * d.x + m[6] * d.y + m[10] * d.z;
    const u = (dx * cam.projectionMatrix.elements[0] + x * dz) / depth;
    const v = (dy * cam.projectionMatrix.elements[5] + y * dz) / depth;
    xx += u * u;
    yy += v * v;
    xy += u * v;
  }
  const a = Math.sqrt(xx),
    b = xy / a,
    c = Math.sqrt(yy - b * b);
  return { x, y, a, b, c, height: Math.sqrt(yy), depth, id };
}
const cams = [];
const angles = (lo, mid, hi) =>
  process.env.DENSE ? [lo, (lo + mid) / 2, mid, (hi + mid) / 2, hi] : [lo, mid, hi];
const zooms = process.env.ONLYMAX ? [+ZOOM] : [minZoom, home.zoom, +ZOOM];
for (const screen of SCREENS.split(',')) {
  const [w, h] = screen.split('x').map(Number);
  for (const yaw of angles(minYaw, home.yaw, maxYaw))
    for (const pitch of angles(minPitch, home.pitch, maxPitch))
      for (const zoom of zooms) {
        const camera = new T.PerspectiveCamera(fov, w / h, 0.2, 150);
        aim(camera, { yaw, pitch, zoom }, w, h);
        const reefs = obstacles.map((o) => ellipse(camera, o, zero, o.rx, o.ry, o.rz, -1));
        cams.push({
          screen,
          yaw,
          pitch,
          zoom,
          camera,
          reefs,
          hud: (2 * HUD) / h,
          min: Infinity,
          below: 0,
          noClown: 0,
        });
      }
}
let worst = Infinity,
  samples = 0;
const feedAt = process.env.REPEAT
  ? Array.from({ length: Math.ceil(SECONDS / process.env.REPEAT) }, (_, i) => ({
      t: i * process.env.REPEAT,
      x: Math.floor(i / 3) % 2 ? 8.7 : -8.7,
    }))
  : [
      { t: 18, x: -8.7 },
      { t: 42, x: 8.7 },
      { t: 66, x: 0 },
      { t: 90, x: -8.7 },
      { t: 103, x: 8.7 },
    ];
for (let i = 0; i <= SECONDS * HZ; i++) {
  if (i) school.update(1 / HZ);
  const t = i / HZ;
  for (const f of feedAt) if (t === f.t) school.feed(f.x, 0.9);
  for (const c of cams) {
    samples++;
    const shapes = school.fish.map((f) =>
      ellipse(
        c.camera,
        f.position,
        f.quaternion,
        0.5 * f.length,
        0.5 * f.bodyHeight,
        0.15 * f.length,
        f.id,
      ),
    );
    const all = shapes.concat(c.reefs);
    const visible = [],
      coverage = [];
    for (const s of shapes) {
      const near = all.filter(
        (n) =>
          n.depth < s.depth &&
          Math.abs(n.x - s.x) < n.a + s.a &&
          Math.abs(n.y - s.y) < n.height + s.height,
      );
      let hits = 0;
      outer: for (const [u, v] of dots) {
        const x = s.x + u * s.a,
          y = s.y + u * s.b + v * s.c;
        if (Math.abs(x) > 1 || Math.abs(y) > 1 - c.hud) continue;
        for (const n of near) {
          const a = (x - n.x) / n.a,
            b = (y - n.y - a * n.b) / n.c;
          if (a * a + b * b < 1) continue outer;
        }
        hits++;
      }
      if (
        !['crucian', 'catfish', 'seabass', 'shark'].includes(school.fish[s.id].species) &&
        hits >= FILL * dots.length
      )
        visible.push(s.id);
      coverage.push(Math.round((100 * hits) / dots.length));
    }
    if (!visible.some((id) => school.fish[id].species === 'clown')) c.noClown++;
    if (visible.length < 5) c.below++;
    if (visible.length < c.min) {
      Object.assign(c, { min: visible.length, t, visible, coverage });
    }
    worst = Math.min(worst, visible.length);
  }
}
console.log(
  JSON.stringify({
    seconds: +SECONDS,
    hz: +HZ,
    threshold: +FILL,
    dots: dots.length,
    views: cams.length,
    samples,
    worst,
    below: cams.reduce((a, c) => a + c.below, 0),
    noClown: cams.reduce((a, c) => a + c.noClown, 0),
    feedAt,
  }),
);
for (const screen of SCREENS.split(',')) {
  const rows = cams.filter((c) => c.screen === screen).sort((a, b) => a.min - b.min || b.below - a.below);
  console.log(
    screen,
    'minimums by zoom',
    [...new Set(rows.map((c) => c.zoom))].map((z) => [
      z,
      Math.min(...rows.filter((c) => c.zoom === z).map((c) => c.min)),
    ]),
  );
  for (const { camera, reefs, ...rec } of rows.slice(0, 5)) console.log(JSON.stringify(rec));
}

if (worst < 5 || cams.some((c) => c.noClown)) process.exitCode = 1;
