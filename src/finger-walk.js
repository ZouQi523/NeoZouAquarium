// Two index fingers form a V. Alternating their vertical motion acts like
// stepping, while the horizontal angle bisector gives the travel direction.
const swingThreshold = 0.027;
const stopDelay = 0.48;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function joint(frame, reference, hand, name) {
  const space = hand?.get(name);
  return space && frame.getJointPose(space, reference)?.transform.position;
}

function pointingFist(frame, reference, hand) {
  const palm = joint(frame, reference, hand, 'middle-finger-phalanx-proximal');
  const base = joint(frame, reference, hand, 'index-finger-phalanx-proximal');
  const tip = joint(frame, reference, hand, 'index-finger-tip');
  const middle = joint(frame, reference, hand, 'middle-finger-tip');
  const ring = joint(frame, reference, hand, 'ring-finger-tip');
  const little = joint(frame, reference, hand, 'pinky-finger-tip');
  if (!palm || !base || !tip || !middle || !ring || !little) return null;
  const extension = distance(base, tip), reach = distance(palm, tip);
  if (extension < 0.055 || reach < 0.085) return null;
  const curlLimit = Math.min(0.095, reach * 0.78);
  if ([middle, ring, little].some(finger => distance(palm, finger) >= curlLimit)) return null;
  const x = tip.x - base.x, z = tip.z - base.z;
  const horizontal = Math.hypot(x, z);
  if (horizontal < 0.043) return null;
  return { tip, x: x / horizontal, z: z / horizontal };
}

export function fingerWalkDetector() {
  let time = 0, baseline = null, filtered = 0, phase = 0;
  let lastSwitch = -Infinity, switches = 0, active = false;
  let headingX = 0, headingZ = 0;
  function reset() {
    time = 0;
    baseline = null;
    phase = 0;
    lastSwitch = -Infinity;
    switches = 0;
    active = false;
    headingX = headingZ = 0;
  }
  function update(frame, reference, left, right, dt) {
    const a = pointingFist(frame, reference, left?.hand);
    const b = pointingFist(frame, reference, right?.hand);
    if (!a || !b || a.x * b.x + a.z * b.z < -0.25) {
      reset();
      return { stance: false, rightPointing: !!b, active: false, x: 0, z: 0 };
    }
    const x = a.x + b.x, z = a.z + b.z, length = Math.hypot(x, z);
    if (length < 0.1) {
      reset();
      return { stance: false, rightPointing: !!b, active: false, x: 0, z: 0 };
    }
    const targetX = x / length, targetZ = z / length;
    if (!headingX && !headingZ) { headingX = targetX; headingZ = targetZ; }
    else {
      headingX = headingX * 0.7 + targetX * 0.3;
      headingZ = headingZ * 0.7 + targetZ * 0.3;
      const n = Math.hypot(headingX, headingZ);
      headingX /= n; headingZ /= n;
    }
    time += Math.max(0, Math.min(dt, 0.15));
    const difference = a.tip.y - b.tip.y;
    if (baseline === null) baseline = filtered = difference;
    filtered += (difference - filtered) * Math.min(1, dt * 18);
    let swing = filtered - baseline;
    if (!active && !phase && Math.abs(swing) > 0.09) {
      baseline = (baseline + filtered) / 2;
      swing = filtered - baseline;
    }
    const nextPhase = swing > swingThreshold ? 1 : swing < -swingThreshold ? -1 : 0;
    if (nextPhase && nextPhase !== phase) {
      if (phase && time - lastSwitch >= 0.09 && time - lastSwitch <= 0.72) switches++;
      else switches = 0;
      phase = nextPhase;
      lastSwitch = time;
      if (switches >= 2) active = true;
    }
    if (time - lastSwitch > stopDelay) {
      active = false;
      switches = 0;
      phase = 0;
      baseline = filtered;
    }
    return { stance: true, rightPointing: true, active,
      x: active ? headingX : 0, z: active ? headingZ : 0 };
  }
  return { update, reset };
}
