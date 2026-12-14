import * as T from 'three';

// One small world-space effect for both gestures. The middle stays open.
export function spellLight(scene) {
  const root = new T.Group();
  root.name = '召鱼星光';
  root.visible = false;
  scene.add(root);
  const light = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false };
  const count = 96, sides = 6, radius = 0.5;
  const geometry = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(count * sides * 3), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', vertices);
  const indices = [];
  for (let i = 0; i < count; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides, b = (i + 1) % count * sides, next = (j + 1) % sides;
    indices.push(a + j, b + j, a + next, b + j, b + next, a + next);
  }
  geometry.setIndex(indices);
  const ring = new T.Mesh(geometry, new T.MeshBasicMaterial({ ...light, color: 0xffd873, side: T.DoubleSide, forceSinglePass: true }));
  ring.frustumCulled = false;
  const ripple = new T.Mesh(new T.RingGeometry(0.994, 1, 96),
    new T.MeshBasicMaterial({ ...light, color: 0x62ebff, side: T.DoubleSide }));
  const sparks = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    ...light,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 p;
      varying vec3 tint;
      void main() {
        p = uv * 2. - 1.;
        tint = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 tint;
      void main() {
        float r = length(p);
        float glow = exp(-5. * r);
        float star = exp(-30. * abs(p.x * p.y)) * pow(max(0., 1. - r), 3.);
        gl_FragColor = vec4(tint + vec3(glow), min(1., glow + star * 1.4));
      }`,
  }), 64);
  sparks.frustumCulled = false;
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < sparks.count; i++)
    sparks.setColorAt(i, new T.Color(i % 3 ? 0xffce52 : 0x48edff));
  root.add(ring, ripple, sparks);
  const particle = new T.Object3D();
  const tau = 2 * Math.PI;
  const points = Array.from({ length: count }, () => new T.Vector3());
  const target = points.map(() => new T.Vector3());
  const tangent = new T.Vector3(), side = new T.Vector3(), normal = new T.Vector3();
  let drawn = [], age = 0, duration = 0, mode = '', lastRadius = radius;
  function ready(loop, head, shape = 'circle') {
    ring.material.color.set(shape === 'triangle' ? 0x40ff92 : shape === 'square' ? 0xc688ff : 0xffd873);
    const center = new T.Vector3();
    for (const p of loop) center.add(p);
    root.position.copy(center.divideScalar(loop.length));
    root.lookAt(head);
    root.updateMatrixWorld();
    const curve = new T.CatmullRomCurve3(loop, true);
    drawn = curve.getSpacedPoints(count).slice(0, count).map(p => root.worldToLocal(p));
    mode = 'held';
    age = 0;
    root.visible = true;
    update(0);
  }
  function open(portal, seconds) {
    // Match winding and starting angle so either drawing direction unfolds
    // into the same vertical metre-wide opening without twisting shut.
    const previous = root.matrixWorld.clone();
    root.position.copy(portal.position);
    root.quaternion.copy(portal.quaternion);
    root.updateMatrixWorld();
    const transform = root.matrixWorld.clone().invert().multiply(previous);
    for (const p of drawn) p.applyMatrix4(transform);
    let area = 0;
    for (let i = 0; i < count; i++) {
      const a = drawn[i], b = drawn[(i + 1) % count];
      area += a.x * b.y - a.y * b.x;
    }
    const step = (area < 0 ? -tau : tau) / count;
    let x = 0, y = 0;
    for (let i = 0; i < count; i++) {
      const c = Math.cos(step * i), s = Math.sin(step * i);
      x += drawn[i].x * c + drawn[i].y * s;
      y += drawn[i].y * c - drawn[i].x * s;
    }
    const start = Math.atan2(y, x);
    for (let i = 0; i < count; i++)
      target[i].set(radius * Math.cos(start + step * i), radius * Math.sin(start + step * i), 0);
    mode = 'gate';
    duration = seconds;
    age = 0;
    update(0);
  }
  function flash(origin, head) {
    ring.material.color.set(0xffd873);
    root.position.copy(origin);
    root.lookAt(head);
    mode = 'clap';
    root.visible = true;
    age = 0;
    update(0);
  }
  function release() {
    mode = 'release';
    age = 0;
  }
  function update(dt, opening = radius) {
    if (!root.visible) return;
    age += dt;
    const clap = mode === 'clap', gate = mode === 'gate';
    const t = Math.min(1, age / 1.35);
    const fade = clap || mode === 'release' ? 1 - t : gate ? 1 - T.MathUtils.smoothstep(age, duration, duration + 1.2) : 1;
    if (fade <= 0) { root.visible = false; return; }
    const morph = gate ? T.MathUtils.smoothstep(age, 0, 1.05) : 0;
    const size = clap ? 0.18 + 0.47 * (1 - (1 - t) ** 2) : opening;
    ring.material.opacity = fade * 0.92;
    ripple.visible = clap || gate;
    ripple.scale.setScalar(size * (1.045 + 0.008 * Math.sin(age * 3)));
    ripple.material.opacity = fade * (clap ? 0.7 : 0.52 * morph);
    if (clap || age - dt <= 1.05 || (gate && opening !== lastRadius)) {
      lastRadius = opening;
      for (let i = 0; i < count; i++) {
        const a = tau * i / count;
        if (clap) points[i].set(size * Math.cos(a), size * Math.sin(a), 0);
        else if (gate) points[i].copy(drawn[i]).multiplyScalar(1 - morph).addScaledVector(target[i], morph * opening / radius);
        else points[i].copy(drawn[i]);
      }
      for (let i = 0; i < count; i++) {
        const p = points[i];
        tangent.subVectors(points[(i + 1) % count], points[(i + count - 1) % count]).normalize();
        side.set(0, 0, 1).cross(tangent).normalize();
        normal.crossVectors(tangent, side);
        for (let j = 0; j < sides; j++) {
          const a = tau * j / sides, u = 0.0038 * Math.cos(a), v = 0.0038 * Math.sin(a);
          vertices.setXYZ(i * sides + j, p.x + u * side.x + v * normal.x,
            p.y + u * side.y + v * normal.y, p.z + u * side.z + v * normal.z);
        }
      }
      vertices.needsUpdate = true;
    }
    for (let i = 0; i < sparks.count; i++) {
      const index = (i * count / sparks.count + age * 14) % count;
      const j = Math.floor(index), variation = (i * 37 % 61) / 61;
      particle.position.lerpVectors(points[j], points[(j + 1) % count], index - j);
      const drift = clap ? t * 0.32 : gate ? 0.018 + 0.14 * Math.sin(Math.PI * morph) : 0.015;
      particle.position.x += drift * Math.sin(i * 3 + age);
      particle.position.y += drift * Math.cos(i * 7 + age) + (clap ? t * t * 0.28 : 0);
      particle.position.z += drift * Math.sin(i);
      particle.rotation.z = i + age * 0.6;
      particle.scale.setScalar((0.032 + 0.13 * variation ** 3) * (0.8 + 0.2 * Math.sin(i + age * 8)) * fade);
      particle.updateMatrix();
      sparks.setMatrixAt(i, particle.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  }
  return { ready, open, release, flash, update, clear() { root.visible = false; } };
}
