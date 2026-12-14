import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const radius = 12,
  circuit = 2 * Math.PI * radius,
  eyeHeight = 1.58;
export const point = (a, r, y) => new T.Vector3(r * Math.cos(a), y, r * Math.sin(a));
const tau = 2 * Math.PI;
export function walkCamera(c, d, view, offset = 0) {
  const a = d / radius,
    heading = a + Math.PI / 2 + view.yaw,
    pitch = 0.13 + view.pitch;
  c.position.copy(point(a, radius + offset, eyeHeight));
  c.fov = T.MathUtils.clamp((c.aspect < 0.85 ? 91 : 73) / view.zoom, 40, 107);
  c.near = 0.035;
  c.far = 110;
  c.updateProjectionMatrix();
  c.lookAt(
    c.position.x + Math.cos(heading) * Math.cos(pitch),
    eyeHeight + Math.sin(pitch),
    c.position.z + Math.sin(heading) * Math.cos(pitch),
  );
  c.updateMatrixWorld();
}
export function walkway(scene, clock, ca) {
  const R = radius,
    add = (g, m, name) => {
      const o = new T.Mesh(g, m);
      o.name = name;
      scene.add(o);
      return o;
    };
  const metal = (color, shine = 48) =>
    new T.MeshPhongMaterial({ color, shininess: shine, specular: 0x8ba9b2 });
  const dark = metal(0x142430),
    steel = metal(0x53747f);
  const warm = new T.MeshBasicMaterial({ color: 0xffe4ae });
  // Sweep one section all the way around the vertical axis. Indexed seam
  // vertices coincide exactly, including the final step back to station zero.
  function sweep(fn, n = 1, steps = 384) {
    const pos = [],
      idx = [];
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= n; j++) {
        const [x, y] = fn(j / n);
        pos.push(...point((tau * i) / steps, R + x, y).toArray());
        if (i < steps && j < n) {
          const a = i * (n + 1) + j,
            b = a + n + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function band(x1, y1, x2, y2, m) {
    m.side = T.DoubleSide;
    return add(
      sweep((u) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]),
      m,
      '环形步道',
    );
  }
  function rail(x, y, r, m) {
    return add(
      new T.TorusGeometry(R + x, r, 10, 384).rotateX(Math.PI / 2).translate(0, y, 0),
      m,
      '地脚灯',
    );
  }
  const world = `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
  const deck = new T.ShaderMaterial({
    uniforms: { ca: { value: ca } },
    vertexShader: world,
    fragmentShader: `
 varying vec3 p;uniform sampler2D ca;
 float stripe(float x,float w){float a=max(.0001,fwidth(x));return 1.-smoothstep(w-a,w+a,abs(fract(x+.5)-.5));}
 void main(){
 float x=length(p.xz)-12.,r=abs(x),a=atan(p.z,p.x)/6.28318530718;
 // Fixed, staggered stone pavers with recessed edge lighting.
 float row=floor((x+2.4)/.8),u=a*64.+.5*mod(row,2.);
 float grain=fract(sin(dot(floor(p.xz*385.),vec2(17.1,39.7)))*43758.);
 float slab=fract(sin(dot(vec2(mod(floor(u),64.),row),vec2(11.4,68.2)))*3456.);
 float joint=max(stripe(u,.0026),stripe((x+2.4)/.8,.004));
 vec3 c=vec3(.088,.128,.151)*(.77+.16*slab+.17*grain+.03*sin(14.*p.x+sin(p.z*4.)));
 c*=1.-.70*joint;
 c*=1.-.47*smoothstep(1.9,2.58,r);
 c+=vec3(.18,.14,.081)*exp(-10.*abs(r-2.53));
 c+=vec3(.06,.31,.37)*exp(-13.*abs(r-2.32));
 if(abs(r-2.32)<.012)c=vec3(.49,.95,1.);
 float caustic=texture2D(ca,p.xz*.18,1.).r;
 float shadow=smoothstep(.01,.07,abs(fract(a*16.-.43+.5)-.5));
 c*=.68+.27*shadow+.18*sin(p.x*2.+p.z*.87)+1.15*caustic;

 c=mix(c,vec3(.002,.066,.14),1.-exp(-.0018*dot(cameraPosition-p,cameraPosition-p)));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
  });
  band(-2.59, 0, 2.59, 0, deck);
  const ribs = [];
  for (const s of [-1, 1]) {
    band(s * 2.54, 0, s * 2.54, 0.19, dark);
    rail(s * 2.535, 0.198, 0.018, steel);
    rail(s * 2.509, 0.16, 0.013, warm);
    band(s * 2.59, -1.9, s * 2.59, 0, dark);
  }
  const arch = (u, r = 2.64) => [r * Math.cos(u), 0.67 + r * Math.sin(u)];
  const lo = -0.25,
    hi = Math.PI + 0.25;
  for (let i = 0; i < 16; i++) {
    const a = (tau * (i + 0.43)) / 16;
    for (const [offset, thick, depth] of [
      [0, 0.049, 2.65],
      [-0.065, 0.011, 2.617],
      [0.065, 0.011, 2.617],
    ]) {
      const path = new T.CatmullRomCurve3(
        Array.from({ length: 45 }, (_, j) => {
          const [x, y] = arch(lo + ((hi - lo) * j) / 44, depth);
          return point(a + offset / R, R + x, y);
        }),
      );
      ribs.push(new T.TubeGeometry(path, 64, thick, 8, false));
    }
  }
  add(mergeGeometries(ribs), dark, '弧形接缝');
  const acrylic = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { t: clock },
    vertexShader: world,
    fragmentShader: `
 varying vec3 p;uniform float t;
 void main(){vec2 radial=normalize(p.xz);float x=length(p.xz)-12.;
 vec3 n=normalize(vec3(radial.x*x,p.y-.67,radial.y*x)),v=normalize(cameraPosition-p);
 if(dot(n,v)>0.)discard;float fres=pow(1.-abs(dot(n,v)),4.);
 vec3 ray=reflect(-v,n);float k=(.16-p.y)/(ray.y+.00001);
 float rail=abs(length(p.xz+ray.xz*k)-12.);

 float glint=pow(max(0.,dot(ray,normalize(vec3(.15,.94,.22)))),95.);
 float rim=exp(-27.*abs(rail-2.50))*step(0.,k)*exp(-.09*k);
 float seam=abs(fract(atan(p.z,p.x)*2.546479-.43+.5)-.5);
 float edge=exp(-110.*abs(seam-.019))+.32*exp(-30.*seam);
 float shine=exp(-58.*abs(abs(n.x*radial.x+n.z*radial.y)-.82))*(.4+.6*fres);
 float alpha=.017+.24*fres+.12*glint+.27*edge+.12*shine+.20*rim;
 gl_FragColor=vec4(vec3(.074,.40,.52)+vec3(.40,.42,.42)*edge+vec3(.75,.40,.17)*rim,alpha*(1.-smoothstep(8.,18.,distance(cameraPosition,p))));
 #include <colorspace_fragment>
 }`,
  });
  add(
    sweep((u) => arch(lo + (hi - lo) * u), 56),
    acrylic,
    '连续弧形亚克力罩',
  ).renderOrder = 3;
}
