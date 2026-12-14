import { createShark } from './shark.js';
import * as THREE from 'three';
import { makeSkin } from './fish-skin.js';

// Cross sections are [longitudinal position, back, belly, half breadth].
// All dimensions are fractions of total length, including the caudal fin.
const forms = {
  // Spotted sea bass. Narrow caudal peduncle, long shoulder and a
  // projecting lower jaw. Both flanks share this full elliptical volume.
  seabass: [
    [-0.341, 0.012, -0.013, 0.006],
    [-0.308, 0.045, -0.044, 0.023],
    [-0.253, 0.044, -0.042, 0.029],
    [-0.196, 0.054, -0.051, 0.036],
    [-0.104, 0.081, -0.074, 0.051],
    [0.018, 0.108, -0.095, 0.068],
    [0.128, 0.119, -0.107, 0.076],
    [0.212, 0.109, -0.107, 0.077],
    [0.282, 0.087, -0.094, 0.072],
    [0.356, 0.061, -0.078, 0.061],
    [0.409, 0.039, -0.065, 0.051],
    [0.457, 0.016, -0.05, 0.038],
    [0.48, 0.004, -0.039, 0.026],
    [0.491, -0.009, -0.028, 0.018],
    [0.5, -0.014, -0.014, 0],
  ],
  catfish: [
    [-0.319, 0.012, -0.016, 0.007],
    [-0.292, 0.045, -0.046, 0.024],
    [-0.245, 0.046, -0.052, 0.032],
    [-0.16, 0.058, -0.07, 0.04],
    [-0.055, 0.081, -0.093, 0.055],
    [0.069, 0.105, -0.111, 0.077],
    [0.186, 0.118, -0.116, 0.099],
    [0.259, 0.107, -0.107, 0.112],
    [0.333, 0.086, -0.094, 0.116],
    [0.39, 0.064, -0.082, 0.108],
    [0.448, 0.038, -0.068, 0.09],
    [0.484, 0.007, -0.049, 0.064],
    [0.497, -0.014, -0.037, 0.036],
    [0.5, -0.027, -0.027, 0],
  ],
  crucian: [
    [-0.318, 0.018, -0.023, 0.007],
    [-0.283, 0.049, -0.055, 0.024],
    [-0.225, 0.058, -0.061, 0.032],
    [-0.155, 0.085, -0.079, 0.044],
    [-0.055, 0.127, -0.113, 0.067],
    [0.068, 0.167, -0.141, 0.088],
    [0.157, 0.172, -0.146, 0.094],
    [0.242, 0.149, -0.138, 0.091],
    [0.307, 0.112, -0.12, 0.081],
    [0.38, 0.068, -0.101, 0.063],
    [0.437, 0.025, -0.081, 0.045],
    [0.475, -0.014, -0.063, 0.029],
    [0.493, -0.029, -0.052, 0.016],
    [0.5, -0.042, -0.042, 0],
  ],
  clown: [
    [-0.323, 0.01, -0.01, 0.006],
    [-0.29, 0.063, -0.064, 0.033],
    [-0.225, 0.075, -0.079, 0.047],
    [-0.12, 0.146, -0.137, 0.079],
    [0.03, 0.193, -0.185, 0.107],
    [0.17, 0.199, -0.181, 0.111],
    [0.29, 0.167, -0.151, 0.102],
    [0.392, 0.111, -0.119, 0.075],
    [0.446, 0.063, -0.095, 0.056],
    [0.472, 0.016, -0.081, 0.043],
    [0.49, -0.006, -0.062, 0.024],
    [0.5, -0.035, -0.035, 0],
  ],
  blue: [
    [-0.322, 0.01, -0.01, 0.004],
    [-0.28, 0.054, -0.056, 0.026],
    [-0.22, 0.079, -0.08, 0.039],
    [-0.1, 0.164, -0.166, 0.067],
    [0.08, 0.211, -0.213, 0.083],
    [0.225, 0.202, -0.19, 0.08],
    [0.34, 0.149, -0.136, 0.066],
    [0.437, 0.057, -0.087, 0.041],
    [0.491, -0.015, -0.049, 0.014],
    [0.5, -0.034, -0.034, 0],
  ],
  yellow: [
    [-0.305, 0.01, -0.01, 0.005],
    [-0.267, 0.061, -0.064, 0.024],
    [-0.19, 0.116, -0.123, 0.047],
    [-0.07, 0.205, -0.21, 0.067],
    [0.103, 0.242, -0.227, 0.08],
    [0.242, 0.211, -0.195, 0.073],
    [0.337, 0.127, -0.124, 0.051],
    [0.398, 0.035, -0.074, 0.033],
    [0.47, -0.01, -0.055, 0.02],
    [0.495, -0.022, -0.046, 0.012],
    [0.5, -0.033, -0.033, 0],
  ],
  banner: [
    [-0.32, 0.01, -0.01, 0.005],
    [-0.285, 0.065, -0.063, 0.028],
    [-0.19, 0.12, -0.14, 0.045],
    [-0.055, 0.209, -0.23, 0.072],
    [0.105, 0.26, -0.24, 0.085],
    [0.238, 0.208, -0.188, 0.071],
    [0.32, 0.098, -0.129, 0.05],
    [0.415, -0.024, -0.093, 0.026],
    [0.49, -0.055, -0.084, 0.014],
    [0.5, -0.07, -0.07, 0],
  ],
  chromis: [
    [-0.3, 0.01, -0.01, 0.004],
    [-0.26, 0.046, -0.045, 0.023],
    [-0.16, 0.086, -0.091, 0.044],
    [0.036, 0.147, -0.148, 0.071],
    [0.19, 0.146, -0.138, 0.074],
    [0.354, 0.097, -0.09, 0.058],
    [0.477, 0.025, -0.038, 0.022],
    [0.5, -0.009, -0.009, 0],
  ],
};
const eyes = {
  seabass: [0.38, 0.014, 0.019],
  catfish: [0.389, 0.037, 0.0185],
  crucian: [0.389, 0.024, 0.024],
  clown: [0.37, 0.034, 0.031],
  blue: [0.35, 0.054, 0.03],
  yellow: [0.302, 0.065, 0.031],
  banner: [0.309, 0.038, 0.03],
  chromis: [0.361, 0.035, 0.033],
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t;
const sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;
function section(keys, x) {
  let j = 0;
  while (j < keys.length - 2 && x > keys[j + 1][0]) j++;
  const a = keys[Math.max(0, j - 1)],
    b = keys[j],
    c = keys[j + 1],
    d = keys[Math.min(keys.length - 1, j + 2)];
  const span = c[0] - b[0],
    t = clamp((x - b[0]) / span);
  return [1, 2, 3].map((k) => {
    const m = (c[k] - a[k]) / (c[0] - a[0]),
      n = (d[k] - b[k]) / (d[0] - b[0]);
    return lerp(b[k], c[k], t * t * (3 - 2 * t)) + span * t * (1 - t) * ((1 - t) * m - t * n);
  });
}
const cache = new Map(),
  colors = new Map();
function rgb(hex) {
  if (!colors.has(hex)) colors.set(hex, new THREE.Color(hex));
  return colors.get(hex);
}
const shade = (a, b, t) => rgb(a).clone().lerp(rgb(b), clamp(t));
const white = rgb(0xffffff),
  ink = 0x17141d;
function build(type) {
  const catfish = type === 'catfish',
    bass = type === 'seabass',
    crucian = type === 'crucian',
    clown = type === 'clown',
    blue = type === 'blue',
    yellow = type === 'yellow',
    banner = type === 'banner',
    small = type === 'chromis';
  const profile = (x) => section(forms[type], x);
  const width = (x, y) => {
    const [hi, lo, w] = profile(x);
    return w * Math.pow(Math.max(0, 1 - ((2 * y - hi - lo) / Math.max(0.00001, hi - lo)) ** 2), 0.42);
  };
  const pos = [],
    col = [],
    uv = [],
    motion = [],
    idx = [];
  function vert(x, y, z, c = white, flap = 0, ripple = 0, skin = false) {
    pos.push(x, y, z);
    col.push(c.r, c.g, c.b);
    uv.push(skin ? x + 0.5 : 0.042, skin ? y / 0.8 + 0.5 : 0.956);
    motion.push(flap, ripple);
    return pos.length / 3 - 1;
  }
  function grid(m, n, fn, wrap = false) {
    const start = pos.length / 3,
      stride = wrap ? n : n + 1;
    for (let i = 0; i <= m; i++) for (let j = 0; j < stride; j++) fn(i / m, j / n, i, j);
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = start + i * stride + j,
          b = start + i * stride + ((j + 1) % stride);
        idx.push(a, b, a + stride, b, b + stride, a + stride);
      }
  }
  const lo = forms[type][0][0];
  grid(
    small ? 42 : 72,
    small ? 24 : 40,
    (u, v) => {
      const x = lerp(lo, 0.5, 0.5 - 0.5 * cos(PI * u)),
        [hi, bot, w] = profile(x),
        t = 2 * PI * v;
      vert(
        x,
        lerp(bot, hi, 0.5 + 0.5 * cos(t)),
        w * Math.sign(sin(t)) * Math.abs(sin(t)) ** 0.84,
        white,
        0,
        0,
        true,
      );
    },
    true,
  );

  // Fin rays fan out along a curved membrane. Pigmented edges and ridges are
  // part of the moving mesh and stay registered when the fish banks.
  const base = clown ? 0xff7b0a : blue ? 0x1948d5 : yellow || banner ? 0xffce0a : 0x46bebe;
  function fin(kind, root, tip, side = 0) {
    const count =
      bass && kind === 'spines'
        ? 33
        : crucian
          ? kind === 'dorsal' || kind === 'tail'
            ? 57
            : 27
          : kind === 'sail'
            ? 36
            : small
              ? 18
              : 42;
    grid(count, small ? 7 : 13, (u, t, i) => {
      const a = root(u),
        b = tip(u);
      // Round the free corners of the soft fins while keeping the ray bases fixed.
      if (crucian && kind !== 'tail') {
        const round = 1 - (kind === 'dorsal' ? 0.13 : 0.27) * Math.abs(2 * u - 1) ** 6;
        t *= round;
      }
      let x = lerp(a[0], b[0], t),
        y = lerp(a[1], b[1], t);
      if (kind === 'sail') {
        x += 0.082 * sin(PI * t);
        y += 0.089 * sin(PI * t);
      }
      const edge = Math.min(1 - t, Math.min(u, 1 - u) * 2.4);
      const ray = i % 3 === 0,
        fold = ray ? 0.001 : -0.0006;
      const z = lerp(a[2] || 0, b[2] || 0, t) + (side || 1) * (0.009 * sin(PI * t) + fold * t);
      let c = shade(base, 0xffeda8, t * 0.23);
      if (bass) {
        const upper = ['spines', 'dorsal', 'tail'].includes(kind);
        c = upper ? shade(0x445555, 0x899696, t) : shade(0x897f5b, 0xcfc7a4, t);
        if (kind === 'pec') c = shade(0x726c48, 0xb6ac78, t);
        if (ray) c.lerp(rgb(upper ? 0x283538 : 0x685836), 0.55);
        if (kind === 'spines' && ray) c.lerp(rgb(0xe4d9ae), 0.36 * t);
        if (upper && t > 0.9) c.multiplyScalar(0.64);
        if (kind === 'dorsal' && sin(43 * u + 2 * t) * cos(11 * t + u * 6) > 0.72) c.multiplyScalar(0.32);
      } else if (catfish) {
        const dark = kind === 'dorsal' || kind === 'tail' || kind === 'adipose';
        c = shade(dark ? 0x746225 : 0xd88913, dark ? 0xc6a443 : 0xffcf55, t);
        if (kind === 'adipose') c = shade(0x433921, 0xb5881d, t * t);
        if (kind === 'tail') c.lerp(rgb(0x322c21), 0.77 * clamp(1.4 - 2.8 * Math.abs(t - 0.57)));
        if (kind === 'dorsal') c.lerp(rgb(0x352e20), 0.73 * clamp(1.2 - t * 0.8 + u * 0.25));
        if ((kind === 'dorsal' || kind === 'pec') && u < 0.07) c = rgb(0xe5bb57).clone();
        if (t > 0.94) c.lerp(rgb(0xf5ce67), 0.36);
      } else if (crucian) {
        const upper = kind === 'dorsal' || kind === 'tail';
        c = upper ? shade(0x525844, 0x898e86, t) : shade(0x9c784d, 0xc3a776, t);
        if (kind === 'tail') c.lerp(rgb(0x544e40), 0.42 * Math.abs(2 * u - 1));
        if (ray) c.lerp(rgb(0x443e31), 0.38);
        if (t > 0.96) c.lerp(rgb(0xd3cfb7), 0.32);
      } else if (clown) {
        c = shade(0xf45107, 0xff9f17, 0.42 + 0.35 * t);
        if (edge < 0.16) c = rgb(ink).clone();
        if (edge < 0.023) c = rgb(kind === 'pec' ? 0x593d28 : 0xd2be99).clone();
      } else if (blue) {
        if (kind === 'tail') c = rgb(Math.min(u, 1 - u) < 0.12 ? ink : 0xffcf05).clone();
        else if (kind === 'pec') c = shade(0x122470, 0xffcd05, clamp((t - 0.35) * 3));
        else c = rgb(edge < 0.092 ? 0x73c9fa : edge < 0.24 ? 0x101124 : base).clone();
      } else if (banner) {
        if (kind === 'sail') c = rgb(0xfff9ee).clone();
        else if (kind === 'pelvic') c = rgb(ink).clone();
        else if (kind === 'anal')
          c = rgb(Math.abs(x - 0.012 - 0.38 * y - 0.31 * y * y) < 0.09 ? ink : 0xfff9ee).clone();
        else c = shade(base, 0xffeb8a, t * 0.58);
      } else if (small) c = shade(0x3299ae, 0x85d9cf, t * 0.82);
      if (yellow && kind === 'pec') c = shade(0xffad00, 0xffed76, t);
      // Slightly irregular ray spacing and warm root shadows soften the membrane.
      c.multiplyScalar((ray ? 1.09 : 0.89) * (0.87 + 0.18 * t + 0.042 * cos(24 * u + 3 * t)));
      if (bass && kind === 'tail') c.lerp(rgb(0xa4b6b2), clamp(1.33 - 3.6 * t));
      if (kind === 'pec') c.multiplyScalar(0.77 + 0.32 * t);
      vert(x, y, z, c, side * t, t * (kind === 'sail' ? 1.6 : 1));
    });
  }
  const tailRoot = small ? -0.235 : yellow ? -0.245 : -0.27;
  fin(
    'tail',
    (u) => [tailRoot, 0.082 * (u - 0.5)],
    (u) => {
      const v = 2 * u - 1,
        h = Math.abs(v);
      if (bass)
        return [
          -0.445 - 0.072 * h ** 1.6 + 0.034 * h ** 12 - 0.004 * v,
          0.121 * v * (1 - 0.035 * h ** 10),
        ];
      if (catfish)
        return [
          -0.373 - 0.151 * h ** 1.36 + 0.038 * h ** 10 - 0.007 * v,
          0.137 * v * (1 - 0.045 * h ** 10),
        ];
      // Broad fork with rounded lobe tips and a slightly longer upper lobe.
      if (crucian)
        return [
          -0.391 - 0.134 * h ** 1.45 + 0.047 * h ** 12 - 0.004 * v,
          0.157 * v * (1 - 0.045 * h ** 10) + 0.005 * h,
        ];
      if (clown) return [-0.5 + 0.082 * h ** 3 - 0.008 * v, 0.143 * v * (1 - 0.075 * h ** 8)];
      return [
        -0.5 + (small ? 0.135 : yellow ? 0.063 : 0.043) * (1 - h ** 1.8),
        v * (small ? 0.145 : 0.161),
      ];
    },
  );
  function midFin(kind, from, to, top, points) {
    fin(
      kind,
      (u) => {
        const x = lerp(from, to, u);
        return [x, profile(x)[top ? 0 : 1] * 0.87];
      },
      (u) => {
        const f = u * (points.length - 1),
          i = Math.min(points.length - 2, Math.floor(f)),
          t = f - i;
        const a = points[Math.max(0, i - 1)],
          b = points[i],
          c = points[i + 1],
          d = points[Math.min(i + 2, points.length - 1)];
        return [0, 1].map(
          (k) =>
            lerp(b[k], c[k], t * t * (3 - 2 * t)) +
            0.5 * t * (1 - t) * ((1 - t) * (c[k] - a[k]) - t * (d[k] - b[k])),
        );
      },
    );
  }
  if (bass) {
    // Twelve exposed dorsal spines. The web dips between adjacent tips
    // and falls into a deep notch before the softer second dorsal.
    fin(
      'spines',
      (u) => {
        const x = 0.222 - 0.239 * u;
        return [x, profile(x)[0] - 0.009];
      },
      (u) => {
        const x = 0.222 - 0.239 * u,
          h = 0.014 + 0.075 * Math.sin(PI * u) ** 0.73 * (1.22 - 0.56 * u);
        return [x - 0.55 * h, profile(x)[0] + h * (1 - 0.23 * Math.abs(sin(11 * PI * u)))];
      },
    );
    midFin('dorsal', -0.015, -0.198, true, [
      [-0.025, 0.117],
      [-0.053, 0.151],
      [-0.103, 0.144],
      [-0.165, 0.117],
      [-0.219, 0.084],
      [-0.222, 0.065],
      [-0.204, 0.048],
    ]);
    midFin('anal', -0.075, -0.185, false, [
      [-0.109, -0.123],
      [-0.146, -0.145],
      [-0.195, -0.119],
      [-0.219, -0.086],
      [-0.201, -0.052],
    ]);
  } else if (catfish) {
    midFin('dorsal', 0.214, 0.081, true, [
      [0.145, 0.253],
      [0.124, 0.246],
      [0.09, 0.202],
      [0.058, 0.16],
      [0.044, 0.121],
      [0.058, 0.104],
    ]);
    midFin('adipose', -0.052, -0.211, true, [
      [-0.056, 0.082],
      [-0.102, 0.096],
      [-0.16, 0.105],
      [-0.211, 0.098],
      [-0.232, 0.075],
      [-0.215, 0.052],
    ]);
    midFin('anal', -0.005, -0.218, false, [
      [-0.049, -0.153],
      [-0.091, -0.157],
      [-0.157, -0.136],
      [-0.219, -0.107],
      [-0.242, -0.079],
      [-0.223, -0.052],
    ]);
  } else if (crucian) {
    // The long dorsal starts high at the leading ray and sweeps back to the peduncle.
    midFin('dorsal', 0.144, -0.169, true, [
      [0.104, 0.261],
      [0.073, 0.252],
      [0.03, 0.219],
      [-0.018, 0.19],
      [-0.076, 0.166],
      [-0.135, 0.146],
      [-0.19, 0.125],
      [-0.221, 0.107],
    ]);
    midFin('anal', -0.074, -0.159, false, [
      [-0.138, -0.194],
      [-0.165, -0.177],
      [-0.19, -0.15],
      [-0.203, -0.117],
    ]);
  } else if (clown) {
    midFin('dorsal', 0.244, -0.197, true, [
      [0.244, 0.182],
      [0.193, 0.251],
      [0.135, 0.257],
      [0.044, 0.234],
      [-0.004, 0.213],
      [-0.068, 0.234],
      [-0.127, 0.22],
      [-0.181, 0.181],
      [-0.218, 0.109],
      [-0.197, 0.092],
    ]);
    midFin('anal', -0.018, -0.196, false, [
      [-0.018, -0.18],
      [-0.081, -0.234],
      [-0.15, -0.207],
      [-0.206, -0.148],
      [-0.21, -0.113],
      [-0.196, -0.091],
    ]);
  } else if (yellow) {
    midFin('dorsal', 0.243, -0.21, true, [
      [0.243, 0.204],
      [0.15, 0.289],
      [0.052, 0.344],
      [-0.059, 0.32],
      [-0.164, 0.255],
      [-0.242, 0.132],
      [-0.21, 0.091],
    ]);
    midFin('anal', 0.075, -0.22, false, [
      [0.075, -0.213],
      [-0.008, -0.305],
      [-0.096, -0.313],
      [-0.173, -0.253],
      [-0.246, -0.129],
      [-0.22, -0.087],
    ]);
  } else if (banner) {
    midFin('dorsal', 0.094, -0.211, true, [
      [0.094, 0.237],
      [0.021, 0.292],
      [-0.086, 0.252],
      [-0.19, 0.189],
      [-0.245, 0.102],
      [-0.211, 0.091],
    ]);
    // Ribbon narrows continuously on the long dorsal streamer.
    fin(
      'sail',
      (u) => [0.179 - 0.14 * u, 0.225],
      (u) => [-0.337 - 0.006 * u, 0.552 - 0.009 * u],
    );
    midFin('anal', 0.09, -0.202, false, [
      [0.09, -0.231],
      [0.025, -0.329],
      [-0.078, -0.306],
      [-0.184, -0.204],
      [-0.228, -0.134],
      [-0.202, -0.115],
    ]);
  } else if (blue) {
    midFin('dorsal', 0.264, -0.219, true, [
      [0.264, 0.185],
      [0.173, 0.258],
      [0.06, 0.271],
      [-0.07, 0.236],
      [-0.185, 0.165],
      [-0.241, 0.092],
      [-0.219, 0.074],
    ]);
    midFin('anal', 0.09, -0.222, false, [
      [0.09, -0.2],
      [0.015, -0.263],
      [-0.11, -0.221],
      [-0.203, -0.146],
      [-0.235, -0.088],
      [-0.222, -0.072],
    ]);
  } else {
    midFin('dorsal', 0.168, -0.178, true, [
      [0.168, 0.14],
      [0.092, 0.192],
      [-0.059, 0.168],
      [-0.198, 0.118],
      [-0.178, 0.075],
    ]);
    midFin('anal', -0.022, -0.18, false, [
      [-0.022, -0.141],
      [-0.09, -0.178],
      [-0.19, -0.107],
      [-0.18, -0.079],
    ]);
  }
  for (const s of [-1, 1]) {
    if (bass) {
      fin(
        'pec',
        (u) => {
          const x = 0.219 - 0.032 * u,
            y = -0.022 - 0.038 * u;
          return [x, y, s * (width(x, y) - 0.002)];
        },
        (u) => [0.064 + 0.071 * (2 * u - 1) ** 2, -0.036 - 0.046 * u, s * (0.109 + 0.011 * sin(PI * u))],
        s,
      );
      fin(
        'pelvic',
        (u) => {
          const x = 0.145 - 0.05 * u,
            y = 0.9 * profile(x)[1];
          return [x, y, s * 0.83 * width(x, y)];
        },
        (u) => [
          0.036 + 0.049 * (2 * u - 1) ** 2 - 0.018 * u,
          -0.151 + 0.043 * u - 0.013 * sin(PI * u),
          s * (0.056 - 0.018 * u),
        ],
        s,
      );
      continue;
    }
    if (catfish) {
      fin(
        'pec',
        (u) => {
          const x = 0.262 - 0.058 * u,
            y = -0.05 - 0.026 * u;
          return [x, y, s * (width(x, y) - 0.003)];
        },
        (u) => [
          0.119 - 0.042 * sin(PI * u) + 0.016 * u,
          -0.094 - 0.042 * sin(PI * u),
          s * (0.218 - 0.11 * u),
        ],
        s,
      );
      fin(
        'pelvic',
        (u) => {
          const x = 0.082 - 0.05 * u,
            y = profile(x)[1] * 0.88;
          return [x, y, s * width(x, y) * 0.76];
        },
        (u) => [-0.016 - 0.037 * u, -0.141 - 0.015 * sin(PI * u) + 0.021 * u, s * (0.08 - 0.021 * u)],
        s,
      );
      continue;
    }
    if (crucian) {
      fin(
        'pec',
        (u) => {
          const x = 0.267 - 0.033 * u,
            y = -0.043 - 0.042 * u;
          return [x, y, s * (width(x, y) - 0.003)];
        },
        (u) => [0.098 + 0.055 * (2 * u - 1) ** 2, -0.074 - 0.059 * u, s * (0.121 + 0.015 * sin(PI * u))],
        s,
      );
      fin(
        'pelvic',
        (u) => {
          const x = 0.091 - 0.054 * u,
            y = profile(x)[1] * 0.84;
          return [x, y, s * width(x, y) * 0.84];
        },
        (u) => [-0.007 - 0.046 * u, -0.203 + 0.04 * u, s * (0.067 + 0.015 * sin(PI * u))],
        s,
      );
      continue;
    }
    const px = clown ? 0.181 : 0.158;
    fin(
      'pec',
      (u) => {
        const x = px - 0.024 * u,
          y = -0.027 - u * 0.054;
        return [x, y, s * (width(x, y) - 0.005)];
      },
      (u) => [
        px - 0.173 + 0.053 * (2 * u - 1) ** 2,
        -0.003 - u * 0.14,
        s * ((small ? 0.103 : 0.151) + 0.019 * sin(PI * u)),
      ],
      s,
    );
    fin(
      'pelvic',
      (u) => {
        const x = 0.14 - 0.07 * u,
          y = profile(x)[1] * 0.8;
        return [x, y, s * width(x, y) * 0.75];
      },
      (u) => [
        0.003 - 0.06 * u,
        profile(0.1)[1] - (small ? 0.034 : banner ? 0.101 : 0.052) * sin(PI * (u * 0.75 + 0.2)),
        s * 0.06,
      ],
      s,
    );
  }

  // Raised cornea, limbal ring, metallic iris, pupil and two corneal glints.
  function bead(x, y, z, rx, ry, rz, c) {
    grid(
      small ? 5 : 7,
      small ? 9 : 13,
      (u, v) => {
        const a = PI * u,
          b = 2 * PI * v;
        vert(x + rx * sin(a) * cos(b), y + ry * cos(a), z + rz * sin(a) * sin(b), c);
      },
      true,
    );
  }
  const [ex, ey, r] = eyes[type];
  for (const s of [-1, 1]) {
    if (crucian || catfish || bass) {
      // Conform the iris to the sloping cheek, with a low corneal dome.
      const dome = (x, y) =>
        width(x, y) + 0.0006 + 0.0065 * clamp(1 - ((x - ex) ** 2 + (y - ey) ** 2) / (r * r));
      // Correct for the steep slope across the broad catfish head.
      const gx = (width(ex + 0.001, ey) - width(ex - 0.001, ey)) * 500;
      const gy = (width(ex, ey + 0.001) - width(ex, ey - 0.001)) * 500;
      const g2 = gx * gx + gy * gy;
      function eyePoint(dx, dy) {
        const k = catfish
          ? ((dx * gx + dy * gy) * (1 / Math.sqrt(1 + g2) - 1)) / Math.max(0.0001, g2)
          : 0;
        return [ex + r * (dx + k * gx), ey + r * (dy + k * gy)];
      }
      const rings = [
        [0, 0x090c10],
        [0.55, 0x080b0f],
        [0.59, 0x51442b],
        [0.64, 0xf4d99b],
        [0.85, 0xbda878],
        [0.9, 0x66593c],
        [0.96, 0x282620],
        [1, 0x484736],
      ];
      grid(
        rings.length - 1,
        40,
        (_, v, i) => {
          const [radius, color] = rings[i],
            a = 2 * PI * v,
            [x, y] = eyePoint(radius * cos(a), radius * sin(a));
          vert(
            x,
            y,
            s * dome(x, y),
            rgb(color)
              .clone()
              .multiplyScalar(0.85 + 0.24 * sin(a)),
          );
        },
        true,
      );
      for (const [dx, dy, size] of [
        [0.22, 0.29, 0.13],
        [-0.23, -0.2, 0.052],
      ]) {
        const [x, y] = eyePoint(dx, dy);
        bead(x, y, s * (dome(x, y) + 0.0004), size * r, size * r, 0.001, rgb(0xffffff));
      }
      const nx = ex + 0.058,
        ny = ey - 0.031;
      bead(nx, ny, s * width(nx, ny), 0.003, 0.002, 0.0015, rgb(0x685643));
      continue;
    }
    const z = width(ex, ey);
    bead(ex, ey, s * z, r, r, 0.014, rgb(0x1b1420));
    bead(
      ex,
      ey,
      s * (z + 0.008),
      r * 0.85,
      r * 0.85,
      0.011,
      rgb(clown ? 0xee8820 : small ? 0x9df1f8 : 0xe6b24a),
    );
    bead(ex + 0.001, ey, s * (z + 0.015), r * 0.63, r * 0.65, 0.008, rgb(0x05080e));
    bead(ex + r * 0.28, ey + r * 0.32, s * (z + 0.022), r * 0.145, r * 0.145, 0.002, rgb(0xffffff));
    bead(ex - r * 0.22, ey - r * 0.25, s * (z + 0.023), r * 0.059, r * 0.059, 0.001, rgb(0xbad9f5));
    const nx = ex + (small ? 0.066 : 0.061),
      ny = ey - 0.031;
    bead(nx, ny, s * width(nx, ny), 0.004, 0.003, 0.003, rgb(0x57361c));
  }
  if (catfish) {
    // Four paired barbels. Each tapered tube follows a separate curve.
    // Negative finMotion.y encodes distance along a barbel; the base stays rooted.
    function barbel(side, points, radius, rootColor, tipColor, offset) {
      const curve = new THREE.CatmullRomCurve3(
        points.map(([x, y, z]) => new THREE.Vector3(x, y, side * z)),
      );
      const count = 32,
        frames = curve.computeFrenetFrames(count, false);
      grid(
        count,
        10,
        (u, v, i) => {
          const r = radius * (0.13 + 0.87 * (1 - u) ** 0.83),
            a = 2 * PI * v;
          const p = curve
            .getPointAt(u)
            .addScaledVector(frames.normals[i], r * cos(a))
            .addScaledVector(frames.binormals[i], r * sin(a));
          vert(p.x, p.y, p.z, shade(rootColor, tipColor, u ** 0.82), side * offset, -1 - u);
        },
        true,
      );
    }
    for (const s of [-1, 1]) {
      // Maxillary, nasal, outer mandibular and inner mandibular pairs.
      barbel(
        s,
        [
          [0.453, -0.033, 0.077],
          [0.452, -0.019, 0.136],
          [0.411, 0.002, 0.214],
          [0.316, -0.009, 0.268],
          [0.153, -0.063, 0.27],
          [0.076, -0.101, 0.245],
        ],
        0.0064,
        0x422e18,
        0xfce090,
        0.4,
      );
      barbel(
        s,
        [
          [0.448, 0.023, 0.051],
          [0.463, 0.069, 0.085],
          [0.45, 0.11, 0.117],
          [0.404, 0.128, 0.143],
        ],
        0.0057,
        0x473318,
        0xe5b74b,
        1.5,
      );
      barbel(
        s,
        [
          [0.448, -0.057, 0.05],
          [0.465, -0.094, 0.092],
          [0.424, -0.144, 0.14],
          [0.321, -0.164, 0.17],
        ],
        0.0054,
        0xd49730,
        0xffedb0,
        2.6,
      );
      barbel(
        s,
        [
          [0.467, -0.052, 0.017],
          [0.49, -0.087, 0.033],
          [0.49, -0.126, 0.056],
          [0.455, -0.16, 0.08],
        ],
        0.0044,
        0xe5aa38,
        0xffedb0,
        3.7,
      );
    }
  }
  const lipY = profile(0.5)[0];
  if (crucian) {
    bead(0.488, lipY + 0.004, 0, 0.014, 0.005, 0.015, rgb(0xbba282));
    bead(0.488, lipY - 0.004, 0, 0.012, 0.005, 0.015, rgb(0xd6c7ab));
  }
  const mouth = [];
  for (let i = -12; i <= 12; i++) {
    const f = i / 12,
      x = (bass ? 0.499 : 0.5008) - (bass ? 0.149 : catfish ? 0.063 : 0.046) * f * f,
      y = bass
        ? lipY + 0.004 - 0.032 * f * f - 0.006 * sin(PI * f * f) - 0.004 * Math.abs(f) ** 16
        : catfish
          ? lipY - 0.008 * f * f
          : lipY - 0.009 * Math.sin(PI * Math.abs(f) * 0.64) - 0.005 * f * f;
    mouth.push(new THREE.Vector3(x, y, Math.sign(f) * (width(Math.min(x, 0.5), y) + 0.0007)));
  }
  const tube = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(mouth),
    40,
    bass ? 0.00145 : 0.0027,
    5,
    false,
  );
  const start = pos.length / 3,
    arr = tube.attributes.position;
  for (let i = 0; i < arr.count; i++) vert(arr.getX(i), arr.getY(i), arr.getZ(i), rgb(0x4d2927));
  for (const i of tube.index.array) idx.push(start + i);
  tube.dispose();

  const geometry = new THREE.BufferGeometry();
  for (const [name, data, size] of [
    ['position', pos, 3],
    ['color', col, 3],
    ['uv', uv, 2],
    ['finMotion', motion, 2],
  ]) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.13;
  return { geometry, map: makeSkin(type, profile) };
}

export function createFish(species, seed = 0) {
  if (species === 'shark') return createShark();
  if (!forms[species]) throw new Error('Unknown fish species ' + species);
  if (!cache.has(species)) cache.set(species, build(species));
  const { geometry, map } = cache.get(species);
  const group = new THREE.Group(),
    swim = { value: new THREE.Vector4() };
  const mat = new THREE.MeshPhongMaterial({
    map,
    vertexColors: true,
    side: THREE.DoubleSide,
    specular: species === 'seabass' ? 0x586973 : species === 'crucian' ? 0x50534a : 0x252c33,
    shininess: species === 'seabass' ? 21 : species === 'crucian' ? 26 : 36,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.swim = swim;
    shader.vertexShader =
      `
      uniform vec4 swim;
      attribute vec2 finMotion;
      float bend(float x){
        float q=clamp((0.29-x)/0.79,0.,1.);
        return q*q*((.063+.104*swim.z)*sin(swim.y-3.5*q)-.19*swim.w)
             + .006*sin(swim.y+1.)*(1.-q);
      }
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      float slope=(bend(position.x+.005)-bend(position.x-.005))*100.;
      objectNormal.x-=slope*objectNormal.z;
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      if(finMotion.y<0.){
        float along=-1.-finMotion.y;
        float sway=along*along;
        float phase=swim.x*2.8+finMotion.x-2.1*along;
        transformed.z+=bend(position.x)+sway*(.018*sin(phase)-.043*swim.w);
        transformed.y+=sway*(.012*cos(phase*.83)+.006*sin(swim.y));
        transformed.x+=sway*.012*sin(phase+1.7);
      }else{
      float beat=sin(1.31*swim.y+2.2*finMotion.y+.5*sign(finMotion.x));
      transformed.z+=bend(position.x)+finMotion.x*(.031+.043*beat)
                     +.009*finMotion.y*sin(swim.x*5.3+position.x*13.+position.y*9.);
      transformed.y+=.018*abs(finMotion.x)*cos(1.31*swim.y);
      transformed.x+=.023*abs(finMotion.x)*beat;
      }
      // Shorten the projected tail as the spine flexes sideways.
      transformed.x+=1.45*bend(position.x)*bend(position.x);
    `,
        );
  };
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = species;
  group.add(mesh);
  function animate(time, phase, effort = 0.4, turn = 0) {
    swim.value.set(time + seed * 0.031, phase, clamp(effort), clamp(turn, -1, 1));
  }
  return { group, animate };
}
