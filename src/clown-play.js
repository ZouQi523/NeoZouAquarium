import * as T from 'three';

// Take turns visiting the mask. Inertia keeps the fish in the water when
// the diver turns their head, and the central inspection lane stays clear.
export function clownPlay(scene, sea, bubbles) {
  const friends = sea.fish.filter(f => f.type === 'clown').slice(0, 3).map(f => {
    const body = f.m.group.clone();
    body.name = '好奇的小丑鱼';
    body.userData.curious = true;
    body.visible = false;
    scene.add(body);
    return { body, retreat: 0, direction: new T.Quaternion() };
  });
  const forward = new T.Vector3(), right = new T.Vector3(), target = new T.Vector3();
  const delta = new T.Vector3(), velocity = new T.Vector3(), euler = new T.Euler();
  let time = 0, away = 0;
  const retreatAxis = new T.Vector3();
  function clear() {
    time = 0;
    away = 0;
    for (const f of friends) { f.body.visible = false; f.retreat = 0; }
  }
  function update(dt, head, gaze, tip, inspecting) {
    time += dt;
    forward.copy(gaze).setY(0);
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
    forward.normalize();
    right.crossVectors(forward, T.Object3D.DEFAULT_UP);
    // During inspection even the playful visitors leave along a fixed
    // world direction. Looking round cannot drag them across the scene.
    if (inspecting) {
      if (!away) retreatAxis.copy(right).addScaledVector(forward, 0.4).normalize();
      away += dt;
      for (const [i, f] of friends.entries()) {
        const sign = i === 1 ? -1 : 1;
        f.body.position.addScaledVector(retreatAxis, sign * dt * 0.72);
        f.direction.setFromEuler(euler.set(0, -Math.atan2(sign * retreatAxis.z, sign * retreatAxis.x), 0));
        f.body.quaternion.slerp(f.direction, 1 - Math.exp(-5 * dt));
        if (away > 6) f.body.visible = false;
      }
      return;
    }
    away = 0;
    for (let i = 0; i < friends.length; i++) {
      const f = friends[i], p = f.body.position;
      const phase = (time + 18 - i * 6) % 18, side = i === 1 ? -1 : 1;
      const visit = T.MathUtils.smoothstep(phase, 0, 1.8) * (1 - T.MathUtils.smoothstep(phase, 4.6, 6));
      const wiggle = Math.sin(2.7 * time + i);
      f.retreat = Math.max(0, f.retreat - dt);
      const dodge = Math.sin(Math.PI * f.retreat / 2.4);
      const near = visit * (1 - dodge);
      target.copy(head).addScaledVector(forward, 1.38 - 0.84 * near + 0.17 * wiggle)
        .addScaledVector(right, side * (1.14 - 0.96 * near + 0.22 * i * (1 - near) + 0.42 * dodge));
      target.y += -0.13 + 0.13 * Math.sin(time * 1.7 + i * 2) + 0.32 * dodge + gaze.y * 0.45;
      if (!f.body.visible) {
        p.copy(target).addScaledVector(forward, 1.5);
        f.body.visible = true;
      }
      if (tip && !inspecting && !f.retreat && visit > 0.4 && tip.distanceToSquared(head) < 1.3 ** 2) {
        if (p.distanceToSquared(tip) < 0.115 ** 2) {
          bubbles(p);
          f.retreat = 2.4;
        } else if (p.distanceToSquared(tip) < 0.72 ** 2) target.lerp(tip, 0.96);
      }
      velocity.subVectors(target, p).multiplyScalar(1 - Math.exp(-3.8 * dt)).clampLength(0, 1.45 * dt);
      p.add(velocity);
      delta.subVectors(p, head);
      if (delta.lengthSq() < 0.43 ** 2) p.copy(head).add(delta.setLength(0.43));
      if (velocity.lengthSq() < (0.19 * dt) ** 2) {
        velocity.subVectors(head, p).normalize().addScaledVector(right, side * (0.95 + 0.5 * wiggle));
      }
      euler.set(0.21 * wiggle, -Math.atan2(velocity.z, velocity.x),
        Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)), 'YZX');
      f.body.quaternion.slerp(f.direction.setFromEuler(euler), 1 - Math.exp(-7 * dt));
    }
  }
  return { bodies: friends.map(f => f.body), update, clear };
}
