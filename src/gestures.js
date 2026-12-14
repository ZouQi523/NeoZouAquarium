import * as T from 'three';

// Work in the plane of the drawing, independent of wrist angle and winding.
// Detect straight sides by their deviation from chords, so uneven triangles
// and rectangles do not have to match a regular template.
const count = 48;

function lineError(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = T.MathUtils.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) /
    Math.max(1e-10, dx * dx + dy * dy), 0, 1);
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function polygon(path, relaxed) {
  const far = a => path.reduce((best, p, i) =>
    p.distanceToSquared(path[a]) > path[best].distanceToSquared(path[a]) ? i : best, 0);
  const a = far(0), b = far(a), span = path[a].distanceTo(path[b]);
  const corners = [a, b];
  while (corners.length <= 4) {
    corners.sort((x, y) => x - y);
    let worst = 0, split = -1, sum = 0, valid = true;
    for (let i = 0; i < corners.length; i++) {
      const start = corners[i], end = corners[(i + 1) % corners.length];
      const p = path[start], q = path[end], r = path[corners[(i + 2) % corners.length]];
      const angle = q.clone().sub(p).normalize().dot(r.clone().sub(q).normalize());
      if (p.distanceTo(q) < span * 0.21 || (corners.length === 4 && Math.abs(angle) > 0.69)) valid = false;
      for (let j = (start + 1) % count; j !== end; j = (j + 1) % count) {
        const error = lineError(path[j], p, q) / span;
        sum += error * error;
        if (error > worst) { worst = error; split = j; }
      }
    }
    if (valid && corners.length >= 3 && worst < (relaxed ? 0.115 : 0.095) &&
        Math.sqrt(sum / count) < (relaxed ? 0.059 : 0.049))
      return corners.length === 3 ? 'triangle' : 'square';
    if (split < 0) break;
    corners.push(split);
  }
  return null;
}

export function recognize(points, relaxed = false) {
  if (points.length < 6) return null;
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  const gap = points[0].distanceTo(points.at(-1)), perimeter = lengths.at(-1) + gap;
  if (perimeter < 0.24 || perimeter > 8 || gap > perimeter * (relaxed ? 0.155 : 0.085)) return null;
  lengths.push(perimeter);
  const samples = [], center = new T.Vector3();
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = i * perimeter / count;
    while (lengths[j + 1] <= d) j++;
    const p = points[j].clone().lerp(points[(j + 1) % points.length],
      (d - lengths[j]) / (lengths[j + 1] - lengths[j]));
    center.add(p);
    samples.push(p);
  }
  center.divideScalar(count);
  for (const p of samples) p.sub(center);
  const normal = new T.Vector3(), cross = new T.Vector3();
  for (let i = 0; i < count; i++)
    normal.add(cross.crossVectors(samples[i], samples[(i + 1) % count]));
  if (normal.length() < perimeter ** 2 * 0.061) return null;
  normal.normalize();
  const y = cross.crossVectors(normal, samples[0]).normalize();
  const x = new T.Vector3().crossVectors(y, normal);
  let energy = 0, depth = 0, radii = 0;
  const flat = samples.map(p => {
    const v = new T.Vector2(p.dot(x), p.dot(y));
    energy += v.lengthSq();
    radii += v.length();
    depth += p.dot(normal) ** 2;
    return v;
  });
  if (!energy || depth > 0.15 * energy) return null;
  // Rounded corners often disappear between two headset frames. Straight
  // portions still cluster around three or four directions. Compare those
  // directions over short arcs before trying the explicit corner fit.
  let c3 = 0, s3 = 0, c4 = 0, s4 = 0;
  for (let i = 0; i < count; i++) {
    const a = flat[i], b = flat[(i + 4) % count];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    c3 += Math.cos(3 * angle); s3 += Math.sin(3 * angle);
    c4 += Math.cos(4 * angle); s4 += Math.sin(4 * angle);
  }
  const three = Math.hypot(c3, s3) / count, four = Math.hypot(c4, s4) / count;
  if (three > 0.28 && three > four) return 'triangle';
  if (four > 0.28 && four > three) return 'square';
  const sides = polygon(flat, relaxed);
  if (sides) return sides;
  // A near-circle has little radial variation and no strongly concentrated
  // corners. On release, retry the more forgiving polygon fit before circling.
  const variation = 1 - radii * radii / (count * energy);
  if (variation > 0.045) return null;
  return polygon(flat, true) || 'circle';
}

export function straightStroke(points, start = 0, end = points.length - 1) {
  if (end - start < 2) return null;
  const a = points[start], b = points[end], length = a.distanceTo(b);
  if (length < 0.085) return null;
  const line = new T.Line3(a, b), nearest = new T.Vector3();
  let travel = 0;
  for (let i = start + 1; i <= end; i++) {
    travel += points[i].distanceTo(points[i - 1]);
    if (line.closestPointToPoint(points[i], true, nearest).distanceTo(points[i]) > 0.15 * length) return null;
  }
  return travel < length * 1.28 ? line : null;
}

export function crosses(first, second) {
  if (!first || !second) return false;
  const u = first.delta(new T.Vector3()), v = second.delta(new T.Vector3());
  const w = new T.Vector3().subVectors(second.start, first.start);
  const a = u.lengthSq(), b = u.dot(v), c = v.lengthSq(), det = a * c - b * b;
  if (det < 0.42 * a * c || Math.max(a, c) > 7 * Math.min(a, c)) return false;
  const s = (c * w.dot(u) - b * w.dot(v)) / det;
  const t = (b * w.dot(u) - a * w.dot(v)) / det;
  if (Math.min(s, t) < 0.16 || Math.max(s, t) > 0.84) return false;
  return first.at(s, u).distanceTo(second.at(t, v)) < 0.04 + 0.27 * Math.sqrt(Math.min(a, c));
}

// A continuous X has a connecting move between its two diagonal strokes.
// Find the two outside strokes, ignoring the connector.
export function singleStrokeCross(points) {
  if (points.length < 7) return false;
  const last = points.length - 1;
  let first = null, second = null, end = 0;
  for (let i = 2; i < last - 2; i++) {
    const line = straightStroke(points, 0, i);
    if (line) { first = line; end = i; }
    else if (first) break;
  }
  if (!first) return false;
  for (let i = last - 2; i > end; i--) {
    const line = straightStroke(points, i, last);
    if (line) second = line;
    else if (second) break;
  }
  return crosses(first, second) ? [first, second] : null;
}
