import { jellies } from '../src/jellies.js';
import * as T from 'three';
import assert from 'node:assert/strict';
import { migration } from '../src/migration.js';
import { lengths } from '../src/sizes.js';
import { metresPerUnit } from '../src/dimensions.js';
const p = new T.Vector3(),
  camera = new T.PerspectiveCamera();
for (const tunnel of [true, false]) {
  const scene = new T.Scene(),
    m = migration(scene, { value: 0 }, tunnel),
    unit = tunnel ? 1 : metresPerUnit;
  const counts = {},
    gaps = {};
  function add(type, size) {
    const [lo, hi] = lengths[type];
    assert(size >= lo - 1e-6 && size <= hi + 1e-6);
    counts[type] = (counts[type] || 0) + 1;
  }
  function check(type, p, r = 0) {
    const gap = tunnel
      ? Math.hypot(Math.hypot(p.x, p.z) - 12, Math.max(0, p.y - 0.67)) - 2.64
      : Math.min(10 * unit - Math.abs(p.x), 4.2 * unit - Math.abs(p.z), p.y, 7.6 * unit - p.y);
    gaps[type] = Math.min(gaps[type] ?? Infinity, gap - r);
  }
  const jelly = jellies(scene, { value: 0 }, tunnel);
  assert.equal(jelly.animals.length, tunnel ? 80 : 10);
  for (const { group, size } of jelly.animals) {
    group.geometry.computeBoundingBox();
    const width = group.geometry.boundingBox.getSize(p).x * group.scale.x * unit;
    assert(Math.abs(width - size) < 0.012 && size >= 0.219 && size <= 0.371);
  }
  for (const f of m.animals) {
    const g = f.group.children[0].geometry;
    g.computeBoundingBox();
    const axis = f.type === 'turtle' ? 'x' : 'z';
    const size = g.boundingBox.getSize(p)[axis] * f.group.scale.x * m.root.scale.x * unit;
    assert(Math.abs(size - f.size) < 1e-5);
    add(f.type, size);
    if (f.type === 'eagleRay') {
      assert(g.attributes.skinPos);
      const pos = g.attributes.position,
        neutral = pos.getY(0);
      f.animate(0.4);
      assert(Math.abs(pos.getY(0) - neutral) > 0.01, 'The rendered wing must flex');
    } else {
      const pivot = f.group.getObjectByName('前鳍肢').parent;
      f.animate(0);
      const a = pivot.rotation.x;
      f.animate(0.73);
      assert(Math.abs(pivot.rotation.x - a) > 0.05, 'The foreflipper must stroke');
    }
  }
  for (const s of m.schools) {
    const g = s.m.geometry;
    g.computeBoundingBox();
    const len = g.boundingBox.getSize(p).x;
    assert(Math.abs(len - 1) < 1e-6);
    for (const f of s.members) add(s.type, len * f.size * m.root.scale.x * unit);
  }
  // From the centre every school stays active. Sample swimming extremities,
  // including wing flexion and the articulated foreflippers and hind flippers.
  for (let i = 0; i <= 600; i++) {
    const t = i * 0.32;
    m.update(t, camera, false);
    jelly.update(t, camera, false);
    for (const { group, size } of jelly.animals)
      check('jelly', p.copy(group.position).multiplyScalar(unit), 0.9 * size);
    scene.updateMatrixWorld();
    for (const f of m.animals)
      f.group.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.attributes.position;
        for (let j = 0; j < a.count; j += 29)
          check(f.type, p.fromBufferAttribute(a, j).applyMatrix4(o.matrixWorld).multiplyScalar(unit));
      });
    for (const s of m.schools) for (const f of s.members) check(s.type, f.position, 0.52 * f.size);
  }
  console.log({ tunnel, counts, gaps });
  assert(Object.values(gaps).every((d) => d > 0));
}
