// Blacktip reef shark. Sections run from the caudal keel to the snout.
// The fins are closed, tapered foils, with a separate upper and lower tail lobe.
import * as T from 'three';
const { sin, cos, PI } = Math,
  clamp = (x) => Math.max(0, Math.min(1, x));
const hue = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t));
const body = [
  [-0.344, 0.022, 0.002, 0.003],
  [-0.316, 0.008, 0.023, 0.019],
  [-0.269, 0.001, 0.022, 0.021],
  [-0.21, 0, 0.032, 0.029],
  [-0.13, 0, 0.044, 0.04],
  [-0.025, 0.003, 0.061, 0.052],
  [0.085, 0.006, 0.077, 0.061],
  [0.168, 0.004, 0.083, 0.066],
  [0.246, 0, 0.079, 0.066],
  [0.313, -0.004, 0.067, 0.063],
  [0.379, -0.007, 0.052, 0.059],
  [0.427, -0.005, 0.035, 0.051],
  [0.466, -0.004, 0.02, 0.037],
  [0.49, -0.006, 0.012, 0.021],
  [0.5, -0.007, 0.001, 0.001],
];
function section(x) {
  let i = 0;
  while (i < body.length - 2 && x > body[i + 1][0]) i++;
  const a = body[Math.max(0, i - 1)],
    b = body[i],
    c = body[i + 1],
    d = body[Math.min(body.length - 1, i + 2)],
    h = c[0] - b[0],
    u = clamp((x - b[0]) / h);
  return [1, 2, 3].map(
    (k) =>
      b[k] +
      (c[k] - b[k]) * u * u * (3 - 2 * u) +
      h * u * (1 - u) * (((1 - u) * (c[k] - a[k])) / (c[0] - a[0]) - (u * (d[k] - b[k])) / (d[0] - b[0])),
  );
}
function width(x, y) {
  const [cy, h, w] = section(x);
  return w * Math.sqrt(Math.max(0, 1 - ((y - cy) / h) ** 2));
}
function geometry() {
  const pos = [],
    colors = [],
    ids = [];
  function ringGrid(n, m, point) {
    const start = pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < m; j++) {
        const [x, y, z, c] = point(i / n, (2 * PI * j) / m);
        pos.push(x, y, z);
        colors.push(c.r, c.g, c.b);
        if (i < n) {
          const a = start + i * m + j,
            b = start + i * m + ((j + 1) % m);
          ids.push(a, b, a + m, b, b + m, a + m);
        }
      }
  }
  ringGrid(110, 72, (u, a) => {
    const x = -0.344 + 0.844 * (0.5 - 0.5 * cos(PI * u)),
      [cy, h, w] = section(x),
      v = cos(a),
      y = cy + h * v;
    const edge = -0.29 + 0.14 * sin(10 * x) - 0.15 * Math.exp(-((x - 0.31) ** 2) / 0.002);
    let c = hue(0x9aa6a4, 0x465c67, (v + 0.08) * 0.97);
    c.lerp(new T.Color(0xe9e6d7), clamp(0.5 + (edge - v) * 10));
    c.multiplyScalar(0.97 + 0.03 * sin(347 * x + 29 * a) * sin(713 * x - 81 * a));
    return [x, y, w * sin(a), c];
  });
  // Each station is [leading x, trailing x, height, lateral offset, thickness].
  function foil(keys, side = 0, tip = 0, belly = false) {
    const curves = keys[0].map(
      (_, k) =>
        new T.CatmullRomCurve3(
          keys.map((r, i) => new T.Vector3(i, r[k], 0)),
          false,
          'catmullrom',
          0.42,
        ),
    );
    ringGrid(36, 20, (u, a) => {
      const [lead, trail, y, z, w] = curves.map((c) => c.getPoint(u).y),
        q = 0.5 - 0.5 * cos(a),
        bulge = w * sin(a) * (1.18 - 0.5 * q);
      const c = hue(belly ? 0xb6b9ae : 0x647884, 0x3e5663, u * 0.8);
      if (side && sin(a) < 0) c.lerp(new T.Color(0xd2d7cb), 0.62);
      if (tip) {
        c.lerp(new T.Color(0xe6e4ce), clamp(1 - Math.abs(u - tip + 0.034) * 16));
        c.lerp(new T.Color(0x101d25), clamp((u - tip) * 45 + 0.55));
      }
      return [lead + (trail - lead) * q, y + (side ? bulge : 0), side ? side * z : bulge, c];
    });
  }
  foil(
    [
      [0.205, -0.018, 0.044, 0, 0.02],
      [0.166, 0.018, 0.092, 0, 0.017],
      [0.109, 0.045, 0.154, 0, 0.009],
      [0.062, 0.034, 0.199, 0, 0.004],
      [0.034, 0.033, 0.202, 0, 0.0004],
    ],
    0,
    0.66,
  );
  foil(
    [
      [-0.13, -0.219, 0.024, 0, 0.009],
      [-0.165, -0.202, 0.055, 0, 0.006],
      [-0.199, -0.201, 0.077, 0, 0.0003],
    ],
    0,
    0.71,
  );
  foil(
    [
      [-0.266, -0.365, -0.004, 0, 0.02],
      [-0.324, -0.389, 0.047, 0, 0.014],
      [-0.392, -0.446, 0.108, 0, 0.008],
      [-0.445, -0.45, 0.127, 0, 0.005],
      [-0.47, -0.481, 0.15, 0, 0.003],
      [-0.5, -0.499, 0.162, 0, 0.0003],
    ],
    0,
    0.79,
  );
  foil(
    [
      [-0.282, -0.355, 0.006, 0, 0.016],
      [-0.323, -0.38, -0.044, 0, 0.01],
      [-0.386, -0.406, -0.106, 0, 0.004],
      [-0.412, -0.413, -0.118, 0, 0.0003],
    ],
    0,
    0.68,
    true,
  );
  foil(
    [
      [-0.137, -0.222, -0.024, 0, 0.01],
      [-0.176, -0.205, -0.053, 0, 0.004],
      [-0.204, -0.205, -0.065, 0, 0.0002],
    ],
    0,
    0.76,
    true,
  );
  for (const s of [-1, 1]) {
    foil(
      [
        [0.27, 0.084, -0.026, 0.035, 0.017],
        [0.224, 0.1, -0.046, 0.084, 0.014],
        [0.154, 0.063, -0.078, 0.155, 0.009],
        [0.073, 0.034, -0.107, 0.219, 0.004],
        [0.021, 0.02, -0.112, 0.243, 0.0002],
      ],
      s,
      0.79,
    );
    foil(
      [
        [-0.016, -0.125, -0.037, 0.019, 0.009],
        [-0.073, -0.13, -0.063, 0.05, 0.005],
        [-0.135, -0.137, -0.064, 0.068, 0.0002],
      ],
      s,
      0,
      true,
    );
  }
  function oval(x, y, z, rx, ry, rz, c) {
    ringGrid(9, 16, (u, a) => [
      x - rx * cos(PI * u),
      y + ry * sin(PI * u) * cos(a),
      z + rz * sin(PI * u) * sin(a),
      new T.Color(c),
    ]);
  }
  // Tapered grooves follow the actual skin instead of floating above it.
  function groove(fn, r, c) {
    const path = new T.CatmullRomCurve3(
      Array.from({ length: 17 }, (_, i) => new T.Vector3(...fn(i / 16))),
    );
    const frames = path.computeFrenetFrames(24, false);
    ringGrid(24, 7, (u, a) => {
      const i = Math.round(u * 24),
        w = r * (0.12 + 0.88 * sin(PI * u) ** 0.52);
      const p = path
        .getPointAt(u)
        .addScaledVector(frames.normals[i], w * cos(a))
        .addScaledVector(frames.binormals[i], w * sin(a));
      return [p.x, p.y, p.z, new T.Color(c)];
    });
  }
  for (const s of [-1, 1]) {
    const x = 0.402,
      y = 0.004,
      z = s * width(x, y);
    oval(x, y, z, 0.009, 0.008, 0.003, 0x34404a);
    oval(x, y, z + s * 0.002, 0.0065, 0.0065, 0.0025, 0xc3b486);
    oval(x, y, z + s * 0.004, 0.0049, 0.005, 0.0018, 0x061019);
    oval(x + 0.0016, y + 0.002, z + s * 0.006, 0.00145, 0.00145, 0.0005, 0xffffff);
    oval(0.455, -0.015, s * width(0.455, -0.015), 0.004, 0.0017, 0.001, 0x27272a);
    for (let i = 0; i < 5; i++)
      groove(
        (u) => {
          const x = 0.332 - 0.015 * i - 0.006 * sin(PI * u) + 0.006 * u,
            y = 0.024 - 0.005 * i - u * (0.068 - 0.004 * i);
          return [x, y, s * (width(x, y) + 0.0003)];
        },
        0.0019,
        0x25313a,
      );
    groove(
      (u) => {
        const x = 0.35 + 0.086 * u,
          y = -0.037 - 0.005 * sin(PI * u) + 0.006 * u;
        return [x, y, s * width(x, y)];
      },
      0.002,
      0x332c2b,
    );
  }
  const g = new T.BufferGeometry();
  g.setIndex(ids);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.18;
  return g;
}
export function createShark() {
  const group = new T.Group(),
    motion = { value: new T.Vector3() },
    g = geometry();
  const shader = `
 uniform vec3 sharkMotion;
 float flex(float x){
   float q=clamp((.26-x)/.76,0.,1.);
   return q*q*((.071+.044*sharkMotion.y)*sin(sharkMotion.x-3.85*q)-.21*sharkMotion.z)+.005*sin(sharkMotion.x+.6)*(1.-q);
 }
 `;
  function deform(s) {
    s.uniforms.sharkMotion = motion;
    s.vertexShader =
      shader +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nobjectNormal.x-=(flex(position.x+.003)-flex(position.x-.003))*objectNormal.z/.006;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfloat wave=flex(position.x); transformed.z+=wave; transformed.x+=1.32*wave*wave; transformed.y+=.04*abs(position.z)*sin(sharkMotion.x*.5);',
        );
  }
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 23,
    specular: 0x34414c,
  });
  mat.onBeforeCompile = deform;
  const m = new T.Mesh(g, mat);
  m.name = 'shark';
  m.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
  });
  m.customDepthMaterial.onBeforeCompile = deform;
  group.add(m);
  return {
    group,
    animate(t, phase, effort, turn) {
      motion.value.set(phase, effort, turn);
    },
  };
}
