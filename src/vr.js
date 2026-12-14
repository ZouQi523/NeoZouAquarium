import * as T from 'three';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { walk, edge } from './walking.js';
import { point, radius, eyeHeight } from './walkway.js';
import { clapDetector, diveDistance } from './diving.js';
import { magicWand } from './wand.js';
import { handControls } from './hand-controls.js';

const deadzone = (v) => Math.abs(v) < 0.16 ? 0 : Math.sign(v) * (Math.abs(v) - 0.16) / 0.84;
const stick = (pad) => {
  const a = pad?.axes || [];
  const i = a.length >= 4 ? 2 : 0;
  return [deadzone(a[i] || 0), deadzone(a[i + 1] || 0)];
};

export function tunnelVR(renderer, scene, camera, person, reset, resize, announce, dive, audio) {
  const rig = new T.Group();
  const head = { position: new T.Vector3(), right: new T.Vector3(1, 0, 0) };
  const origin = new T.Vector3();
  const facing = new T.Vector3();
  const rotation = new T.Quaternion();
  const local = new T.Vector3();
  const world = new T.Vector3();
  const corrected = new T.Vector3();
  const forwardWorld = new T.Vector3();
  const rightWorld = new T.Vector3();
  const clapCenter = new T.Vector3();
  const up = T.Object3D.DEFAULT_UP;
  scene.add(rig);
  const handFactory = new XRHandModelFactory();
  for (let i = 0; i < 4; i++) {
    const hand = renderer.xr.getHand(i);
    const model = handFactory.createHandModel(hand, 'spheres');
    hand.add(model);
    hand.addEventListener('connected', () => {
      const mesh = model.motionController?.handMesh;
      if (mesh) {
        mesh.material.color.set(0x9cebe5);
        mesh.material.emissive.set(0x164e55);
        mesh.material.transparent = true;
        mesh.material.opacity = 0.86;
        mesh.castShadow = mesh.receiveShadow = false;
      }
    });
    rig.add(hand);
  }
  const wand = magicWand(renderer, rig, scene);
  const hands = handControls();
  const clap = clapDetector();
  let session = null;
  let anchored = false;
  let turn = 0;
  let turnReady = true;
  let resetHeld = false;
  let exitHeld = false;
  let triggerHeld = false;
  let middleHeld = false;
  let handMode = false;
  let fingerWalking = false;
  let fingerWalkStance = false;
  let reference = null;
  let handCount = 0;
  let wandReady = false;
  let trackedFrame = null, wandSource = null, wandPressed = false;

  function recenter(pose) {
    origin.set(pose.transform.position.x, pose.transform.position.y, pose.transform.position.z);
    rotation.copy(pose.transform.orientation);
    facing.set(0, 0, -1).applyQuaternion(rotation);
    turn = Math.atan2(facing.x, -facing.z);
    anchored = true;
  }

  async function enter() {
    if (session || !navigator.xr) return;
    try {
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      // Older PICO Browser versions reject the whole session when this
      // optional feature is named, even though basic immersive VR works.
      const options = typeof XRHand !== 'undefined' && typeof XRFrame !== 'undefined'
        && typeof XRFrame.prototype?.getJointPose === 'function'
        ? { optionalFeatures: ['hand-tracking'] } : {};
      let next;
      try {
        next = await navigator.xr.requestSession('immersive-vr', options);
      } catch (error) {
        if (!options.optionalFeatures || !/not supported|不支持/i.test(error.message)) throw error;
        // Some PICO builds expose the joint API but reject the feature name.
        // A basic session may still contain hand input sources.
        next = await navigator.xr.requestSession('immersive-vr');
      }
      try {
        await renderer.xr.setSession(next);
      } catch (error) {
        await next.end();
        throw error;
      }
      session = next;
      const visibility = () => audio?.xrVisibility(next.visibilityState === 'hidden');
      next.addEventListener('visibilitychange', visibility);
      visibility();
      anchored = false;
      turnReady = true;
      triggerHeld = false;
      middleHeld = false;
      handMode = false;
      fingerWalking = false;
      fingerWalkStance = false;
      hands.reset();
      wandReady = false;
      clap.reset();
      rig.add(camera);
      camera.position.set(0, 0, 0);
      camera.quaternion.identity();
      camera.near = 0.035;
      camera.far = 110;
      camera.updateProjectionMatrix();
      announce('已进入 VR。无手柄时可左手捏合拖动，或双手握拳伸食指交替踏步移动；右手捏合画魔法。');
      next.addEventListener('end', () => {
        next.removeEventListener?.('visibilitychange', visibility);
        audio?.xrVisibility(false);
        dive?.leave();
        wand.clear();
        hands.reset();
        handMode = false;
        fingerWalking = false;
        fingerWalkStance = false;
        session = null;
        reference = null;
        anchored = false;
        rig.remove(camera);
        renderer.xr.enabled = false;
        resize();
        announce('已退出 VR，普通网页行走已恢复。');
      }, { once: true });
    } catch (error) {
      renderer.xr.enabled = false;
      announce('无法进入 VR：' + error.message);
    }
  }

  function update(dt, xrFrame) {
    trackedFrame = null;
    if (!session || !xrFrame) return false;
    reference ||= renderer.xr.getReferenceSpace();
    const pose = reference && xrFrame.getViewerPose(reference);
    if (!pose) return false;
    if (!anchored) recenter(pose);
    const p = pose.transform.position;
    local.set(p.x, p.y, p.z);
    rotation.copy(pose.transform.orientation);
    facing.set(0, 0, -1).applyQuaternion(rotation);
    const headYaw = Math.atan2(facing.x, -facing.z);
    let left = null, right = null, rightSource = null;
    for (const input of session.inputSources) {
      if (!input.gamepad || input.hand) continue;
      if (input.handedness === 'left') left = input.gamepad;
      if (input.handedness === 'right') {
        right = input.gamepad;
        rightSource = input;
      }
    }
    const hand = !left && !right
      ? hands.sample(xrFrame, reference, session.inputSources, local, headYaw, dt)
      : (hands.reset(), null);
    const usingHands = !!hand?.active;
    fingerWalking = usingHands && hand.fingerWalk;
    fingerWalkStance = usingHands && hand.fingerWalkStance;
    if (usingHands !== handMode) {
      handMode = usingHands;
      wand.clear();
      if (usingHands) announce('双手模式：左手捏合拖动，或双手伸食指交替踏步；右手捏合，食指尖画图施法。');
    }
    // PICO can expose only the active controller. Keep locomotion available
    // with the right stick until a left controller joins the XR session.
    const [lx, ly] = usingHands ? [hand.lx, hand.ly] : stick(left || right);
    const [rx] = left || dive?.riding ? stick(right) : [0];
    if (Math.abs(rx) < 0.35) turnReady = true;
    if (turnReady && Math.abs(rx) > 0.72) {
      turn -= Math.sign(rx) * Math.PI / 6;
      turnReady = false;
    }
    const resetDown = !!right?.buttons[3]?.pressed;
    const exitDown = !!right?.buttons[5]?.pressed;
    const triggerDown = usingHands ? hand.rightPinch : !!(right || left)?.buttons[0]?.pressed;
    const middleDown = usingHands && hand.middlePinch;
    if (resetDown && !resetHeld && !dive?.riding) {
      if (dive?.active) {
        dive.leave();
        wand.clear();
        person.distance = diveDistance;
        person.offset = 0;
        announce('已返回潜水装置旁的环廊。');
      } else reset();
      recenter(pose);
    }
    if (exitDown && !exitHeld) {
      if (dive?.riding) {
        dive.dismount();
        announce('已下龟，可在这里自由潜水。按下右摇杆回环廊，再按 B 退出 VR。');
      } else session.end();
    }
    if (middleDown && !middleHeld) {
      if (dive?.riding) {
        dive.dismount();
        announce('已下龟。左手捏合移动，右手拇指与中指再捏合可返回环廊。');
      } else if (dive?.active) {
        dive.leave();
        wand.clear();
        person.distance = diveDistance;
        person.offset = 0;
        recenter(pose);
        announce('已返回潜水装置旁的环廊。');
      } else {
        reset();
        recenter(pose);
        announce('已回到环廊入口。');
      }
    }
    if (triggerDown && !triggerHeld && !dive?.active && dive?.near(head.position)) {
      dive.enter();
      wandReady = false;
      announce('按住右扳机画圆、三角或方形，松开施法。画叉取消，骑龟时按 B 下龟。');
    }
    resetHeld = resetDown;
    exitHeld = exitDown;
    middleHeld = middleDown;
    triggerHeld = triggerDown;
    if (!triggerDown) wandReady = true;
    let moving = false;
    if (dive?.active) dive.advanceRide(dt);
    if (dive?.riding) {
      moving = true;
    } else if (dive?.active) {
      const heading = Math.PI - person.distance / radius + turn;
      forwardWorld.copy(facing).applyAxisAngle(up, heading).setY(0).normalize();
      rightWorld.set(1, 0, 0).applyQuaternion(rotation).applyAxisAngle(up, heading).setY(0).normalize();
      dive.position.addScaledVector(forwardWorld, -ly * dt * 0.95);
      dive.position.addScaledVector(rightWorld, lx * dt * 0.95);
      const rise = usingHands ? hand.vertical
        : Number(!!right?.buttons[4]?.pressed) - Number(!!right?.buttons[1]?.pressed);
      dive.position.y += rise * dt * 0.7;
      dive.constrain(dive.position);
      moving = !!(lx || ly || rise);
    } else moving = walk(person, dt, headYaw - turn, -ly, lx);
    const a = person.distance / radius;
    rig.rotation.y = Math.PI - a + turn;
    const center = dive?.active ? dive.position : point(a, radius + person.offset, 0);
    world.copy(origin).applyAxisAngle(up, rig.rotation.y);
    rig.position.set(center.x - world.x, eyeHeight - origin.y, center.z - world.z);
    if (dive?.active) rig.position.y = dive.position.y - origin.y;
    world.copy(local).applyAxisAngle(up, rig.rotation.y).add(rig.position);
    if (dive?.active) {
      corrected.copy(world);
      dive.constrain(corrected);
      rig.position.add(corrected.sub(world));
      world.copy(local).applyAxisAngle(up, rig.rotation.y).add(rig.position);
    } else {
      // Room-scale leaning is retained until the eyes approach the glass.
      const r = Math.hypot(world.x, world.z);
      const safe = T.MathUtils.clamp(r, radius - edge, radius + edge);
      if (r > 0) {
        rig.position.x += (safe - r) * world.x / r;
        rig.position.z += (safe - r) * world.z / r;
        world.x *= safe / r;
        world.z *= safe / r;
      }
    }
    head.position.copy(world);
    head.right.set(1, 0, 0).applyQuaternion(rotation).applyQuaternion(rig.quaternion);
    forwardWorld.copy(facing).applyAxisAngle(up, rig.rotation.y);
    dive?.update(dt, head.position, forwardWorld, wand.tip);
    trackedFrame = xrFrame;
    wandSource = usingHands ? hand.rightSource : rightSource;
    wandPressed = triggerDown && wandReady;
    return moving;
  }

  // Resolve the tracked pose after all swimming models have advanced, so
  // the visible wand and its drawing tip use this frame's fish positions.
  function interact(dt, xrFrame) {
    if (!session || !xrFrame || trackedFrame !== xrFrame) return;
    const wasReady = wand.ready;
    const wasTouching = wand.touching;
    const shape = wand.update(xrFrame, reference, rig, wandSource, wandPressed, !!dive?.active, dt, dive?.contact, dive?.riding);
    if (wand.touching && !wasTouching) audio?.play('tap', wand.tip);
    if (!wasReady && wand.ready) audio?.play('ready', wand.tip);
    dive?.setWand(wand.butt, wand.tip);
    if (shape) {
      if (shape !== 'cancel' && !wasReady) dive.ready(wand.loop, head.position, shape);
      dive.cast(shape, head.position, forwardWorld);
      announce({
        circle: '鱼群正排成纵队，依次穿圈向你游来。',
        triangle: '海龟来接你了。按 B 下龟，留在当前水域。',
        square: '沙丁鱼正在你身边汇成风暴。',
        cancel: dive.riding ? '巡游已停止，按 B 下龟。' : '已取消当前魔法。',
      }[shape]);
    } else if (wand.ready && wand.ready !== 'cancel' && !wasReady) dive.ready(wand.loop, head.position, wand.ready);
    else if (wasReady && wasReady !== 'cancel' && !wand.ready) dive.cancelGesture();
    handCount = 0;
    const palms = { left: null, right: null };
    if (typeof xrFrame.getJointPose === 'function')
      for (const input of session.inputSources) {
        if (!input.hand) continue;
        handCount++;
        // WebXR has no standard "palm" joint. Track the middle knuckle.
        const joint = input.hand.get('middle-finger-phalanx-proximal') || input.hand.get('middle-finger-metacarpal');
        const jointPose = joint && xrFrame.getJointPose(joint, reference);
        if (jointPose && (input.handedness === 'left' || input.handedness === 'right'))
          palms[input.handedness] = jointPose.transform.position;
      }
    const clapped = fingerWalkStance
      ? clap.update(null, null, performance.now() / 1000)
      : clap.update(palms.left, palms.right, performance.now() / 1000);
    if (clapped && dive?.active) {
      clapCenter.copy(palms.left).lerp(palms.right, 0.5).applyAxisAngle(up, rig.rotation.y).add(rig.position);
      dive.summon(clapCenter, head.position);
      announce('击掌成功，鱼群正围着你巡游。');
    }
  }

  return {
    enter, update, interact, head,
    get tip() { return wand.tip; },
    get drawing() { return wand.drawing; },
    get touching() { return wand.touching; },
    recenter() { anchored = false; },
    get active() { return !!session; },
    get diving() { return !!dive?.active; },
    get handCount() { return handCount; },
    get handMode() { return handMode; },
    get fingerWalking() { return fingerWalking; },
    get wandPoints() { return wand.points; },
    get gesture() { return wand.ready; },
    get lastGesture() { return wand.lastGesture; },
    exit() { return session?.end(); },
  };
}
