import assert from 'node:assert/strict';
import * as T from 'three';
import { X, Z, feedEdge, metresPerUnit } from '../src/dimensions.js';
import { createReef } from '../src/reef.js';
import { createSchool } from '../src/swim.js';
import { makeTank } from '../src/tank.js';

const scene = new T.Scene();
const reef = createReef(scene);
makeTank(scene, { value: 0 }, new T.Texture());
const sand = new T.Box3().setFromObject(scene.getObjectByName('Aragonite sand'));
const surface = scene.children.find(
  (o) => o.geometry?.type === 'PlaneGeometry' && o.material.uniforms?.mirror,
);
const water = new T.Box3().setFromObject(surface);
for (const bounds of [sand, water]) {
  assert(Math.abs(bounds.max.x - X) < 0.001 && Math.abs(bounds.min.x + X) < 0.001);
  assert(Math.abs(bounds.max.z - Z) < 0.001 && Math.abs(bounds.min.z + Z) < 0.001);
}
assert.equal(4 * X * Z, 2 * 14 * 6);
const school = createSchool(reef.obstacles);
assert.equal(school.fish.length, 44);
assert.equal(school.fish.filter((f) => f.species === 'shark').length, 1);
const cm = (species) =>
  school.fish.filter((f) => f.species === species).map((f) => Math.round(f.length * metresPerUnit * 100));
assert.deepEqual(cm('shark'), [180]);
assert.deepEqual(cm('clown'), [11, 10, 9]);
const bass = school.fish.filter((f) => f.species === 'seabass');
assert.equal(bass.length, 1);
const f = bass[0];
let min = Infinity,
  max = -Infinity;
for (let i = 0; i < 1800; i++) {
  if (i === 1200 || i === 1500) school.feed(i === 1200 ? feedEdge : -feedEdge, 1);
  school.update(0.1);
  for (const fish of school.fish) {
    const { x, y, z } = fish.position;
    assert(Math.abs(x) + fish.length * 0.5 <= X && Math.abs(z) < Z && y > 0 && y < 7.6);
  }
  min = Math.min(min, f.position.x);
  max = Math.max(max, f.position.x);
}
assert(min < -7 && max > 7);
assert(f.lap >= 2 && f.hunger > 0);
console.log({
  width: 2 * X,
  frontToBack: 2 * Z,
  fish: school.fish.length,
  bassRange: [min, max],
  turns: f.lap,
});
