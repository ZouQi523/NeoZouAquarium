// Exercise real generated geometry without WebGL. Check the acrylic arch,
// not just a bounding box around the whole circular building.
import * as T from 'three';
import assert from 'node:assert/strict';
import { ocean } from '../src/ocean.js';
import { walkway, walkCamera, radius, circuit } from '../src/walkway.js';
import { metresPerUnit, sill, lintel } from '../src/dimensions.js';
assert(Math.abs((lintel - sill) * metresPerUnit - 5) < 1e-8);
const scene = new T.Scene(),
  clock = { value: 0 },
  ca = new T.Texture(),
  camera = new T.PerspectiveCamera();
const sea = ocean(scene, clock, ca);
walkway(scene, clock, ca);
const measured = { shark: [], clown: [] };
scene.traverse((m) => {
  if (!Object.hasOwn(measured, m.name)) return;
  m.geometry.computeBoundingBox();
  const box = m.geometry.boundingBox;
  measured[m.name].push((box.max.x - box.min.x) * m.parent.scale.x);
});
assert.equal(measured.shark.length, 1);
assert(Math.abs(measured.shark[0] - 1.8) < 0.001);
assert(measured.clown.length && measured.clown.every((m) => m >= 0.089 && m <= 0.111));
const shell = scene.getObjectByName('连续弧形亚克力罩').geometry.attributes.position;
const p = new T.Vector3();
for (let j = 0; j < 57; j++)
  assert(
    p
      .fromBufferAttribute(shell, j)
      .distanceTo(new T.Vector3().fromBufferAttribute(shell, shell.count - 57 + j)) < 1e-5,
  );
const radial = (p) => Math.hypot(Math.hypot(p.x, p.z) - radius, Math.max(0, p.y - 0.67));
let coral = Infinity,
  shark = Infinity,
  fish = Infinity;
for (const g of sea.islands) {
  g.updateMatrixWorld();
  for (const m of g.children)
    for (const i of m.geometry.index.array) {
      p.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld);
      if (p.y >= 0) coral = Math.min(coral, radial(p));
    }
}
const group = sea.shark.group,
  positions = group.children[0].geometry.attributes.position;
for (let i = 0; i <= 640; i++) {
  const t = i * 0.15;
  walkCamera(camera, (t * 0.86) % circuit, { yaw: 0, pitch: 0, zoom: 1 });
  sea.update(t, camera, false);
  group.updateMatrixWorld();
  for (let j = 0; j < positions.count; j += 4) {
    p.fromBufferAttribute(positions, j);
    const q = Math.max(0, Math.min(1, (0.26 - p.x) / 0.76)),
      wave =
        q *
          q *
          ((0.071 + 0.044 * 0.48) * Math.sin(t * 4.1 - 3.85 * q) - 0.21 * 0.39 * Math.sin(0.26 * t)) +
        0.005 * Math.sin(t * 4.1 + 0.6) * (1 - q);
    p.z += wave;
    p.x += 1.32 * wave * wave;
    p.y += 0.04 * Math.abs(p.z) * Math.sin(t * 2.05);
    shark = Math.min(shark, radial(p.applyMatrix4(group.matrixWorld)));
  }
  for (const f of [...sea.fish, ...sea.shoals, ...sea.overhead])
    fish = Math.min(fish, radial(f.m.group.position));
}
console.log({ shellRadius: 2.64, coral, shark, otherFishCenters: fish });
assert(Math.min(coral, shark, fish) > 2.64);
