import * as T from 'three';
import { hollyWand, tipDistance } from './holly.js';

import { recognize, straightStroke, crosses, singleStrokeCross } from './gestures.js';

export function magicWand(renderer, rig, scene) {
  const grips = [];
  const { group: wand, tip } = hollyWand();
  for (let i = 0; i < 4; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    const model = wand.clone();
    model.visible = false;
    grip.add(model);
    grip.addEventListener('connected', (event) => { model.userData.input = event.data; });
    grip.addEventListener('disconnected', () => { model.userData.input = null; model.visible = false; });
    rig.add(grip);
    grips.push(model);
  }
  const limit = 320;
  const trailPositions = new Float32Array(limit * 3);
  const trailGeometry = new T.BufferGeometry();
  trailGeometry.setAttribute('position', new T.BufferAttribute(trailPositions, 3));
  trailGeometry.setDrawRange(0, 0);
  const trail = new T.Line(trailGeometry, new T.LineBasicMaterial({ color: 0x94f9ff, transparent: true, opacity: 0.9, depthWrite: false }));
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  const local = new T.Vector3(), world = new T.Vector3(), orientation = new T.Quaternion();
  const butt = new T.Vector3(), gripWorld = new T.Vector3(), offset = new T.Vector3();
  const worldQ = new T.Quaternion();
  const firstTrail = new T.Line(trailGeometry.clone(), trail.material.clone());
  firstTrail.frustumCulled = firstTrail.visible = false;
  scene.add(firstTrail);
  // Keep both diagonals legible against a moving school, even when the
  // controller joins them in one stroke. Reuse the wand's star texture.
  const stars = new T.BufferAttribute(new Float32Array(128 * 3), 3);
  const crossLight = new T.Points(new T.BufferGeometry().setAttribute('position', stars),
    new T.PointsMaterial({ map: tip.material.map, color: 0xff3423, size: 0.052,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  crossLight.name = '解除魔法';
  crossLight.frustumCulled = crossLight.visible = false;
  scene.add(crossLight);
  const fingerGlow = new T.Sprite(tip.material.clone());
  fingerGlow.name = '魔法指尖';
  fingerGlow.scale.setScalar(0.065);
  fingerGlow.visible = false;
  scene.add(fingerGlow);
  function showCross(lines) {
    const p = new T.Vector3();
    for (let i = 0; i < stars.count; i++) {
      lines[i % 2].at(Math.floor(i / 2) / 63, p).applyQuaternion(rig.quaternion).add(rig.position);
      stars.setXYZ(i, p.x, p.y, p.z);
    }
    stars.needsUpdate = true;
    crossLight.material.opacity = 1;
    crossLight.visible = true;
  }
  let firstLine = null, remaining = 0, lastGesture = null;
  const points = [];
  const loop = [];
  let drawing = false, ready = null, seconds = 0, tracked = false, touching = false;
  let inputMode = null;
  const fingerAxis = new T.Vector3(0, 0, -1), fingerDirection = new T.Vector3();
  function resetStroke() {
    crossLight.visible = false;
    points.length = 0;
    drawing = false;
    ready = null;
    tip.material.color.set(0x90efff);
    fingerGlow.material.color.copy(tip.material.color);
    for (const model of grips) model.children[1].scale.setScalar(0.045);
    trail.material.color.set(0x94f9ff);
    seconds = 0;
    trail.visible = false;
    trailGeometry.setDrawRange(0, 0);
  }
  function clear() {
    resetStroke();
    fingerGlow.visible = false;
    firstLine = null;
    remaining = 0;
    firstTrail.visible = false;
  }
  function saveTrail() {
    const attr = firstTrail.geometry.attributes.position;
    attr.array.set(trailPositions);
    attr.needsUpdate = true;
    firstTrail.geometry.setDrawRange(0, points.length);
    firstTrail.visible = true;
    firstTrail.material.color.copy(trail.material.color);
  }
  function update(frame, reference, rig, input, pressed, active, dt, contact, cancelOnly = false) {
    if (!drawing && (remaining -= dt) <= 0) {
      firstLine = null;
      crossLight.visible = firstTrail.visible = trail.visible = false;
    }
    if (!drawing && crossLight.visible) crossLight.material.opacity = Math.min(1, remaining * 3);
    tracked = false;
    const mode = active && input ? (input.hand ? 'hand' : 'controller') : null;
    if (mode !== inputMode) {
      contact?.reset();
      clear();
      inputMode = mode;
    }
    for (const model of grips)
      model.visible = !!active && model.userData.input?.handedness === 'right' && !model.userData.input?.hand;
    if (!active || !input || (mode === 'hand'
      ? typeof frame.getJointPose !== 'function' : typeof frame.getPose !== 'function')) {
      contact?.reset();
      touching = false;
      clear();
      return false;
    }
    if (mode === 'hand') {
      const finger = input.hand;
      const tipJoint = finger.get('index-finger-tip');
      const baseJoint = finger.get('index-finger-phalanx-proximal') || finger.get('index-finger-metacarpal');
      const tipPose = tipJoint && frame.getJointPose(tipJoint, reference);
      const basePose = baseJoint && frame.getJointPose(baseJoint, reference);
      if (!tipPose || !basePose) {
        contact?.reset();
        touching = false;
        clear();
        return false;
      }
      local.copy(tipPose.transform.position);
      gripWorld.copy(basePose.transform.position).applyQuaternion(rig.quaternion).add(rig.position);
      world.copy(local).applyQuaternion(rig.quaternion).add(rig.position);
      butt.copy(gripWorld);
      fingerDirection.subVectors(world, butt);
      const length = fingerDirection.length();
      if (length > 0.015) {
        worldQ.setFromUnitVectors(fingerAxis, fingerDirection.divideScalar(length));
        touching = contact?.resolve(butt, worldQ, dt, [[0, length, 0.017]]) || false;
      } else touching = false;
      fingerGlow.position.copy(world);
      fingerGlow.visible = true;
    } else {
      fingerGlow.visible = false;
      const space = input.gripSpace || input.targetRaySpace;
      const pose = space && frame.getPose(space, reference);
      if (!pose) {
        contact?.reset();
        touching = false;
        clear();
        return false;
      }
      local.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
      orientation.copy(pose.transform.orientation);
      gripWorld.copy(local).applyQuaternion(rig.quaternion).add(rig.position);
      worldQ.multiplyQuaternions(rig.quaternion, orientation);
      const hit = contact?.resolve(gripWorld, worldQ, dt) || false;
      if (hit && !touching)
        input.gamepad?.hapticActuators?.[0]?.pulse?.(0.22, 35)?.catch(() => {});
      touching = hit;
      world.set(0, 0, -tipDistance).applyQuaternion(worldQ).add(gripWorld);
      butt.set(0, 0, 0.069).applyQuaternion(worldQ).add(gripWorld);
      local.add(offset.set(0, 0, -tipDistance).applyQuaternion(orientation));
    }
    tracked = true;
    fingerGlow.material.color.copy(tip.material.color);
    if (pressed && !drawing) {
      resetStroke();
      if (!firstLine) firstTrail.visible = false;
      drawing = true;
      for (const model of grips) model.children[1].scale.setScalar(0.074);
    }
    if (!drawing) return false;
    seconds += dt;
    if (!ready) {
      if (seconds > 8 || points.length >= limit) { clear(); return false; }
      const moved = !points.length || points.at(-1).distanceToSquared(local) > 0.009 ** 2;
      if (moved) {
        world.toArray(trailPositions, points.length * 3);
        points.push(local.clone());
        trailGeometry.attributes.position.needsUpdate = true;
        trailGeometry.setDrawRange(0, points.length);
        trail.visible = true;
      }
      if (moved || !pressed) {
        const second = firstLine && straightStroke(points);
        const cancel = crosses(firstLine, second) ? [firstLine, second] : singleStrokeCross(points);
        if (cancel) showCross(cancel);
        ready = cancel ? 'cancel' : cancelOnly ? null : recognize(points, !pressed);
      }
      if (ready) {
        loop.length = 0;
        for (let j = 0; j < points.length; j++) loop.push(new T.Vector3().fromArray(trailPositions, j * 3));
        const color = { circle: 0xffda51, triangle: 0x59ffad, square: 0xc39aff, cancel: 0xff695e }[ready];
        tip.material.color.set(color);
        fingerGlow.material.color.copy(tip.material.color);
        trail.material.color.set(color);
        firstTrail.material.color.set(color);
        if (ready !== 'cancel') firstTrail.visible = false;
        for (const model of grips) model.children[1].scale.setScalar(0.115);
        input.gamepad?.hapticActuators?.[0]?.pulse?.(0.35, 75)?.catch(() => {});
      }
    }
    if (pressed) return false;
    const shape = ready;
    lastGesture = { shape, samples: points.length, gap: points.length ? points[0].distanceTo(points.at(-1)) : 0 };
    firstLine = shape ? null : straightStroke(points);
    if (firstLine) {
      saveTrail();
      remaining = 2.5;
      resetStroke();
    } else if (shape === 'cancel') {
      // Leave the red crossing strokes visible briefly after cancellation.
      remaining = 0.65;
      drawing = false;
      ready = null;
      points.length = 0;
      tip.material.color.set(0x90efff);
      for (const model of grips) model.children[1].scale.setScalar(0.045);
    } else clear();
    return shape || false;
  }
  return { update, clear, loop, get tip() { return tracked ? world : null; }, get butt() { return tracked ? butt : null; },
    get touching() { return touching; }, get lastGesture() { return lastGesture; },
    get ready() { return ready; }, get drawing() { return drawing; }, get points() { return points.length; } };
}
