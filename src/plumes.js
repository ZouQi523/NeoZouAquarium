import * as T from 'three';
import { point, radius } from './walkway.js';
export function plumes(scene, clock, rand) {
  const xyz = [],
    seed = [];
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.46) * Math.PI) / 7,
      r = radius + (i % 2 ? 4.4 : -4.35);
    for (let j = 0; j < 74; j++) {
      xyz.push(...point(a, r, 0).toArray());
      seed.push(rand(), rand(), rand(), rand());
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('seed', new T.Float32BufferAttribute(seed, 4));
  const bubbles = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: clock },
      vertexShader: `attribute vec4 seed;uniform float t;varying float alpha;
 void main(){float h=fract(seed.x+t*(.09+.048*seed.w));vec3 p=position;
 p.y=.4+h*7.4;p.xz+=(seed.yz-.5)*(.20+h*.91)+.058*sin(t*3.+seed.zy*51.+h*15.);
 vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
 gl_PointSize=clamp((23.+56.*pow(seed.w,4.))/(-v.z),1.,17.);
 alpha=(1.-smoothstep(.86,1.,h))*(1.-smoothstep(4.,18.,-v.z));}`,
      fragmentShader: `varying float alpha;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;
 float k=exp(-50.*pow(d-.76,2.))*.46+.74*exp(-15.*dot(p+vec2(.32,.39),p+vec2(.32,.39)));
 gl_FragColor=vec4(.73,.97,1.,k*alpha);}`,
    }),
  );
  bubbles.frustumCulled = false;
  scene.add(bubbles);
  const beams = [];
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { t: clock },
    vertexShader: `varying vec2 st;varying float dist;void main(){st=uv;vec4 v=modelViewMatrix*vec4(position,1.);dist=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `varying vec2 st;varying float dist;uniform float t;void main(){
 float x=(st.x-.5)*2./(1.-.42*st.y);
 float streak=.66+.16*sin(16.*x+t*.18)+.09*cos(39.*x-t*.24)+.05*sin(93.*x+t*.3);
 float k=exp(-4.*x*x)*streak*smoothstep(0.,.71,st.y)*(1.-smoothstep(.83,1.,st.y));
 gl_FragColor=vec4(.21,.76,1.,.105*k*(1.-smoothstep(8.,20.,dist)));}`,
  });
  for (let i = 0; i < 32; i++) {
    const mesh = new T.Mesh(new T.PlaneGeometry(1.1 + rand() * 2.8, 10), mat);
    mesh.position.copy(point((i * Math.PI) / 16, radius + (i % 2 ? 1 : -1) * (5.6 + rand() * 1.6), 4.6));
    mesh.rotation.order = 'YXZ';
    mesh.rotation.z = 0.27;
    scene.add(mesh);
    beams.push(mesh);
  }
  return (c) => {
    for (const b of beams)
      b.rotation.y = Math.atan2(c.position.x - b.position.x, c.position.z - b.position.z);
  };
}
