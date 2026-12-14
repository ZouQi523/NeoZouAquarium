import assert from 'node:assert/strict';
import * as T from 'three';
import { handControls } from '../src/hand-controls.js';
import { magicWand } from '../src/wand.js';

const positions = new Map();
const ref = {};
const frame = {
  getJointPose(space) {
    const position = positions.get(space);
    return position ? { transform: { position } } : null;
  },
};
const left = { handedness: 'left', hand: new Map([
  ['thumb-tip', 'lt'], ['index-finger-tip', 'li'],
  ['middle-finger-phalanx-proximal', 'lp'],
]) };
const right = { handedness: 'right', hand: new Map([
  ['thumb-tip', 'rt'], ['index-finger-tip', 'ri'],
  ['index-finger-phalanx-proximal', 'rb'], ['middle-finger-tip', 'rm'],
]) };
const head = new T.Vector3(0, 1.6, 0);
const put = (key, x, y, z) => positions.set(key, { x, y, z });
put('lp', -0.25, 1.3, -0.35);
put('lt', -0.24, 1.3, -0.35);
put('li', -0.16, 1.3, -0.35);
put('rt', 0.2, 1.3, -0.35);
put('ri', 0.29, 1.3, -0.35);
put('rb', 0.29, 1.3, -0.28);
put('rm', 0.31, 1.3, -0.35);
const hands = handControls();
const sample = () => hands.sample(frame, ref, [left, right], head, 0);
assert.equal(sample().ly, 0);
put('li', -0.23, 1.3, -0.35);
assert.equal(sample().ly, 0, 'pinch begins at the neutral hand position');
put('lp', -0.11, 1.41, -0.49);
let state = sample();
assert(state.lx > 0.8 && state.ly < -0.8 && state.vertical > 0.7,
  'left pinch and palm movement form a three-axis virtual joystick');
put('li', -0.16, 1.3, -0.35);
state = sample();
assert.equal(state.lx, 0);
assert.equal(state.ly, 0);
assert.equal(state.vertical, 0, 'release stops in the same frame');
put('li', -0.23, 1.3, -0.35);
assert.equal(sample().ly, 0, 'new pinch recenters the joystick');
positions.delete('lp');
assert.equal(sample().ly, 0, 'lost palm tracking stops motion');

put('ri', 0.21, 1.3, -0.35);
assert(sample().rightPinch);
put('ri', 0.29, 1.3, -0.35);
assert(!sample().rightPinch);
put('rm', 0.21, 1.3, -0.35);
assert(sample().middlePinch && !sample().rightPinch,
  'thumb-middle pinch is distinct from drawing');
put('rm', 0.31, 1.3, -0.35);
assert(!sample().middlePinch);
positions.delete('rt');
assert.equal(sample().rightSource, null, 'tracking loss cannot cast a partial spell');

put('rt', 0.21, 1.3, -0.35);
put('ri', 0.22, 1.3, -0.5);
put('rb', 0.22, 1.3, -0.43);
const scene = new T.Scene();
const rig = new T.Group();
rig.position.set(1, 0, 2);
const renderer = { xr: { getControllerGrip: () => new T.Group() } };
const wand = magicWand(renderer, rig, scene);
let profile;
const contact = { reset() {}, resolve(position, rotation, dt, nextProfile) {
  profile = nextProfile;
  return false;
} };
wand.update(frame, ref, rig, right, false, true, 0.03, contact);
assert(wand.tip.distanceTo(new T.Vector3(1.22, 1.3, 1.5)) < 1e-9,
  'the visible magic tip is exactly the tracked index fingertip');
assert(Math.abs(wand.butt.distanceTo(wand.tip) - 0.07) < 1e-9);
assert(profile[0][1] < 0.1, 'fish avoidance uses finger length, not wand length');
assert(scene.getObjectByName('魔法指尖').visible);
positions.delete('ri');
wand.update(frame, ref, rig, right, false, true, 0.03, contact);
assert.equal(wand.tip, null);
assert(!scene.getObjectByName('魔法指尖').visible);
console.log('PASS hand pinch joystick, release, tracking loss, middle pinch and fingertip wand');
