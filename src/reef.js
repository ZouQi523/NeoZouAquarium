import { sx, sz } from './dimensions.js';
// All geometry is built here. Coordinates are in tank units; positive Z is the viewing side.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (c) => new THREE.Color(c);
const { sin, cos, PI, exp, pow, sqrt } = Math,
  TAU = 2 * PI;
const sat = (x) => Math.max(0, Math.min(1, x));
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function hash(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 144269);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, z) {
  const a = Math.floor(x),
    b = Math.floor(y),
    c = Math.floor(z);
  x -= a;
  y -= b;
  z -= c;
  x *= x * (3 - 2 * x);
  y *= y * (3 - 2 * y);
  z *= z * (3 - 2 * z);
  const layer = (k) =>
    (hash(a, b, k) * (1 - x) + hash(a + 1, b, k) * x) * (1 - y) +
    (hash(a, b + 1, k) * (1 - x) + hash(a + 1, b + 1, k) * x) * y;
  return layer(c) * (1 - z) + layer(c + 1) * z;
}
// Tileable pigment and relief. Tiny cavities are scattered into a rough mineral surface.
function surface(kind) {
  const random = rng(173),
    n = 512,
    buf = new Uint8Array(n * n * 4);
  const tile = (f, x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    x -= i;
    y -= j;
    return (
      (hash(i % f, j % f, f) * (1 - x) + hash((i + 1) % f, j % f, f) * x) * (1 - y) +
      (hash(i % f, (j + 1) % f, f) * (1 - x) + hash((i + 1) % f, (j + 1) % f, f) * x) * y
    );
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const t = (f) => tile(f, (x * f) / n, (y * f) / n),
        p = random();
      const v =
        kind === 'sand'
          ? 0.76 + 0.1 * t(16) + 0.14 * p - (p < 0.047 ? 0.38 : 0)
          : 0.34 + 0.23 * t(8) + 0.22 * t(32) + 0.23 * t(128) + 0.14 * p;
      const i = (y * n + x) * 4;
      buf[i] = buf[i + 1] = buf[i + 2] = 255 * sat(v);
      buf[i + 3] = 255;
    }
  const stamp = (x, y, r, amount) => {
    for (let a = -Math.ceil(r); a <= r; a++)
      for (let b = -Math.ceil(r); b <= r; b++) {
        const d = sqrt(a * a + b * b) / r;
        if (d > 1) continue;
        const i = (((y + b + n) % n) * n + ((x + a + n) % n)) * 4;
        const v = buf[i] * (1 - amount * sat((0.87 - d) * 3)) + (d > 0.81 ? 17 : 0);
        buf[i] = buf[i + 1] = buf[i + 2] = Math.min(255, v);
      }
  };
  for (let i = 0; i < (kind === 'sand' ? 1250 : 2400); i++)
    stamp(
      (random() * n) | 0,
      (random() * n) | 0,
      kind === 'sand' ? 1 + 2 * random() : 1 + 9 * pow(random(), 3),
      0.22 + 0.65 * random(),
    );
  const tex = new THREE.DataTexture(buf, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipMapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Index neighbouring rings into a continuous surface, sharing normals across the seam.
class Batch {
  p = [];
  c = [];
  uv = [];
  i = [];
  bend = [];
  add(p, col, w = 0) {
    const n = this.p.length / 3;
    this.p.push(p.x, p.y, p.z);
    this.c.push(col.r, col.g, col.b);
    this.uv.push(0.47 * p.x + 0.19 * p.y, 0.49 * p.z - 0.45 * p.y);
    this.bend.push(w);
    return n;
  }
  join(a, b, n, closed = true, flip = false) {
    for (let i = 0; i < n - (closed ? 0 : 1); i++) {
      const j = (i + 1) % n;
      if (flip) this.i.push(a + i, b + i, a + j, a + j, b + i, b + j);
      else this.i.push(a + i, a + j, b + i, a + j, b + j, b + i);
    }
  }
  build(scene, name, options = {}, sway = null) {
    const g = new THREE.BufferGeometry();
    for (const [key, data, size] of [
      ['position', this.p, 3],
      ['color', this.c, 3],
      ['uv', this.uv, 2],
    ]) {
      g.setAttribute(key, new THREE.Float32BufferAttribute(data, size));
    }
    g.setIndex(this.i);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, ...options });
    if (sway) {
      g.setAttribute('bend', new THREE.Float32BufferAttribute(this.bend, 1));
      m.customProgramCacheKey = () => 'reef-current-v1';
      m.onBeforeCompile = (s) => {
        s.uniforms.uReefTime = sway;
        s.vertexShader =
          'uniform float uReefTime; attribute float bend;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          float phase=uReefTime*1.12+position.x*.77+position.z*.54-position.y*.61;
          transformed.x+=bend*(sin(phase)+.26*sin(phase*1.7+uReefTime*.43));
          transformed.z+=bend*.38*cos(phase*1.27);
          transformed.y-=bend*.08*sin(phase*2.);
        `,
          );
      };
    }
    const mesh = new THREE.Mesh(g, m);
    mesh.name = name;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
}
function tube(batch, path, n = 6) {
  let side, last;
  for (let j = 0; j < path.length; j++) {
    const [p, r, c, w = 0] = path[j],
      t = path[Math.min(j + 1, path.length - 1)][0]
        .clone()
        .sub(path[Math.max(0, j - 1)][0])
        .normalize();
    if (!side) side = Math.abs(t.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1);
    const up = t.clone().cross(side).normalize();
    side = up.clone().cross(t).normalize();
    const start = batch.p.length / 3;
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      batch.add(
        p
          .clone()
          .addScaledVector(side, r * cos(a))
          .addScaledVector(up, r * sin(a)),
        c,
        w,
      );
    }
    if (j) batch.join(last, start, n);
    last = start;
  }
  for (let i = 1; i < n - 1; i++) batch.i.push(last, last + i, last + i + 1);
}
function oval(batch, p, rx, ry, rz, col, n = 7, m = 4, form = null) {
  let last;
  for (let j = 0; j <= m; j++) {
    const h = PI * (j / m - 0.5),
      start = batch.p.length / 3;
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n,
        x = cos(a) * cos(h),
        y = sin(h),
        z = -sin(a) * cos(h);
      if (form) {
        const [q, c] = form(x, y, z);
        batch.add(q, c);
      } else
        batch.add(
          V(p.x + x * rx, p.y + y * ry, p.z + z * rz),
          col.clone().multiplyScalar(0.69 + 0.31 * y),
        );
    }
    if (j) batch.join(last, start, n);
    last = start;
  }
}
export function createReef(scene) {
  const rand = rng(84631),
    R = (a, b) => a + (b - a) * rand(),
    pick = (a) => a[Math.floor(rand() * a.length)];
  const sand = new Batch(),
    rock = new Batch(),
    coral = new Batch(),
    plants = new Batch(),
    current = { value: 0 };
  const obstacles = [],
    shadows = [];
  const floor = (x, z) =>
    0.28 +
    0.14 * noise(x * 0.75, 1, z * 0.8) +
    0.021 * sin(12 * z + 1.1 * sin(x * 2) + x * 1.5) +
    0.13 * sat(-z * 0.43) +
    0.12 * exp(-((Math.abs(x) - 4.4) ** 2 + z * z) * 0.55);
  const shadow = (x, z, rx, rz, amount) => shadows.push({ x, z, rx, rz, amount });
  const ao = (x, z) => {
    let a = 1;
    for (const s of shadows) {
      const d = ((x - s.x) / s.rx) ** 2 + ((z - s.z) / s.rz) ** 2;
      if (d < 4) a *= 1 - s.amount * exp(-d * 1.76);
    }
    return Math.max(0.12, a);
  };
  function boulder(x, y, z, rx, ry, rz, small = false) {
    const seed = R(1, 100),
      tilt = R(-0.24, 0.24);
    shadow(x, z, rx * 1.45, rz * 1.48, 0.89);
    const obj = { x, y, z, rx: rx * 1.05, ry: ry * 1.08, rz: rz * 1.05 };
    if (!small) obstacles.push(obj);
    const dark = C(pick(['#2f2531', '#252d38', '#352937', '#30333a'])),
      light = C(pick(['#a28975', '#887687', '#9a927c', '#82747a']));
    oval(rock, null, 0, 0, 0, null, small ? 12 : 36, small ? 8 : 22, (a, b, c) => {
      const f = (k) => noise(a * k + seed, b * k, c * k),
        n = f(2.2),
        grain = f(9.7);
      const d = 0.71 + 0.39 * n + 0.21 * f(5) + 0.17 * grain - 0.19 * sat((0.27 - grain) * 6);
      const box = (t) => Math.sign(t) * pow(Math.abs(t), 0.8);
      const p = V(x + rx * box(a) * d, y + ry * (box(b) * d + tilt * a), z + rz * box(c) * d);
      p.x = THREE.MathUtils.clamp(p.x, -6.97, 6.97);
      p.y = Math.max(0.02, p.y);
      const pat = f(3.4) * 0.65 + grain * 0.35;
      const col = dark.clone().lerp(light, sat((pat - 0.27) * 1.45));
      if (n > 0.62) col.lerp(C('#a64869'), sat((n - 0.62) * 3.6));
      if (f(4.7) > 0.68) col.lerp(C('#84874c'), 0.4);
      let shade = 0.48 + 0.55 * sat(0.43 + b);
      for (const o of obstacles)
        if (o !== obj) {
          const dist = ((p.x - o.x) / o.rx) ** 2 + ((p.y - o.y) / o.ry) ** 2 + ((p.z - o.z) / o.rz) ** 2;
          shade *= 0.42 + 0.58 * sat((dist - 0.78) * 0.8);
        }
      return [p, col.multiplyScalar(shade * (0.62 + 0.68 * grain))];
    });
  }
  [
    [-4.75, 0.81, -1.38, 1.97, 0.91, 1.33],
    [-3.17, 0.66, -0.64, 1.34, 0.64, 1.04],
    [-5.23, 0.6, 0.16, 1.32, 0.68, 0.86],
    [-4.34, 1.65, -1.31, 1.26, 0.86, 1.03],
    [-4.8, 2.21, -1.26, 1.08, 0.52, 0.77],
    [-3.49, 1.42, -0.39, 0.88, 0.56, 0.67],
    [-2.21, 0.58, -0.43, 0.8, 0.49, 0.63],
    [-4.27, 0.76, 0.65, 0.85, 0.53, 0.62],
    [4.57, 0.73, -1.14, 1.95, 0.83, 1.34],
    [3.05, 0.59, -0.59, 1.17, 0.55, 0.95],
    [5.34, 0.65, 0.34, 1.29, 0.64, 0.84],
    [4.96, 1.43, -1.15, 1.22, 0.68, 1.04],
    [3.92, 1.18, -0.31, 0.89, 0.52, 0.67],
    [2.2, 0.49, -0.06, 0.67, 0.34, 0.57],
    [5.8, 1.13, -0.19, 0.67, 0.58, 0.57],
  ].forEach((b) => boulder(...b));
  for (let i = 0; i < 49; i++) {
    const x = pick([-1, 1]) * R(1.75, 6.75),
      z = R(-1.4, 1.95),
      s = R(0.09, 0.41);
    boulder(x, floor(x, z) + s * 0.16, z, s, s * R(0.47, 0.91), s * R(0.6, 1.15), true);
  }

  // Irregular branching Acropora. Parent and daughter branches overlap at the fork.
  function antlers(x, y, z, h, width, base, tip, count = 9, fan = false) {
    const root = V(x, y, z),
      c = C(base),
      end = C(tip),
      origin = C('#522b47').lerp(c, 0.22);
    function stem(p, dir, len, r, level, t) {
      const path = [],
        side = V(R(-0.25, 0.25), 0, R(-0.24, 0.24));
      for (let j = 0; j <= 4; j++) {
        const q = j / 4,
          pos = p
            .clone()
            .addScaledVector(dir, len * q)
            .addScaledVector(side, len * q * q);
        pos.y += len * 0.24 * q * q;
        const tint = origin
          .clone()
          .lerp(c, sat(0.24 + t * 0.95 + q * 0.4))
          .lerp(end, level === 0 ? pow(q, 2) * 0.89 : q * 0.08);
        path.push([pos, r * (1 - 0.19 * q) * (j === 4 ? 0.72 : 1), tint]);
      }
      // Round off the growing tip and sprout short, pale corallites.
      const top = path[4][0],
        tangent = top.clone().sub(path[3][0]).normalize();
      path.push([top.clone().addScaledVector(tangent, r * 0.43), r * 0.22, path[4][2]]);
      tube(coral, path, 5);
      if (level === 0) {
        const ang = top.x * 43 + top.z * 37 + top.y * 15;
        for (let k = 1; k <= 3; k += 2) {
          const a = ang + k * 2.4,
            o = path[k][0],
            d = V(cos(a), 0.95, sin(a)).normalize();
          const reach = r * (1.3 + 1.6 * noise(o.x * 7, o.y * 7, o.z * 7));
          tube(
            coral,
            [
              [o, r * 0.63, c],
              [o.clone().addScaledVector(d, reach), r * 0.42, path[4][2]],
            ],
            4,
          );
        }
      }
      if (!level) return;
      for (let j = 0; j < 3; j++) {
        const d = dir
          .clone()
          .multiplyScalar(0.54)
          .add(V(R(-0.7, 0.7), R(0.25, 0.75), R(-0.6, 0.6) * (fan ? 0.22 : 1)))
          .normalize();
        stem(path[j + 2][0], d, len * R(0.5, 0.81), r * R(0.48, 0.74), level - 1, t + 0.29);
      }
    }
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        l = sqrt((i + 0.3) / count),
        dir = V(cos(a) * l * width, R(0.76, 1.05) - l * 0.43, sin(a) * l * width * (fan ? 0.18 : 0.83));
      stem(
        root.clone().add(V(dir.x * 0.13 * h, 0, dir.z * 0.13 * h)),
        dir,
        h * R(0.38, 0.56),
        h * R(0.035, 0.057),
        2,
        0,
      );
    }
    obstacles.push({
      x,
      y: y + h * 0.42,
      z,
      rx: h * width * 0.68,
      ry: h * 0.6,
      rz: h * (fan ? 0.22 : 0.55),
    });
  }
  antlers(-4.84, 2.48, -1.27, 1.45, 1.24, '#f36169', '#ffc3a0', 12);
  antlers(-3.43, 1.75, -0.54, 0.92, 1.15, '#8451ce', '#ebacff');
  antlers(-5.93, 1.09, -0.17, 0.81, 1.1, '#eb6642', '#ffb652', 7);
  antlers(-2.2, 0.86, -0.42, 0.68, 1.1, '#eb8663', '#ffdcc2', 7);
  antlers(5.04, 1.83, -1.18, 1.24, 1.53, '#e65034', '#ff9556', 12, true);
  antlers(3.57, 1.44, -0.34, 0.91, 1.26, '#396cb4', '#74e8fa', 9);
  antlers(5.86, 1.59, -0.21, 0.72, 1.1, '#ad4486', '#ffa4cd', 8);
  antlers(2.32, 0.79, -0.14, 0.61, 1.2, '#8255c3', '#df95ff', 6);
  // Ruffled shelves grow in overlapping tiers, each with a paler growing edge.
  function plates(x, y, z, r, base, edge) {
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4,
        size = r * R(0.42, 0.82) * (1 - k * 0.035),
        cx = x + cos(a) * r * 0.52,
        cz = z + sin(a) * r * 0.46;
      const tilt = R(-0.33, 0.33),
        phase = R(0, 6),
        n = 34;
      let last;
      for (let j = 0; j < 8; j++) {
        const t = [0.01, 0.23, 0.44, 0.67, 0.89, 0.98, 1, 0.985][j],
          start = coral.p.length / 3;
        for (let i = 0; i < n; i++) {
          const u = (i * TAU) / n,
            d =
              size * t * (1 + 0.13 * sin(5 * u + phase) + 0.07 * cos(8 * u) + 0.07 * sin(3 * u - phase));
          const h =
            size *
            (0.32 * t * t +
              tilt * cos(u) * t +
              0.09 * sin(u * 5 + phase) * t * t -
              0.31 * sin(u) * t -
              (j === 7 ? 0.045 : 0));
          const color = C(base)
            .lerp(C(edge), [0, 0, 0, 0, 0.08, 0.57, 0.91, 0.38][j])
            .multiplyScalar((0.55 + 0.49 * t) * R(0.87, 1.07));
          coral.add(V(cx + d * cos(u), y + k * r * 0.101 + h, cz + d * sin(u)), color);
        }
        if (j) coral.join(last, start, n, true, true);
        last = start;
      }
    }
  }
  plates(-4.95, 1.51, -0.38, 0.83, '#cf413b', '#ff9a5f');
  plates(-3.16, 1.14, 0.12, 0.57, '#6da342', '#cfff78');
  plates(-5.54, 0.77, 0.78, 0.43, '#6560bf', '#d9abff');
  plates(4.84, 1.18, -0.05, 0.82, '#cc4354', '#ff9883');
  plates(2.91, 0.83, 0.13, 0.49, '#e5882a', '#ffe174');
  plates(5.73, 0.87, 0.8, 0.54, '#7c5391', '#ff93d0');
  function sponges(x, y, z, h, base, edge) {
    for (let k = 0; k < 10; k++) {
      const a = k * 2.4,
        l = sqrt(k / 10),
        r = R(0.09, 0.16) * h,
        height = h * R(0.45, 1) * (1 - 0.33 * l);
      let last;
      const rings = [
        [0, 0.65, 0, 0.35],
        [0.38, 0.79, 0, 0.72],
        [0.91, 1, 0.08, 1],
        [1, 0.94, 0.9, 1],
        [0.98, 0.69, 0.7, 1],
        [0.86, 0.62, 0, 0.36],
        [0.48, 0.11, 0, 0.04],
      ];
      for (const [t, s, b, v] of rings) {
        const start = coral.p.length / 3;
        for (let i = 0; i < 13; i++) {
          const u = (TAU * i) / 13,
            d = r * s * (1 + 0.065 * sin(u * 4 + a)),
            spread = h * l * (0.23 + 0.26 * t);
          coral.add(
            V(
              x + spread * cos(a) + d * cos(u),
              y + t * height + 0.1 * d * sin(u * 3 + a),
              z + spread * sin(a) - d * sin(u),
            ),
            C(base)
              .lerp(C(edge), b)
              .multiplyScalar(v * R(0.81, 1)),
          );
        }
        if (last !== undefined) coral.join(last, start, 13);
        last = start;
      }
    }
  }
  sponges(-4.1, 1.86, -0.23, 0.67, '#893780', '#ec93eb');
  sponges(-2.68, 0.37, 0.43, 0.53, '#e66b21', '#ffd450');
  sponges(4, 1.34, 0.04, 0.58, '#ed9a1c', '#ffe279');
  sponges(5.13, 1.03, 0.97, 0.54, '#924180', '#f692c2');
  function anemone(x, y, z, r, base, tip) {
    const n = r > 0.46 ? 93 : 52;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        l = sqrt((i + 0.4) / n),
        h = r * (1.13 - 0.59 * l) * R(0.65, 1.13),
        phase = R(0, 6),
        th = r * R(0.037, 0.067);
      const path = [];
      for (let j = 0; j < 8; j++) {
        const t = [0, 0.2, 0.42, 0.65, 0.83, 0.91, 0.97, 1][j],
          spread = r * l * (0.35 + 0.68 * t);
        const pt = V(
          x + spread * cos(a) + r * 0.09 * sin(phase + 4 * t) * t,
          y + t * h,
          z + spread * sin(a) + r * 0.09 * cos(phase + 3 * t) * t,
        );
        const color = C(base)
          .lerp(C(tip), pow(t, 3.4))
          .multiplyScalar(0.35 + 0.75 * t);
        path.push([pt, th * [1, 1, 0.87, 0.82, 1.13, 1.3, 0.87, 0.24][j], color, h * t * t * 0.19]);
      }
      tube(plants, path, 6);
    }
    shadow(x, z, r, r, 0.74);
  }
  anemone(-4.13, 1.08, 0.71, 0.65, '#418c62', '#cbff79');
  anemone(-3.45, 0.54, 1.18, 0.35, '#864885', '#ffa1cb');
  anemone(-5.89, 0.36, 1.27, 0.36, '#428a7e', '#68ffd9');
  anemone(3.98, 0.61, 0.75, 0.67, '#994053', '#ff9677');
  anemone(3.04, 0.36, 1.1, 0.39, '#499965', '#caff70');
  anemone(5.55, 0.37, 1.48, 0.33, '#347582', '#6ee9cb');

  // Slightly folded blades, narrow at the base and tapering to a point.
  function grass(x, z, h, n, base, tip) {
    const y = floor(x, z) - 0.08;
    shadow(x, z, 0.17 + h * 0.21, 0.18 + h * 0.15, 0.7);
    for (let k = 0; k < n; k++) {
      const a = k * 2.4,
        l = sqrt((k + 0.4) / n),
        height = h * R(0.62, 1.07) * (1 - 0.39 * l * l),
        width = R(0.011, 0.029) * h + 0.012;
      const phase = R(0, 6);
      let last;
      for (let j = 0; j <= 9; j++) {
        const t = j / 9,
          dir = a + 0.9 * t + 0.31 * sin(phase + 4 * t),
          s = width * (0.33 + 0.82 * sin(PI * pow(t, 0.68))) * (1 - pow(t, 6) * 0.99);
        const spread = l * (0.09 + h * (0.09 + 0.34 * t * t));
        const p = V(
          x + spread * cos(a) + height * 0.068 * t * sin(phase + 6 * t),
          y + height * t,
          z + spread * sin(a),
        );
        const start = plants.p.length / 3;
        for (const side of [-1, 0, 1]) {
          const col = C(base)
            .lerp(C(tip), pow(t, 1.4) * 0.83)
            .multiplyScalar((0.36 + 0.68 * t) * (side === 0 ? 1.18 : 1));
          const blade = V(
            p.x + s * (side * sin(dir) + (side === 0 ? 0.27 * cos(dir) : 0)),
            p.y,
            p.z + s * (side * cos(dir) - (side === 0 ? 0.27 * sin(dir) : 0)),
          );
          // Bend back into the water volume before accounting for the moving tips.
          const weight = t * t * h * 0.076;
          const inside = (v, m) =>
            Math.abs(v) < m - 0.22
              ? v
              : Math.sign(v) * (m - 0.22 + 0.22 * Math.tanh((Math.abs(v) - m + 0.22) / 0.22));
          blade.x = inside(blade.x, 6.97 - weight * 1.26);
          blade.z = inside(blade.z, 2.97 - weight * 0.4);
          plants.add(blade, col, weight);
        }
        if (j) plants.join(last, start, 3, false);
        last = start;
      }
    }
  }
  for (const [x, z, h] of [
    [-6.21, -1.83, 3.58],
    [-5.65, -2.36, 3.22],
    [-6.48, -0.44, 2.53],
    [-3.16, -2.42, 2.45],
    [-2.64, -2.28, 2.05],
    [2.84, -2.32, 2.21],
    [3.66, -2.31, 2.97],
    [5.77, -2.33, 3.43],
    [6.34, -1.52, 3.11],
    [6.48, 0.28, 1.92],
  ]) {
    grass(x, z, h, 27, '#134536', pick(['#80ae41', '#45ad6c', '#48b28c']));
  }
  for (let i = 0; i < 39; i++) {
    grass(
      pick([-1, 1]) * R(1.64, 6.69),
      R(0.66, 2.29),
      R(0.19, 0.68),
      12,
      '#174d42',
      pick(['#7ab243', '#97c94a', '#42b485']),
    );
  }
  for (let i = 0; i < 565; i++) {
    const x = R(-6.91, 6.91),
      z = R(-2.8, 2.92);
    const r = R(0.012, 0.042) + (Math.abs(x) > 1.52 && z < 2.35 ? 0.14 : 0.04) * pow(rand(), 7);
    oval(
      rock,
      V(x, floor(x, z) + 0.008, z),
      r,
      r * R(0.32, 0.74),
      r * R(0.53, 1.05),
      C(pick(['#b6a699', '#dbcaad', '#786662', '#c99078', '#ebdbbb', '#697076'])),
      6,
      3,
    );
    if (r > 0.065) shadow(x, z, r * 1.52, r * 1.29, 0.62);
  }
  seaStar(-1.48, 1.72, 0.41, floor, coral);
  shadow(-1.48, 1.72, 0.38, 0.29, 0.61);
  // Broad pockets of shade and contact shadows stay anchored to the sand.
  const nx = 140,
    nz = 66;
  for (let j = 0; j <= nz; j++) {
    const z = (6 * j) / nz - 3;
    for (let i = 0; i <= nx; i++) {
      const x = (14 * i) / nx - 7;
      const col = C('#eddcc2')
        .lerp(C('#b6a38c'), noise(x * 2, 3, z * 2) * 0.72)
        .multiplyScalar(ao(x, z) * (0.87 + 0.13 * noise(x, 5, z)));
      sand.add(V(x, floor(x, z), z), col);
    }
    if (j) sand.join((j - 1) * (nx + 1), j * (nx + 1), nx + 1, false, true);
  }
  for (const [a, b, n] of [
    [[-7, 3], [7, 3], nx],
    [[7, -3], [-7, -3], nx],
    [[-7, -3], [-7, 3], nz],
    [[7, 3], [7, -3], nz],
  ]) {
    let last;
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n,
        z = a[1] + ((b[1] - a[1]) * i) / n,
        y = floor(x, z),
        start = sand.p.length / 3;
      for (const t of [0, 0.4, 0.78, 1])
        sand.add(
          V(x, t * y, z),
          C('#937960').multiplyScalar(0.45 + 0.55 * t + 0.15 * noise(x * 3, t, z * 3)),
        );
      if (i) sand.join(last, start, 4, false, true);
      last = start;
    }
  }
  const grit = surface('sand'),
    limestone = surface('rock');
  const sandMesh = sand.build(scene, 'Aragonite sand', { map: grit, bumpMap: grit, bumpScale: 0.006 });
  const rockMesh = rock.build(scene, 'Live rock and gravel', {
    map: limestone,
    bumpMap: limestone,
    bumpScale: 0.021,
  });
  encrust(rockMesh.geometry, coral);
  const coralMesh = coral.build(scene, 'Stony corals and sponges', {
    side: THREE.DoubleSide,
    bumpMap: grit,
    bumpScale: 0.004,
  });
  const plantMesh = plants.build(
    scene,
    'Anemones and seagrass',
    { side: THREE.DoubleSide, roughness: 0.61 },
    current,
  );
  // Lay out the original reef in the larger footprint. Apply the same
  // transform to avoidance ellipsoids, leaving the fish meshes unscaled.
  const beds = [sandMesh, rockMesh, coralMesh, plantMesh];
  skyShade(beds);
  for (const mesh of beds) mesh.geometry.scale(sx, 1, sz);
  for (const o of obstacles) {
    o.x *= sx;
    o.rx *= sx;
    o.z *= sz;
    o.rz *= sz;
  }
  return {
    obstacles,
    update(t) {
      current.value = t;
    },
  };
}

// Small colonies of button polyps attach to outward-facing vertices of the limestone.
function encrust(geometry, batch) {
  const { position, normal } = geometry.attributes;
  const colonies = [
    [-5.33, 2.22, '#df6331', '#ffbb39'],
    [-4.28, 2.41, '#8f54cf', '#9df6af'],
    [-3.58, 1.59, '#eb6335', '#ffc457'],
    [-5.96, 1.01, '#dd5778', '#ffbb72'],
    [-2.06, 0.69, '#76ab2e', '#e2ff5c'],
    [3.44, 1.12, '#a34390', '#ff9b42'],
    [4.73, 1.93, '#83af30', '#d6f55c'],
    [5.64, 1.42, '#d74b74', '#ffc450'],
    [4.76, 0.78, '#4869bb', '#79e5eb'],
    [2.14, 0.59, '#de5f2c', '#ffae31'],
  ];
  const rand = rng(126);
  for (const [x, y, skirt, mouth] of colonies) {
    const centers = [];
    for (let i = 0; i < position.count; i++) {
      const p = V().fromBufferAttribute(position, i),
        n = V().fromBufferAttribute(normal, i);
      if (
        n.z < 0.27 ||
        n.y < -0.28 ||
        ((p.x - x) / 0.38) ** 2 + ((p.y - y) / 0.23) ** 2 > 1 ||
        p.z < -0.85
      )
        continue;
      if (centers.some((q) => p.distanceToSquared(q) < 0.009)) continue;
      centers.push(p);
      const a = n
          .clone()
          .cross(V(0, 1, 0))
          .normalize(),
        b = n.clone().cross(a);
      const r = 0.044 + 0.032 * rand(),
        count = 8;
      let last;
      for (const [height, size, color] of [
        [-0.26, 0.66, '#452940'],
        [0.58, 1, skirt],
        [0.52, 0.64, '#593856'],
        [0.61, 0.2, mouth],
      ]) {
        const start = batch.p.length / 3;
        for (let j = 0; j < count; j++) {
          const t = (TAU * j) / count,
            d = r * size * (size === 1 && j % 2 ? 0.68 : 1);
          batch.add(
            p
              .clone()
              .addScaledVector(n, height * r)
              .addScaledVector(a, d * cos(t))
              .addScaledVector(b, d * sin(t)),
            C(color),
          );
        }
        if (last !== undefined) batch.join(last, start, count);
        last = start;
      }
      for (let j = 1; j < count - 1; j++) batch.i.push(last, last + j, last + j + 1);
    }
  }
}

function seaStar(x, z, r, floor, batch) {
  const center = V(x, floor(x, z) + 0.05, z);
  oval(batch, center, 0.31 * r, 0.15 * r, 0.31 * r, C('#d15422'), 12, 5);
  for (let i = 0; i < 5; i++) {
    const path = [];
    for (let k = 0; k < 9; k++) {
      const t = k / 8,
        a = (i * TAU) / 5 + 0.44 + 0.24 * t * t * sin(7 * i + 1);
      const u = x + r * t * cos(a),
        v = z + r * t * sin(a),
        w = r * (0.204 - 0.182 * t);
      const p = V(u, floor(u, v) + w * 0.4 + 0.012, v);
      path.push([p, w, C('#d3481f').lerp(C('#ff8037'), t)]);
      if (k > 1 && k < 8) oval(batch, V(u, p.y + w * 0.91, v), 0.012, 0.011, 0.012, C('#ffba60'), 5, 3);
    }
    tube(batch, path, 8);
  }
}

// Sample sky visibility once on construction. A small depth grid per direction
// catches crevices and shadows cast by neighbouring colonies without a per-frame pass.
function skyShade(meshes) {
  const N = 256,
    scale = 14,
    depth = new Float32Array(N * N);
  const fields = meshes.map(({ geometry: g }) => ({
    p: g.attributes.position.array,
    c: g.attributes.color.array,
    cover: new Float32Array(g.attributes.position.count),
    cell: new Int32Array(g.attributes.position.count),
    d: new Float32Array(g.attributes.position.count),
  }));
  const lights = [
    [0.24, 1, 0.23],
    [-0.42, 1, 0.23],
    [0.67, 1, -0.33],
    [-0.19, 1, -0.83],
    [0.13, 0.67, 1],
    [-0.9, 0.73, -0.27],
    [1, 0.65, 0.42],
  ];
  for (const dir of lights) {
    const w = V(...dir).normalize(),
      u = V(0, 0, 1).cross(w).normalize(),
      v = w.clone().cross(u);
    depth.fill(-100);
    for (const f of fields) {
      for (let j = 0, i = 0; i < f.p.length; j++, i += 3) {
        const x = f.p[i],
          y = f.p[i + 1] - 2,
          z = f.p[i + 2];
        const a = Math.round(128 + scale * (x * u.x + y * u.y + z * u.z)),
          b = Math.round(128 + scale * (x * v.x + y * v.y + z * v.z));
        const k = (f.cell[j] = a + b * N),
          d = (f.d[j] = x * w.x + y * w.y + z * w.z);
        depth[k] = Math.max(depth[k], d);
      }
    }
    for (const f of fields) {
      for (let j = 0; j < f.d.length; j++) {
        const k = f.cell[j],
          d = f.d[j] + 0.087;
        f.cover[j] +=
          ((depth[k] > d) * 2 +
            (depth[k + 1] > d) +
            (depth[k - 1] > d) +
            (depth[k + N] > d) +
            (depth[k - N] > d)) /
          6;
      }
    }
  }
  for (const [m, f] of fields.entries()) {
    for (let j = 0, i = 0; i < f.c.length; j++, i += 3) {
      const occlusion = f.cover[j] / lights.length,
        brightness = [1, 1.16, 1.35, 1.19][m];
      const value = brightness * (1 - 0.69 * occlusion);
      f.c[i] *= value * (1 - 0.12 * occlusion);
      f.c[i + 1] *= value;
      f.c[i + 2] *= value * (1 + 0.14 * occlusion);
    }
  }
}
