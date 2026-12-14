import { Euler } from 'three';
const { sin, cos, PI } = Math,
  rot = new Euler();
// A pair of straight glides joined by broad semicircles. Sample the path
// by distance, so turning never makes the shark stop or reverse in place.
function path(s) {
  const half = 5.05,
    r = 2.22,
    straight = 2 * half,
    arc = PI * r,
    total = 2 * (straight + arc);
  s = ((s % total) + total) % total;
  if (s < straight) return [-half + s, -r, 0];
  s -= straight;
  if (s < arc) return [half + r * sin(s / r), -r * cos(s / r), s / r];
  s -= arc;
  if (s < straight) return [half - s, r, PI];
  s -= straight;
  return [-half - r * sin(s / r), r * cos(s / r), PI + s / r];
}
export function patrol(f, t) {
  const d = 10.1 + PI * 2.22 + 3.15 + t * 0.94 + 0.31 * sin(0.48 * t);
  const [x, z, yaw] = path(d);
  const turnAngle = path(d + 0.79)[2] - path(d - 0.79)[2];
  const turn = Math.atan2(sin(turnAngle), cos(turnAngle)) / 0.712;
  const speed = 0.94 + 0.1488 * cos(0.48 * t),
    vy = 0.093 * cos(0.31 * t) + 0.033 * cos(0.15 * t);
  f.position.set(x, 5.34 + 0.3 * sin(0.31 * t) + 0.22 * sin(0.15 * t), z - 0.18);
  f.yaw = yaw;
  f.pitch = Math.atan2(vy, speed);
  f.speed = speed;
  f.v.set(speed * cos(yaw), vy, speed * sin(yaw));
  f.turn = turn;
  f.effort = 0.32 + 0.13 * cos(0.48 * t) + 0.23 * turn;
  f.phase = t * 3.55 + 0.42 * sin(0.48 * t);
  f.quaternion.setFromEuler(rot.set(0.17 * turn + 0.018 * sin(t), -yaw, f.pitch, 'YZX'));
}
