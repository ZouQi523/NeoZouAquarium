import { lengthM } from './sizes.js';
import { metresPerUnit } from './dimensions.js';
import { patrol } from './patrol.js';
import { X, Z, sx, sz } from './dimensions.js';
// All distances are in tank units. A fish's local nose is +X and its dorsal side is +Y.
import { Vector3, Quaternion, Euler } from 'three';

const { sin, cos, abs, atan2, exp, hypot, PI, sqrt } = Math;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sat = (v) => clamp(v, 0, 1);
const ease = (x) => ((x = sat(x)), x * x * (3 - 2 * x));
const wrap = (a) => atan2(sin(a), cos(a));
const wall = (x, m, r) => -Math.sign(x) * ease((abs(x) - m + r) / r);
const pose = new Euler(0, 0, 0, 'YZX');

// Species, start xyz, heading sign, middle of territory x, patrol
// half-width, preferred height, preferred depth, cruising speed. Territories
// overlap. Clownfish spend more time around their individual reef patches.
const residents = [
  ['clown', -0.88, 3.48, 1.85, 1, 0, 3.6, 3.35, 1.73, 0.54],
  ['clown', 4.22, 2.24, 1.62, -1, 3.1, 2.3, 2.44, 1.47, 0.46],
  ['clown', -4.68, 4.12, 1.05, 1, -3.6, 2.0, 3.98, 1.22, 0.49],
  ['blue', 2.53, 4.51, 0.31, -1, 0, 5.5, 4.49, 0.23, 0.76],
  ['blue', -3.95, 5.94, -0.65, -1, 0, 5.6, 5.61, -0.9, 0.65],
  ['yellow', 1.14, 2.16, 0.12, -1, 0, 4.9, 2.43, 0.81, 0.52],
  ['yellow', 5.11, 5.58, -0.36, -1, 0, 5.4, 5.38, -0.5, 0.59],
  ['banner', -3.15, 1.96, 1.84, 1, -1, 4.4, 2.08, 1.56, 0.43],
  ['banner', -0.45, 5.12, -0.83, 1, 0, 5.3, 4.99, -0.6, 0.52],
];

// A loose shoal. Positions are offsets from a moving common destination.
const shoal = [
  [-1.36, 0.02, 0.19],
  [-0.72, 0.43, -0.37],
  [-0.49, -0.27, 0.49],
  [0.06, 0.11, 0.27],
  [0.51, -0.32, -0.24],
  [0.83, 0.39, -0.47],
  [1.39, 0.06, 0.18],
];

const heightRatio = {
  clown: 0.51,
  blue: 0.55,
  yellow: 0.67,
  banner: 0.89,
  chromis: 0.38,
  crucian: 0.46,
  catfish: 0.41,
  seabass: 0.355,
  shark: 0.35,
};

function spawn(species, x, y, z, dir, home, range, height, depth, cruise, id) {
  const bias = id * 2.39996 + 0.48;
  const variation = species === 'clown' ? ([1, 0.5, 0][id] ?? 0.5) : 0.5 + 0.49 * sin(bias);
  const length = lengthM(species, variation) / metresPerUnit;
  cruise *= species === 'clown' ? 0.51 : species === 'shark' ? 1 : 0.82;
  const yaw = (dir < 0 ? PI : 0) + 0.16 * sin(bias);
  const pitch = 0.065 * cos(bias * 1.8);
  return {
    species,
    length,
    bodyHeight: length * heightRatio[species],
    seed: 1741 + id * 97,
    position: new Vector3(x, y, z),
    quaternion: new Quaternion().setFromEuler(pose.set(0, -yaw, pitch)),
    phase: bias * 2,
    effort: 0.38,
    turn: 0,
    id,
    bias,
    dir,
    home,
    range,
    height,
    depth,
    cruise,
    yaw,
    pitch,
    speed: cruise,
    yawRate: 0,
    roll: 0,
    v: new Vector3(cos(yaw), pitch, sin(yaw)).normalize().multiplyScalar(cruise),
    goal: new Vector3(),
    hunger: 0,
    lap: 0,
  };
}

export function createSchool(obstacles = []) {
  const fish = residents.map((f, i) => spawn(...f, i));
  shoal.forEach(([dx, dy, dz], i) => {
    fish.push(
      spawn(
        'chromis',
        2.04 + dx,
        6.07 + dy,
        -1.21 + dz,
        -1,
        0,
        5,
        5.68,
        -1.2,
        0.79,
        residents.length + i,
      ),
    );
  });
  // Keep the original residents' identities and shoal offsets stable.
  fish.push(spawn('crucian', 0.05, 1.3, 1.89, -1, 0, 4.45, 1.63, 1.78, 0.49, fish.length));
  fish.push(spawn('catfish', 3.18, 1.03, 2.06, -1, 0, 4.95, 1.02, 2.04, 0.47, fish.length));
  for (const f of fish) {
    f.position.x *= sx;
    f.position.z *= sz;
    f.home *= sx;
    f.range *= sx;
    f.depth *= sz;
  }
  // The central clownfish stays near its own anemone territory.
  fish[0].range = 1.48;
  // A longer, open-water patrol in front of the reef. Its shallow tail
  // beats less often than the smaller reef fishes at cruising speed.
  fish.push(spawn('seabass', -3.36, 4.93, 2.61, 1, 0, 8.1, 4.78, 2.36, 0.92, fish.length));
  // Two smaller groups behind the reef give the window a sense of depth.
  for (let i = 0; i < 24; i++) {
    const band = i % 2,
      j = Math.floor(i / 2),
      dx = ((j % 6) - 2.5) * 0.51 + 0.17 * sin(i * 4.7),
      dy = (j < 6 ? -0.18 : 0.18) + 0.24 * cos(i * 2.4),
      dz = 0.43 * sin(i * 5.1);
    const f = spawn(
      'chromis',
      (band ? 1.71 : -4.6) + dx,
      (band ? 3.56 : 6.22) + dy,
      -2.25 + dz,
      band ? -1 : 1,
      0,
      6,
      4,
      -2,
      0.62,
      fish.length,
    );
    f.band = { band, dx, dy, dz };
    fish.push(f);
  }
  const shark = spawn('shark', 0, 5, 0, -1, 0, 7, 5, 0, 0.94, fish.length);
  // The first clown stays near the glass. The close-up lens follows it
  // without changing its size or the relative scale of the other animals.
  fish[0].position.z = fish[0].depth = 3.68;
  patrol(shark, 0);
  fish.push(shark);
  let time = 0,
    mealAge = 99,
    foodX = 0,
    foodZ = 0;
  const probe = new Vector3();

  function feed(x, z) {
    foodX = clamp(x, -X + 0.5, X - 0.5);
    foodZ = clamp(z, -Z + 0.4, Z - 0.4);
    mealAge = 0;
    // Some residents remain on patrol. Nearer fish reach the food first.
    for (const f of fish) {
      const p = f.position;
      const d = hypot(p.x - foodX, p.y - 6, p.z - foodZ);
      f.hunger =
        f === shark || f.band || [0, 2, 4, 5, 7, 8].includes(f.id)
          ? 0
          : clamp(1.23 - d * 0.065 + 0.18 * sin(f.bias + time), 0.28, 1);
    }
  }

  function steer(f, shX, shY, shZ, shV) {
    const { id, bias: b, position: p, length: L, goal: g } = f;
    const small = f.species === 'chromis';
    const pulse = sin(time * (0.76 + 0.03 * id) + b);
    const burst = Math.pow(0.5 + 0.5 * sin(time * 0.96 + b * 2), 6);
    let speed = f.cruise * (0.87 + 0.16 * pulse + 0.39 * burst);
    if (f.band) {
      const { band, dx, dy, dz } = f.band,
        k = band ? -1 : 1,
        a = 0.123 * time - 0.86;
      const span = band ? 2.25 : 6.05;
      const x = k * span * sin(a) + dx + 0.16 * sin(time * 0.8 + b);
      const y = (band ? 3.53 : 6.18) + dy + 0.29 * sin(time * 0.42 + b) + 0.37 * sin(0.25 * time);
      const z = -2.26 + dz + 0.63 * sin(time * 0.25 + band * 3) + 0.15 * cos(time + b);
      g.set(k * span * 0.123 * cos(a) + x - p.x, 1.24 * (y - p.y), z - p.z);
      speed = clamp(g.length(), 0.23, 1.18);
      g.normalize();
    } else if (small) {
      const [dx, dy, dz] = shoal[id - residents.length];
      const x = shX + dx + 0.34 * sin(0.71 * time + b) - p.x;
      const y = shY + dy + 0.25 * sin(0.84 * time + 2 * b) - p.y;
      const z = shZ + dz + 0.36 * cos(0.58 * time + b) - p.z;
      // Feed-forward motion keeps the trailing fish aligned through a cruise.
      g.set(shV + 0.98 * x, 1.32 * y, z + 0.14 * cos(0.81 * time + b));
      speed = clamp(g.length(), 0.26, 1.29 + 0.18 * burst);
      g.normalize();
    } else {
      const limit = f.range + 0.29 * sin(f.lap * 3.41 + b);
      // Reverse before wall steering can cancel the patrol direction.
      const end = Math.min(f.home * f.dir + limit, X - 1.21 - 0.32 * L);
      if (p.x * f.dir > end) {
        f.dir *= -1;
        f.lap++;
      }
      const bottom = f.species === 'catfish';
      const depth = bottom
        ? f.depth + 0.15 * sin(time * 0.48 + b)
        : f.depth + (0.33 + 0.34 * (id > 2)) * sin(time * 0.39 + b * 2) + 0.17 * cos(time * 0.86 + b);
      const height = bottom
        ? f.height + 0.12 * sin(time * 0.59) + 0.16 * Math.max(0, sin(time * 0.24))
        : f.species === 'crucian'
          ? f.height + 0.32 * sin(time * 0.31 + b) + 0.16 * sin(time * 0.51)
          : f.height + 0.44 * sin(time * 0.35 + b) + 0.19 * sin(time * 0.77 + b * 3);
      g.set(f.dir, 0.91 * (height - p.y), 0.89 * (depth - p.z));
      if (bottom) speed *= 0.86 + 0.21 * sin(time * 1.31 + b);
      g.normalize();
    }
    const interest = f.hunger * ease((mealAge - 0.06 * id) / 0.86) * ease((8.65 - mealAge) / 1.68);
    if (interest > 0) {
      const a = b + mealAge * (0.54 + 0.07 * (id % 4));
      const spread = small ? 0.72 : 1.18;
      probe
        .set(
          foodX + spread * cos(a),
          f.species === 'catfish'
            ? Math.min(3.3, 6.45 - 0.48 * mealAge)
            : 6.97 - 0.45 * mealAge + 0.33 * sin(b * 7 + time),
          foodZ + spread * sin(a),
        )
        .sub(p);
      const distance = probe.length();
      g.lerp(probe.normalize(), Math.min(1, interest * 1.63)).normalize();
      speed += interest * (clamp(distance * 0.64, 0.29, small ? 1.64 : 1.32) - speed);
    }

    // Predict near misses. The repulsion volume is longer nose-to-tail,
    // with a weak vertical preference for neighbours seen in silhouette.
    let alignX = 0,
      alignZ = 0,
      count = 0;
    for (const n of fish) {
      if (n === f) continue;
      const dx = p.x - n.position.x,
        dy = p.y - n.position.y,
        dz = p.z - n.position.z;
      if (n === shark) {
        // Anticipate the long body and pectorals before the snout arrives.
        const ux = cos(n.yaw),
          uz = sin(n.yaw),
          px = dx + 0.8 * (f.v.x - n.v.x),
          pz = dz + 0.8 * (f.v.z - n.v.z);
        const along = clamp(px * ux + pz * uz, -0.37 * n.length, 0.43 * n.length),
          ax = px - along * ux,
          az = pz - along * uz;
        const ay = dy + 0.55 * (f.v.y - n.v.y),
          r = hypot(ax, ay, az);
        const k = (4 * ease((1.29 + 0.24 * L - r) / 1.01)) / Math.max(0.15, r);
        g.x += ax * k;
        g.z += az * k;
        g.y += (ay + (ay > 0 ? 0.12 : -0.12)) * k;
        continue;
      }
      if (abs(dx) > 3.3 || abs(dy) > 2.4) continue;
      const span = (L + n.length) * 0.5;
      const high = (f.bodyHeight + n.bodyHeight) * 0.5;
      const py = dy - 0.13 * dz + 0.38 * (f.v.y - n.v.y);
      const projected = hypot((dx + 0.38 * (f.v.x - n.v.x)) / span, py / high);
      if (projected < 1.12 && abs(dz) < 3.9) {
        const side = py === 0 ? Math.sign(id - n.id) : Math.sign(py);
        g.y += side * 1.05 * ease(1 - projected / 1.12);
      }
      const x = (dx + 0.57 * (f.v.x - n.v.x)) / (1.15 * span);
      const y = (dy + 0.57 * (f.v.y - n.v.y)) / (high + 0.13 * span);
      const breadth = 0.6 * span + 0.2 * (L * abs(sin(f.yaw)) + n.length * abs(sin(n.yaw)));
      const z = (dz + 0.57 * (f.v.z - n.v.z)) / breadth;
      const r = hypot(x, y, z);
      if (r < 1.25) {
        const k = (3.2 * ease((1.25 - r) / 0.93)) / Math.max(0.08, r);
        g.x += k * x * 0.56;
        g.y += k * y;
        g.z += k * (z + 0.19 * Math.sign(id - n.id));
        if (r < 0.87) speed *= 0.86;
      }
      if (small && n.species === 'chromis' && dx * dx + dy * dy + dz * dz < 5.7) {
        alignX += cos(n.yaw);
        alignZ += sin(n.yaw);
        count++;
      }
    }
    if (count) {
      g.x += (0.29 * alignX) / count;
      g.z += (0.29 * alignZ) / count;
    }

    // Steer up or around the reef before the snout reaches it.
    for (const o of obstacles) {
      const rx = o.rx + 0.45 * L,
        ry = o.ry + 0.17 * L + 0.43 * f.bodyHeight,
        rz = o.rz + 0.24 * L;
      const x = (p.x + 0.68 * f.v.x - o.x) / rx;
      const y = (p.y + 0.68 * f.v.y - o.y) / ry;
      const z = (p.z + 0.68 * f.v.z - o.z) / rz;
      const r = sqrt(x * x + y * y + z * z);
      if (r >= 1.28) continue;
      const k = 2.65 * ease((1.28 - r) / 0.42);
      g.x += 0.54 * k * x;
      g.y += k * Math.max(0.29, y);
      g.z += k * z;
    }
    g.x += 3.5 * wall(p.x + 0.62 * f.v.x, X - 0.2 - 0.47 * L, 0.76);
    g.z += 3.5 * wall(p.z + 0.59 * f.v.z, Z - 0.12 - 0.21 * L, 0.56);
    // A low, flat body can patrol closer to the substrate than the deep-bodied reef fish.
    const lowSwimmer = f.species === 'catfish';
    g.y +=
      3.1 *
      wall(p.y + 0.58 * f.v.y - 3.99, 3.51 - (lowSwimmer ? 0.16 : 0.36) * L, lowSwimmer ? 0.27 : 0.58);
    f.targetSpeed = speed;
  }

  function advance(f, dt) {
    const { goal: g, length: L, position: p } = f;
    const small = f.species === 'chromis';
    const h = hypot(g.x, g.z);
    const delta = wrap(atan2(g.z, g.x) - f.yaw);
    const turning = sat(abs(delta) / 1.18);
    const maxYaw = small ? 3.45 : f.species === 'seabass' ? 1.46 : f.species === 'crucian' ? 1.82 : 2.18;
    const rate = clamp(delta * 3.35, -maxYaw, maxYaw);
    f.yawRate += (rate - f.yawRate) * (1 - exp(-9 * dt));
    f.yaw = wrap(f.yaw + dt * f.yawRate);
    const pitch = clamp(atan2(g.y, h), -0.6, 0.66);
    f.pitch += (pitch - f.pitch) * (1 - exp(-3.7 * dt));
    f.speed += (f.targetSpeed * (1 - 0.43 * turning) - f.speed) * (1 - exp(-3.2 * dt));
    f.turn += (f.yawRate / maxYaw - f.turn) * (1 - exp(-7 * dt));
    f.roll += (0.29 * f.turn + 0.028 * sin(1.3 * time + f.bias) - f.roll) * (1 - exp(-4.6 * dt));

    f.v.set(cos(f.yaw) * cos(f.pitch), sin(f.pitch), sin(f.yaw) * cos(f.pitch)).multiplyScalar(f.speed);
    p.addScaledVector(f.v, dt);
    // Hard envelope only matters during tight turns or a feed against the glass.
    const cat = f.species === 'catfish';
    const zMax =
      Z -
      0.07 -
      L *
        (cat
          ? Math.max(0.31, 0.27 * abs(cos(f.yaw)) + 0.49 * abs(sin(f.yaw)))
          : 0.14 + 0.34 * abs(sin(f.yaw)));
    p.x = clamp(p.x, -X + 0.07 + 0.5 * L, X - 0.07 - 0.5 * L);
    p.z = clamp(p.z, -zMax, zMax);
    p.y = clamp(
      p.y,
      cat ? 0.94 + 0.85 * Math.max(0, -sin(f.pitch)) : 0.5 + 0.45 * f.bodyHeight,
      7.43 - 0.61 * f.bodyHeight,
    );
    // Brief glides follow a burst. Turning and chasing food keep the fins active.
    const glide = ease((sin(time * 1.43 + f.bias * 3) - 0.44) / 0.54);
    const drive = sat(
      0.12 +
        (0.47 * f.speed) / f.cruise +
        0.37 * abs(f.turn) +
        0.13 * sin(time * 2 + f.bias) -
        0.37 * glide * (1 - abs(f.turn)),
    );
    f.effort += (drive - f.effort) * (1 - exp(-5 * dt));
    const beat =
      f.species === 'clown'
        ? 1.13 + 1.45 * f.effort
        : f.species === 'seabass'
          ? 0.23 + 0.96 * f.effort
          : f.species === 'crucian'
            ? 0.27 + 0.88 * f.effort
            : (small ? 1.11 : 0.55) + 1.07 * f.effort;
    f.phase += dt * 2 * PI * (beat + 0.35 * abs(f.turn));
    // Tiny head recoil is much smaller than the travelling wave in the tail.
    f.quaternion.setFromEuler(
      pose.set(f.roll, -f.yaw + 0.016 * sin(f.phase), f.pitch + 0.013 * cos(f.phase * 0.5)),
    );
  }

  function update(dt) {
    if (!(dt > 0 && Number.isFinite(dt))) return;
    const steps = Math.ceil(dt * 60);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      time += h;
      mealAge += h;
      const a = 0.176 * time - 0.493;
      const x = -4.27 * sx * sin(a),
        v = -0.752 * sx * cos(a);
      const y = 5.43 + 0.64 * cos(0.28 * time) + 0.22 * sin(0.63 * time);
      const z = -1.12 * sz + 0.78 * sz * sin(0.32 * time);
      patrol(shark, time);
      for (const f of fish) if (f !== shark) steer(f, x, y, z, v);
      for (const f of fish) if (f !== shark) advance(f, h);
    }
  }
  return { fish, update, feed };
}
