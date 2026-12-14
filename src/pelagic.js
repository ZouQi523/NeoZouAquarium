// All construction dimensions are metres at unit reference size. +X is forward.
// Shared surface builder for closed rings, tapered foils and patterned skin.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { sin, cos, PI, abs, sqrt, pow } = Math,
  tau = 2 * PI,
  sat = (x) => Math.max(0, Math.min(1, x)),
  mix = (a, b, t) => a + (b - a) * t;
const col = (x) => new T.Color(x),
  blend = (a, b, t) => col(a).lerp(col(b), sat(t));
function grid(n, m, fn, flip = false) {
  const p = [],
    c = [],
    idx = [];
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const [x, y, z, k] = fn(i / n, j / m);
      p.push(x, y, z);
      c.push(...col(k).toArray());
      const a = j * (n + 1) + i,
        b = a + n + 1;
      if (i < n && j < m) idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  if (flip) idx.reverse();
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
function oval(x, y, z, a, b, d, color, n = 16, m = 12) {
  return grid(
    n,
    m,
    (u, v) => {
      const t = tau * v,
        h = PI * u,
        X = cos(h),
        Y = sin(h) * cos(t),
        Z = sin(h) * sin(t);
      return [x + a * X, y + b * Y, z + d * Z, typeof color === 'function' ? color(X, Y, Z) : color];
    },
    true,
  );
}
function cord(points, r, color, n = 16) {
  const g = new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    n,
    r,
    6,
    false,
  );
  g.deleteAttribute('uv');
  const c = [];
  for (let i = 0; i < g.attributes.position.count; i++) c.push(...col(color).toArray());
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  return g;
}
const mat = () =>
  new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, specular: 0x29343a, shininess: 23 });
function mesh(parts, name) {
  const m = new T.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), mat());
  m.name = name;
  return m;
}
function interp(rows, t) {
  const i = Math.min(rows.length - 2, Math.floor(t * (rows.length - 1)));
  return rows[i].map((x, k) => mix(x, rows[i + 1][k], t * (rows.length - 1) - i));
}
// Tapered vertical fins. Each section specifies height, leading and trailing x.
function fin(rows, k, sign = 1) {
  return grid(
    12,
    6,
    (u, v) => {
      const [y, a, b] = interp(rows, u),
        t = v * tau;
      return [
        mix(a, b, 0.5 + 0.5 * cos(t)),
        y * sign,
        0.008 * sin(t) * (1 - u),
        blend(k, 0xe0e8cb, 0.18 * u),
      ];
    },
    sign < 0,
  );
}
export function schoolingBody(type) {
  const big = type === 'trevally',
    gold = type === 'fusilier',
    h = big ? 0.178 : 0.105,
    w = big ? 0.093 : 0.065;
  const rows = [
    [-0.365, 0.008, 0.008, 0],
    [-0.31, 0.16, 0.22, 0],
    [-0.21, 0.27, 0.34, 0.005],
    [-0.09, 0.55, 0.62, 0.008],
    [0.055, 0.9, 0.89, 0.01],
    [0.18, 1, 1, 0.008],
    [0.29, 0.94, 0.98, 0.004],
    [0.38, big ? 0.82 : 0.69, 0.78, 0],
    [0.44, big ? 0.56 : 0.4, 0.53, -0.01],
    [0.48, 0.23, 0.26, -0.022],
    [0.5, 0.035, 0.025, -0.026],
  ];
  const parts = [
    grid(big ? 80 : 20, big ? 48 : 14, (u, v) => {
      const [x, H, W, y] = interp(rows, u),
        a = cos(tau * v),
        b = sin(tau * v);
      let k = blend(0xe5f0ee, big ? 0x849fa3 : 0x86baca, a + 0.26).lerp(
        col(big ? 0x253b48 : 0x104577),
        sat((a - 0.25) * 1.46),
      );
      if (gold) {
        k = blend(0xcceeff, 0x188edf, (a + 0.65) * 1.1);
        k.lerp(col(0xffc914), sat((a - 0.56 - 1.55 * x) * 12 + 0.6));
      } else if (!big && abs(a - 0.06) < 0.16) k = col(0xf0c957);
      if (big) {
        const line = 0.24 + 0.26 * Math.tanh(12 * x);
        k.multiplyScalar(1 - 0.21 * Math.exp(-900 * (a - line) ** 2) + 0.045 * sin(x * 395 + a * 13));
      }
      return [x, y + h * H * a, w * W * b, k];
    }),
  ];
  const tail = gold ? 0xffce16 : big ? 0x52636a : 0xb5ba75;
  for (const s of [-1, 1]) {
    parts.push(
      fin(
        [
          [0, -0.29, -0.39],
          [0.05, -0.35, -0.427],
          [big ? 0.146 : 0.108, -0.468, -0.5],
          [big ? 0.174 : 0.129, -0.5, -0.5],
        ],
        tail,
        s,
      ),
    );
    parts.push(
      fin(
        [
          [h * 0.45, 0.12, -0.24],
          [h * 0.68, 0.1, -0.13],
          [h * 1.36, 0.035, 0.012],
          [h * 1.47, 0.008, 0.008],
        ],
        gold ? 0xe3a62c : 0x637d88,
        s,
      ),
    );
    const eye = big ? 0.375 : 0.389,
      ey = big ? 0.024 : 0.013,
      ez = w * (big ? 0.81 : 0.79),
      r = big ? 0.02 : gold ? 0.016 : 0.025;
    parts.push(
      oval(eye, ey, s * ez, r, r, 0.01, 0xd8cf97, 10, 8),
      oval(eye, ey, s * (ez + 0.008), r * 0.72, r * 0.73, 0.005, 0x071219, 10, 8),
    );
    parts.push(
      grid(
        10,
        8,
        (u, v) => [
          0.255 - u * (big ? 0.3 : 0.16),
          -0.015 + u * u * 0.068 + 0.026 * sin(tau * v) * (1 - u),
          s * (w * (0.96 - 0.3 * u) + 0.009 * cos(tau * v) * (1 - u)),
          0x607c87,
        ],
        s > 0,
      ),
    );
    if (big) {
      parts.push(oval(eye + 0.004, ey + 0.007, s * (ez + 0.013), 0.0035, 0.0035, 0.002, 0xffffff));
      parts.push(
        cord(
          [
            [0.497, -0.028, 0],
            [0.474, -0.035, s * 0.031],
            [0.43, -0.049, s * 0.051],
            [0.389, -0.048, s * 0.065],
          ],
          0.003,
          0x18232c,
        ),
      );
      parts.push(
        cord(
          [
            [0.304, 0.07, s * 0.081],
            [0.275, 0.015, s * 0.094],
            [0.29, -0.05, s * 0.09],
            [0.32, -0.091, s * 0.066],
          ],
          0.002,
          0x385561,
        ),
      );
      for (let i = 0; i < 19; i++)
        parts.push(
          oval(-0.305 + i * 0.014, 0.003, s * (0.022 + i * 0.0026), 0.009, 0.006, 0.002, 0xb7c2bb, 6, 4),
        );
    }
  }
  if (big)
    parts.push(
      fin(
        [
          [0.15, 0.24, 0.11],
          [0.22, 0.165, 0.12],
          [0.237, 0.133, 0.133],
        ],
        0x465761,
      ),
    );
  const g = mergeGeometries(parts);
  g.computeBoundingBox();
  return g;
}
export function swimmingMaterial(clock) {
  const m = mat();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.swimTime = clock;
    sh.vertexShader =
      'uniform float swimTime;attribute vec2 beat;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 float q=clamp((.22-position.x)/.72,0.,1.);
 float phase=swimTime*beat.y+beat.x;
 float bend=.104*q*q*sin(phase-3.8*q)+.006*sin(phase)*(1.-q);
 transformed.z+=bend;transformed.x+=1.55*bend*bend;
 transformed.y+=.009*position.z*sin(phase);`,
      );
  };
  return m;
}
// Irregular polygonal scales, with a pale seam between neighbouring plates.
function hash(x, y) {
  const a = sin(x * 74.7 + y * 175.3) * 43758.545;
  return a - Math.floor(a);
}
function scales(x, y) {
  let a = 9,
    b = 9,
    k = 0;
  for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++)
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      const h = hash(i, j),
        d = (x - i - 0.16 - 0.68 * h) ** 2 + (y - j - 0.16 - 0.68 * hash(j + 12, i)) ** 2;
      if (d < a) {
        b = a;
        a = d;
        k = h;
      } else if (d < b) b = d;
    }
  return blend(blend(0x403722, 0x968449, k), 0xe5d49a, (0.12 - (sqrt(b) - sqrt(a))) * 13);
}
function shellColor(x, z, top) {
  const r = Math.hypot(x, z),
    a = Math.atan2(z, x);
  if (!top) {
    const seam = Math.min(
      abs(z),
      abs(r - 0.82),
      ...[-0.68, -0.4, -0.08, 0.2, 0.51, 0.75].map((v) => abs(x - v + 0.13 * z * z)),
    );
    return blend(0xd5bd83, 0xffedbc, 0.35 + 0.38 * cos(2 * z) + 0.1 * sin(x * 36)).lerp(
      col(0x9f814b),
      sat(1 - seam * 44) * 0.52,
    );
  }
  let best = 10,
    second = 10,
    angle = 0,
    index = 0;
  function plate(u, v, i) {
    const d = (x - u) ** 2 + (z - v) ** 2;
    if (d < best) {
      second = best;
      best = d;
      angle = Math.atan2(z - v, x - u);
      index = i;
    } else second = Math.min(second, d);
  }
  for (let i = 0; i < 5; i++) plate(-0.8 + 0.4 * i, 0, i);
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) plate(-0.62 + 0.41 * i, s * (i === 1 || i === 2 ? 0.56 : 0.45), i + 5 + s);
  let seam = Math.min(sqrt(second) - sqrt(best), abs(r - 0.844));
  if (r > 0.844) {
    angle = a;
    index = Math.floor((a * 12) / PI);
    seam = Math.min(r - 0.844, abs(sin(a * 12)) * 0.1);
  }
  const streak =
    sin(17 * angle + 5 * r + sin(7 * angle)) * 0.15 +
    0.1 * sin(39 * angle + 9 * r) +
    0.1 * sin(x * 75 + z * 23);
  const k = blend(
    0x36281b,
    0xbe873d,
    0.35 + streak + 0.26 * hash(index, 2) + 0.15 * cos(24 * sqrt(best)),
  );
  return k
    .lerp(col(0x211d14), sat(1 - seam * 27))
    .lerp(col(0xe6c579), sat(1 - seam * 105) * 0.86)
    .lerp(col(0xd8b362), sat((r - 0.981) * 57));
}
export function turtle() {
  const group = new T.Group(),
    parts = [],
    paddles = [];
  // Straight carapace length exactly 1.00; shell narrows towards the rear.
  parts.push(
    grid(160, 256, (u, v) => {
      const h = PI * u,
        r = sin(h),
        x = r * cos(tau * v),
        z = r * sin(tau * v),
        top = u < 0.5;
      return [
        0.5 * x,
        (top ? 0.22 : 0.092) * cos(h) + 0.018 * x,
        0.39 * z * (1 + 0.14 * x),
        shellColor(x, z, top),
      ];
    }),
  );
  const shell = mesh(parts, '背甲与腹甲');
  group.add(shell);
  const skin = (x, y, z) => (y < -0.44 ? 0xe7ce98 : scales(4 * x + z, 4 * y + z * 0.8));
  const head = [
    oval(0.46, 0.016, 0, 0.17, 0.087, 0.097, 0xb3a271),
    oval(0.602, 0.052, 0, 0.144, 0.106, 0.114, skin, 112, 80),
    oval(0.682, 0.013, 0, 0.079, 0.057, 0.084, 0xc4ac71, 32, 20),
  ];
  for (const s of [-1, 1]) {
    head.push(
      oval(0.658, 0.077, s * 0.099, 0.026, 0.029, 0.012, 0xd2ad63),
      oval(0.661, 0.077, s * 0.108, 0.019, 0.022, 0.008, 0x161613),
      oval(0.667, 0.085, s * 0.115, 0.004, 0.004, 0.002, 0xffffff),
      oval(0.746, 0.043, s * 0.027, 0.005, 0.004, 0.006, 0x332821),
    );
    head.push(
      cord(
        [
          [0.758, 0.009, 0],
          [0.748, 0.009, s * 0.043],
          [0.707, -0.005, s * 0.079],
          [0.655, -0.008, s * 0.087],
        ],
        0.0028,
        0x49341c,
      ),
    );
    for (const front of [true, false]) {
      const pivot = new T.Group();
      pivot.position.set(front ? 0.277 : -0.317, -0.024, s * (front ? 0.25 : 0.205));
      group.add(pivot);
      const g = grid(
        84,
        56,
        (u, v) => {
          const a = tau * v,
            b = cos(a),
            h = sin(a),
            width =
              (front ? 0.129 : 0.103) * pow(Math.max(0.00001, 1 - u), 0.5) * (0.65 + 0.62 * sin(PI * u));
          const x = (front ? 0.05 * sin(PI * u) - 0.37 * u * u : -0.245 * u) + width * b,
            z = (front ? 0.61 : 0.16) * u,
            y = 0.036 * h * (1 - u * 0.78) - 0.045 * u * u;
          return [
            x,
            y,
            s * z,
            scales(u * (front ? 12 : 6), b * 2 + h).lerp(col(0xf6e4ad), sat(-h * 0.77) * (1 - 0.55 * u)),
          ];
        },
        s < 0,
      );
      pivot.add(mesh([g], front ? '前鳍肢' : '后鳍肢'));
      paddles.push({ pivot, s, front });
    }
  }
  group.add(mesh(head, '绿海龟头颈'));
  group.name = '绿海龟';
  return {
    group,
    animate(t) {
      const phase = t * 1.78 + 0.65 * sin(0.74 * t),
        power = 0.58 + 0.36 * sin(0.56 * t);
      for (const { pivot, s, front } of paddles) {
        pivot.rotation.set(
          s * (front ? 0.11 + 0.87 * power * sin(phase) : 0.1 + 0.17 * sin(phase - 0.8)),
          s * (front ? -0.07 + 0.27 * power * cos(phase) : 0.12),
          front ? 0.24 * cos(phase - 0.36) : 0.09 * sin(phase),
          'YXZ',
        );
      }
    },
  };
}
// Disc width is one metre from tip to tip in the neutral pose.
// Integrate the wing angle along each span so bending preserves arc length.
export function eagleRay() {
  const group = new T.Group();
  group.name = '斑点鹰鳐';
  const wing = grid(128, 96, (u, v) => {
    const z = u - 0.5,
      r = abs(z) * 2,
      a = tau * v,
      b = cos(a),
      h = sin(a);
    const lead = 0.21 - 0.29 * r - 0.024 * r ** 5,
      trail = -0.26 + 0.16 * r - 0.01 * r * r;
    const x = mix(trail, lead, 0.5 + 0.5 * b),
      y = h * (0.018 * (1 - r) + 0.055 * Math.exp(-19 * r * r)) + 0.029 * r * r;
    const top = blend(0x122c40, 0x40575e, r * 0.6 + 0.09 * sin(43 * x));
    return [x, y, z, h > 0 ? top : blend(0xf3f1de, 0x354659, sat((r - 0.83) * 6 + 0.4 * abs(b) ** 8))];
  });
  const body = mesh([wing], '胸鳍与体盘');
  // Carry undeformed coordinates with the wing. The mottling stays attached
  // through each stroke and softens below pixel size in distant views.
  const skin = [];
  for (let i = 0; i < wing.attributes.position.count; i++)
    skin.push(
      wing.attributes.position.getX(i),
      wing.attributes.position.getZ(i),
      sin((tau * Math.floor(i / 129)) / 96),
    );
  wing.setAttribute('skinPos', new T.Float32BufferAttribute(skin, 3));
  body.material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute vec3 skinPos; varying vec3 disc;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n disc=skinPos;');
    sh.fragmentShader =
      'varying vec3 disc;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 st=disc.xy*30.;
      st.x+=.32*sin(st.y*1.6)+.13*sin(st.x*1.1);
      st.y+=.29*sin(st.x*1.37);
      vec2 cell=floor(st),uv=fract(st)-.5;
      vec3 h3=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
      h3+=dot(h3,h3.yxz+33.33);
      vec3 seed=fract((h3.xxy+h3.yzz)*h3.zyx);
      float d=length(uv-.31*(seed.xy-.5)),radius=.14+.14*seed.z;
      float aa=max(.014,.47*fwidth(d));
      float spot=1.-smoothstep(radius-aa,radius+aa,d);
      if(seed.x>.72)spot*=smoothstep(.43*radius-aa,.43*radius+aa,d);
      spot=mix(spot,.12,smoothstep(.35,1.7,length(fwidth(st))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.89,.83),spot*smoothstep(.04,.26,disc.z));
    `,
      );
  };
  group.add(body);
  const parts = [
    oval(0.193, 0.005, 0, 0.098, 0.064, 0.079, (x, y) => (y < -0.28 ? 0xf6efdb : 0x233949), 40, 32),
    oval(0.262, -0.022, 0, 0.061, 0.022, 0.065, 0x40565b, 36, 20),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      oval(0.229, 0.021, s * 0.069, 0.012, 0.012, 0.008, 0x090f10),
      oval(0.233, 0.025, s * 0.075, 0.003, 0.003, 0.002, 0xffffff),
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.15 - i * 0.019,
        y = -0.052 - 0.003 * i;
      parts.push(
        cord(
          [
            [x, y, s * 0.039],
            [x - 0.004, y + 0.002, s * 0.059],
            [x - 0.011, y + 0.008, s * 0.08],
          ],
          0.0024,
          0x4e5758,
        ),
      );
    }
  }
  parts.push(
    cord(
      [
        [0.259, -0.045, -0.034],
        [0.248, -0.05, 0],
        [0.259, -0.045, 0.034],
      ],
      0.0028,
      0x242725,
    ),
    fin(
      [
        [0, -0.18, -0.25],
        [0.045, -0.233, -0.26],
        [0.052, -0.25, -0.25],
      ],
      0x213e4b,
    ),
  );
  group.add(mesh(parts, '吻部与鳃裂'));
  const tail = grid(
    50,
    8,
    (u, v) => [
      -0.22 - 0.95 * u,
      -0.008 - 0.052 * u + 0.012 * cos(tau * v) * (1 - u) ** 4,
      (0.002 + 0.012 * (1 - u) ** 5) * sin(tau * v),
      0x324953,
    ],
    true,
  );
  group.add(mesh([tail], '鞭尾'));
  const wp = wing.attributes.position,
    tp = tail.attributes.position,
    base = wp.array.slice(),
    Y = [],
    Z = [];
  return {
    group,
    animate(t) {
      Y[0] = Z[0] = 0;
      for (let j = 1; j <= 64; j++) {
        const r = (j - 0.5) / 64,
          theta = (0.07 + 0.87 * sin(t * 2.14 - 1.7 * r)) * Math.min(1, r * 2.6);
        Y[j] = Y[j - 1] + sin(theta) / 128;
        Z[j] = Z[j - 1] + cos(theta) / 128;
      }
      for (let i = 0; i < wp.count; i++) {
        const z = base[3 * i + 2],
          j = Math.round(abs(z) * 128);
        wp.setY(i, base[3 * i + 1] + Y[j]);
        wp.setZ(i, Math.sign(z) * Z[j]);
      }
      wp.needsUpdate = true;
      wing.computeVertexNormals();
      for (let i = 0; i < tp.count; i++) {
        const u = (-tp.getX(i) - 0.22) / 0.95;
        tp.setZ(
          i,
          (0.002 + 0.012 * (1 - u) ** 5) * sin((tau * Math.floor(i / 51)) / 8) +
            0.064 * u * u * sin(1.8 * t - 3 * u),
        );
      }
      tp.needsUpdate = true;
    },
  };
}
