import * as T from 'three';

const { sin, cos, atan2, PI } = Math;
const { smoothstep, lerp } = T.MathUtils;

// Move only the locomotion origin. The headset retains its own yaw, pitch,
// roll and room-scale displacement throughout boarding and travel.
export function turtleRide(scene, sea) {
  const source = sea.pelagic.animals.filter(a => a.type === 'turtle').sort((a,b) => b.size - a.size)[0];
  const turtle = source.group.clone();
  turtle.name = '巡游坐骑海龟';
  turtle.visible = false;
  scene.add(turtle);
  const fins = turtle.children.filter(c => c.isGroup);
  const start = new T.Vector3(), offset = new T.Vector3(), from = new T.Vector3();
  const tangent = new T.Vector3(), seat = new T.Vector3(), departing = new T.Vector3();
  let state = 'idle', age = 0, angle = 0, sign = 1, approachYaw = 0, clock = 0;
  function startRide(head, forward, position) {
    start.copy(position);
    offset.subVectors(head, position);
    angle = atan2(head.z, head.x);
    sign = forward.z * cos(angle) - forward.x * sin(angle) < 0 ? -1 : 1;
    tangent.set(-sin(angle) * sign, 0, cos(angle) * sign);
    from.copy(forward).setY(0);
    if (from.lengthSq() < 0.001) from.copy(tangent);
    from.normalize();
    approachYaw = atan2(from.z, -from.x);
    from.multiplyScalar(4.8).add(head);
    from.y = head.y - 0.3;
    state = 'boarding';
    age = 0;
    turtle.visible = true;
    advance(0, position);
  }
  function dismount() {
    if (!['boarding', 'riding', 'stopped'].includes(state)) return;
    departing.set(1, 0, 0).applyQuaternion(turtle.quaternion);
    state = 'leaving';
    age = 0;
  }
  function advance(dt, position) {
    if (state === 'idle') return;
    age += dt;
    clock += dt;
    for (const fin of fins) {
      const side = Math.sign(fin.position.z), front = fin.position.x > 0;
      fin.rotation.set(side * (front ? 0.16 + 0.52 * sin(1.8 * clock) : 0.10 + 0.12 * sin(1.8 * clock - 0.8)),
        side * (front ? -0.07 + 0.20 * cos(1.8 * clock) : 0.12), front ? 0.22 * cos(1.8 * clock) : 0, 'YXZ');
    }
    if (state === 'stopped') return;
    if (state === 'leaving') {
      turtle.position.addScaledVector(departing, dt * 1.12);
      turtle.position.y -= dt * 0.18;
      if (age > 12) clear();
      return;
    }
    const travel = Math.max(0, age - 5);
    const speed = smoothstep(travel, 0, 4);
    if (age >= 5) state = 'riding';
    angle += sign * speed * dt * 0.048;
    tangent.set(-sin(angle) * sign, 0, cos(angle) * sign);
    const bearing = atan2(-tangent.z, tangent.x);
    if (state === 'riding') {
      const blend = smoothstep(travel, 0, 16);
      const r = lerp(Math.hypot(start.x + offset.x, start.z + offset.z), 18.4 + 0.85 * sin(travel * 0.14), blend);
      position.set(r * cos(angle), lerp(start.y + offset.y, 6.25 + 0.39 * sin(travel * 0.17), blend),
        r * sin(angle)).sub(offset);
    }
    seat.copy(position).add(offset).addScaledVector(tangent, 0.18);
    seat.y -= 0.75;
    const arrive = smoothstep(age, 0, 5);
    turtle.position.lerpVectors(from, seat, arrive);
    turtle.position.y -= 0.52 * sin(Math.PI * arrive);
    const delta = atan2(sin(bearing - approachYaw), cos(bearing - approachYaw));
    turtle.rotation.set(0.03 * sin(clock), approachYaw + delta * smoothstep(age, 2.3, 5),
      -0.13 * sin(2 * PI * arrive), 'YZX');
  }
  function clear() { state = 'idle'; turtle.visible = false; }
  function stop() {
    if (state === 'boarding') dismount();
    else if (state === 'riding') state = 'stopped';
  }
  return { turtle, startRide, advance, dismount, stop, clear, get state() { return state; },
    get active() { return state === 'boarding' || state === 'riding' || state === 'stopped'; } };
}
