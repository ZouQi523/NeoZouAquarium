import * as T from 'three';

export const tipDistance = 0.37;
const { sin, cos, PI, exp } = Math;
const smooth = T.MathUtils.smoothstep;

// Distances are measured along the controller's -Z axis, with the grip at zero.
// The bark ridges continue up the polished wood in uneven, tapered fingers.
function carvedWood() {
  const xyz = [], colors = [], indices = [];
  const dark = new T.Color(0x26140f), bark = new T.Color(0x75452b);
  const heart = new T.Color(0x743d21), honey = new T.Color(0xc98953);
  const color = new T.Color(), wood = new T.Color();
  const profile = [
    [-0.068, 0.0001], [-0.067, 0.009], [-0.063, 0.016], [-0.055, 0.017],
    [-0.04, 0.014], [-0.012, 0.0128], [0.02, 0.0135], [0.044, 0.016],
    [0.056, 0.014], [0.075, 0.011], [0.098, 0.009], [0.14, 0.0076],
    [0.25, 0.0058], [0.35, 0.0036], [0.368, 0.003], [tipDistance, 0.0001],
  ];
  function loft(rows, sides, sample) {
    const base = xyz.length / 3;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < sides; j++) {
      sample(i / rows, 2 * PI * j / sides);
      colors.push(color.r, color.g, color.b);
      if (i === rows) continue;
      const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  loft(150, 64, (u, a) => {
    const k = Math.min(profile.length - 2, Math.floor(u * (profile.length - 1)));
    const f = u * (profile.length - 1) - k;
    const z = T.MathUtils.lerp(profile[k][0], profile[k + 1][0], f);
    const radius = T.MathUtils.lerp(profile[k][1], profile[k + 1][1], f);
    const twist = a + z * 4 + 0.12 * sin(52 * z + 2 * a) + 0.05 * sin(113 * z - 3 * a);
    const ridge = 0.5 + 0.5 * cos(8 * twist + sin(3 * twist + 35 * z));
    const groove = (0.5 + 0.5 * sin(17 * twist + 1.6 * sin(4 * a + 43 * z))) ** 6;
    const end = 0.066 + 0.044 * ridge ** 2 + 0.012 * sin(3 * a) + 0.006 * sin(13 * a);
    const rough = 1 - smooth(z, end - 0.007, end + 0.003);
    const grain = 0.5 + 0.5 * sin(23 * a + 2 * sin(3 * a + 17 * z) + 34 * z);
    const knot = exp(-(((z - 0.043) / 0.011) ** 2)) * (0.5 + 0.5 * cos(a - 1)) ** 8;
    const r = radius * (1 + rough * (0.22 * ridge - 0.10 * groove + 0.07 * sin(3 * twist) + 0.38 * knot));
    const bend = sin(PI * u) * 0.002;
    xyz.push(r * cos(a) + bend * sin(z * 29), r * sin(a) + bend * cos(z * 19), -z);
    color.copy(dark).lerp(bark, Math.max(0, 0.08 + 0.7 * ridge ** 2 + 0.12 * grain - 0.3 * groove));
    wood.copy(heart).lerp(honey, 0.23 + 0.21 * grain + 0.15 * sin(5 * a + z * 20) + 0.18 * smooth(z, 0.07, 0.3));
    color.lerp(wood, 1 - rough);
  });
  // Short broken branch knots, with lighter exposed end grain.
  for (const [z, angle, size] of [[0.038, 1, 1], [0.053, 3.8, 0.84], [-0.046, 5, 0.66]]) {
    const axis = new T.Vector3(cos(angle), sin(angle), -0.85).normalize();
    const side = new T.Vector3(-sin(angle), cos(angle), 0);
    const cross = new T.Vector3().crossVectors(side, axis);
    const p = new T.Vector3();
    loft(16, 24, (u, a) => {
      const cap = smooth(u, 0.85, 1);
      const r = size * (0.009 - 0.005 * u) * (1 - cap) * (1 + 0.12 * cos(5 * a + u));
      p.set(0, 0, -z).addScaledVector(axis, 0.008 + size * 0.021 * Math.min(u, 0.88))
        .addScaledVector(side, r * cos(a)).addScaledVector(cross, r * sin(a));
      xyz.push(p.x, p.y, p.z);
      color.copy(dark).lerp(bark, 0.32 + 0.26 * cos(5 * a + u)).lerp(honey, cap * 0.72);
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function hollyWand() {
  const group = new T.Group();
  group.name = '冬青木魔杖';
  const wood = new T.MeshPhongMaterial({
    vertexColors: true, specular: 0x342219, shininess: 28,
  });
  // Fine fibres follow the shaft in object space, including when the wrist
  // turns. Fade fine grain at distance to prevent shimmering in the headset.
  wood.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 timber;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ntimber = position;',
    );
    shader.fragmentShader = 'varying vec3 timber;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float a = atan(timber.y, timber.x);
      float z = -timber.z;
      float bark = 1. - smoothstep(.055, .11, z);
      float grain = a * 41. + 2.4 * sin(7. * a + z * 65.) + 1.2 * sin(z * 179. + 3. * a);
      float detail = 1. - smoothstep(.6, 3.1, fwidth(grain));
      float split = pow(.5 + .5 * cos(grain), 10.) * smoothstep(-.5, .4, sin(z * 124. + 11. * a));
      float fibre = sin(grain * 2. + 2. * sin(z * 360. + 13. * a));
      diffuseColor.rgb *= 1. + detail * mix(.26, 1., bark) * (.17 * fibre - .76 * split);
    `);
  };
  group.add(new T.Mesh(carvedWood(), wood));
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const x = (i % 64 - 31.5) / 32, y = (Math.floor(i / 64) - 31.5) / 32;
    const r = Math.hypot(x, y);
    const a = exp(-6 * r) + exp(-65 * Math.abs(x * y)) * Math.max(0, 1 - r) ** 4;
    data.set([255, 255, 255, Math.round(255 * Math.min(1, a))], i * 4);
  }
  const map = new T.DataTexture(data, 64, 64);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const tip = new T.Sprite(new T.SpriteMaterial({
    map, color: 0x90efff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  tip.position.z = -tipDistance;
  tip.scale.setScalar(0.045);
  group.add(tip);
  return { group, tip };
}
