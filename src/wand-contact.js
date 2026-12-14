import * as T from 'three';
import { tipDistance } from './holly.js';

// Three overlapping capsules cover the carved butt, knots, shaft and tip.
// A contact moves the whole fish in the opposite direction. The tracked
// controller pose and all model scales remain unchanged.
const shaft = [[-0.069, 0.088, 0.027], [0.083, 0.19, 0.014], [0.185, tipDistance, 0.009]];
const axes = [new T.Vector3(1,0,0), new T.Vector3(0,1,0), new T.Vector3(0,0,1)];
const cache = new WeakMap();

function bounds(mesh) {
  const g = mesh.geometry, p = g.attributes.position;
  let entry = cache.get(g);
  if (entry?.version === p.version) return entry.boxes;
  // Include every triangle in a local box. Split the deforming ray wing
  // across its span and long bodies along X so gaps beside fins stay usable.
  const wing = !!g.attributes.skinPos;
  const swim = !!(g.attributes.beat || g.attributes.finMotion || mesh.name === 'shark');
  const split = wing || swim;
  const n = split ? 8 : 1;
  const boxes = entry?.boxes || Array.from({ length: n }, () => new T.Box3());
  for (const box of boxes) box.makeEmpty();
  if (!split) boxes[0].setFromBufferAttribute(p);
  else {
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    const idx = g.index?.array;
    for (let i = 0; i < (idx?.length || p.count); i += 3) {
      a.fromBufferAttribute(p, idx ? idx[i] : i);
      b.fromBufferAttribute(p, idx ? idx[i + 1] : i + 1);
      c.fromBufferAttribute(p, idx ? idx[i + 2] : i + 2);
      const u = wing ? a.z + b.z + c.z : a.x + b.x + c.x;
      const k = T.MathUtils.clamp(Math.floor((u / 3 + 0.5) * n), 0, n - 1);
      boxes[k].expandByPoint(a).expandByPoint(b).expandByPoint(c);
    }
  }
  // The swimming shaders bend tails and fins after CPU geometry is uploaded.
  for (const box of boxes) if (swim && !box.isEmpty()) {
    const tail = T.MathUtils.clamp((0.3 - box.min.x) / 0.8, 0, 1);
    const bend = (g.attributes.beat ? 0.12 : 0.35) * tail * tail + 0.012;
    box.expandByVector(new T.Vector3(0.012 + 1.55 * bend * bend, 0.052, bend + 0.056));
  }
  cache.set(g, { version: p.version, boxes });
  return boxes;
}

export function wandContact(roots) {
  const pool = [];
  let count = 0, initialized = false;
  const grip = new T.Vector3(), rotation = new T.Quaternion();
  const old = new T.Vector3(), oldQ = new T.Quaternion(), step = new T.Vector3();
  const direction = new T.Vector3(), mid = new T.Vector3(), local = new T.Vector3();
  const cross = new T.Vector3(), normal = new T.Vector3(), scale = new T.Vector3();
  const origin = new T.Vector3(), matrix = new T.Matrix4(), broad = new T.Box3();
  const half = new T.Vector3(), swept = new T.Box3(), sphere = new T.Sphere();
  const offset = new T.Vector3(), probe = new T.Vector3(), before = new T.Vector3();
  const inverse = new T.Matrix3(), states = new Map(), moved = [];
  let frame = 0;
  // Avoidance is a render offset. Restore the authored coordinates before
  // the next simulation tick so a detour never feeds back into the route.
  function restore() {
    for (const s of moved) {
      if (s.index < 0) s.root.position.copy(s.base);
      else {
        s.root.setMatrixAt(s.index, s.matrix);
        s.root.instanceMatrix.needsUpdate = true;
      }
    }
    moved.length = 0;
  }
  function collect(mesh, transform) {
    origin.setFromMatrixPosition(transform);
    if (!broad.containsPoint(origin)) return;
    const bound = mesh.geometry.boundingSphere;
    if (bound) {
      sphere.copy(bound).applyMatrix4(transform);
      if (swept.distanceToPoint(sphere.center) > sphere.radius + 0.85) return;
    }
    for (const box of bounds(mesh)) {
      if (box.isEmpty()) continue;
      const o = pool[count] ||= { center: new T.Vector3(), half: new T.Vector3(),
        q: new T.Quaternion(), inv: new T.Quaternion() };
      transform.decompose(o.center, o.q, scale);
      box.getCenter(o.center).applyMatrix4(transform);
      box.getSize(o.half).multiply(scale).multiplyScalar(0.5);
      if (swept.distanceToPoint(o.center) > o.half.length() + 1.2) continue;
      o.inv.copy(o.q).invert();
      count++;
    }
  }
  function visit(mesh) {
    if (mesh.isMesh) collect(mesh, mesh.matrixWorld);
  }
  // Separating axes for a segment against a box expanded by the local
  // shaft radius. Resolve the shallowest contact in world coordinates.
  function separate(o, from, to, radius) {
    mid.copy(grip).addScaledVector(direction, (from + to) / 2).sub(o.center);
    const length = (to - from) / 2;
    if (mid.lengthSq() > (o.half.length() + length + radius) ** 2) return false;
    mid.applyQuaternion(o.inv);
    local.copy(direction).applyQuaternion(o.inv).multiplyScalar(length);
    half.copy(o.half).addScalar(radius);
    let depth = Infinity;
    for (let i = 0; i < 6; i++) {
      const axis = i < 3 ? axes[i] : cross.crossVectors(axes[i - 3], local);
      if (axis.lengthSq() < 1e-12) continue;
      if (i >= 3) axis.normalize();
      const d = mid.dot(axis);
      const overlap = Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y +
        Math.abs(axis.z) * half.z + Math.abs(local.dot(axis)) - Math.abs(d);
      if (overlap <= 0) return false;
      if (overlap < depth) {
        depth = overlap;
        normal.copy(axis).multiplyScalar(d < 0 ? -1 : 1);
      }
    }
    grip.addScaledVector(normal.applyQuaternion(o.q), depth + 0.0004);
    return true;
  }
  function settle(padding) {
    for (let iteration = 0; iteration < 12; iteration++) {
      let hit = false;
      for (let j = 0; j < count; j++) {
        for (const [from, to, radius] of activeShaft)
          if (separate(pool[j], from, to, radius + padding)) hit = true;
      }
      if (!hit) return iteration;
    }
    return -1;
  }

  let steps, dt, touching, activeShaft = shaft;
  function avoid(root, index, q) {
    const key = index < 0 ? root : root.id + '/' + index;
    let state = states.get(key);
    if (!count && !state) return;
    if (state) offset.copy(state.shift).multiplyScalar(Math.exp(-3.3 * dt));
    else offset.set(0, 0, 0);
    // The separating-axis solver works in the fish's untranslated frame.
    // Subtract its correction from the fish offset, never from the real wand.
    for (let i = 1; i <= steps && count; i++) {
      probe.copy(old).addScaledVector(step, i);
      rotation.slerpQuaternions(oldQ, q, i / steps);
      direction.set(0, 0, -1).applyQuaternion(rotation);
      grip.subVectors(probe, offset);
      before.copy(grip);
      const corrections = settle(0);
      if (corrections) touching = true;
      if (corrections < 0) {
        // Clear concave gaps between overlapping fins and body boxes.
        for (let shift = 0.04; shift <= 4; shift += 0.04) {
          grip.copy(before).addScaledVector(direction, shift);
          if (settle(0) >= 0) break;
        }
      }
      offset.subVectors(probe, grip);
      if (i === steps) {
        // Start easing away before contact. Curious clownfish can get close
        // enough to tap the tip and blow bubbles.
        before.copy(grip);
        const margin = root.userData.curious ? 0.012 : 0.105;
        if (settle(margin) > 0) {
          grip.lerp(before, Math.exp(-8 * dt));
          settle(0);
          offset.subVectors(probe, grip);
        }
      }
    }
    if (offset.lengthSq() < 1e-9) { states.delete(key); return; }
    if (!state) {
      state = { root, index, shift: new T.Vector3(), base: new T.Vector3(), matrix: new T.Matrix4() };
      states.set(key, state);
    }
    state.frame = frame;
    state.shift.copy(offset);
    const parent = index < 0 ? root.parent : root;
    if (parent) offset.applyMatrix3(inverse.setFromMatrix4(parent.matrixWorld).invert());
    if (index < 0) {
      state.base.copy(root.position);
      root.position.add(offset);
    } else {
      root.getMatrixAt(index, state.matrix);
      origin.setFromMatrixPosition(state.matrix).add(offset);
      root.setMatrixAt(index, matrix.copy(state.matrix).setPosition(origin));
      root.instanceMatrix.needsUpdate = true;
    }
    moved.push(state);
  }
  function resolve(target, q, delta = 1 / 60, profile = shaft) {
    restore();
    activeShaft = profile;
    if (!initialized) { old.copy(target); oldQ.copy(q); initialized = true; }
    frame++;
    dt = delta;
    touching = false;
    swept.makeEmpty().expandByPoint(old).expandByPoint(target);
    broad.copy(swept).expandByScalar(3.5);
    const reach = Math.max(...profile.map(([, to]) => to));
    const travel = old.distanceTo(target) + reach * oldQ.angleTo(q);
    steps = Math.max(1, Math.ceil(travel / 0.008));
    step.subVectors(target, old).divideScalar(steps);
    for (const root of roots) {
      if (!root.visible || root.parent?.visible === false) continue;
      if (root.isInstancedMesh && root.boundingSphere) {
        root.updateWorldMatrix(true, false);
        if (!broad.intersectsSphere(sphere.copy(root.boundingSphere).applyMatrix4(root.matrixWorld))) continue;
      }
      root.updateWorldMatrix(true, true);
      if (root.isInstancedMesh) {
        for (let i = 0; i < root.count; i++) {
          count = 0;
          root.getMatrixAt(i, matrix);
          collect(root, matrix.premultiply(root.matrixWorld));
          avoid(root, i, q);
        }
      } else {
        count = 0;
        root.traverseVisible(visit);
        avoid(root, -1, q);
      }
    }
    for (const [key, s] of states) if (s.frame !== frame) states.delete(key);
    old.copy(target);
    oldQ.copy(q);
    return touching;
  }
  return { resolve, restore, reset() { restore(); states.clear(); initialized = false; } };
}
