import * as T from 'three';
import { point, radius } from './walkway.js';
import { fishParade } from './parade.js';
import { spellLight } from './spell.js';
import { turtleRide } from './turtle-ride.js';
import { sardineStorm } from './sardines.js';
import { clownPlay } from './clown-play.js';
import { wandContact } from './wand-contact.js';

export const diveDistance = 12;
const diveAngle = diveDistance / radius;

export function clapDetector() {
  let armed = false;
  let previous = null;
  let previousTime = 0;
  let lastClap = -Infinity;
  return {
    update(left, right, time) {
      if (!left || !right) {
        armed = false;
        previous = null;
        return false;
      }
      const distance = Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z);
      if (distance > 0.29) armed = true;
      const approach = previous === null ? 0 : (previous - distance) / Math.max(0.001, time - previousTime);
      previous = distance;
      previousTime = time;
      if (armed && distance < 0.14 && approach > 0.4 && time - lastClap > 8) {
        armed = false;
        lastClap = time;
        return true;
      }
      return false;
    },
    reset() { armed = false; previous = null; },
  };
}

function signTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#071b2bdc';
  ctx.fillRect(0, 0, 768, 384);
  ctx.strokeStyle = '#7ee8d8';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 732, 348);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e6fff9';
  ctx.font = 'bold 90px sans-serif';
  ctx.fillText('潜水装置', 384, 160);
  ctx.fillStyle = '#a9e8dd';
  ctx.font = '45px sans-serif';
  ctx.fillText('靠近 · 右扳机或右手捏合进入', 384, 275);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function goggleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  const smooth = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < canvas.height; y++) {
    const ny = (y - 256) / 256;
    for (let x = 0; x < canvas.width; x++) {
      const nx = (x - 512) / 512;
      // A broad, clear single lens. Only the soft silicone skirt is visible
      // at the edge of the view; the nose pocket sits below the sight line.
      const edge = Math.hypot(nx * 0.86, ny * 1.08);
      const skirt = smooth(0.45, 1.05, edge) * 0.34;
      const nose = Math.exp(-((nx / 0.16) ** 4)) * smooth(0.52, 0.98, ny) * 0.17;
      const alpha = Math.min(0.42, skirt + nose);
      const i = (y * canvas.width + x) * 4;
      image.data[i] = 5;
      image.data[i + 1] = 17;
      image.data[i + 2] = 21;
      image.data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function diving(scene, camera, sea, audio) {
  const spell = spellLight(scene);
  const parade = fishParade(scene, sea);
  const ride = turtleRide(scene, sea);
  const storm = sardineStorm(scene);
  const friends = clownPlay(scene, sea, p => { emit(p); audio?.play('bubbles', p); });
  const dock = new T.Group();
  dock.name = '潜水装置';
  dock.position.copy(point(diveAngle, radius + 1.45, 0));
  dock.lookAt(point(diveAngle, radius, 0));
  scene.add(dock);
  const metal = new T.MeshStandardMaterial({ color: 0x254650, metalness: 0.72, roughness: 0.3 });
  const bright = new T.MeshStandardMaterial({ color: 0xffc85c, metalness: 0.37, roughness: 0.34 });
  const glass = new T.MeshStandardMaterial({ color: 0x55d9d5, emissive: 0x0b6674, metalness: 0.24, roughness: 0.22 });
  const add = (geometry, material, x, y, z) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    dock.add(mesh);
    return mesh;
  };
  add(new T.CylinderGeometry(0.63, 0.7, 0.15, 20), metal, 0, 0.08, 0);
  add(new T.CylinderGeometry(0.07, 0.09, 1.16, 12), metal, 0, 0.64, 0);
  for (const x of [-0.24, 0.24]) {
    add(new T.CylinderGeometry(0.17, 0.17, 0.78, 16), bright, x, 0.92, 0.06);
    add(new T.CylinderGeometry(0.18, 0.18, 0.06, 16), metal, x, 1.34, 0.06);
  }
  add(new T.TorusGeometry(0.26, 0.055, 8, 24), glass, 0, 1.3, -0.2);
  add(new T.SphereGeometry(0.11, 12, 8), glass, 0, 1.78, 0);
  const sign = new T.Mesh(
    new T.PlaneGeometry(0.94, 0.47),
    new T.MeshBasicMaterial({ map: signTexture(), transparent: true, side: T.DoubleSide, depthWrite: false }),
  );
  sign.position.set(0, 2.13, -0.31);
  dock.add(sign);

  const goggles = new T.Mesh(
    new T.PlaneGeometry(6.8, 4.4),
    new T.MeshBasicMaterial({ map: goggleTexture(), transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, toneMapped: false }),
  );
  goggles.position.set(0, 0, -2.1);
  goggles.renderOrder = 100;
  goggles.visible = false;
  camera.add(goggles);

  const bubbleCount = 24;
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshPhongMaterial({ color: 0xb4f9ff, specular: 0xffffff, shininess: 115, transparent: true, opacity: 0.34, depthWrite: false }),
    bubbleCount,
  );
  bubbles.name = '呼吸气泡';
  bubbles.frustumCulled = false;
  bubbles.visible = false;
  scene.add(bubbles);
  const bubbleState = Array.from({ length: bubbleCount }, () => ({ age: -1, life: 0, size: 0, drift: 0, position: new T.Vector3() }));
  const source = sea.pelagic.schools.find((s) => s.type === 'fusilier').m;
  const count = 16;
  const flock = new T.InstancedMesh(source.geometry, source.material, count);
  flock.name = '击掌环游鱼群';
  flock.frustumCulled = false;
  flock.visible = false;
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(flock);
  const contact = wandContact([
    sea.shark.group, ...[...sea.fish, ...sea.shoals, ...sea.overhead].map(f => f.m.group),
    ...sea.pelagic.animals.map(a => a.group), ...sea.pelagic.schools.map(s => s.m),
    ...parade.root.children, ride.turtle, ...friends.bodies, flock,
  ]);
  const temp = new T.Object3D();
  // Start above the tall reef fronds so the full parade can be seen.
  const anchor = point(diveAngle, radius + 5.3, 4.75);
  const position = anchor.clone();
  const entry = point(diveAngle, radius + 0.25, 1.5);
  let active = false;
  let elapsed = 0;
  let breath = 0;
  let puff = 0, nextPuff = 0;
  let nextBubble = 0;
  let flockUntil = -1;

  function emit(head, forward) {
    for (let j = 0; j < (forward ? 5 : 8); j++) {
      const b = bubbleState[nextBubble++ % bubbleCount];
      b.age = 0;
      b.life = 1.7 + Math.random() * 0.75;
      b.size = forward ? 0.018 + Math.random() * 0.028 : 0.004 + Math.random() * 0.009;
      b.drift = Math.random() * Math.PI * 2;
      b.position.copy(head);
      if (forward) b.position.addScaledVector(forward, 0.32);
      b.position.x += (Math.random() - 0.5) * (forward ? 0.15 : 0.035);
      b.position.y += forward ? -0.15 : 0.025;
      b.position.z += (Math.random() - 0.5) * (forward ? 0.15 : 0.035);
    }
  }
  function enter() {
    active = true;
    position.copy(anchor);
    goggles.visible = bubbles.visible = true;
    breath = -0.45;
    puff = 0;
    audio?.play('enter');
  }
  function leave() {
    if (active) audio?.play('leave');
    active = false;
    goggles.visible = bubbles.visible = flock.visible = false;
    spell.clear();
    parade.clear();
    ride.clear();
    storm.clear();
    friends.clear();
    contact.reset();
    for (const b of bubbleState) b.age = -1;
    flockUntil = -1;
  }
  function update(dt, head, forward, tip) {
    if (!active) return;
    const aperture = parade.update(dt);
    spell.update(dt, aperture);
    storm.update(dt, head);
    friends.update(dt, head, forward, tip, parade.active);
    elapsed += dt;
    // Drive the regulator and the visible exhalation with the same clock.
    const previous = breath;
    breath += dt;
    if (previous < 0 && breath >= 0) audio?.play('inhale');
    if (previous < 2.1 && breath >= 2.1) {
      audio?.play('exhale');
      puff = 4;
      nextPuff = 2.1;
    }
    if (puff && breath >= nextPuff) {
      emit(head, forward);
      puff--;
      nextPuff += 0.31;
    }
    if (breath >= 5.3) { breath %= 5.3; audio?.play('inhale'); }
    for (let i = 0; i < bubbleCount; i++) {
      const b = bubbleState[i];
      if (b.age >= 0) {
        b.age += dt;
        if (b.age > b.life) b.age = -1;
      }
      const live = b.age >= 0;
      if (live) {
        b.position.y += dt * (0.27 + b.size * 4);
        b.position.x += Math.sin(elapsed * 2 + b.drift) * dt * 0.035;
        b.position.z += Math.cos(elapsed * 2 + b.drift) * dt * 0.035;
      }
      temp.position.copy(b.position);
      temp.rotation.set(0, 0, 0);
      temp.scale.setScalar(live ? b.size * Math.min(1, (b.life - b.age) * 3) : 0.00001);
      temp.updateMatrix();
      bubbles.setMatrixAt(i, temp.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    flock.visible = elapsed < flockUntil;
    if (flock.visible) {
      for (let i = 0; i < count; i++) {
        const a = elapsed * 1.1 + (i * Math.PI * 2) / count;
        const r = 1.85 + 0.23 * Math.sin(elapsed * 1.4 + i * 2);
        temp.position.set(head.x + r * Math.cos(a), head.y + 0.18 + 0.36 * Math.sin(a * 2 + i), head.z + r * Math.sin(a));
        temp.rotation.set(0, -Math.atan2(Math.cos(a), -Math.sin(a)), 0);
        temp.scale.setScalar(0.24 + 0.035 * Math.sin(i * 3));
        temp.updateMatrix();
        flock.setMatrixAt(i, temp.matrix);
      }
      flock.instanceMatrix.needsUpdate = true;
    }
  }
  const audible = [sea.shark.group, ...sea.pelagic.animals.map(a => a.group),
    ...parade.root.children, ride.turtle, ...friends.bodies];
  const nearbySound = { position: new T.Vector3(), gain: 0 }, at = new T.Vector3();
  function nearestSound(head) {
    nearbySound.gain = 0;
    for (const fish of audible) {
      if (!fish.visible || !fish.parent.visible) continue;
      if (!active && fish !== sea.shark.group) continue;
      fish.getWorldPosition(at);
      const size = fish.parent === parade.root ? fish.children[0].scale.x : fish.scale.x;
      const gain = (active ? 0.24 : 0.07) * Math.min(1.5, 0.38 + size * 0.52) /
        (1 + head.distanceToSquared(at) / (active ? 2.7 : 12));
      if (gain <= nearbySound.gain) continue;
      nearbySound.position.copy(at);
      nearbySound.gain = gain;
    }
    return nearbySound;
  }
  return {
    dock, nearestSound,
    contact,
    setWand: storm.setWand,
    position,
    get active() { return active; },
    get riding() { return ride.active; },
    get rideState() { return ride.state; },
    get stormActive() { return storm.active; },
    advanceRide(dt) {
      const boarding = ride.state === 'boarding';
      ride.advance(dt, position);
      if (boarding && ride.state === 'riding') audio?.play('mount', ride.turtle.position);
    },
    dismount() { ride.dismount(); audio?.play('bubbles', ride.turtle.position); },
    near(head) { return head.distanceToSquared(entry) < 2.15 ** 2; },
    enter,
    leave,
    ready(loop, head, shape) {
      if (!active) return;
      parade.clear();
      storm.clear();
      flock.visible = false;
      flockUntil = -1;
      spell.ready(loop, head, shape);
    },
    cancelGesture() { spell.clear(); },
    cast(shape, head, forward) {
      if (!active) return;
      audio?.play(shape);
      if (shape === 'cancel') {
        parade.clear();
        storm.clear();
        spell.clear();
        flock.visible = false;
        flockUntil = -1;
        ride.stop();
      } else if (shape === 'circle') {
        const { portal, duration } = parade.start(head, forward);
        spell.open(portal, duration);
      } else {
        spell.release();
        if (shape === 'triangle') ride.startRide(head, forward, position);
        if (shape === 'square') storm.start(head);
      }
    },
    summon(origin, head) {
      if (!active) return;
      audio?.play('clap', origin);
      parade.clear();
      storm.clear();
      spell.flash(origin, head);
      flockUntil = elapsed + 9;
    },
    update,
    constrain(target) {
      const r = Math.hypot(target.x, target.z);
      const a = Math.atan2(target.z, target.x);
      const safeR = T.MathUtils.clamp(r, radius + 3.6, radius + 9.5);
      target.set(safeR * Math.cos(a), T.MathUtils.clamp(target.y, 1.6, 7), safeR * Math.sin(a));
      return target;
    },
  };
}
