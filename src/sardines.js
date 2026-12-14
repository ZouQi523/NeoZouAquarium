import * as T from 'three';

// One small silver fish, nose along +X. The same mesh and shader animate
// the whole shoal, with no per-fish CPU work during the storm.
function sardine() {
  const pos = [], colors = [], index = [];
  const vertex = (x, y, z, tint) => {
    pos.push(x, y, z);
    colors.push(...new T.Color(tint).toArray());
    return pos.length / 3 - 1;
  };
  const profile = [[-0.36, 0.014], [-0.21, 0.050], [0.06, 0.083], [0.30, 0.071], [0.46, 0.012]];
  for (let i = 0; i < profile.length; i++) {
    const [x, r] = profile[i];
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4, y = Math.cos(a);
      vertex(x, r * y, 0.59 * r * Math.sin(a), y > 0.6 ? 0x173751 : y > -0.15 ? 0x89b8cc : 0xc9deed);
      if (i) {
        const k = (i - 1) * 8, a = k + j, b = k + (j + 1) % 8;
        index.push(a, b, a + 8, b, b + 8, a + 8);
      }
    }
  }
  function fin(a, b, c, color) {
    index.push(...[a,b,c].map(p => vertex(...p, color)));
  }
  for (const s of [-1, 1]) {
    fin([-0.34,0,0], [-0.54,s*0.11,0], [-0.44,0,0], 0x8baeb5);
    fin([0.18,0,s*0.04], [0.01,-0.054,s*0.078], [0.09,-0.012,s*0.045], 0x8399a4);
    fin([0.29,0.037,s*0.045], [0.34,0.022,s*0.04], [0.30,-0.003,s*0.045], 0x051927);
  }
  fin([0.11,0.064,0], [-0.065,0.147,0], [-0.035,0.065,0], 0x356482);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  return g;
}

export function sardineStorm(scene) {
  const count = 960, g = sardine(), seeds = new Float32Array(count * 4);
  let seed = 2647;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const layer = i % 3;
    seeds.set([6.283185 * (i / count + 0.012 * random()), layer + random() * 0.96,
      random() + random() - 1, random()], 4 * i);
  }
  g.setAttribute('school', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const time = { value: 0 };
  const butt = { value: new T.Vector3(100, 0, 0) }, tip = { value: new T.Vector3(100, 0, 1) };
  const m = new T.ShaderMaterial({
    side: T.DoubleSide, vertexColors: true, uniforms: { time, butt, tip },
    vertexShader: `
      uniform float time;
      uniform vec3 butt, tip;
      attribute vec4 school;
      varying vec3 tint;
      void main() {
        float layer = floor(school.y), lane = fract(school.y), seed = school.w;
        float gather = smoothstep(0., 4., time - seed * 1.6);
        float scatter = smoothstep(20., 27., time - 2. * lane);
        float a = school.x + time * (.53 + .035 * layer + .025 * seed);
        a += .35 * sin(school.x * 2. + layer + time * .24);
        float wave = a * 2. + layer * 2.09 - time * .42;
        float r = 2.25 + .40 * layer + .66 * (lane - .5) + .20 * sin(wave) + .15 * school.z;
        r += (1. - gather) * (6. + 3. * lane) + scatter * (9. + 5. * seed);
        float y = (layer - 1.) * .69 + .85 * sin(wave) + .51 * school.z;
        y += scatter * (layer - .5) * 3. + .045 * sin(time * 4. + school.x * 13.);
        vec3 radial = vec3(cos(a), 0., sin(a));
        vec3 along = normalize(vec3(-sin(a), .31 * cos(wave), cos(a)) +
          radial * (.1 * cos(wave) - .6 * gather * (1. - gather) + 1.7 * scatter * (1. - scatter)));
        vec3 right = normalize(cross(along, vec3(0.,1.,0.)));
        vec3 up = cross(right, along);
        float bank = .45 * sin(wave + .7) + .18 * sin(seed * 62. + time * 3.);
        vec3 p = position;
        p.z += .14 * pow(max(0., .32 - p.x), 2.) * sin(time * (11. + 4. * seed) + seed * 79. + p.x * 4.);
        vec3 body = along * p.x + up * (p.y * cos(bank) - p.z * sin(bank)) + right * (p.z * cos(bank) + p.y * sin(bank));
        // Displace the entire fish away from the rigid shaft, including its
        // tail sweep. Every vertex uses the same centre and displacement.
        vec3 centre = radial * r + vec3(0., y, 0.);
        vec3 shaft = tip - butt;
        vec3 separation = centre - butt - shaft * clamp(dot(centre - butt, shaft) / max(.00001, dot(shaft, shaft)), 0., 1.);
        float gap = length(separation);
        vec3 away = gap > .00001 ? separation / gap : radial;
        centre += away * max(0., .18 - gap) + away * .07 * (1. - smoothstep(.18, .43, gap));
        vec3 world = centre + body * (.17 + .065 * seed);
        float glint = pow(max(0., cos(5. * bank + a + time * .65)), 16.);
        float light = .37 + .38 * seed + .23 * sin(3. * bank + a) + glint * 1.24;
        tint = mix(color * light + vec3(.004,.018,.025), vec3(.003,.059,.16), smoothstep(4., 13., r));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `varying vec3 tint;
      void main() {
        gl_FragColor = vec4(tint, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const fish = new T.Mesh(g, m);
  fish.name = '沙丁鱼风暴';
  fish.frustumCulled = false;
  fish.visible = false;
  scene.add(fish);
  return {
    setWand(a, b) {
      if (!a || !b) { butt.value.set(100, 0, 0); tip.value.set(100, 0, 1); return; }
      butt.value.subVectors(a, fish.position);
      tip.value.subVectors(b, fish.position);
    },
    start(head) { time.value = 0; fish.position.copy(head); fish.visible = true; },
    update(dt, head) {
      if (!fish.visible) return;
      fish.position.lerp(head, 1 - Math.exp(-2.4 * dt));
      time.value += dt;
      if (time.value >= 30) fish.visible = false;
    },
    clear() { fish.visible = false; },
    get active() { return fish.visible; },
  };
}
