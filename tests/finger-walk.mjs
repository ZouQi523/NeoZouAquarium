import assert from 'node:assert/strict';
import * as T from 'three';
import { handControls } from '../src/hand-controls.js';

const positions = new Map();
const hand = (side) => ({ handedness: side, hand: new Map([
  ['middle-finger-phalanx-proximal', side + 'p'],
  ['index-finger-phalanx-proximal', side + 'b'],
  ['index-finger-tip', side + 'i'],
  ['thumb-tip', side + 't'],
  ['middle-finger-tip', side + 'm'],
  ['ring-finger-tip', side + 'r'],
  ['pinky-finger-tip', side + 'l'],
]) });
const sources = [hand('L'), hand('R')];
sources[0].handedness = 'left';
sources[1].handedness = 'right';
const put = (name, x, y, z) => positions.set(name, { x, y, z });
for (const [side, x, spread] of [['L', -0.2, -0.05], ['R', 0.2, 0.05]]) {
  put(side + 'p', x, 1.2, -0.35);
  put(side + 'b', x, 1.2, -0.42);
  put(side + 'i', x + spread, 1.2, -0.52);
  put(side + 't', x - 0.04, 1.2, -0.32);
  put(side + 'm', x + 0.01, 1.2, -0.36);
  put(side + 'r', x, 1.2, -0.37);
  put(side + 'l', x - 0.01, 1.2, -0.36);
}
const frame = { getJointPose(space) {
  const position = positions.get(space);
  return position ? { transform: { position } } : null;
} };
const controls = handControls();
const head = new T.Vector3(0, 1.6, 0);
const tick = (diff = 0, yaw = 0, dt = 0.1) => {
  if (positions.has('Li')) positions.get('Li').y = 1.2 + diff / 2;
  if (positions.has('Ri')) positions.get('Ri').y = 1.2 - diff / 2;
  return controls.sample(frame, {}, sources, head, yaw, dt);
};
let state = tick();
assert(state.fingerWalkStance && !state.fingerWalk, 'pointing fists alone do not move');
put('Rt', 0.22, 1.2, -0.36);
state = tick();
assert(!state.middlePinch, 'a pointing fist cannot trigger the thumb-middle return gesture');
state = tick(0.06);
assert(!state.fingerWalk, 'one swing cannot move');
tick(0);
state = tick(-0.06);
assert(!state.fingerWalk, 'one alternating step is not enough');
tick(0);
state = tick(0.06);
assert(state.fingerWalk && state.ly < -0.6 && Math.abs(state.lx) < 0.12,
  'alternating index fingers move along the V bisector');
state = tick(-0.06, Math.PI / 2);
assert(state.fingerWalk && state.lx < -0.6 && Math.abs(state.ly) < 0.12,
  'the finger direction remains in the world when the head turns');
for (const [side, x, z] of [['L', -0.09, -0.47], ['R', 0.31, -0.37]])
  put(side + 'i', x, 1.2, z);
for (const diff of [-0.06, 0.06, -0.06, 0.06, -0.06, 0.06]) state = tick(diff);
assert(state.fingerWalk && state.lx > 0.6 && Math.abs(state.ly) < 0.25,
  'turning the V to the right turns travel without turning the head');
for (let i = 0; i < 6; i++) state = tick(0.06);
assert(!state.fingerWalk && state.lx === 0 && state.ly === 0,
  'motion stops shortly after the shaking stops');
for (const diff of [-0.06, 0, 0.06, 0, -0.06, 0, 0.06]) state = tick(diff);
assert(state.fingerWalk, 'stepping can restart after a pause');
put('Lm', -0.2, 1.2, -0.49);
state = tick(-0.06);
assert(!state.fingerWalkStance && !state.fingerWalk,
  'extending another finger cancels the gesture immediately');
put('Lm', -0.19, 1.2, -0.36);
positions.delete('Ri');
state = tick(0);
assert(!state.fingerWalk && state.ly === 0, 'lost hand tracking stops movement');
console.log('PASS two pointing fists, alternating steps, angle-bisector direction and stop');
