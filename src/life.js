import { X, Z, sx, sz } from './dimensions.js';
import * as T from 'three';

export function makeLife(scene, clock) {
  let seed = 123478;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const size = { value: 800 },
    food = { value: new T.Vector3(0, -30, 0) };
  function cloud(count, kind) {
    const geo = new T.BufferGeometry(),
      a = [];
    for (let i = 0; i < count; i++) a.push(rand(), rand(), rand(), rand());
    geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('seed', new T.Float32BufferAttribute(a, 4));
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: clock, size, food },
      defines: { KIND: kind },
      vertexShader: `uniform float t,size;uniform vec3 food;attribute vec4 seed;varying float strength;
      void main(){
        vec4 s=seed;vec3 p;float r;
        #if KIND == 0
          p=vec3(${2 * X - 0.6}*(fract(s.x+t*.004)-.5),.48+6.98*fract(s.y+t*(.002+s.w*.003)),(s.z-.5)*${2 * Z - 0.2});
          p.x+=.17*sin(t*.37+s.y*39.);p.y+=.06*cos(t*.51+s.x*74.);
          r=.009+.018*pow(s.w,5.);strength=.17+.27*s.w;
        #elif KIND == 1
          float h=fract(s.y+t*(.095+.087*s.w));float k=step(.55,s.x);
          p=vec3(mix(${-5.52 * sx},${4.87 * sx},k),.7+6.84*h,mix(${-0.26 * sz},${-1.3 * sz},k));
          p.x+=(s.z-.5)*(.19+h*.72)+.058*sin(t*3.5+s.y*57.)+.1*sin(h*9.+k*2.);
          p.z+=.43*(s.x-.5)+.045*cos(t*3.+s.y*19.);
          r=(.029+.09*pow(s.w,3.))*(.83+h*.34);strength=1.-smoothstep(.96,1.,h);
        #else
          float age=t-food.y;
          p=vec3(food.x,7.41-.45*age,food.z);
          p+=vec3((s.x-.5)*(.48+.22*age)+.12*sin(age+s.w*8.),(s.y-.5)*(.25+age*.17),(s.z-.5)*(.42+age*.15));
          strength=1.-smoothstep(6.+s.w,8.,age);r=(.039+s.w*.027)*strength;
        #endif
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=max(1.35,size*r*projectionMatrix[1][1]/(-2.*v.z));
      }`,
      fragmentShader: `varying float strength;void main(){
        vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;
        #if KIND == 0
          gl_FragColor=vec4(.59,.9,1.,strength*(1.-smoothstep(.04,1.,d)));
        #elif KIND == 1
          float rim=smoothstep(.5,.88,d)*(1.-smoothstep(.87,1.,d));
          float spec=1.-smoothstep(.07,.33,length(p+vec2(.32,.44)));
          float arc=rim*(.5+.5*cos(atan(p.y,p.x)*2.-1.4));
          gl_FragColor=vec4(vec3(.29,.74,.9)*(.25+arc)+spec,strength*(.07+.28*rim+.47*arc+.9*spec));
        #else
          gl_FragColor=vec4(vec3(1.,.45,.085)*(1.-.43*p.y),strength*(1.-smoothstep(.7,1.,d)));
        #endif
        #include <colorspace_fragment>
      }`,
    });
    const points = new T.Points(geo, mat);
    points.onBeforeRender = (r) => {
      size.value = r.getRenderTarget()?.height || r.domElement.height;
    };
    points.frustumCulled = false;
    points.renderOrder = 2;
    scene.add(points);
    return geo;
  }
  const dust = cloud(1830, 0),
    bubbles = cloud(144, 1);
  cloud(34, 2);
  return {
    resize(h, low) {
      size.value = h;
      dust.setDrawRange(0, low ? 780 : 1830);
      bubbles.setDrawRange(0, low ? 96 : 144);
    },
    feed(x, z) {
      food.value.set(x, clock.value, z);
    },
  };
}
