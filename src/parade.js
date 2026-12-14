import * as T from 'three';
const { clamp, lerp, smoothstep } = T.MathUtils;

// Keep the original individual's metre scale, including the ray's disc width.
// Only the opening changes size. Local +Z points from the queue to the diver.
export function fishParade(scene, sea) {
  const root = new T.Group();
  root.name = '百鱼列队';
  root.visible = false;
  scene.add(root);
  const ray = sea.pelagic.animals.find(a => a.type === 'eagleRay');
  const models = new Map([
    ['shark', sea.shark.group], ['eagleRay', ray.group], ['chromis', sea.shoals[0].m.group],
  ]);
  for (const f of sea.fish) if (!models.has(f.type)) models.set(f.type, f.m.group);
  for (const { type, m, members } of sea.pelagic.schools) {
    if (models.has(type)) continue;
    const fish = new T.InstancedMesh(m.geometry, m.material, 1);
    fish.scale.setScalar(members[0].size);
    models.set(type, fish);
  }
  const visitors = Array.from(models, ([type, source]) => {
    const model = source.isInstancedMesh ? source : source.clone();
    model.visible = true;
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    const box = new T.Box3().setFromObject(model);
    const length = box.max.x - box.min.x;
    model.position.x = -(box.max.x + box.min.x) / 2;
    const body = new T.Group();
    body.name = type;
    body.add(model);
    const aperture = type === 'eagleRay' ? ray.size / 2 + 0.14 : 0.5;
    return { body, length, aperture, offset: 0 };
  }).sort((a, b) => b.length - a.length);
  let total = 0, next = 3.4;
  const distance = 3.35;
  for (const [i, v] of visitors.entries()) {
    v.offset = total + v.length / 2;
    total += v.length + 0.42;
    v.crossing = next;
    v.speed = 0.76 + 0.115 * v.length + 0.08 * Math.sin(i * 4.3);
    v.side = Math.sin(i * 7.9 - 1) < 0 ? -1 : 1;
    v.clearance = 0.52 + 0.39 * v.length + 0.07 * Math.cos(i * 2.7);
    next += 3.45 + 0.55 * v.length + 0.34 * Math.sin(i * 1.7);
    root.add(v.body);
  }
  const duration = visitors.at(-1).crossing + 11;
  const forward = new T.Vector3();
  let age = 0;
  function start(head, gaze) {
    forward.copy(gaze).setY(0);
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
    forward.normalize();
    root.rotation.y = Math.atan2(-forward.x, -forward.z);
    root.position.copy(head).addScaledVector(forward, distance);
    root.position.y += distance * clamp(gaze.y, -0.22, 0.25) - 0.10;
    root.updateMatrixWorld();
    root.visible = true;
    age = 0;
    update(0);
    return { portal: root, duration };
  }

  // The entire route is in the frame captured at casting time. Once through
  // the ring, each fish follows a continuous bend past the original viewpoint.
  // Orient along the path tangent so the body never slides sideways to pose.
  function update(dt) {
    if (!root.visible) return 0.5;
    age += dt;
    let aperture = 0.5;
    for (let i = 0; i < visitors.length; i++) {
      const { body, length, offset, aperture: needed, crossing, speed, side, clearance } = visitors[i];
      const t = age - crossing;
      body.visible = t < 11;
      if (!body.visible) continue;
      const opening = smoothstep(t, -3.4, -1.5) * (1 - smoothstep(t, 2.1, 3.5));
      aperture = Math.max(aperture, lerp(0.5, needed, opening));
      const beat = age * (1.3 + 0.07 * i) + i * 2.4;
      let x = 0, y = 0.012 * Math.sin(beat), z, dx = 0, dy = 0, bank = 0;
      if (t < 0) {
        let advance = 0;
        for (let j = 0; j < i; j++)
          advance += (visitors[j].length + 0.42) * smoothstep(age - visitors[j].crossing, -1.5, 1.25);
        const queue = -0.9 - offset + advance - 5 * (1 - smoothstep(age, 0, 3.4));
        // Hermite approach matches the forward speed at the ring.
        const u = clamp(1 + t / 2.1, 0, 1);
        z = queue * (1 - smoothstep(u, 0, 1)) + 2.1 * speed * u * u * (u - 1);
      } else {
        z = t * speed + 0.055 * Math.cos(i) * (1 - Math.cos(t * 1.7));
        const bend = 0.55 + 0.16 * Math.sin(i * 1.8);
        const span = distance - bend, u = Math.max(0, (z - bend) / span);
        x = side * clearance * (u < 1 ? u * u : 2 * u - 1);
        dx = side * clearance * 2 * Math.min(u, 1) / span;
        const rise = 0.17 * Math.sin(2.2 * i + 0.5);
        y += rise * z * smoothstep(z, 0, distance) + 0.045 * Math.sin(beat * 0.65) * Math.min(u, 1);
        dy = rise * smoothstep(z, 0, distance);
        bank = side * 0.18 * Math.sin(Math.PI * Math.min(u, 1));
      }
      body.position.set(x, y, z);
      body.rotation.set(bank + (body.name === 'eagleRay' ? 0.12 : 0.025) * Math.sin(beat),
        -Math.PI / 2 + Math.atan(dx), Math.atan2(dy, Math.hypot(1, dx)), 'YZX');
      if (body.name === 'eagleRay' && !ray.group.visible) ray.animate(age);
    }
    root.visible = age < duration;
    return aperture;
  }
  return { root, start, update, get active() { return root.visible; }, clear() { root.visible = false; } };
}
