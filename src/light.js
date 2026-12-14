import * as T from 'three';

// Forward-map a periodic sheet of light rays. Where the refracted sheet folds,
// several triangles contribute energy to the same texel.
export function causticMap(renderer) {
  const rt = new T.WebGLRenderTarget(512, 512, {
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthBuffer: false,
  });
  const clock = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { clock },
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
    uniform float clock;
    varying vec2 src;
    void main(){
      src=position.xy;
      vec2 p=src*6.2831853; float t=clock*.65;
      vec2 d=vec2(0.);
      d+=vec2(1.,.5)*sin(dot(p,vec2(2,1))+t)*.036;
      d+=vec2(-.5,1.)*sin(dot(p,vec2(-1,2))-t*.77)*.041;
      d+=vec2(.6,1.)*sin(dot(p,vec2(3,5))+t*1.21)*.017;
      d+=vec2(1.,-.43)*cos(dot(p,vec2(7,-3))-t*1.37)*.012;
      d+=vec2(-.8,1.)*sin(dot(p,vec2(-4,5))+t*.52)*.012;
      d+=vec2(.38,1.)*cos(dot(p,vec2(5,13))-t*1.56)*.0036;
      d+=vec2(1.,.2)*sin(dot(p,vec2(11,2))+t*1.67)*.004;
      gl_Position=vec4((src+d)*2.,0.,1.);
    }`,
    fragmentShader: `varying vec2 src;
    void main(){
      vec2 a=dFdx(src)*512.,b=dFdy(src)*512.;
      float density=abs(a.x*b.y-a.y*b.x);
      gl_FragColor=vec4(vec3(.108*min(density,7.)),1.);
    }`,
  });
  const s = new T.Scene(),
    cam = new T.Camera(),
    mesh = new T.Mesh(new T.PlaneGeometry(1.3, 1.3, 172, 172), mat);
  mesh.frustumCulled = false;
  s.add(mesh);
  let last = -10;
  return {
    map: rt.texture,
    update(t, low) {
      if (t >= last && t - last < 1 / (low ? 16 : 30) - 0.001) return;
      last = t;
      clock.value = t;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      try {
        renderer.render(s, cam);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
  };
}

// Apply in world coordinates after each model's own vertex animation.
export function wetLight(root, map, clock) {
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (seen.has(m) || !(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial))
        continue;
      seen.add(m);
      const orig = m.onBeforeCompile,
        key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + '-water';
      m.onBeforeCompile = function (sh, r) {
        orig.call(this, sh, r);
        sh.uniforms.waterTime = clock;
        sh.uniforms.lightMapWet = { value: map };
        sh.vertexShader =
          'varying vec3 wetPos;\n' +
          sh.vertexShader.replace(
            '#include <project_vertex>',
            `
          #include <project_vertex>
          vec4 wp=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            wp=instanceMatrix*wp;
          #endif
          wetPos=(modelMatrix*wp).xyz;`,
          );
        sh.fragmentShader =
          'varying vec3 wetPos;uniform sampler2D lightMapWet;uniform float waterTime;\n' +
          sh.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          vec2 seaUV=(wetPos.xz+vec2(.19,-.11)*wetPos.y)/4.6;
          float ca=texture2D(lightMapWet,seaUV+vec2(.021,.009)*waterTime,.85).r;
          float ca2=texture2D(lightMapWet,seaUV.yx*.67-vec2(.008,.014)*waterTime,2.).r;
          vec3 wn=inverseTransformDirection(normal,viewMatrix);
          float facing=.12+.88*max(0.,dot(wn,normalize(vec3(.25,1.,.22))));
          outgoingLight*=vec3(.96,1.,1.02)+vec3(.77,1.,1.12)*facing*(max(0.,ca-.075)*2.45+max(0.,ca2-.09)*.58);
          #include <opaque_fragment>`,
          );
      };
    }
  });
}
