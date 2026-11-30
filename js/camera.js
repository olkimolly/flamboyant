// Sudut kamera awal & animasi reset kamera.
import * as THREE from 'three';
import { S, V3, camera, canopy, controls } from './core.js';

// ---------- Kamera ----------
export let tween = null;
export function homeView() {
  const v = S.viewScale; // pohon yang masih tumbuh dibingkai sesuai ukurannya saat ini
  const target = new V3(0, canopy.top * .5 * v, 0);
  const aspect = camera.aspect;
  // layar tegak (HP): tajuk dibingkai lebih rapat agar mengisi lebar layar
  const portrait = 1 - THREE.MathUtils.smoothstep(aspect, .55, 1);
  const halfW = (canopy.r + 1.5 - 1.2 * portrait) * v;
  let dist = halfW / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(aspect, 1.7)) + canopy.r * (.5 - .3 * portrait) * v;
  dist = THREE.MathUtils.clamp(dist, controls.minDistance, controls.maxDistance - 2);
  // biji/kecambah yang sangat kecil dilihat lebih dari atas, supaya tidak terhalang tanah & rumput
  const dir = new V3(.66, .12 + .45 * (1 - THREE.MathUtils.smoothstep(v, .005, .05)), .75).normalize();
  return { pos: target.clone().addScaledVector(dir, dist), target };
}
export function resetCamera(animate) {
  const h = homeView();
  if (!animate) { camera.position.copy(h.pos); controls.target.copy(h.target); controls.update(); return; }
  tween = { t: 0, p0: camera.position.clone(), p1: h.pos, t0: controls.target.clone(), t1: h.target };
}

export function updateCameraTween(dt) {
  if (!tween) return;
  tween.t = Math.min(1, tween.t + dt / 1.1);
  const k = tween.t * tween.t * (3 - 2 * tween.t);
  camera.position.lerpVectors(tween.p0, tween.p1, k);
  controls.target.lerpVectors(tween.t0, tween.t1, k);
  if (tween.t >= 1) tween = null;
}
