import { controls } from './walking.js';
import { aquariumAudio } from './audio.js';
import { tunnelVR } from './vr.js';
import { diving } from './diving.js';
import { jellies } from './jellies.js';
import { migration } from './migration.js';
import { gallery } from './gallery.js';
import { ocean } from './ocean.js';
import { walkway, walkCamera, circuit, radius, eyeHeight } from './walkway.js';
import { X, Z, feedEdge } from './dimensions.js';
import { aim, home, limits, fov } from './camera.js';
import * as T from 'three';
import { createFish } from './fish.js';
import { createSchool } from './swim.js';
import { createReef } from './reef.js';
import { makeLife } from './life.js';
import { makeTank } from './tank.js';
import { makeWater } from './water.js';
import { causticMap, wetLight } from './light.js';

const $ = (s) => document.querySelector(s),
  canvas = $('#tank'),
  status = $('#status');
const clamp = T.MathUtils.clamp;
function fail(e) {
  status.hidden = false;
  status.textContent = String(e);
}
try {
  start();
} catch (e) {
  fail('无法启动鱼缸，请使用支持 WebGL 2 的浏览器。 ' + e.message);
  console.error(e);
}
function start() {
  const renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    alpha: false,
    antialias: location.hash !== '#wall',
  });
  renderer.info.autoReset = false;
  const tunnel = location.hash !== '#wall';
  const audio = aquariumAudio(), ear = new T.Vector3();
  let vr;
  addEventListener('hashchange', () => location.reload());
  $('#switch').textContent = tunnel ? '观景墙' : '海底隧道';
  $('#switch').onclick = () => {
    location.hash = tunnel ? 'wall' : 'tunnel';
  };
  $('#walkSettings').hidden = $('#walking').hidden = !tunnel;
  $('#vr').hidden = $('#vrHelp').hidden = !tunnel;
  if (tunnel) $('#vrHelp').textContent += '仅有右手柄时用右摇杆行走。靠近约 12 米处的装置，扣右扳机潜水。按住右扳机画图，松开施法。金色圆圈让鱼穿圈，绿色三角召海龟，紫色方形召沙丁鱼。画红叉取消，可分两笔。骑乘中画叉停止巡游，按 B 下龟。自由潜水时按下右摇杆回环廊，按 B 退出 VR。';
  $('#feed').hidden = tunnel;
  $('.brand strong').textContent = tunnel ? '海底环廊' : '浅礁';
  $('.brand small').textContent = tunnel ? 'OCEAN TUNNEL' : 'REEF GALLERY';
  document.title = tunnel ? '海底环廊 · 浅礁水族馆' : '五米观景墙 · 浅礁水族馆';
  if (tunnel) {
    canvas.setAttribute('aria-label', '环形海底隧道，WASD 行走，拖动环视，滚轮缩放');
    $('#help').textContent =
      'W / S 前进、后退，A / D 横移，按住 Shift 快走。触屏用左下摇杆。拖动环视，滚轮或双指缩放。R 回到入口。';
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(fov, 1, 0.2, 150);
  const clock = { value: 0 },
    ca = causticMap(renderer),
    water = tunnel ? null : makeWater(renderer, clock);
  let reef, school, models, reflect, life, hall, sea, pelagic;
  const person = { distance: 0, offset: 0, steps: 0 },
    move = tunnel ? controls(person) : null;
  let shadowTime = -1;
  if (tunnel) {
    sea = ocean(scene, clock, ca.map);
    walkway(scene, clock, ca.map);
    renderer.setClearColor(0x06405e);
  } else {
    scene.add(new T.HemisphereLight(0xc5f0ff, 0x8295c2, 1.08));
    const key = new T.DirectionalLight(0xfff7eb, 2.85);
    key.position.set(3, 12, 4);
    scene.add(key);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.1, far: 32 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = 0.012;
    key.shadow.bias = -0.00018;
    key.shadow.radius = 4.8;
    key.shadow.intensity = 0.74;
    const rim = new T.DirectionalLight(0x66caff, 1.9);
    rim.position.set(-3, 5, -5);
    scene.add(rim);
    const fill = new T.DirectionalLight(0xffeeee, 0.72);
    fill.position.set(-4, 1, 4);
    scene.add(fill);
    reef = createReef(scene);
    school = createSchool(reef.obstacles);
    models = school.fish.map((f) => {
      const m = createFish(f.species, f.seed);
      m.group.scale.setScalar(f.length);
      scene.add(m.group);
      return m;
    });
    pelagic = migration(scene, clock, false);
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    wetLight(scene, ca.map, clock);
    reflect = makeTank(scene, clock, ca.map);
    life = makeLife(scene, clock);
    hall = gallery(scene);
  }
  const jelly = jellies(scene, clock, tunnel);
  const diveSite = tunnel ? diving(scene, camera, sea, audio) : null;
  let paused = false,
    lost = false,
    mode = 'auto',
    level = 2,
    dirty = true,
    fps = 0,
    slow = 0,
    fast = 0;
  const quality = ['流畅', '均衡', '高清'];
  const view = { ...home },
    want = { ...home };
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const scale = Math.min(
      devicePixelRatio * [0.76, 1, 1][level],
      [0.85, 1.12, 1.65][level],
      Math.sqrt([1.05e6, 1.95e6, 3.6e6][level] / (innerWidth * innerHeight)),
    );
    const w = Math.max(2, Math.round(innerWidth * scale)),
      h = Math.max(2, Math.round(innerHeight * scale));
    if (!renderer.xr.isPresenting) renderer.setSize(w, h, false);
    water?.resize(w, h, level === 2 ? 4 : 0, level === 0);
    life?.resize(h, level === 0);
    dirty = true;
    slow = fast = 0;
  }
  function focusLabel() {
    $('#focus').textContent = tunnel
      ? want.pitch > 0.9
        ? '向前看'
        : '看头顶'
      : want.close
        ? '展厅'
        : '近观';
  }
  let tracking = null;
  // Lock the chosen animal until released, even as another swims closer.
  function track(target, button) {
    tracking = target;
    for (const [id, label] of [
      ['follow', '看鲨鱼'],
      ['turtle', '看海龟'],
      ['ray', '看鹰鳐'],
      ['jelly', '看水母'],
    ]) {
      const active = !!target && button === id;
      $('#' + id).setAttribute('aria-pressed', String(active));
      $('#' + id).textContent = active ? '看前方' : label;
    }
    if (!target) {
      want.yaw = 0;
      want.pitch = 0;
    }
    dirty = true;
  }
  if (tunnel)
    for (const [id, type] of [
      ['turtle', 'turtle'],
      ['ray', 'eagleRay'],
      ['jelly', 'jelly'],
    ]) {
      const b = $('#' + id);
      b.hidden = false;
      b.onclick = () => {
        const list = (type === 'jelly' ? jelly.animals : sea.pelagic.animals).filter(
          (f) => f.type === type,
        );
        const distance = (f) => f.group.position.distanceToSquared(camera.position);
        track(
          b.getAttribute('aria-pressed') === 'true'
            ? null
            : list.sort((a, b) => distance(a) - distance(b))[0].group,
          id,
        );
      };
    }
  if (!tunnel) $('#follow').textContent = '看小丑鱼';
  function follow(on) {
    if (!tunnel) {
      want.macro = on ? 1 : 0;
      $('#follow').textContent = on ? '回全景' : '看小丑鱼';
      $('#follow').setAttribute('aria-pressed', String(on));
      dirty = true;
      return;
    }
    const yaw = want.yaw,
      pitch = want.pitch;
    track(on ? sea.shark.group : null, 'follow');
    if (!on) {
      want.yaw = yaw;
      want.pitch = pitch;
    }
  }
  $('#follow').onclick = () => {
    if (!tunnel) {
      follow(!want.macro);
      return;
    }
    follow(tracking !== sea.shark.group);
    if (!tracking) {
      want.yaw = 0;
      want.pitch = 0;
    }
    focusLabel();
  };
  focusLabel();
  $('#focus').onclick = () => {
    follow(false);
    if (tunnel) {
      want.pitch = want.pitch > 0.9 ? 0 : 1.16;
      want.yaw = 0;
    } else want.close = 1 - want.close;
    focusLabel();
    dirty = true;
  };
  function reset() {
    Object.assign(person, { distance: 0, offset: 0, steps: 0 });
    vr?.recenter();
    follow(false);
    Object.assign(want, home);
    focusLabel();
    dirty = true;
  }
  function pause(on) {
    paused = on;
    audio.pause(on);
    $('#pause use').setAttribute('href', on ? '#i-play' : '#i-pause');
    $('#pause span').textContent = on ? '继续' : '暂停';
    dirty = true;
  }
  function feed(x = 0, z = 0.85) {
    pause(false);
    school.feed(x, z);
    life.feed(x, z);
    audio.play('feed', { x, y: 2, z });
  }
  function panel(open) {
    $('#panel').hidden = !open;
    $('#settings').setAttribute('aria-expanded', String(open));
  }
  function setMode(v) {
    mode = v;
    level = v === 'low' ? 0 : 2;
    document
      .querySelectorAll('[data-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === v)));
    resize();
  }
  $('#settings').onclick = () => panel($('#panel').hidden);
  $('#choices').onclick = (e) => {
    if (e.target.dataset.mode) setMode(e.target.dataset.mode);
  };
  $('#reset').onclick = reset;
  if (tunnel) {
    let vrMessageTimer;
    vr = tunnelVR(renderer, scene, camera, person, reset, resize, (message) => {
      status.hidden = false;
      status.textContent = message;
      $('#vr').textContent = vr.active ? '退出 VR' : '进入 VR';
      clearTimeout(vrMessageTimer);
      vrMessageTimer = setTimeout(() => { if (!lost) status.hidden = true; }, 6000);
    }, diveSite, audio);
    $('#vr').onclick = () => {
      if (vr.active) return vr.exit();
      if (paused) pause(false);
      return vr.enter();
    };
    if (!navigator.xr || !window.isSecureContext) {
      $('#vr').disabled = true;
      $('#vr').title = '需要支持 WebXR 的安全浏览器环境；PICO 可通过 ADB reverse 访问 127.0.0.1';
    } else {
      navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
        $('#vr').disabled = !supported;
        if (!supported) $('#vr').title = '此浏览器未提供沉浸式 VR';
      }).catch(() => { $('#vr').disabled = true; });
    }
  }
  $('#pause').onclick = () => pause(!paused);
  $('#feed').onclick = () => feed();
  // Some embedded and headless windows deny native fullscreen. Keep a
  // reversible, distraction-free view in that case, with a visible exit.
  function syncFull() {
    const native = !!document.fullscreenElement,
      immersive = document.body.classList.contains('immersive');
    const on = native || immersive;
    $('#full use').setAttribute('href', on ? '#i-exit' : '#i-full');
    $('#full').title = native ? '退出全屏' : immersive ? '退出沉浸模式' : '全屏';
    $('#full').setAttribute('aria-label', $('#full').title);
  }
  $('#full').onclick = async () => {
    panel(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.body.classList.contains('immersive')) document.body.classList.remove('immersive');
      else await document.documentElement.requestFullscreen();
    } catch {
      if (!document.fullscreenElement) {
        document.body.classList.add('immersive');
        fail('此窗口无法全屏，已隐藏控件。按 Esc 返回。');
        setTimeout(() => (status.hidden = true), 2200);
      }
    }
    syncFull();
  };
  document.addEventListener('fullscreenchange', syncFull);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      pause(!paused);
    }
    if (e.code === 'KeyR') reset();
    if (e.code === 'KeyH') document.body.classList.toggle('clean');
    if (e.code === 'Escape') {
      panel(false);
      document.body.classList.remove('clean', 'immersive');
      syncFull();
    }
  });
  const pointers = new Map();
  let travel = 0;
  const span = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  function zoom(f) {
    want.zoom = clamp(want.zoom * f, ...limits.zoom);
    dirty = true;
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * 0.0015));
    },
    { passive: false },
  );
  canvas.onpointerdown = (e) => {
    panel(false);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travel = pointers.size === 1 ? 0 : 100;
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const old = pointers.size === 2 ? span() : 0,
      dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    travel += Math.hypot(dx, dy);
    if (old > 0) zoom(span() / old);
    else {
      follow(false);
      want.yaw = tunnel ? want.yaw - dx * 0.004 : clamp(want.yaw - dx * 0.004, ...limits.yaw);
      want.pitch = tunnel
        ? clamp(want.pitch + dy * 0.004, -1.42, 1.46)
        : clamp(want.pitch + dy * 0.003, ...limits.pitch);
      focusLabel();
    }
    dirty = true;
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId) || travel > 6 || tunnel) return;
    const ray = new T.Raycaster();
    ray.setFromCamera(
      { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 },
      camera,
    );
    const p = ray.ray.intersectBox(
      new T.Box3(new T.Vector3(-X, 0, -Z), new T.Vector3(X, 7.6, Z)),
      new T.Vector3(),
    );
    if (p) feed(clamp(p.x, -feedEdge, feedEdge), 0.9);
  };
  addEventListener('resize', resize);
  setMode('auto');
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    fail('图形上下文中断，正在等待恢复…');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  let last = 0,
    elapsed = 0,
    frames = 0,
    started = false;
  const diagnostics = {
    audio,
    tunnel,
    sea,
    person,
    jelly,
    get time() {
      return clock.value;
    },
    get fps() {
      return fps;
    },
    get level() {
      return level;
    },
    get mode() {
      return mode;
    },
    get paused() {
      return paused;
    },
    view,
    school,
    pelagic: tunnel ? sea.pelagic : pelagic,
    camera,
    renderer,
    scene,
    diveSite,
    get vrState() {
      return { active: !!vr?.active, diving: !!vr?.diving, handCount: vr?.handCount || 0,
        handMode: !!vr?.handMode,
        fingerWalking: !!vr?.fingerWalking,
        gesture: vr?.gesture || null, lastGesture: vr?.lastGesture || null, wandPoints: vr?.wandPoints || 0, touching: !!vr?.touching,
        ride: diveSite?.rideState, storm: !!diveSite?.stormActive,
        parade: !!scene.getObjectByName('百鱼列队')?.visible };
    },
  };
  if (new URLSearchParams(location.search).has('inspect')) window.reef = diagnostics;
  document.addEventListener('visibilitychange', () => {
    last = 0;
    elapsed = frames = 0;
  });
  function frame(now, xrFrame) {
    if (lost || document.hidden) return;
    const delta = last ? Math.max(0, (now - last) / 1000) : 0;
    last = now;
    const dt = Math.min(delta, 0.08);
    const xrWalking = vr?.active ? vr.update(dt, xrFrame) : false;
    const walking = tunnel && (vr?.active ? xrWalking : move(dt, view.yaw));
    if (tracking && !vr?.active) {
      const a = person.distance / radius,
        p = tracking.position,
        dx = p.x - (radius + person.offset) * Math.cos(a),
        dz = p.z - (radius + person.offset) * Math.sin(a);
      const yaw = Math.atan2(dz, dx) - a - Math.PI / 2;
      want.yaw = view.yaw + Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw));
      want.pitch = Math.atan2(p.y - eyeHeight, Math.hypot(dx, dz)) - 0.13;
      focusLabel();
    }
    let moving = false;
    for (const k of Object.keys(view)) {
      if (Math.abs(want[k] - view[k]) > 1e-5) {
        const diff = want[k] - view[k];
        const deltaAngle = tunnel && k === 'yaw' ? Math.atan2(Math.sin(diff), Math.cos(diff)) : diff;
        view[k] = want[k] - deltaAngle * Math.exp(-dt * 13);
        moving = true;
      } else view[k] = want[k];
    }
    if (!paused) {
      clock.value += dt;
      if (!tunnel) {
        school.update(dt);
        reef.update(clock.value);
        school.fish.forEach((f, i) => {
          const m = models[i];
          m.group.position.copy(f.position);
          m.group.quaternion.copy(f.quaternion);
          m.animate(clock.value, f.phase, f.effort, f.turn);
        });
      }
    }
    if (!paused || dirty || moving || walking || vr?.active) {
      if (tunnel && !vr?.active) walkCamera(camera, person.distance, view, person.offset);
      else if (!tunnel) aim(camera, view, innerWidth, innerHeight, school.fish[0]);
      const observer = vr?.active ? vr.head : camera;
      jelly.update(clock.value, observer, level === 0);
      renderer.info.reset();
      if (vr?.active) renderer.xr.enabled = false;
      try {
        ca.update(clock.value, level === 0);
      } finally {
        if (vr?.active) renderer.xr.enabled = true;
      }
      if (clock.value - shadowTime > 1 / (level === 0 ? 6 : 15)) {
        renderer.shadowMap.needsUpdate = true;
        shadowTime = clock.value;
      }
      if (tunnel) {
        sea.update(clock.value, observer, level === 0);
        if (vr?.active) vr.interact(dt, xrFrame);
        if (!vr?.active) renderer.setRenderTarget(null);
        try {
          if (audio.enabled) audio.update({
            position: observer.position,
            ear: vr?.active ? vr.head.right : ear.set(1, 0, 0).applyQuaternion(camera.quaternion),
            tunnel, metres: person.steps, station: diveSite.dock.position, diving: diveSite.active,
            swimming: xrWalking && !diveSite.riding, riding: diveSite.rideState === 'riding',
            storm: diveSite.stormActive, tip: vr?.tip, drawing: vr?.drawing,
            nearest: diveSite.nearestSound(observer.position),
          });
          renderer.render(scene, camera);
        } finally {
          diveSite.contact.restore();
        }
      } else {
        if (audio.enabled) audio.update({ position: camera.position,
          ear: ear.set(1, 0, 0).applyQuaternion(camera.quaternion), tunnel, metres: 0 });
        pelagic.update(clock.value, camera, level === 0, school.fish.at(-1).position);
        hall.update(renderer, camera, Math.max(view.close, view.macro), level === 0);
        reflect(renderer, camera, level === 0);
        water.draw(scene, camera);
      }
      dirty = false;
      if (!started) {
        status.hidden = true;
        started = true;
        last = 0;
      }
    }
    elapsed += delta;
    frames++;
    if (tunnel && !$('#panel').hidden) {
      $('#marker').setAttribute('transform', 'rotate(' + (360 * person.distance) / circuit + ' 40 40)');
      $('#distance').textContent =
        '环廊 ' +
        person.distance.toFixed(1) +
        ' / ' +
        circuit.toFixed(1) +
        ' 米\n已步行 ' +
        person.steps.toFixed(1) +
        ' 米';
    }
    if (elapsed >= 1) {
      fps = frames / elapsed;
      elapsed = frames = 0;
      $('#stats').textContent =
        quality[level] +
        ' · ' +
        canvas.width +
        ' × ' +
        canvas.height +
        ' · ' +
        (paused ? '已暂停' : Math.round(fps) + ' FPS');
      if (mode === 'auto' && !paused) {
        slow = fps < 39 ? slow + 1 : 0;
        fast = fps > 56 ? fast + 1 : 0;
        if (slow >= 3 && level > 0) {
          level--;
          resize();
        } else if (fast >= 18 && level < 2) {
          level++;
          resize();
        }
      }
    }
  }
  renderer.setAnimationLoop(frame);
}
