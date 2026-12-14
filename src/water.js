import { X, Z } from './dimensions.js';
import * as T from 'three';
import { noise } from './tank.js';

// Resolve in linear light. The depth buffer gives the actual path inside the
// tank, so dollying the camera through empty air does not increase the haze.
export function makeWater(renderer, clock) {
  let rt;
  const u = {
    t: clock,
    img: { value: null },
    depth: { value: null },
    inv: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() },
    pixel: { value: new T.Vector2() },
    cheap: { value: false },
  };
  const scene = new T.Scene(),
    cam = new T.Camera();
  const m = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: u,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 st;uniform sampler2D img,depth;uniform mat4 inv;uniform vec3 eye;
      uniform vec2 pixel;uniform float t;uniform bool cheap;
      ${noise}
      vec3 world(float z){vec4 p=inv*vec4(st*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}
      float paneGlow(vec3 v){
        vec2 p=v.xy/max(.02,abs(v.z));
        float a=exp(-pow(abs((p.x+.64+.13*p.y)*3.5),4.))*smoothstep(-.25,.65,p.y);
        float b=exp(-pow(abs((p.x-.69+.13*p.y)*6.),4.))*smoothstep(-.45,.48,p.y);
        return (a*.72+b)*(.3+.7*smoothstep(.009,.025,abs(fract(p.x*9.+p.y)-.5)));
      }
      float shaft(vec3 p){
        vec2 q=p.xz+(7.6-p.y)*vec2(.28,.08);
        float v=noise(q*vec2(2.3,.55)+vec2(t*.09,t*.06))*.65+
                noise(q*vec2(4.2,1.3)-t*.08)*.35;
        return smoothstep(.42,.86,v)*(.16+.84*pow(clamp(p.y/7.6,0.,1.),2.));
      }
      void main(){
        float z=texture2D(depth,st).r;
        vec3 end=world(z),d=normalize(end-eye);
        vec3 c=texture2D(img,st).rgb;
        vec2 screen=(st-.5)*vec2(pixel.y/pixel.x,1.);
        if(z>=.999999){
          float pool=exp(-dot(screen*vec2(1.25,2.),screen*vec2(1.25,2.))*2.);
          c=vec3(.0014,.0032,.0065)+pool*vec3(.002,.017,.025);
          // Soft light spilling from the bottom of the cabinet onto the floor.
          if(d.y<-.001){
            vec3 f=eye+d*((-.41-eye.y)/d.y);
            float dist=length(max(abs(f.xz)-vec2(${X - 0.05},${Z - 0.05}),0.));
            c+=vec3(.003,.022,.029)*exp(-dist*.72)*smoothstep(.02,.58,dist);
            c*=mix(.25,1.,smoothstep(0.,.35,dist));
          }
        }
        vec3 lo=vec3(-${X.toFixed(2)},0.,-${Z}),hi=vec3(${X.toFixed(2)},7.6,${Z});
        vec3 a=(lo-eye)/d,b=(hi-eye)/d;
        vec3 near3=min(a,b),far3=max(a,b);
        float enter=max(near3.x,max(near3.y,near3.z));
        float leave=min(far3.x,min(far3.y,far3.z));
        float path=min(length(end-eye),leave)-enter;
        if(path>-.012 && leave>enter && z<.999999){
          vec3 p=eye+d*enter;
          bool side=near3.x>max(near3.z,near3.y);
          bool top=near3.y>max(near3.z,near3.x);
          vec3 n=top?vec3(0,1,0):(side?vec3(sign(p.x),0,0):vec3(0,0,1));
          float angle=abs(dot(n,d)),f=pow(1.-angle,5.);
          float edge=side?hi.z-abs(p.z):hi.x-abs(p.x);
          edge=min(edge,p.y);
          float bevel=1.-smoothstep(.0,.074,edge);
          // Finite pane displacement, with stronger bending at polished edges.
          if(!top){
            vec2 off=(side?vec2(sign(p.x)*.023,0.):d.xy*.004)*(1.+2.*bevel);
            off.x-=sign(p.x)*bevel*.009;
            vec2 uv=clamp(st+off*vec2(pixel.x/pixel.y,1.),.001,.999);
            c=mix(c,texture2D(img,uv).rgb,smoothstep(.0,.055,path)*.92);
          }
          path=max(path,0.);
          vec3 tr=exp(-path*vec3(.060,.025,.015));
          vec3 fog=mix(vec3(.001,.035,.092),vec3(.002,.14,.31),pow(clamp((p.y+end.y)/15.2,0.,1.),2.));
          c=c*tr+fog*(1.-tr);
          float beam=0.;
          if(!cheap){
            float jitter=hash(gl_FragCoord.xy);
            for(int i=0;i<7;i++)beam+=shaft(p+d*path*(float(i)+jitter)/7.);
            c+=vec3(.08,.63,.85)*beam*(path*.0039);
          }else c+=vec3(.08,.63,.85)*shaft(p+d*path*.5)*path*.01;
          if(!top){
            vec3 r=reflect(d,n);
            float soft=paneGlow(r);
            c+=vec3(.30,.68,.77)*(.0008+soft*.085+f*.058);
            c=mix(c,vec3(.03,.42,.43),bevel*.31);
            c+=vec3(.035,.095,.10)*exp(-abs(edge-.045)*165.);
          }
        }
        if(z<.999999){
          float luma=dot(c,vec3(.2126,.7152,.0722));
          c=max(vec3(0.),mix(vec3(luma),c,1.12));
          c=pow(c,vec3(1.07))*1.13;
        }
        c*=1.-.13*dot(st-.5,st-.5);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), m);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    resize(w, h, samples, low) {
      rt?.dispose();
      rt = new T.WebGLRenderTarget(w, h, {
        colorSpace: T.SRGBColorSpace,
        samples,
        depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType),
      });
      u.img.value = rt.texture;
      u.depth.value = rt.depthTexture;
      u.pixel.value.set(1 / w, 1 / h);
      u.cheap.value = low;
    },
    draw(source, camera) {
      renderer.setRenderTarget(rt);
      renderer.render(source, camera);
      u.eye.value.copy(camera.position);
      u.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      renderer.setRenderTarget(null);
      renderer.render(scene, cam);
    },
  };
}
