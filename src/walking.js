import { radius, circuit } from './walkway.js';
export const edge = 2.14,
  walkSpeed = 1.65;
export function walk(person, dt, yaw, forward, right, fast = false) {
  const m = Math.hypot(forward, right);
  if (!m || !dt) return false;
  const stride = (dt * (fast ? 3.15 : walkSpeed)) / Math.max(1, m);
  const along = stride * (forward * Math.cos(yaw) - right * Math.sin(yaw));
  const across = -stride * (forward * Math.sin(yaw) + right * Math.cos(yaw));
  const offset = Math.max(-edge, Math.min(edge, person.offset + across));
  person.distance =
    (person.distance + (along * radius) / (radius + 0.5 * (offset + person.offset)) + circuit) % circuit;
  person.steps += Math.hypot(along, offset - person.offset);
  person.offset = offset;
  return true;
}
export function controls(person) {
  const keys = new Set(),
    stick = document.querySelector('#stick'),
    hint = document.querySelector('#walkHint');
  let x = 0,
    y = 0,
    id = null;
  const clear = () => {
    keys.clear();
    release();
  };
  function release() {
    id = null;
    x = y = 0;
    stick.firstElementChild.style.transform = 'none';
  }
  addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      !['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)
    )
      return;
    keys.add(e.code);
    if (e.code.startsWith('Key')) {
      e.preventDefault();
      hint.hidden = true;
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  function drag(e) {
    if (e.pointerId !== id) return;
    const b = stick.getBoundingClientRect(),
      dx = e.clientX - b.left - b.width / 2,
      dy = e.clientY - b.top - b.height / 2;
    const r = b.width * 0.34,
      m = Math.max(r, Math.hypot(dx, dy));
    x = dx / m;
    y = -dy / m;
    stick.firstElementChild.style.transform = 'translate(' + x * r + 'px,' + -y * r + 'px)';
  }
  stick.onpointerdown = (e) => {
    if (id !== null) return;
    id = e.pointerId;
    stick.setPointerCapture(id);
    drag(e);
  };
  stick.onpointermove = drag;
  stick.onpointerup =
    stick.onpointercancel =
    stick.onlostpointercapture =
      (e) => {
        if (e.pointerId === id) release();
      };
  return (dt, yaw) =>
    walk(
      person,
      dt,
      yaw,
      Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + y,
      Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + x,
      keys.has('ShiftLeft') || keys.has('ShiftRight'),
    );
}
