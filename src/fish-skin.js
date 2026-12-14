// Pigment maps in body coordinates. Both sides use the same continuous dorsal and
// ventral boundaries. The fin meshes use a white swatch in the top-left corner.
import * as THREE from 'three';

const sat = (x) => Math.max(0, Math.min(1, x));
function smooth(a, b, x) {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dark = [17, 15, 24],
  pearl = [249, 249, 242];
const bell = (x) => Math.exp(-x * x);
function pigment(type, x, y, h) {
  if (type === 'clown') {
    // Head bar follows the operculum. The middle saddle reaches toward the head.
    const d = Math.min(
      Math.abs(x - (0.239 + 0.21 * y + 0.36 * y * y)) - (0.041 + 0.013 * h * h),
      Math.abs(x - (0.002 + 0.046 * bell((y - 0.026) / 0.053) - 0.075 * y)) -
        (0.043 + 0.024 * bell((y - 0.034) / 0.046) + 0.009 * h * h),
      Math.abs(x - (-0.234 - 0.028 * h)) - 0.027,
    );
    let c = mix([255, 114, 8], [236, 59, 4], sat(0.32 + 0.58 * h - 0.25 * x));
    c = mix(c, [255, 176, 42], smooth(-0.18, -0.97, h) * 0.68);
    c = mix(c, dark, 1 - smooth(0.012, 0.016, d));
    return mix(c, pearl, 1 - smooth(-0.002, 0.001, d));
  }
  if (type === 'blue') {
    let c = mix([9, 51, 202], [38, 156, 255], smooth(0.95, -0.68, h));
    // Surgeonfish palette, with an oval blue window inside the black field.
    const arch = 0.12 - 0.58 * (x - 0.045) ** 2;
    const hook = 0.055 - 0.117 * bell((x + 0.102) / 0.138) - 0.015 * x;
    const eyeLine = 0.055 + 0.055 * bell((x - 0.16) / 0.12);
    const bar = Math.min(arch - y, y - hook, 0.38 - x);
    const jet = Math.max(
      bar,
      0.019 - Math.abs(y - eyeLine) - Math.max(0, 0.14 - x),
      (h - 0.83) * 0.15,
      -x - 0.215 - Math.abs(y) * 0.72,
    );
    c = mix(c, [10, 14, 37], smooth(-0.003, 0.002, jet));
    const hole = ((x + 0.022) / 0.108) ** 2 + ((y - 0.061 - 0.08 * x) / 0.043) ** 2;
    c = mix(c, [26, 93, 242], 1 - smooth(0.94, 1.04, hole));
    return mix(c, [255, 205, 17], smooth(0.0, 0.005, -x - 0.231 - Math.abs(y) * 1.25));
  }
  if (type === 'yellow') {
    let c = mix([255, 219, 10], [246, 155, 0], sat(0.5 * h + 0.14 - 0.3 * x));
    c = mix(c, [255, 245, 111], smooth(-0.44, -1, h) * 0.8);
    const spine = ((x + 0.205) / 0.038) ** 2 + ((y + 0.002) / 0.008) ** 2;
    return mix(c, pearl, 1 - smooth(0.7, 1.2, spine));
  }
  if (type === 'banner') {
    let c = mix(pearl, [205, 226, 235], sat(h) * 0.45);
    const band = Math.min(
      Math.abs(x - 0.315 - 0.39 * y) - 0.064,
      Math.abs(x - 0.012 - 0.38 * y - 0.31 * y * y) - 0.089,
    );
    c = mix(c, dark, 1 - smooth(-0.003, 0.002, band));
    return mix(c, [255, 191, 5], smooth(-0.004, 0.004, -x - 0.164 + 0.34 * y));
  }
  return mix(
    mix([186, 244, 237], [28, 201, 196], smooth(-0.85, 0.23, h)),
    [24, 87, 143],
    smooth(0.16, 1, h),
  );
}

// Wild silver crucian. Each cycloid scale overlaps the row behind it. Pick
// the most headward disc covering the texel, then shade its exposed rim.
function crucianSkin(x, y, h, height, grain) {
  const gill = 0.279 + 3.6 * (y + 0.007) ** 2 + 0.025 * smooth(-0.064, -0.112, y);
  const cheek = smooth(gill - 0.005, gill + 0.003, x);
  const line = -0.012 + 0.019 * bell((x - 0.285) / 0.085) + 0.009 * bell((x + 0.28) / 0.11);
  // About thirty pores along the flank. Rows compress on the narrowing tail.
  const u = 52.5 * x + 0.25 * h * h + 0.045 * Math.sin(72 * y + 7 * x);
  const v = ((y - line) * 47) / (0.66 + 1.05 * height) + 0.04 * Math.sin(38 * x + 15 * y);
  let cx = -Infinity,
    cy = 0;
  for (let j = Math.round(v) - 1; j <= Math.round(v) + 1; j++) {
    const dy = (v - j) * 0.78,
      r2 = 0.86 ** 2 - dy * dy;
    if (r2 < 0) continue;
    const offset = (j & 1) * 0.5;
    const candidate = Math.floor(u + Math.sqrt(r2) - offset) + offset;
    if (candidate > cx || (candidate === cx && Math.abs(v - j) < Math.abs(v - cy))) {
      cx = candidate;
      cy = j;
    }
  }
  const dx = u - cx,
    dy = (v - cy) * 0.78;
  const radius = Math.hypot(dx, dy),
    rim = 0.86 - radius;
  const fleck = Math.sin(157.73 * cx + 83.17 * cy + 24 * Math.cos(cx * 8.1 + cy));
  const mask = (1 - cheek) * smooth(-0.97, -0.5, h) * smooth(1, 0.8, h);
  let c = mix([244, 239, 222], [188, 188, 171], smooth(-0.77, 0.18, h));
  c = mix(c, [105, 108, 83], smooth(0.06, 0.76, h));
  c = mix(c, [48, 56, 53], smooth(0.65, 1, h));
  const glint = bell((h - 0.14 - 0.055 * Math.sin(x * 14)) / 0.24);
  c = mix(c, [204, 226, 237], (0.4 + 0.18 * fleck) * glint * (1 - cheek));
  let k = 1 + 0.093 * grain;
  k +=
    mask *
    (0.049 * fleck -
      0.31 * bell(rim / 0.078) +
      (0.1 + 0.19 * Math.max(0, dy) + 0.051 * fleck) * bell((rim - 0.15) / 0.086) -
      0.08 * bell(radius / 0.25) +
      0.06 * dy);
  k -=
    mask * (0.055 * bell(v / 0.19) + 0.49 * bell(v / 0.084) * bell((u - Math.round(u) + 0.02) / 0.115));

  // Smooth bronze cheek and raised silver gill plate, with a narrow dark slit.
  const plate = smooth(-0.122, -0.069, y) * smooth(0.104, 0.042, y);
  const d = x - gill;
  c = mix(c, [163, 151, 111], 0.45 * cheek * smooth(-0.6, 0.03, h) * smooth(0.88, 0.36, h));
  c = mix(c, [236, 222, 191], 0.48 * cheek * bell((d - 0.042) / 0.047) * plate);
  k +=
    plate *
    (-0.51 * bell(d / 0.0034) +
      0.22 * bell((d - 0.006) / 0.0045) -
      0.105 * bell((d - 0.056 + 0.27 * y) / 0.003));
  k -= 0.23 * bell((x - 0.389) / 0.034) * bell((y - 0.024) / 0.034);
  k -= 0.15 * bell((x - 0.216) / 0.058) * bell((y + 0.069) / 0.024);
  return c.map((value) => Math.round(255 * sat((value * k) / 255)));
}

function mottling(x, y) {
  const sample = (i, j) => {
    let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801);
    n = Math.imul(n ^ (n >>> 16), 2246822519);
    return (n ^ (n >>> 13)) / 2147483648;
  };
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j);
  return (
    (1 - v) * ((1 - u) * sample(i, j) + u * sample(i + 1, j)) +
    v * ((1 - u) * sample(i, j + 1) + u * sample(i + 1, j + 1))
  );
}

// Scaleless yellow catfish. Unequal saddles merge into a dark back, with
// broken lateral blotches that taper into the golden lower flank.
function catfishSkin(x, y, h, grain) {
  const broad = mottling(x * 24, y * 30);
  const fine = mottling(x * 93, y * 106);
  const speck = mottling(x * 316, y * 338);
  const u = x + 0.013 * broad + 0.004 * fine;
  const v = h + 0.14 * mottling(37 * x + 6, 43 * y) + 0.042 * fine;
  const patch = (a, b, rx, ry, tilt) =>
    Math.exp(-(((u - a + tilt * (v - b)) / rx) ** 2 + ((v - b) / ry) ** 2));
  const field =
    0.87 * smooth(0.42, 0.98, v) +
    1.07 * patch(0.164, 0.57, 0.084, 0.51, -0.038) +
    0.82 * patch(0.097, 0.04, 0.055, 0.23, 0.09) +
    1.06 * patch(-0.044, 0.59, 0.065, 0.53, 0.027) +
    0.81 * patch(-0.082, -0.055, 0.057, 0.25, -0.043) +
    0.81 * patch(-0.187, 0.55, 0.045, 0.41, -0.018) +
    0.98 * patch(-0.236, 0.03, 0.046, 0.39, -0.041) +
    0.84 * patch(0.34, 0.53, 0.126, 0.35, -0.038) +
    0.6 * patch(0.283, 0.01, 0.047, 0.23, 0.05) +
    0.16 * broad +
    0.09 * fine +
    0.05 * speck;
  let c = mix([255, 237, 156], [255, 192, 15], smooth(-0.94, -0.45, h));
  c = mix(c, [211, 157, 12], smooth(-0.14, 0.7, h));
  c = mix(c, [95, 82, 32], smooth(0.25, 0.52, field));
  c = mix(c, [32, 32, 22], smooth(0.43, 0.76, field));
  c = mix(c, [54, 55, 32], smooth(0.68, 1, h) * 0.68);
  const gill = x - (0.245 + 5.2 * (y + 0.007) ** 2);
  const cheek = smooth(-0.093, -0.057, y) * smooth(0.074, 0.035, y);
  let k = 1 + 0.055 * grain + 0.038 * speck + 0.025 * fine;
  k += cheek * (0.13 * bell((gill - 0.006) / 0.004) - 0.44 * bell(gill / 0.003));
  k -= 0.26 * bell((x - 0.389) / 0.03) * bell((y - 0.037) / 0.026);
  k -= 0.18 * bell((x - 0.207) / 0.042) * bell((y + 0.049) / 0.022);
  k -= 0.29 * smooth(0.72, 0.92, speck) * smooth(-0.87, -0.24, h);
  const gloss = bell((h - 0.34 - 0.044 * broad) / 0.13);
  c = mix(c, [218, 232, 223], 0.075 * gloss);
  return c.map((value) => Math.round(255 * sat((value * k) / 255)));
}

// Irregular charcoal spots on the back and upper flank of Lateolabrax
// maculatus. Use body coordinates so each spot follows the flexing skin.
const bassSpots = Array.from({ length: 48 }, (_, i) => {
  const row = i % 3,
    column = Math.floor(i / 3);
  return [
    -0.287 + 0.035 * column + 0.012 * Math.sin(i * 8.8) + 0.01 * row,
    0.09 + 0.31 * row + 0.14 * Math.sin(i * 17.2),
    0.004 + 0.005 * (0.5 + 0.5 * Math.cos(i * 5.3)),
    Math.sin(i * 13.1),
  ];
}).filter((p, i) => i % 7 !== 2 && p[0] < 0.235);
function bassSkin(x, y, h, span, grain) {
  const line = 0.001 + 0.022 * bell((x - 0.18) / 0.15);
  const gill = 0.231 + 3.6 * (y + 0.003) ** 2 + 0.018 * smooth(-0.055, -0.087, y);
  const body = smooth(gill + 0.001, gill - 0.006, x);
  let c = mix([250, 246, 229], [187, 207, 212], smooth(-0.74, 0.19, h));
  c = mix(c, [100, 133, 134], smooth(0.12, 0.72, h));
  c = mix(c, [47, 65, 65], smooth(0.62, 1, h));
  const row = (y - line) * 98,
    j = Math.floor(row),
    v = row - j - 0.5;
  const u = x * 104 + 0.5 * (j & 1) - 0.83 * v * v;
  const rim = bell((u - Math.floor(u) - 0.46) / 0.14);
  const glint = 0.5 + 0.5 * Math.sin(Math.floor(u) * 73.4 + j * 15.9);
  let k = 1 + 0.044 * grain + body * ((0.12 - 0.09 * glint) * rim + 0.074 * (glint - 0.5));
  k += 0.086 * bell((h - 0.02 - 0.07 * Math.sin(x * 11)) / 0.17);
  k -= body * 0.22 * bell((y - line) / 0.0017);
  k += body * 0.09 * bell((y - line + 0.003) / 0.002);
  const mask = smooth(0.076, 0.036, y) * smooth(-0.103, -0.065, y);
  k +=
    mask *
    (0.13 * bell((x - gill - 0.006) / 0.004) -
      0.42 * bell((x - gill) / 0.0027) -
      0.14 * bell((x - gill - 0.032) / 0.003));
  c = mix(c, [202, 182, 136], 0.37 * bell((x - 0.3) / 0.053) * bell((y + 0.03) / 0.035));
  // Maxillary groove and reflected light on the projecting lower jaw.
  const q = sat((0.499 - x) / 0.149),
    jaw = -0.01 - 0.032 * q - 0.006 * Math.sin(Math.PI * q) - 0.004 * q ** 8;
  const lip = smooth(0.341, 0.357, x);
  k +=
    lip *
    (0.11 * bell((y - jaw + 0.006) / 0.003) -
      0.36 * bell((y - jaw) / 0.003) -
      0.14 * bell((y - jaw + 0.013) / 0.004));
  c = mix(c, [202, 189, 162], 0.38 * lip * bell((y - jaw + 0.006) / 0.008));
  c = mix(c, [79, 99, 97], 0.83 * smooth(-0.287, -0.342, x));
  for (const [cx, ch, rad, tilt] of bassSpots) {
    if (Math.abs(cx - x) > 0.014) continue;
    const dy = ((h - ch) * span * 0.5) / rad,
      dx = (x - cx) / rad + 0.24 * tilt * dy;
    const d = dx * dx + dy * dy * (0.86 + 0.26 * tilt) + grain * 0.18;
    c = mix(c, [21, 30, 31], 0.97 * (1 - smooth(0.56, 1.27, d)));
  }
  return c.map((v) => Math.round(255 * sat((v * k) / 255)));
}
export function makeSkin(type, profile) {
  const W = 768,
    H = 512,
    data = new Uint8Array(W * H * 4);
  let seed = 82314;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W - 0.5,
      [top, bottom] = profile(x);
    for (let j = 0; j < H; j++) {
      const y = ((j + 0.5) / H - 0.5) * 0.8;
      const h = Math.max(-1, Math.min(1, (2 * y - top - bottom) / Math.max(0.005, top - bottom)));
      const p = 4 * (i + j * W);
      if (x < -0.35 || y > top + 0.02 || y < bottom - 0.02) {
        data.fill(255, p, p + 4);
        continue;
      }
      const warp = 0.0008 * Math.sin(168 * y + 4 * Math.sin(64 * x)) + 0.001 * (rand() - 0.5);
      if (type === 'seabass') {
        data.set(bassSkin(x + warp * 0.42, y, h, top - bottom, rand() - 0.5), p);
        data[p + 3] = 255;
        continue;
      }
      if (type === 'catfish') {
        data.set(catfishSkin(x + warp, y, h, rand() - 0.5), p);
        data[p + 3] = 255;
        continue;
      }
      if (type === 'crucian') {
        data.set(crucianSkin(x + warp * 0.42, y, h, top - bottom, rand() - 0.5), p);
        data[p + 3] = 255;
        continue;
      }
      let c = pigment(type, x + warp, y, h);
      // Offset rows of overlapping scales. Soft silver ridges catch overhead light.
      const v = y * 76 + 5 * x * x + 0.4 * Math.sin(9 * x),
        row = Math.floor(v);
      const u = x * 65 + 0.5 * (row % 2),
        a = u - Math.floor(u) - 0.5,
        b = v - row - 0.5;
      const edge = bell((a + 0.22 - 0.95 * b * b) / 0.092);
      const scales = smooth(0.32, 0.16, x) * (1 - 0.75 * h * h) * (type === 'chromis' ? 1.65 : 1);
      let k = 0.99 + (0.075 * edge - 0.036 * a) * scales + 0.075 * (rand() - 0.5);
      const px = type === 'clown' ? 0.181 : 0.158;
      k -= 0.17 * bell((x - px + 0.057) / 0.074) * bell((y + 0.085) / 0.045);
      k += 0.024 * Math.sin(35 * x + 18 * y) * Math.sin(71 * y - 4 * x);
      const shine = bell((h - 0.36) / 0.23) * scales * (0.055 + 0.08 * edge);
      c = mix(c, [187, 236, 255], shine);
      // Thin curved operculum, a warm cheek and a faint lateral line.
      const gx = (type === 'clown' ? 0.286 : 0.244) + 1.73 * (y + 0.016) ** 2;
      if (x > 0.17 && y < 0.075 && y > bottom * 0.82) {
        const mask = smooth(0.075, 0.006, y) * smooth(bottom * 0.82, bottom * 0.54, y);
        k += mask * (0.09 * bell((x - gx - 0.005) / 0.004) - 0.26 * bell((x - gx) / 0.0028));
      }
      k += 0.056 * bell((h - 0.29 - 0.08 * Math.cos(x * 9)) / 0.023) * smooth(0.26, 0.18, x);
      k *= 1 - 0.115 * smooth(0.47, 1, h);
      for (let n = 0; n < 3; n++) data[p + n] = Math.min(255, Math.round(c[n] * k));
      data[p + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
