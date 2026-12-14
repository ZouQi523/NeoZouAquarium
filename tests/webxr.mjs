import assert from 'node:assert/strict';
import * as T from 'three';
import { tunnelVR } from '../src/vr.js';
import { edge, walkSpeed } from '../src/walking.js';
import { radius } from '../src/walkway.js';
import { causticMap } from '../src/light.js';
import { clapDetector, diveDistance } from '../src/diving.js';
import { magicWand } from '../src/wand.js';
import { recognize, singleStrokeCross } from '../src/gestures.js';
import { spellLight } from '../src/spell.js';
import { wandContact } from '../src/wand-contact.js';

assert(!recognize(Array.from({ length: 41 }, (_, i) => new T.Vector3(i * 0.01, 0, 0))));
for (const [n, shape] of [[3, 'triangle'], [4, 'square'], [48, 'circle']]) {
  for (const sign of [-1, 1]) {
    const vertices = Array.from({ length: n }, (_, i) => new T.Vector3(
      0.24 * Math.cos(i * Math.PI * 2 / n), 0.21 * Math.sin(i * Math.PI * 2 / n), 0));
    const stroke = Array.from({ length: 66 }, (_, i) => {
      const t = n * (2.13 + sign * (i / 65) ** 1.25), k = Math.floor(t);
      const p = vertices[k % n].clone().lerp(vertices[(k + 1) % n], t - k);
      p.z += 0.008 * Math.sin(i * 0.7);
      return p.applyEuler(new T.Euler(0.48, -0.71, 0.93));
    });
    assert.equal(recognize(stroke.slice(0, 42)), null);
    const first = stroke.map((_, i) => recognize(stroke.slice(0, i + 1))).find(Boolean);
    assert.equal(first, shape, 'first live recognition must latch the correct shape');
  }
}

// Reproduce sparse, rounded strokes with tracking noise and a gap at release.
// Check the first recognition, since that is what the wand actually keeps.
{
  let seed = 55;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const [n, expected] of [[3, 'triangle'], [4, 'square'], [64, 'circle']]) {
    for (let trial = 0; trial < 200; trial++) {
      const steps = 16 + Math.floor(random() * 26), w = 0.15 + random() * 0.13;
      const h = w * (0.72 + random() * 0.58), start = random() * n;
      const sign = random() < 0.5 ? 1 : -1, extent = 0.88 + random() * 0.13;
      const vertex = i => new T.Vector3(w * Math.cos(i * 2 * Math.PI / n), h * Math.sin(i * 2 * Math.PI / n), 0);
      const raw = Array.from({ length: steps + 1 }, (_, i) => {
        const f = i / steps, t = start + sign * n * extent * f, j = Math.floor(t);
        return vertex(j).lerp(vertex(j + 1), t - j).add(new T.Vector3(
          (random() - 0.5) * 0.016, (random() - 0.5) * 0.016, 0.045 * Math.sin(f * 4) + 0.01 * random()));
      });
      const path = raw.map((p, i) => i && i < steps
        ? p.clone().multiplyScalar(0.5).addScaledVector(raw[i - 1], 0.25).addScaledVector(raw[i + 1], 0.25) : p);
      let shape = null;
      for (let i = 6; i <= path.length && !shape; i++) {
        const stroke = path.slice(0, i);
        shape = singleStrokeCross(stroke) ? 'cancel' : recognize(stroke, i === path.length);
      }
      assert.equal(shape, expected, expected + ' sample ' + trial);
    }
  }
}

// Both windings and very different hand movements must become the same
// metre-wide opening, stay in the world and fade only after the last fish.
for (const radius of [0.08, -0.82]) {
  const loop = Array.from({ length: 48 }, (_, i) => {
    const a = Math.sign(radius) * i * Math.PI / 24;
    return new T.Vector3(Math.abs(radius) * Math.cos(a), Math.abs(radius) * Math.sin(a), -0.7);
  });
  assert.equal(recognize([...loop, loop[0]]), 'circle');
  const scene = new T.Scene(), spell = spellLight(scene), portal = new T.Object3D();
  portal.position.set(2, 4, -1);
  portal.rotation.y = 0.8;
  spell.ready(loop, new T.Vector3());
  const ring = scene.getObjectByName('召鱼星光');
  assert(ring.visible);
  spell.open(portal, 52);
  spell.update(1.2);
  const pos = ring.children[0].geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    assert(Math.abs(Math.hypot(pos.getX(i), pos.getY(i)) - 0.5) < 0.005);
    assert(Math.abs(pos.getZ(i)) < 0.005);
  }
  spell.update(50);
  assert(ring.visible && ring.position.equals(portal.position));
  spell.update(3);
  assert(!ring.visible);
}

const clap = clapDetector();
assert.equal(clap.update({ x: -0.2, y: 0, z: 0 }, { x: 0.2, y: 0, z: 0 }, 1), false);
assert.equal(clap.update({ x: -0.045, y: 0, z: 0 }, { x: 0.045, y: 0, z: 0 }, 1.15), true);
assert.equal(clap.update({ x: -0.045, y: 0, z: 0 }, { x: 0.045, y: 0, z: 0 }, 1.2), false);
clap.reset();
assert.equal(clap.update(null, null, 2), false);

const xrTarget = { name: 'XR framebuffer' };
let currentTarget = xrTarget;
const offscreenRenderer = {
  getRenderTarget() { return currentTarget; },
  setRenderTarget(target) { currentTarget = target; },
  render() { assert.notEqual(currentTarget, xrTarget); },
};
causticMap(offscreenRenderer).update(1, false);
assert.equal(currentTarget, xrTarget, 'offscreen caustics must restore the XR framebuffer');

class Session extends EventTarget {
  inputSources = [];
  async end() { this.dispatchEvent(new Event('end')); }
}
const session = new Session();
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { xr: { async requestSession(mode, options) {
    assert.equal(mode, 'immersive-vr');
    assert.deepEqual(options, {});
    return session;
  } } },
});
const renderer = { xr: {
  enabled: false,
  isPresenting: false,
  setReferenceSpaceType(type) { assert.equal(type, 'local'); },
  async setSession() { this.isPresenting = true; },
  getReferenceSpace() { return {}; },
  getHand() { return new T.Group(); },
  getControllerGrip() { return new T.Group(); },
} };
const scene = new T.Scene();
const camera = new T.PerspectiveCamera();
const wandRig = new T.Group();
const wand = magicWand(renderer, wandRig, scene);
const wandSpace = {};
const wandInput = { handedness: 'right', gripSpace: wandSpace };
const wandPosition = { x: 0, y: 0, z: 0 };
const wandFrame = { getPose() { return { transform: { position: wandPosition, orientation: { x: 0, y: 0, z: 0, w: 1 } } }; } };
{
  const fish = new T.Mesh(new T.BoxGeometry(0.04, 0.12, 0.035));
  const contact = wandContact([fish]), q = new T.Quaternion();
  const grip = new T.Vector3();
  // A fast lateral swing crosses a narrow fish between frames. Neither the
  // handle nor the shaft can pass through even when the tip misses entirely.
  for (const z of [0.05, -0.17, -0.36]) {
    fish.position.set(0, 0, z);
    contact.reset();
    contact.resolve(grip.set(-0.4, 0, 0), q);
    assert(contact.resolve(grip.set(0.4, 0, 0), q));
    assert.equal(grip.x, 0.4);
    assert(fish.position.x > 0.42, 'fish yields to the sweep at ' + z);
    contact.restore();
    assert.equal(fish.position.x, 0, 'avoidance must not overwrite the simulation path');
    for (let i = 0; i < 80; i++) contact.resolve(grip.set(0, 1, 0), q, 0.05);
    assert(fish.position.x < 0.001, 'fish returns smoothly when the wand leaves');
  }
  // A rotated school instance moves while the physical and visible tips agree.
  const school = new T.InstancedMesh(fish.geometry, fish.material, 1);
  school.setMatrixAt(0, new T.Matrix4().makeScale(1.5, 1.5, 1.5));
  school.position.set(0, 0, -0.39);
  school.rotation.y = 0.3;
  school.computeBoundingSphere();
  const collision = wandContact([school]);
  const gripNode = wandRig.children[0];
  gripNode.dispatchEvent({ type: 'connected', data: wandInput });
  wand.update(wandFrame, {}, wandRig, wandInput, false, true, 0.03, collision);
  assert(wand.touching);
  assert(Math.abs(wand.butt.distanceTo(wand.tip) - 0.439) < 1e-6);
  assert(gripNode.children[0].children[1].getWorldPosition(new T.Vector3()).distanceTo(wand.tip) < 1e-6);
  assert.equal(wand.tip.z, -0.37);
  const displaced = new T.Matrix4();
  school.getMatrixAt(0, displaced);
  assert(new T.Vector3().setFromMatrixPosition(displaced).length() > 0.01);
  assert(Math.abs(new T.Vector3().setFromMatrixScale(displaced).x - 1.5) < 1e-6);
  collision.restore();
}
function stroke(vertices, steps = 5) {
  for (let i = 1; i < vertices.length; i++) {
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      wandPosition.x = T.MathUtils.lerp(vertices[i - 1][0], vertices[i][0], t);
      wandPosition.y = T.MathUtils.lerp(vertices[i - 1][1], vertices[i][1], t);
      wandPosition.z = 0.023 * Math.sin(2 * t + i);
      wand.update(wandFrame, {}, wandRig, wandInput, true, true, 0.06);
    }
  }
  return wand.update(wandFrame, {}, wandRig, wandInput, false, true, 0.06);
}
const tl = [-0.23, 0.17], tr = [0.22, 0.17], bl = [-0.23, -0.16], br = [0.22, -0.16];
assert.equal(stroke([bl, [-0.09, 0.24], br, [-0.14, -0.16]], 3), 'triangle');
assert.equal(stroke([tl, tr, br, bl, [-0.22, 0.06]], 3), 'square');
assert.equal(stroke([tl, br, tr, bl]), 'cancel');
const crossLight = scene.getObjectByName('解除魔法');
assert(crossLight.visible);
assert.equal(stroke([bl, tr]), false);
assert.equal(stroke([tl, br]), 'cancel');
assert(crossLight.visible);
wand.update(wandFrame, {}, wandRig, wandInput, false, true, 0.7);
assert(!crossLight.visible);
assert.equal(stroke([tl, br]), false);
wand.update(wandFrame, {}, wandRig, wandInput, false, true, 3);
assert.equal(stroke([bl, tr]), false, 'expired first stroke must not cancel');
wand.clear();
wandPosition.z = 0;
for (let i = 0; i <= 40; i++) {
  wandPosition.x = 0.26 * Math.cos(i * Math.PI / 20);
  wandPosition.y = 0.26 * Math.sin(i * Math.PI / 20);
  wand.update(wandFrame, {}, wandRig, wandInput, true, true, 0.03);
}
assert(wand.ready, 'the success cue appears before release');
wandPosition.x += 0.45;
wand.update(wandFrame, {}, wandRig, wandInput, true, true, 0.03);
assert(wand.ready, 'extra wrist motion cannot undo the gold cue');
assert(wand.update(wandFrame, {}, wandRig, wandInput, false, true, 0.03));
assert(!wand.update(wandFrame, {}, wandRig, wandInput, false, true, 0.03));
assert(!wand.ready);
const person = { distance: 0, offset: 0, steps: 0 };
let resizeCount = 0;
const reset = () => Object.assign(person, { distance: 0, offset: 0, steps: 0 });
const vr = tunnelVR(renderer, scene, camera, person, reset, () => resizeCount++, () => {});
const left = { axes: [0, 0, 0, -1], buttons: [] };
const right = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 6 }, () => ({ pressed: false })) };
session.inputSources = [
  { handedness: 'left', gamepad: left },
  { handedness: 'right', gamepad: right },
];
const pose = { transform: {
  position: { x: 0, y: 1.58, z: 0 },
  orientation: { x: 0, y: 0, z: 0, w: 1 },
} };
const frame = { getViewerPose() { return pose; } };
await vr.enter();
assert(vr.active && renderer.xr.enabled);
assert.equal(camera.parent?.type, 'Group');
session.inputSources = [{ handedness: 'right', gamepad: right }];
right.axes[3] = -1;
vr.update(1, frame);
assert(person.steps > 0, 'right stick moves when only the right controller is active');
right.axes[3] = 0;
reset();
session.inputSources = [
  { handedness: 'left', gamepad: left },
  { handedness: 'right', gamepad: right },
];
vr.update(1, frame);
assert(Math.abs(person.distance - walkSpeed) < 1e-6);
assert(Math.abs(vr.head.position.y - 1.58) < 1e-6);
left.axes[3] = 0;
const stopped = person.steps;
vr.update(1, frame);
assert.equal(person.steps, stopped);
right.axes[2] = 1;
vr.update(0, frame);
const turned = camera.parent.rotation.y;
vr.update(0, frame);
assert.equal(camera.parent.rotation.y, turned);
left.axes[3] = -1;
vr.update(0.5, frame);
assert(person.offset < 0, 'movement follows the snapped view');
left.axes[3] = 0;
right.axes[2] = 0;
vr.update(0, frame);
right.axes[2] = 1;
vr.update(0, frame);
assert.notEqual(camera.parent.rotation.y, turned);
right.axes[2] = 0;
right.buttons[3].pressed = true;
vr.update(0, frame);
assert.equal(person.distance, 0);
right.buttons[3].pressed = false;
left.axes[2] = -1;
vr.update(10, frame);
assert(Math.abs(person.offset) <= edge);
assert(Math.abs(Math.hypot(vr.head.position.x, vr.head.position.z) - radius) <= edge + 1e-6);
right.buttons[5].pressed = true;
vr.update(0, frame);
assert(!vr.active);
assert.equal(camera.parent, null);
assert.equal(resizeCount, 1);
right.buttons[5].pressed = false;
const dive = {
  active: false,
  position: new T.Vector3(17, 3, 0),
  near: () => true,
  enter() { this.active = true; },
  leave() { this.active = false; },
  constrain: (p) => p,
  update() {},
  ready(loop) { assert(loop.length >= 12); this.cues++; },
  cast(shape, head, forward) { assert.equal(shape, 'circle'); assert(head.isVector3 && forward.isVector3); this.casts++; },
  riding: false, advanceRide() {}, setWand() {}, dismount() { this.riding = false; },
  cues: 0, casts: 0, claps: 0,
  summon() { this.claps++; },
};
const divingVR = tunnelVR(renderer, scene, camera, person, reset, () => {}, () => {}, dive);
await divingVR.enter();
session.inputSources = [{ handedness: 'right', gamepad: right }];
divingVR.update(0, frame);
right.buttons[0].pressed = true;
divingVR.update(0, frame);
assert(divingVR.diving, 'trigger near the dock enters the dive');
right.buttons[0].pressed = false;
right.buttons[3].pressed = false;
divingVR.update(0, frame);
session.inputSources[0].gripSpace = wandSpace;
const tracked = { ...frame, ...wandFrame };
const tick = () => { divingVR.update(0.03, tracked); divingVR.interact(0.03, tracked); };
right.buttons[0].pressed = true;
for (let i = 0; i <= 40; i++) {
  wandPosition.x = 0.22 * Math.cos(i * Math.PI / 20);
  wandPosition.y = 0.22 * Math.sin(i * Math.PI / 20);
  tick();
}
assert.equal(dive.cues, 1);
assert.equal(dive.casts, 0);
right.buttons[0].pressed = false;
tick();
assert.equal(dive.casts, 1);
session.inputSources = ['left', 'right'].map(handedness => ({
  handedness, hand: new Map([['middle-finger-phalanx-proximal', handedness]]),
}));
let spread = 0.22;
tracked.getJointPose = side => ({ transform: { position: { x: side === 'left' ? -spread : spread, y: 0, z: -0.5 } } });
tick();
spread = 0.04;
tick();
assert.equal(dive.claps, 1);
session.inputSources = [{ handedness: 'right', gamepad: right }];
assert(divingVR.diving);
dive.riding = true;
right.axes[3] = -1;
right.buttons[3].pressed = true;
divingVR.update(0.1, frame);
assert(dive.riding && divingVR.diving, 'stick movement and reset must not dismount');
right.axes[3] = 0;
right.buttons[3].pressed = false;
right.buttons[5].pressed = true;
divingVR.update(0.1, frame);
divingVR.update(0.1, frame);
assert(!dive.riding && divingVR.diving && divingVR.active, 'holding B dismounts once without exiting VR');
right.buttons[5].pressed = false;
divingVR.update(0, frame);
right.buttons[3].pressed = true;
divingVR.update(0, frame);
assert(!divingVR.diving, 'stick press returns to the tunnel');
assert.equal(person.distance, diveDistance);
await divingVR.exit();
const handPositions = new Map([
  ['lp', { x: -0.24, y: 1.3, z: -0.4 }],
  ['lt', { x: -0.25, y: 1.3, z: -0.4 }],
  ['li', { x: -0.16, y: 1.3, z: -0.4 }],
  ['rp', { x: 0.24, y: 1.3, z: -0.4 }],
  ['rt', { x: 0.24, y: 1.3, z: -0.4 }],
  ['ri', { x: 0.33, y: 1.3, z: -0.4 }],
  ['rb', { x: 0.33, y: 1.3, z: -0.33 }],
  ['rm', { x: 0.33, y: 1.3, z: -0.4 }],
]);
const handSource = (handedness, entries) => ({ handedness,
  gamepad: { axes: [0, 0, 0, 0], buttons: [] }, hand: new Map(entries) });
session.inputSources = [
  handSource('left', [['middle-finger-phalanx-proximal', 'lp'], ['thumb-tip', 'lt'], ['index-finger-tip', 'li']]),
  handSource('right', [['middle-finger-phalanx-proximal', 'rp'], ['thumb-tip', 'rt'],
    ['index-finger-tip', 'ri'], ['index-finger-phalanx-proximal', 'rb'], ['middle-finger-tip', 'rm']]),
];
const handFrame = { getViewerPose: frame.getViewerPose,
  getJointPose(space) {
    const position = handPositions.get(space);
    return position ? { transform: { position } } : null;
  },
};
reset();
const handVR = tunnelVR(renderer, scene, camera, person, reset, () => {}, () => {}, dive);
await handVR.enter();
handVR.update(0, handFrame);
assert(handVR.handMode, 'no gamepad enables hand mode');
handPositions.set('li', { x: -0.235, y: 1.3, z: -0.4 });
handVR.update(0, handFrame);
handPositions.set('lp', { x: -0.24, y: 1.3, z: -0.54 });
handVR.update(1, handFrame);
assert(person.steps > 0, 'left pinch and palm displacement move the player');
handPositions.set('li', { x: -0.16, y: 1.3, z: -0.4 });
const handSteps = person.steps;
handVR.update(1, handFrame);
assert.equal(person.steps, handSteps, 'release stops the player');
handPositions.set('ri', { x: 0.25, y: 1.3, z: -0.4 });
handVR.update(0.03, handFrame);
handVR.interact(0.03, handFrame);
assert(handVR.diving && handVR.tip, 'right pinch enters the dive and tracks the index fingertip');
assert.equal(handVR.handCount, 2);
handPositions.set('ri', { x: 0.33, y: 1.3, z: -0.4 });
handPositions.set('rm', { x: 0.25, y: 1.3, z: -0.4 });
handVR.update(0.03, handFrame);
assert(!handVR.diving && handVR.active, 'right thumb-middle pinch returns from the dive');
await handVR.exit();
globalThis.XRHand = class {};
globalThis.XRFrame = class { getJointPose() {} };
const fallbackSession = new Session();
const requests = [];
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { xr: { async requestSession(mode, options) {
    requests.push(options);
    if (options?.optionalFeatures) throw Error('The specified session configuration is not supported.');
    return fallbackSession;
  } } },
});
const fallbackVR = tunnelVR(renderer, scene, camera, person, reset, () => {}, () => {});
await fallbackVR.enter();
assert(fallbackVR.active, 'basic VR session remains available when the hand feature is rejected');
assert.deepEqual(requests, [{ optionalFeatures: ['hand-tracking'] }, undefined]);
await fallbackVR.exit();
delete globalThis.XRHand;
delete globalThis.XRFrame;
console.log('PASS WebXR entry, head position, stick stop, snap turn, reset, bounds and exit');
