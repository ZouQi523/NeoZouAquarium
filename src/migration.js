import * as T from 'three';
import { lengthM } from './sizes.js';
import { metresPerUnit } from './dimensions.js';
import { radius as R } from './walkway.js';
import { turtle, eagleRay, schoolingBody, swimmingMaterial } from './pelagic.js';
const { sin, cos, PI, hypot } = Math,
  tau = 2 * PI;
const tmp = new T.Object3D(),
  p = new T.Vector3(),
  q = p.clone(),
  v = p.clone(),
  delta = p.clone();
function ring(out, a, r, y) {
  return out.set(r * cos(a), y, r * sin(a));
}
function face(obj, d, bank) {
  obj.rotation.set(bank, -Math.atan2(d.z, d.x), Math.atan2(d.y, hypot(d.x, d.z)), 'YZX');
}
export function migration(parent, clock, tunnel) {
  const root = new T.Group();
  root.name = '远洋鱼群与海龟';
  parent.add(root);
  const unit = tunnel ? 1 : metresPerUnit;
  root.scale.setScalar(1 / unit);
  let seed = 76145;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const animals = [],
    schools = [],
    geometry = {},
    material = swimmingMaterial(clock);
  function solo(type, f, path, phase) {
    const m = type === 'turtle' ? turtle() : eagleRay(),
      size = lengthM(type, f);
    m.group.scale.setScalar(size);
    root.add(m.group);
    animals.push({ ...m, type, size, path, phase });
  }
  if (tunnel) {
    for (let i = 0; i < 5; i++)
      solo(
        'turtle',
        [0.95, 0.35, 0.67, 0, 1][i],
        (t, out) => {
          const h = 0.118 * t + i * 2.62 - 1.12,
            a = 0.67 + (i * tau) / 5 - 0.024 * t + 0.067 * sin(0.4 * t + i);
          const s = sin(h);
          return ring(out, a, R + 4.1 * s, 4.43 + 0.18 * sin(0.39 * t + i) - 1.58 * s ** 4);
        },
        i * 3.7,
      );
    for (let i = 0; i < 4; i++)
      solo(
        'eagleRay',
        [0.88, 0, 0.49, 1][i],
        (t, out) => {
          const h = 0.153 * t + i * 2.12 + 0.57,
            a = 0.69 + (i * tau) / 4 + 0.041 * t + 0.035 * sin(0.31 * t);
          return ring(out, a, R + 4.8 * sin(h), 5.48 + 0.18 * cos(0.32 * t + i) - 0.74 * sin(h) ** 4);
        },
        i * 2.1,
      );
  } else {
    solo(
      'turtle',
      0.55,
      (t, o) => {
        const a = 0.102 * t + 1.06;
        return o.set(4.36 * cos(a), 2.63 + 0.24 * sin(a * 3), 1.04 + 0.78 * sin(a));
      },
      0.7,
    );
    solo(
      'eagleRay',
      0,
      (t, o) => {
        const a = 0.19 * t + 2.49;
        return o.set(3.59 * cos(a), 4.26 + 0.085 * sin(3 * a), 1.39 * sin(a));
      },
      2,
    );
  }
  // A school follows a common continuous path. Longitudinal lag carries turns
  // through the group. Sample a tapered cloud with minimum spacing in 3D.
  function batch(type, count, path, speed, width, height, depth) {
    const big = type === 'trevally',
      members = [],
      beats = [];
    const g = (geometry[type] ??= schoolingBody(type)).clone();
    const m = new T.InstancedMesh(g, material, count);
    m.name = { trevally: '牛港鲹', fusilier: '黄蓝背乌尾鮗', scad: '脂眼凹肩鲹' }[type];
    root.add(m);
    for (let i = 0; i < count; i++) {
      let x, y, z;
      for (let k = 0; ; k++) {
        x = random() * 2 - 1;
        y = random() * 2 - 1;
        z = random() * 2 - 1;
        if (x * x + y * y + z * z > 1) continue;
        x *= width;
        y *= height;
        z *= depth;
        if (
          k >= 600 ||
          members.every(
            (f) =>
              ((x - f.x) / (big ? 1.17 : 0.326)) ** 2 +
                ((y - f.y) / (big ? 0.54 : 0.156)) ** 2 +
                ((z - f.z) / (big ? 0.5 : 0.182)) ** 2 >
              1,
          )
        )
          break;
      }
      const phase = random() * tau,
        size = lengthM(type, random());
      members.push({ x, y, z, phase, size, position: new T.Vector3() });
      beats.push(phase, big ? 4.5 + random() * 1.7 : 8.4 + random() * 4.5);
      m.setColorAt(
        i,
        new T.Color().setRGB(0.87 + 0.28 * random(), 0.91 + 0.17 * random(), 0.89 + 0.23 * random()),
      );
    }
    g.setAttribute('beat', new T.InstancedBufferAttribute(new Float32Array(beats), 2));
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.boundingSphere = new T.Sphere(new T.Vector3(), width * 1.7 + depth + 3);
    schools.push({ m, members, type, path, speed, phase: random() * tau });
  }
  if (tunnel) {
    // Counter-moving schools on both flanks, with a third layer crossing the vault.
    for (let i = 0; i < 18; i++) {
      const side = i % 2 ? 1 : -1,
        r = R + side * 4.36,
        speed = 0.53 + 0.19 * sin(i * 1.4),
        sign = side;
      batch(
        i % 3 === 1 ? 'scad' : 'fusilier',
        45 + (i % 4) * 7,
        (t, o) => {
          const h = 0.39 * t + i * 2.4;
          return ring(
            o,
            0.52 + (i * tau) / 18 + (sign * speed * t) / r,
            r + 0.36 * sin(h),
            2.88 + 0.58 * sin(0.27 * t + i * 1.7) + 0.25 * sin(h),
          );
        },
        speed,
        2.36,
        0.59,
        0.62,
      );
    }
    for (let i = 0; i < 10; i++)
      batch(
        i % 3 ? 'scad' : 'fusilier',
        64,
        (t, o) => {
          const h = 0.161 * t + 2.32 * i - 0.32,
            s = sin(h);
          return ring(
            o,
            0.56 + (i * tau) / 10 - 0.031 * t,
            R + 4.7 * s,
            5.14 + 0.16 * sin(0.31 * t + i) - 0.97 * s ** 4,
          );
        },
        0.78,
        2.55,
        0.54,
        0.68,
      );
    // Lower ribbons pass close to the glass, below the open-water schools.
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1,
        r = R + side * 3.48;
      batch(
        i % 4 === 1 ? 'scad' : 'fusilier',
        32,
        (t, o) =>
          ring(
            o,
            0.76 + (i * tau) / 12 + (side * 0.49 * t) / r,
            r + 0.09 * sin(0.35 * t + i),
            1.72 + 0.33 * sin(0.48 * t + 2 * i),
          ),
        0.49,
        1.73,
        0.38,
        0.27,
      );
    }
    for (let i = 0; i < 6; i++)
      batch(
        'trevally',
        3,
        (t, o) => {
          const h = 0.14 * t + i * 2.21 + 0.83,
            s = sin(h);
          return ring(
            o,
            0.62 + (i * tau) / 6 - 0.054 * t,
            R + 4.8 * s,
            4.83 + 0.24 * cos(0.4 * t + i) - 1.34 * s ** 4,
          );
        },
        0.95,
        1.92,
        0.48,
        0.65,
      );
  } else {
    for (let i = 0; i < 4; i++)
      batch(
        i % 2 ? 'scad' : 'fusilier',
        i % 2 ? 48 : 38,
        (t, o) => {
          const a = (i % 2 ? -1 : 1) * (0.132 + 0.012 * i) * t + i * 1.67 + 0.42;
          return o.set(
            (4.72 - 0.14 * i) * cos(a),
            [3.14, 3.99, 2.74, 3.42][i] + 0.24 * sin(2 * a + i),
            [-0.66, -0.4, 0.91, 0.46][i] + 1.05 * sin(a),
          );
        },
        0.55,
        1.65,
        0.37,
        0.4,
      );
    for (let i = 0; i < 2; i++)
      batch(
        i ? 'fusilier' : 'scad',
        26,
        (t, o) => {
          const a = (i ? -0.21 : 0.18) * t + 2.4 * i + 0.78;
          return o.set(
            2.38 * cos(a),
            1.56 + 0.39 * i + 0.19 * sin(a * 2),
            0.36 + 0.73 * i + 0.68 * sin(a),
          );
        },
        0.45,
        1.15,
        0.31,
        0.29,
      );
    batch(
      'trevally',
      3,
      (t, o) => {
        const a = 0.17 * t + 1.52;
        return o.set(4.05 * cos(a), 3.18 + 0.2 * cos(3 * a), 1.45 * sin(a));
      },
      0.73,
      1.8,
      0.31,
      0.36,
    );
  }
  const sharkCandidate = { position: new T.Vector3(), base: 0.72 },
    animalCandidates = animals.map((a) => ({
      position: a.group.position,
      base: a.type === 'turtle' ? 0.84 : 1.05,
    })),
    nearby = [];
  function update(t, c, low = false, shark) {
    for (const f of animals) {
      f.path(t, f.group.position);
      f.path(t + 0.03, q);
      face(
        f.group,
        q.sub(f.group.position),
        (f.type === 'eagleRay' ? 0.4 : 0.23) * sin(0.39 * t + f.phase) + 0.13 * cos(0.19 * t),
      );
      f.group.visible = !tunnel || f.group.position.distanceToSquared(c.position) < 30 ** 2;
      if (f.group.visible) f.animate(t + f.phase);
    }
    for (const s of schools) {
      const { m, path, speed, members } = s;
      path(t, m.boundingSphere.center);
      m.visible = !tunnel || m.boundingSphere.center.distanceToSquared(c.position) < (low ? 19 : 27) ** 2;
      if (!m.visible) continue;
      // A member cannot reach an animal beyond the school's movement envelope.
      // Filter once per school instead of testing every member against all animals.
      nearby.length = 0;
      const reach = m.boundingSphere.radius + 3;
      if (shark) {
        sharkCandidate.position.copy(shark).multiplyScalar(unit);
        if (m.boundingSphere.center.distanceToSquared(sharkCandidate.position) < reach * reach)
          nearby.push(sharkCandidate);
      }
      for (const a of animalCandidates)
        if (m.boundingSphere.center.distanceToSquared(a.position) < reach * reach) nearby.push(a);
      for (let i = 0; i < members.length; i++) {
        const f = members[i],
          phase = f.phase,
          h = 0.57 * t + s.phase,
          u = t + (f.x * (1 + 0.092 * sin(h)) + 0.042 * sin(t + phase)) / speed;
        path(u, p);
        path(u + 0.032, q);
        v.subVectors(q, p).normalize();
        const lateral = f.z * (1 - 0.12 * sin(h)) + 0.07 * cos(t * 0.94 + phase) + 0.1 * sin(h + f.x);
        const flat = Math.max(0.001, hypot(v.x, v.z));
        p.x -= (lateral * v.z) / flat;
        p.z += (lateral * v.x) / flat;
        p.y += f.y * (1 + 0.12 * cos(h)) + 0.053 * sin(1.18 * t + phase) + 0.08 * sin(h + f.x * 1.4);
        v.y += 0.084 * cos(1.18 * t + phase);
        // Open a gap gradually around a passing turtle, ray or shark.
        for (const a of nearby) {
          const safe = a.base + f.size * 0.29;
          delta.subVectors(p, a.position);
          const d = delta.length();
          if (d < safe * 1.6) {
            const k = (safe * 1.6 - d) / (safe * 1.6);
            p.addScaledVector(delta, (safe * k * k) / Math.max(0.06, d));
            v.y += 0.3 * k * Math.sign(delta.y);
          }
        }
        // Reserve a full body radius after avoidance, including during a bank.
        const clearance = 0.55 * f.size + 0.055;
        if (tunnel) {
          const r = hypot(p.x, p.z),
            dr = r - R,
            dy = Math.max(0, p.y - 0.67),
            d = hypot(dr, dy);
          const push = Math.max(0, 2.64 + clearance - d) / Math.max(0.001, d);
          p.x += (p.x / r) * dr * push;
          p.z += (p.z / r) * dr * push;
          p.y += dy * push;
        } else {
          p.y = Math.min(7.6 * unit - clearance, p.y);
          p.z = T.MathUtils.clamp(p.z, -4.2 * unit + clearance, 4.2 * unit - clearance);
        }
        f.position.copy(p);
        tmp.position.copy(p);
        tmp.scale.setScalar(f.size);
        face(tmp, v, 0.12 * sin(h + f.x) + 0.094 * sin(1.9 * t + phase));
        tmp.updateMatrix();
        m.setMatrixAt(i, tmp.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, animals, schools, update };
}
