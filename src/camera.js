import { X, Z } from './dimensions.js';
export const home = { yaw: 0, pitch: 0, zoom: 1, close: 0, macro: 0 };
export const limits = { yaw: [-0.64, 0.64], pitch: [-0.24, 0.38], zoom: [0.72, 1.5] };
export const fov = 46;
// Off-axis architectural perspective keeps the jambs vertical at standing
// eye height. Dragging moves the viewer along the window, with a slight orbit.
export function aim(camera, view, w, h, subject) {
  const { yaw, pitch, zoom, close = 0 } = view,
    a = camera.aspect,
    portrait = Math.max(0, Math.min(1, (1.1 - a) / 0.55));
  const desired =
    Math.min(12.9, Math.max(9.85, 6.35 / a, Math.min(10.6, 19.5 / a))) / (zoom * (1 + 0.22 * close));
  const height = Math.max(desired, 5.8 / a);
  const dist = height / (2 * Math.tan((fov * Math.PI) / 360)),
    eye = 1.88 + pitch * 3.1;
  const pan = yaw * (2.1 - portrait * 1.42),
    angle = yaw * (0.54 - 0.26 * portrait);
  camera.fov = fov;
  camera.near = 0.12;
  camera.far = 95;
  camera.position.set(pan + Math.sin(angle) * dist, eye, Z + Math.cos(angle) * dist);
  camera.lookAt(pan, eye, Z);
  camera.updateProjectionMatrix();
  const center = 3.24 + 0.63 * close + pitch * 2.5;
  camera.projectionMatrix.elements[9] = (2 * (center - eye)) / height;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  if (subject && view.macro > 0) {
    // Optical magnification from outside the glass. Keep the lens level
    // and interpolate the frustum as well as the position on entry/exit.
    const k = view.macro,
      distance = Z + 0.85 - subject.position.z;
    const span = Math.max(0.44, 0.8 / a) / zoom;
    camera.position.x += (subject.position.x - camera.position.x) * k;
    camera.position.y += (subject.position.y - camera.position.y) * k;
    camera.position.z += (Z + 0.85 - camera.position.z) * k;
    const yaw = (1 - k) * angle;
    camera.lookAt(
      camera.position.x - Math.sin(yaw),
      camera.position.y,
      camera.position.z - Math.cos(yaw),
    );
    camera.fov = fov + ((2 * Math.atan(span / (2 * distance)) * 180) / Math.PI - fov) * k;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = ((1 - k) * 2 * (center - eye)) / height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  camera.updateMatrixWorld();
}
