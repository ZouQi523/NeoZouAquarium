import { X, Z } from './dimensions.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const vertex = `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
export const noise = `
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fb(vec2 p){return .56*noise(p)+.28*noise(p*2.07+3.)+.16*noise(p*4.19-12.);}
`;
export function makeTank(scene, clock, caustic) {
  const waves = `
    float wave(vec2 p,float t){
      return .025*sin(p.x*3.1+p.y*2.4+t*1.3)+.018*sin(p.y*5.4-p.x*1.9-t*1.7)
       +.011*sin(p.y*8.7+p.x*5.2+t*2.1)+.006*cos(p.x*14.-p.y*10.+t*2.3);
    }`;
  const U = { t: clock, ca: { value: caustic } };
  function pane(x, y, z, width, height, ry, material) {
    const m = new T.Mesh(new T.PlaneGeometry(width, height), material);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    scene.add(m);
    return m;
  }
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const wall = new T.ShaderMaterial({
    uniforms: {
      ...U,
      sideImage: { value: blank },
      sideVP: { value: new T.Matrix4() },
      hasSide: { value: false },
    },
    side: T.FrontSide,
    vertexShader: vertex,
    fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D ca,sideImage;uniform mat4 sideVP;uniform bool hasSide;
    ${noise}${waves}
    void main(){
      if(w.y>7.608+wave(w.xz,t))discard;
      float h=clamp(w.y/7.6,0.,1.);
      float light=exp(-.017*w.x*w.x)*(.64+.36*fb(w.xy*.9+t*.046));
      vec3 c=mix(vec3(.001,.008,.027),vec3(.001,.051,.175),smoothstep(.08,.94,h));
      c+=vec3(.001,.27,.44)*pow(h,3.)*light;
      c+=vec3(.0,.029,.07)*light*h;
      c+=vec3(.0,.12,.13)*texture2D(ca,w.xy*.17+w.zy*.095+vec2(t*.012,0.),1.8).r*pow(h,4.);
      c*=.74+.48*fb(w.xy*.62+w.z*.15+t*.024);
      c*=mix(1.,.63,smoothstep(${X - 0.2},${X.toFixed(2)},abs(w.x)));
      if(hasSide){
        vec4 q=sideVP*vec4(w,1.);
        vec3 refl=texture2D(sideImage,.5+.5*q.xy/q.w).rgb;
        c=mix(c,refl*vec3(.76,.89,.98),.57);
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
  pane(0, 3.83, -Z, 2 * X, 7.66, 0, wall);
  const sides = [-1, 1].map((sign) => {
    const mat = new T.ShaderMaterial({
      vertexShader: wall.vertexShader,
      fragmentShader: wall.fragmentShader,
      uniforms: {
        ...U,
        sideImage: { value: blank },
        sideVP: { value: new T.Matrix4() },
        hasSide: { value: false },
      },
    });
    return {
      sign,
      mat,
      mesh: pane(sign * X, 3.83, 0, 2 * Z, 7.66, (-sign * Math.PI) / 2, mat),
      rt: new T.WebGLRenderTarget(448, 768, { colorSpace: T.SRGBColorSpace }),
    };
  });
  function box(x, y, z, a, b, c, mat, r = 0) {
    const m = new T.Mesh(r ? new RoundedBoxGeometry(a, b, c, 2, r) : new T.BoxGeometry(a, b, c), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  }
  const base = new T.MeshStandardMaterial({ color: 0x111c23, metalness: 0.48, roughness: 0.34 });
  box(0, -0.155, 0, 2 * X + 0.21, 0.27, 2 * Z + 0.21, base, 0.055);
  box(
    0,
    -0.33,
    0,
    2 * X - 0.09,
    0.12,
    2 * Z - 0.09,
    new T.MeshStandardMaterial({ color: 0x06090e }),
    0.035,
  );
  const rim = new T.ShaderMaterial({
    vertexShader: vertex,
    transparent: true,
    depthWrite: true,
    fragmentShader: `
    varying vec3 w;void main(){
      vec3 n=normalize(cross(dFdx(w),dFdy(w)));vec3 v=normalize(cameraPosition-w);
      float f=pow(1.-abs(dot(n,v)),2.);
      float glint=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.74,.5)))),9.);
      float b=.4+.3*sin(w.x*.8+w.y*1.1+w.z*.6)+.24*cos(w.y*2.3+w.z);
      vec3 c=mix(vec3(.004,.056,.069),vec3(.11,.46,.49),f*(.44+.56*b))+glint*vec3(.8,1.,1.);
      gl_FragColor=vec4(c,.68);
      #include <colorspace_fragment>
    }`,
  });
  // Thin air gap above the moving meniscus, bounded by polished glass edges.
  const lip = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: U,
    vertexShader: vertex,
    fragmentShader: `varying vec3 w;uniform float t;${waves}
      void main(){
        float h=w.y-7.6-wave(w.xz,t);
        if(h<0.)discard;
        float b=exp(-h*95.);
        gl_FragColor=vec4(vec3(.005,.035,.046)+b*vec3(.22,.58,.66),.34+.5*b);
        #include <colorspace_fragment>
      }`,
  });
  pane(0, 7.68, Z + 0.003, 2 * X, 0.3, 0, lip);
  pane(0, 7.68, -Z - 0.003, 2 * X, 0.3, 0, lip);
  for (const x of [-X - 0.003, X + 0.003]) pane(x, 7.68, 0, 2 * Z, 0.3, Math.PI / 2, lip);
  const edge = new T.MeshBasicMaterial({
    color: 0x93ebee,
    transparent: true,
    opacity: 0.53,
    depthWrite: true,
  });
  for (const z of [-Z - 0.04, Z + 0.04]) {
    for (const y of [0.015, 7.83]) box(0, y, z, 2 * X + 0.16, 0.062, 0.086, rim, 0.016);
    box(0, 7.861, z, 2 * X + 0.16, 0.009, 0.019, edge);
    for (const x of [-X - 0.04, X + 0.04]) {
      box(x, 3.92, z, 0.084, 7.84, 0.086, rim, 0.014);
      box(x + Math.sign(x) * 0.04, 3.92, z, 0.009, 7.84, 0.01, edge);
    }
  }
  for (const x of [-X - 0.04, X + 0.04]) {
    for (const y of [0.015, 7.83]) box(x, y, 0, 0.086, 0.062, 2 * Z + 0.08, rim, 0.016);
    box(x, 7.861, 0, 0.019, 0.009, 2 * Z + 0.08, edge);
  }
  // A real second view, mirrored across the mean surface, supplies the moving reflection.
  const mirror = new T.WebGLRenderTarget(640, 360, { colorSpace: T.SRGBColorSpace });
  const reflected = new T.PerspectiveCamera(),
    vp = new T.Matrix4();
  const surf = new T.Mesh(
    new T.PlaneGeometry(2 * X, 2 * Z, 210, 94).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { ...U, mirror: { value: mirror.texture }, vp: { value: vp }, live: { value: true } },
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      vertexShader: `uniform float t;varying vec3 w;${waves}
      void main(){w=position+vec3(0.,7.6,0.);w.y+=wave(w.xz,t);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec3 w;uniform float t;uniform sampler2D mirror,ca;uniform mat4 vp;uniform bool live;
      ${noise}${waves}
      float height(vec2 p){return wave(p,t)+.005*fb(p*9.+t*.8);}
      void main(){
        vec2 p=w.xz;float h=height(p);
        vec3 n=normalize(vec3(h-height(p+vec2(.012,0)),.012,h-height(p+vec2(0,.012))));
        vec3 v=normalize(cameraPosition-w),r=reflect(-v,n);
        vec4 q=vp*vec4(w,1.);vec2 uv=.5+.5*q.xy/q.w;
        vec3 c=vec3(.009,.17,.23)+vec3(.025,.14,.16)*n.z;
        if(live && cameraPosition.y<7.6)c=mix(c,texture2D(mirror,clamp(uv+n.xz*vec2(.021,.12),.001,.999)).rgb,.63);
        c+=vec3(.16,.58,.62)*texture2D(ca,p*.22+t*.01,1.).r;
        float strip=pow(max(0.,1.-abs(r.z+.82)*5.),4.)*(1.-smoothstep(.0,.8,abs(r.x)));
        c+=vec3(.52,.95,1.)*(strip*.46+pow(max(0.,dot(r,normalize(vec3(.1,.35,-1.)))),80.));
        c+=vec3(.09,.18,.19)*smoothstep(${Z - 0.04},${Z},abs(w.z));
        float fresnel=pow(1.-abs(dot(v,n)),5.);
        float alpha=cameraPosition.y>7.6 ? .30+.63*fresnel : 1.;
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`,
    }),
  );
  surf.frustumCulled = false;
  scene.add(surf);
  let frame = 0,
    sideFrame = 0;
  const sideCam = new T.PerspectiveCamera(),
    lastEye = new T.Vector3();
  // Fit each reflection target tightly to its visible pane. This keeps the
  // narrow side mirrors sharp without rendering two more full-size images.
  function cropToPane(cam, x) {
    const bounds = new T.Box3();
    for (const y of [0, 7.68])
      for (const z of [-Z, Z]) bounds.expandByPoint(new T.Vector3(x, y, z).project(cam));
    const a = bounds.min,
      b = bounds.max,
      sx = 1.98 / (b.x - a.x + 0.001),
      sy = 1.98 / (b.y - a.y + 0.001);
    cam.projectionMatrix.premultiply(
      new T.Matrix4().set(
        sx,
        0,
        0,
        (-sx * (a.x + b.x)) / 2,
        0,
        sy,
        0,
        (-sy * (a.y + b.y)) / 2,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      ),
    );
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  function sideReflections(renderer, cam, low) {
    for (const side of sides) side.mat.uniforms.hasSide.value = !low;
    if (low) return;
    for (const s of sides) s.mesh.visible = false;
    surf.visible = false;
    for (const { sign, rt, mat } of sides) {
      if (cam.position.x * sign >= X - 0.001) continue;
      if (
        lastEye.distanceTo(cam.position) < 0.002 &&
        sideFrame > 0 &&
        sideFrame % 4 !== (sign > 0 ? 0 : 2)
      )
        continue;
      sideCam.copy(cam, false);
      sideCam.position.x = 2 * X * sign - cam.position.x;
      const dir = cam.getWorldDirection(new T.Vector3());
      dir.x *= -1;
      sideCam.lookAt(dir.add(sideCam.position));
      sideCam.updateMatrixWorld();
      cropToPane(sideCam, X * sign);
      mat.uniforms.sideVP.value.multiplyMatrices(sideCam.projectionMatrix, sideCam.matrixWorldInverse);
      renderer.setRenderTarget(rt);
      renderer.render(scene, sideCam);
      mat.uniforms.sideImage.value = rt.texture;
    }
    lastEye.copy(cam.position);
    sideFrame++;
    surf.visible = true;
    for (const s of sides) s.mesh.visible = true;
    renderer.setRenderTarget(null);
  }
  return function reflect(renderer, cam, low) {
    sideReflections(renderer, cam, low);
    const live = !low && cam.position.y < 7.6;
    surf.material.uniforms.live.value = live;
    if (!live) return;
    if (frame++ % 2 && reflected.userData.pos?.distanceTo(cam.position) < 0.005) return;
    reflected.userData.pos = cam.position.clone();
    reflected.copy(cam, false);
    reflected.position.y = 15.2 - cam.position.y;
    const dir = cam.getWorldDirection(new T.Vector3());
    dir.y *= -1;
    reflected.up.set(0, -1, 0);
    reflected.lookAt(dir.add(reflected.position));
    reflected.updateMatrixWorld();
    vp.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    surf.visible = false;
    renderer.setRenderTarget(mirror);
    renderer.render(scene, reflected);
    renderer.setRenderTarget(null);
    surf.visible = true;
  };
}
