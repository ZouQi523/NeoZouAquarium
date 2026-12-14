import * as T from 'three';
import { metresPerUnit } from './dimensions.js';
import { point, radius } from './walkway.js';
const tau = 2 * Math.PI,
  { sin, cos } = Math;
// Unit relaxed bell diameter. Soft radial canals, four horseshoes, folded
// oral arms and short marginal filaments share the same contraction phase.
function medusa() {
  const pos = [],
    data = [],
    idx = [];
  function patch(n, m, kind, fn) {
    const start = pos.length / 3;
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / m;
        pos.push(...fn(u, v));
        data.push(u, v, kind);
        const k = start + j * (n + 1) + i;
        if (i < n && j < m) idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
      }
  }
  patch(96, 22, 0, (u, v) => {
    const a = tau * u,
      h = v * 1.66,
      r = 0.5 * sin(h) * (1 - 0.012 * (1 + cos(8 * a)) * v ** 5);
    return [r * cos(a), 0.25 * cos(h) + 0.013 * cos(16 * a) * v ** 7, r * sin(a)];
  });
  for (let i = 0; i < 4; i++) {
    const b = (i * tau) / 4;
    patch(32, 6, 1, (u, v) => {
      const a = (u - 0.5) * 5.13 + Math.PI,
        t = tau * v,
        r = 0.064 + 0.012 * cos(t),
        x = 0.14 + r * cos(a),
        z = 0.79 * r * sin(a);
      return [x * cos(b) - z * sin(b), 0.187 + 0.013 * sin(t) - 0.14 * x, x * sin(b) + z * cos(b)];
    });
    patch(12, 42, 2, (u, v) => {
      const w = (u - 0.5) * (0.16 - 0.11 * v),
        a = b + v * 1.9 + 0.34 * sin(v * 8),
        r = 0.046 + 0.055 * v + 0.022 * sin(16 * v + 6 * u);
      return [
        r * cos(a) - w * sin(a),
        0.16 - 0.52 * v + 0.018 * sin(v * 52 + u * 7) * u,
        r * sin(a) + w * cos(a),
      ];
    });
  }
  for (let i = 0; i < 80; i++) {
    const a = (tau * i) / 80,
      h = 0.048 + 0.06 * (0.5 + 0.5 * sin(i * 13.6)),
      r = 0.5 * sin(1.66) * (1 - 0.012 * (1 + cos(8 * a)));
    patch(1, 5, 3, (u, v) => {
      const b = a + (u - 0.5) * 0.014 * (1 - 0.8 * v),
        d = r + 0.013 * sin(4 * v + a * 5) * v;
      return [d * cos(b), 0.25 * cos(1.66) + 0.013 * cos(16 * a) - h * v, d * sin(b)];
    });
  }
  const g = new T.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(data, 3));
  g.computeVertexNormals();
  g.boundingSphere = new T.Sphere(new T.Vector3(), 0.9);
  return g;
}
const vertexShader = `
attribute vec3 part;
uniform float time,seed;
varying vec3 uvk,N,V;
varying float depth;
void main(){
 float t=time*(2.15+.31*sin(seed))+seed;
 float pulse=pow(.5+.5*sin(t),2.);
 vec3 p=position;float r=length(p.xz)*2.;
 p.xz*=1.-.19*pulse*(.35+.65*r*r);
 p.y+=.095*pulse*(1.-r*r)-.06*pulse*r*r;
 float trail=part.z>1.5?part.y:0.;
 p.xz+=vec2(.063*sin(t*.61-trail*2.+p.z*9.),.043*cos(t*.7-trail*3.))*trail*(part.z>2.5?.21:1.);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 V=-mv.xyz;depth=-mv.z;N=normalMatrix*normal;uvk=part;
 gl_Position=projectionMatrix*mv;
}`;
const fragmentShader = `
uniform vec3 tint;
varying vec3 uvk,N,V;
varying float depth;
void main(){
 float u=uvk.x,v=uvk.y,a=u*6.2831853;
 float rim=pow(1.-abs(dot(normalize(N),normalize(V))),2.);
 float alpha;vec3 c=tint;
 if(uvk.z<.5){
 float vein=pow(.5+.5*cos(16.*a+.35*sin(v*12.)),45.);
 float branch=pow(.5+.5*cos(32.*a+1.4*sin(v*9.+4.*a)),28.)*smoothstep(.36,.78,v);
 float lip=smoothstep(.945,1.,v);
 float ribs=(vein+.45*branch)*smoothstep(.15,.53,v);
 alpha=.16+.48*rim+.32*ribs+.53*lip+.12*(1.-v);
 c+=vec3(.42,.56,.62)*(rim+lip+.4*ribs);
 }else if(uvk.z<1.5){alpha=.86;c+=vec3(.82,.37,.44);}
 else if(uvk.z<2.5){alpha=(.45+.25*rim+.12*sin(u*17.+v*44.))*(1.-.55*v);c+=vec3(.38,.31,.48);}
 else{alpha=.54*(1.-v);c+=vec3(.34,.42,.54);}
 c=mix(c,vec3(.008,.14,.27),1.-exp(-.0029*depth*depth));
 gl_FragColor=vec4(c,min(.95,alpha)*(1.-smoothstep(14.,25.,depth)));
 #include <colorspace_fragment>
}`;
export function jellies(scene, clock, tunnel) {
  const geometry = medusa(),
    animals = [],
    unit = tunnel ? 1 : metresPerUnit;
  const palette = [0xb9a5ff, 0x83e7ff, 0xf3a4cf, 0xa6ceff];
  for (let i = 0; i < (tunnel ? 16 : 2); i++)
    for (let j = 0; j < 5; j++) {
      const seed = i * 3.37 + j * 4.81,
        size = 0.22 + 0.15 * (0.5 + 0.5 * cos(seed));
      const material = new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms: {
          time: clock,
          seed: { value: seed },
          tint: { value: new T.Color(palette[(i + Math.floor(j / 3)) % 4]) },
        },
      });
      const group = new T.Mesh(geometry, material);
      group.name = '海月水母';
      group.scale.setScalar(size / unit);
      group.renderOrder = 1;
      scene.add(group);
      animals.push({ group, i, j, seed, size, type: 'jelly' });
    }
  return {
    animals,
    update(t, camera, low) {
      for (const { group, i, j, seed } of animals) {
        const u = t * (2.15 + 0.31 * sin(seed)) + seed;
        const bob = 0.17 * sin(0.32 * t + seed) + 0.034 * sin(u - 0.95);
        if (tunnel) {
          const side = i % 2 ? -1 : 1,
            a =
              0.29 +
              (i * tau) / 16 +
              0.006 * sin(t * 0.25 + seed) +
              0.044 * (j - 2) +
              0.048 * sin(0.071 * t + i);
          const roof = i % 4 === 2;
          const r = roof
            ? radius + 1.55 * sin(0.09 * t + i) + 0.23 * j
            : radius + side * (3.17 + 0.17 * (j % 3) + 0.12 * cos(0.42 * t + seed));
          group.position.copy(
            point(
              a,
              r,
              (roof ? 4.15 : 1.69 + 0.59 * sin(i * 3.8)) + 0.3 * j + 0.29 * sin(0.18 * t + i) + bob,
            ),
          );
        } else {
          const side = i ? 1 : -1;
          group.position
            .set(
              side * (4.89 + 0.44 * sin(0.13 * t + i) + 0.34 * cos(j * 2.3)),
              2.36 + 0.32 * j + 0.15 * sin(t * 0.16 + i) + bob,
              1.48 + 0.32 * sin(seed + t * 0.17),
            )
            .divideScalar(unit);
        }
        group.rotation.set(0.26 * sin(t * 0.44 + seed), seed + t * 0.08, 0.35 * cos(0.35 * t + seed));
        group.visible = group.position.distanceToSquared(camera.position) < (low ? 15 : 25) ** 2;
      }
    },
  };
}
