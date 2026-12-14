import * as T from 'three';
import { fingerWalkDetector } from './finger-walk.js';

const pinchStart = 0.028;
const pinchEnd = 0.044;
const middleStart = 0.03;
const middleEnd = 0.048;
const axis = (distance) => {
  const amount = Math.abs(distance);
  return amount < 0.025 ? 0 : Math.sign(distance) * Math.min(1, (amount - 0.025) / 0.11);
};

function joint(frame, reference, hand, name) {
  const space = hand?.get(name);
  const pose = space && frame.getJointPose(space, reference);
  return pose?.transform.position || null;
}

function pinched(wasPinched, a, b, start = pinchStart, end = pinchEnd) {
  if (!a || !b) return false;
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < (wasPinched ? end : start);
}

// A left-hand pinch holds a small, head-relative virtual joystick. Releasing
// the pinch or losing tracking stops motion in the same frame.
export function handControls() {
  let leftPinch = false, rightPinch = false, middlePinch = false;
  let anchor = null;
  const relative = new T.Vector3();
  const strides = fingerWalkDetector();
  function reset() {
    leftPinch = rightPinch = middlePinch = false;
    anchor = null;
    strides.reset();
  }
  function sample(frame, reference, sources, head, yaw, dt = 1 / 60) {
    if (typeof frame.getJointPose !== 'function') {
      reset();
      return { active: false, lx: 0, ly: 0, vertical: 0, rightPinch: false,
        middlePinch: false, fingerWalk: false, rightSource: null };
    }
    const hands = { left: null, right: null };
    for (const source of sources)
      if (source.hand && (source.handedness === 'left' || source.handedness === 'right'))
        hands[source.handedness] = source;
    const left = hands.left?.hand, right = hands.right?.hand;
    const leftThumb = joint(frame, reference, left, 'thumb-tip');
    const leftIndex = joint(frame, reference, left, 'index-finger-tip');
    const leftPalm = joint(frame, reference, left, 'middle-finger-phalanx-proximal') ||
      joint(frame, reference, left, 'wrist');
    const rightThumb = joint(frame, reference, right, 'thumb-tip');
    const rightIndex = joint(frame, reference, right, 'index-finger-tip');
    const rightMiddle = joint(frame, reference, right, 'middle-finger-tip');
    leftPinch = pinched(leftPinch, leftThumb, leftIndex) && !!leftPalm;
    rightPinch = pinched(rightPinch, rightThumb, rightIndex);
    let lx = 0, ly = 0, vertical = 0;
    if (leftPinch) {
      const dx = leftPalm.x - head.x, dz = leftPalm.z - head.z;
      relative.set(dx * Math.cos(yaw) + dz * Math.sin(yaw), leftPalm.y - head.y,
        dx * Math.sin(yaw) - dz * Math.cos(yaw));
      if (!anchor) anchor = relative.clone();
      lx = axis(relative.x - anchor.x);
      const forward = axis(relative.z - anchor.z);
      ly = forward ? -forward : 0;
      vertical = axis(relative.y - anchor.y);
    } else anchor = null;
    const observed = strides.update(frame, reference, hands.left, hands.right, dt);
    const stride = leftPinch || rightPinch
      ? (strides.reset(), { stance: false, rightPointing: observed.rightPointing, active: false })
      : observed;
    middlePinch = !!(!rightPinch && !stride.rightPointing && rightThumb && rightIndex &&
      Math.hypot(rightThumb.x - rightIndex.x, rightThumb.y - rightIndex.y, rightThumb.z - rightIndex.z) > 0.052 &&
      pinched(middlePinch, rightThumb, rightMiddle, middleStart, middleEnd));
    if (stride.active) {
      const speed = 0.82;
      lx = speed * (stride.x * Math.cos(yaw) + stride.z * Math.sin(yaw));
      ly = -speed * (stride.x * Math.sin(yaw) - stride.z * Math.cos(yaw));
    }
    return { active: !!(left || right), lx, ly, vertical, rightPinch,
      middlePinch, fingerWalk: stride.active, fingerWalkStance: stride.stance,
      rightSource: rightThumb && rightIndex ? hands.right : null,
      leftTracked: !!leftPalm, rightTracked: !!(rightThumb && rightIndex) };
  }
  return { sample, reset };
}
