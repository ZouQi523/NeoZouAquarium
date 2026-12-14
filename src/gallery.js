import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Z, sill, lintel, floorY, metresPerUnit } from './dimensions.js';
// Backlit visitors provide an eye-level scale reference. Clothes, limbs,
// hands and heads are solid meshes, so the silhouettes change with viewpoint.
function visitors() {
  const group = new T.Group(),
    parts = [];
  function add(g, x, y, z) {
    g.translate(x, y, z);
    parts.push(g);
  }
  function egg(x, y, z, a, b, c) {
    add(new T.SphereGeometry(1, 18, 14).scale(a, b, c), x, y, z);
  }
  function limb(a, b, r, s) {
    const v = new T.Vector3(...a),
      w = new T.Vector3(...b),
      d = w.clone().sub(v),
      mid = v.lerp(w, 0.5);
    const g = new T.CylinderGeometry(s, r, d.length(), 16);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    add(g, ...mid.toArray());
  }
  function person(child) {
    const h = child ? 1.15 : 1.74,
      scale = h / 1.74;
    const torso = new T.LatheGeometry(
      [
        [0, 0.77],
        [0.205, 0.77],
        [0.211, 0.85],
        [0.18, 1.07],
        [0.208, 1.32],
        [0.202, 1.39],
        [0.125, 1.445],
        [0.074, 1.47],
        [0, 1.47],
      ].map(([x, y]) => new T.Vector2(x, y)),
      28,
    ).scale(1, 1, 0.69);
    add(torso, 0, 0, 0);
    limb([0, 1.4, 0], [0, 1.55, 0], 0.076, 0.068);
    egg(0, 1.59, -0.024, 0.105, 0.141, 0.113);
    egg(0, 1.64, 0.001, 0.115, 0.114, 0.124);
    egg(0.028, 1.59, -0.131, 0.021, 0.024, 0.022);
    if (child) {
      egg(0, 1.659, 0, 0.133, 0.105, 0.14);
      egg(0, 1.768, 0, 0.039, 0.042, 0.039);
    } else {
      egg(0, 1.49, 0.06, 0.14, 0.19, 0.089);
      egg(0, 1.063, 0.124, 0.161, 0.217, 0.094);
    }
    for (const s of [-1, 1]) {
      const hip = [s * 0.096, 0.84, 0],
        knee = [s * 0.107, 0.467, s * 0.045],
        ankle = [s * 0.132, 0.095, s * 0.082];
      limb(hip, knee, 0.102, 0.072);
      limb(knee, ankle, 0.074, 0.048);
      egg(...knee, 0.072, 0.07, 0.072);
      egg(ankle[0], 0.054, ankle[2] - 0.045, 0.067, 0.055, 0.133);
      const a = [s * 0.183, 1.355, 0],
        b = child && s === 1 ? [0.423, 1.51, -0.07] : [s * 0.246, 1.095, 0.013],
        c = child && s === 1 ? [0.612, 1.735, -0.19] : [s * 0.239, 0.869, -0.073];
      egg(...a, 0.085, 0.09, 0.085);
      limb(a, b, 0.086, 0.066);
      egg(...b, 0.066, 0.066, 0.066);
      limb(b, c, 0.067, 0.044);
      egg(...c, 0.044, 0.071, 0.038);
      if (child && s === 1) limb([0.62, 1.77, -0.19], [0.673, 1.847, -0.219], 0.014, 0.009);
    }
    const geo = mergeGeometries(parts.splice(0));
    geo.scale(scale / metresPerUnit, scale / metresPerUnit, scale / metresPerUnit);
    const m = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        vertexShader: `varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 n;void main(){float edge=pow(1.-abs(normalize(n).z),3.);gl_FragColor=vec4(vec3(.001,.002,.004)+vec3(.01,.08,.11)*edge,1.);
  #include <colorspace_fragment>
  }`,
      }),
    );
    m.position.set(child ? 0.63 : 0, floorY, Z + (child ? 1.04 : 1.23));
    m.rotation.y = child ? -0.18 : -0.42;
    group.add(m);
  }
  person(false);
  person(true);
  return group;
}
export function gallery(scene) {
  const people = visitors();
  scene.add(people);
  const stone = new T.MeshBasicMaterial({ color: 0x09151e }),
    trim = new T.MeshBasicMaterial({ color: 0x255164 });
  function box(x, y, w, h, d, m) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, Z + 0.12);
    scene.add(mesh);
  }
  for (const s of [-1, 1]) box(s * 29.86, 4, 40, 32, 0.42, stone);
  box(0, sill - 2, 20, 4, 0.42, stone);
  box(0, lintel + 8, 20, 16, 0.42, stone);
  for (const y of [sill, lintel]) box(0, y, 19.74, 0.024, 0.44, trim);
  const rt = new T.WebGLRenderTarget(640, 384, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    colorSpace: T.SRGBColorSpace,
  });
  const cam = new T.PerspectiveCamera(),
    vp = new T.Matrix4(),
    foot = new T.Vector3();
  const floor = new T.Mesh(
    new T.PlaneGeometry(120, 65).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { image: { value: rt.texture }, vp: { value: vp }, foot: { value: foot } },
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;uniform sampler2D image;uniform mat4 vp;uniform vec3 foot;
 void main(){vec4 q=vp*vec4(p,1.);vec2 uv=q.xy/q.w*.5+.5;
 float d=max(0.,p.z-4.4),grain=fract(sin(dot(floor(p.xz*440.),vec2(17.1,39.7)))*43758.);
 vec2 tile=p.xz/1.55;vec2 line=abs(fract(tile+.5)-.5)/max(fwidth(tile),vec2(.0001));
 vec3 c=texture2D(image,uv+vec2(grain-.5)*.004,2.7).rgb*.26*exp(-.21*d)+vec3(.002,.009,.014);
 c*=.72+.28*smoothstep(.1,1.1,min(line.x,line.y));c*=.91+.17*grain;
 vec2 a=p.xz-foot.xz;float shade=exp(-dot(a,a)*5.)+exp(-dot(a-vec2(.63,-.19),a-vec2(.63,-.19))*7.);
 gl_FragColor=vec4(c*(1.-.82*min(1.,shade)),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  floor.position.set(0, floorY, Z + 32.5);
  scene.add(floor);
  let frame = 0,
    last = new T.Vector3();
  return {
    people,
    update(renderer, c, close, low) {
      people.visible = close < 0.45;
      people.position.x = -Math.min(6.15, 2.48 * c.aspect + 0.34);
      foot.set(people.visible ? people.position.x : 100, 0, Z + 1.23);
      if (frame++ % (low ? 8 : 4) && last.distanceToSquared(c.position) < 0.00001) return;
      last.copy(c.position);
      cam.copy(c, false);
      cam.position.y = 2 * floorY - c.position.y;
      cam.projectionMatrix.elements[9] *= -1;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      cam.updateMatrixWorld();
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      floor.visible = false;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      floor.visible = true;
    },
  };
}
