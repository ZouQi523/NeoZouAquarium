import { migration } from './migration.js';
import { lengthM } from './sizes.js';
import { plumes } from './plumes.js';
import * as T from 'three';
import { createReef } from './reef.js';
import { createFish } from './fish.js';
import { wetLight } from './light.js';
import { noise } from './tank.js';
import { point, radius as R } from './walkway.js';
const { cos, sin, PI } = Math,
  tau = 2 * PI;
export function ocean(scene, clock, ca) {
  let seed = 8495;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  scene.background = new T.Color(0x075177);
  scene.fog = new T.FogExp2(0x034570, 0.066);
  scene.add(new T.HemisphereLight(0xc4f3ff, 0x4b749a, 1.58));
  const sun = new T.DirectionalLight(0xfff5d5, 2.65);
  sun.position.set(-4, 11, 4);
  scene.add(sun);
  const fill = new T.DirectionalLight(0x5bbfff, 1.25);
  fill.position.set(4, 3, -5);
  scene.add(fill);
  const sky = new T.Mesh(
    new T.SphereGeometry(68, 42, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { t: clock, ca: { value: ca } },
      vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 p;uniform float t;uniform sampler2D ca;
 ${noise}
 void main(){
 vec3 d=normalize(p-cameraPosition);
 float h=smoothstep(-.12,.94,d.y);
 vec2 q=cameraPosition.xz+(10.-cameraPosition.y)*d.xz/max(.035,d.y);
 float cloud=fb(q*.21+t*.043);
 vec2 uv=q*vec2(.15,.26)+vec2(.11*cloud,.08*fb(q*.7-t*.21)+t*.009);
 float rip=texture2D(ca,uv).r+.45*texture2D(ca,uv*1.83+cloud*.04).r;
 float sun=pow(max(0.,dot(d,normalize(vec3(-.36,1.,.19)))),9.);
 vec3 c=mix(vec3(.001,.059,.162),vec3(.002,.26,.43),h*(.48+.65*cloud));
 c+=vec3(.24,.77,.83)*(rip*.71+.13*cloud)*smoothstep(.13,.89,d.y);
 c+=vec3(.38,.73,.74)*sun*(.25+.74*rip);
 float shafts=fb(d.xz*13./(.43+d.y*.55)+vec2(t*.035,d.y*1.4));
 float silver=fb(q*vec2(.9,2.2)+cloud*2.+t*.085);
 c+=vec3(.22,.45,.54)*smoothstep(.49,.72,silver)*smoothstep(.22,.98,d.y);
 c*=.76+.35*silver;
 c+=vec3(.025,.18,.23)*smoothstep(.48,.72,shafts)*smoothstep(.01,.5,d.y)*(1.-smoothstep(.74,1.,d.y));
 c=mix(vec3(.001,.059,.162),c,smoothstep(-.045,.23,d.y));gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);
  const marine = new T.Group();
  scene.add(marine);
  const sand = new T.PlaneGeometry(76, 76, 160, 160).rotateX(-PI / 2),
    p = sand.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(
      i,
      -1.06 + 0.13 * sin(x * 1.6 + sin(z)) + 0.065 * cos(z * 4 + x) + 0.35 * sin(z * 0.5) * cos(x * 0.84),
    );
  }
  sand.computeVertexNormals();
  const template = new T.Scene(),
    reef = createReef(template),
    bed = template.children[0];
  marine.add(
    new T.Mesh(
      sand,
      new T.MeshStandardMaterial({
        color: 0xb5c5aa,
        map: bed.material.map,
        bumpMap: bed.material.map,
        bumpScale: 0.018,
      }),
    ),
  );
  bed.material.map.repeat.set(28, 28);
  // Reuse two dissimilar procedural reef outcrops. Split triangles in their
  // original local coordinates; each colony retains the living polyp animation.
  const islands = [],
    halves = [-1, 1].map((s) =>
      template.children.slice(1).map((m) => {
        const g = m.geometry.clone(),
          idx = g.index.array,
          keep = [],
          p = g.attributes.position;
        for (let i = 0; i < idx.length; i += 3) {
          const j = idx[i];
          if (s * p.getX(j) > 0.65 && (m !== template.children[1] || p.getY(j) > 0.45))
            keep.push(idx[i], idx[i + 1], idx[i + 2]);
        }
        g.setIndex(keep);
        g.translate(-s * 6.2, -0.38, 0.65);
        g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.4, 0), 5.8);
        return new T.Mesh(g, m.material);
      }),
    );
  for (const s of [-1, 1])
    for (let i = 0; i < (s < 0 ? 9 : 17); i++) {
      const a = (tau * (i + 0.12 + rand() * 0.41)) / (s < 0 ? 9 : 17),
        g = new T.Group();
      for (const m of halves[(i + (s > 0 ? 1 : 0)) % 2]) g.add(m.clone());
      g.position.copy(point(a, R + s * (4.78 + rand() * 0.77), -1.19));
      g.rotation.y = (s > 0 ? PI : 0) - a + PI / 2 + (rand() - 0.5) * 0.28;
      g.scale.set(s < 0 ? 0.62 + rand() * 0.19 : 0.7 + rand() * 0.32, 0.72 + rand() * 1.03, 0.59);
      marine.add(g);
      islands.push(g);
    }
  // Distant volcanic escarpments break up the horizon behind the living reef.
  const rock = new T.IcosahedronGeometry(1, 6),
    rp = rock.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i),
      y = rp.getY(i),
      z = rp.getZ(i),
      k = 1 + 0.064 * sin(9 * x + 2 * z) * cos(7 * y - 3 * x) + 0.027 * sin(19 * z + y);
    rp.setXYZ(i, k * x, k * y, k * z);
  }
  rock.computeVertexNormals();
  const cliffs = new T.InstancedMesh(
      rock,
      new T.MeshStandardMaterial({
        color: 0x244554,
        flatShading: false,
        map: template.children[1].material.map,
        bumpMap: template.children[1].material.map,
        bumpScale: 0.055,
      }),
      115,
    ),
    o = new T.Object3D();
  for (let i = 0; i < 115; i++) {
    const inner = i < 19,
      a = rand() * tau;
    o.position.copy(point(a, inner ? rand() * 3.1 : 23 + rand() * 8, -2));
    o.rotation.set(0.12 * rand(), rand() * tau, 0.17 * rand());
    o.scale.set(1.6 + rand() * 2.3, 2.1 + rand() * (inner ? 3.2 : 5.8), 1.4 + rand() * 2);
    o.updateMatrix();
    cliffs.setMatrixAt(i, o.matrix);
  }
  marine.add(cliffs);
  const fish = [],
    types = ['clown', 'blue', 'yellow', 'banner', 'seabass', 'crucian', 'catfish'];
  function add(type, variation = 0.5) {
    const len = lengthM(type, variation);
    const m = createFish(type, fish.length * 29);
    m.group.scale.setScalar(len);
    marine.add(m.group);
    return m;
  }
  for (let i = 0; i < 84; i++) {
    const type = types[i % types.length],
      s = i % 2 ? 1 : -1;
    const m = add(type, rand());
    fish.push({
      m,
      type,
      s,
      a: (tau * i) / 84,
      r: R + s * (3.16 + rand() * 0.89),
      y: type === 'catfish' ? 0.32 + rand() * 0.58 : 1.1 + rand() * 2.33,
      v:
        (rand() > 0.5 ? 1 : -1) *
        ((type === 'clown' ? 0.12 : 0.27) + (type === 'clown' ? 0.12 : 0.28) * rand()),
      b: rand() * tau,
    });
  }
  const shoals = [];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 13; j++) {
      const m = add('chromis', rand());
      shoals.push({
        m,
        i,
        b: rand() * tau,
        dx: ((j % 5) - 2) * 0.46 + rand() * 0.18,
        dy: Math.floor(j / 5) * 0.38 + rand() * 0.25,
        dz: rand() * 0.8,
      });
    }
  // Small schools traverse the roof, crossing the rider’s sight line.
  const overhead = [];
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 7; j++) {
      const m = add(['yellow', 'blue', 'banner', 'chromis', 'chromis'][i % 5], rand());
      overhead.push({
        m,
        i,
        b: rand() * tau,
        dx: ((j % 4) - 1.5) * 0.72 + rand() * 0.19,
        dy: Math.floor(j / 4) * 0.37 + rand() * 0.15,
        dz: rand() * 0.42,
      });
    }
  // Far-side schools swim across the view rather than only along the rails.
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 6; j++) {
      const m = add(['yellow', 'banner', 'clown', 'blue'][i % 4], rand());
      overhead.push({
        m,
        i,
        b: rand() * tau,
        dx: ((j % 3) - 1) * 0.64,
        dy: Math.floor(j / 3) * 0.42,
        dz: rand() * 0.33,
        outer: true,
      });
    }
  const shark = add('shark');
  shark.group.name = '黑鳍礁鲨';
  const pelagic = migration(marine, clock, true);
  wetLight(marine, ca, clock);
  const particles = new T.BufferGeometry(),
    xyz = [];
  for (let i = 0; i < 4500; i++) {
    const a = rand() * tau,
      r = rand() * 26,
      y = rand() * 10 - 1;
    if (Math.hypot(r - R, Math.max(0, y - 0.67)) > 3.05) xyz.push(...point(a, r, y).toArray());
  }
  particles.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  const dust = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.017,
      color: 0xa2f6ff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  const lightShafts = plumes(scene, clock, rand);
  const next = new T.Vector3(),
    e = new T.Euler();
  function pose(m, p, q, bank = 0) {
    const v = next.subVectors(q, p);
    m.group.position.copy(p);
    m.group.quaternion.setFromEuler(
      e.set(bank, -Math.atan2(v.z, v.x), Math.atan2(v.y, Math.hypot(v.x, v.z)), 'YZX'),
    );
  }
  function sharkPoint(t) {
    const phase = 0.2 * t - 0.19,
      r = R + 4.96 * sin(phase),
      a = (t * 0.86) / R + 0.6 - 0.31 * sin(0.2 * t);
    return point(a, r, 4.63 + 0.13 * cos(0.49 * t) - 1.48 * sin(phase) ** 4);
  }
  return {
    shark,
    pelagic,
    fish,
    shoals,
    overhead,
    islands,
    update(t, c, low) {
      lightShafts(c);
      reef.update(t);
      dust.rotation.y = t * 0.002;
      for (const g of islands) {
        const d = g.position.distanceTo(c.position);
        g.visible = d < (low ? 17 : 27);
        g.children[1].visible = g.children[2].visible = d < (low ? 11 : 19);
      }
      for (const f of fish) {
        const path = (u) =>
          point(
            f.a + (u * f.v) / f.r,
            f.r + 0.18 * sin(u * 0.65 + f.b),
            f.y + 0.28 * sin(u * 0.57 + f.b),
          );
        pose(f.m, path(t), path(t + 0.025), 0.06 * sin(t + f.b));
        f.m.animate(t, t * 5.7 + f.b, 0.43, 0);
        f.m.group.visible = f.m.group.position.distanceTo(c.position) < 21;
      }
      for (const f of shoals) {
        const r = R + (f.i % 2 ? 4.2 : -4.2),
          path = (u) =>
            point(
              (f.i * tau) / 8 + (0.7 * u + f.dx) / r,
              r + f.dz + 0.29 * sin(u * 0.61 + f.b),
              3.36 + 0.65 * sin(f.i * 4 + u * 0.27) + f.dy + 0.21 * sin(u * 0.96 + f.b),
            );
        pose(f.m, path(t), path(t + 0.025));
        f.m.animate(t, t * 9 + f.b, 0.63, 0);
        f.m.group.visible = f.m.group.position.distanceTo(c.position) < 18;
      }
      for (const f of overhead) {
        const path = (u) => {
          if (f.outer) {
            const a = 0.55 + (f.i * tau) / 8 + 0.046 * u + 0.047 * f.dx;
            return point(
              a,
              R - 4.05 + 0.48 * sin(0.64 * u + f.b) + f.dz,
              2.54 + f.dy + 0.42 * sin(0.51 * u + f.b),
            );
          }
          const phase = 0.145 * u + f.i * 2.31 + f.dx * 0.14;
          return point(
            0.29 + (f.i * tau) / 10 + 0.016 * u + f.dz * 0.1,
            R + 5.3 * sin(phase),
            5.56 + f.dy + 0.22 * sin(u * 0.73 + f.b) - 1.46 * sin(phase) ** 4,
          );
        };
        pose(f.m, path(t), path(t + 0.025));
        f.m.animate(t, 6 * t + f.b, 0.47, 0);
        f.m.group.visible = f.m.group.position.distanceTo(c.position) < (low ? 13 : 20);
      }
      pose(shark, sharkPoint(t), sharkPoint(t + 0.018), 0.14 * sin(0.26 * t));
      pelagic.update(t, c, low, shark.group.position);
      shark.animate(t, t * 4.1, 0.48, 0.39 * sin(0.26 * t));
    },
  };
}
