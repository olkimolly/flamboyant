// Titik masuk: memuat semua modul berurutan, membaca keadaan dari URL, lalu menjalankan putaran animasi.
import * as THREE from 'three';
import './core.js';
import './i18n.js';
import './textures.js';
import './sky.js';
import './ground.js';
import './wind.js';
import './foliage.js';
import './leaves3d.js';
import './petals.js';
import './tree.js';
import './creatures.js';
import './weather.js';
import './ambience.js';
import './audio.js';
import './camera.js';
import './growth.js';
import './ui.js';
import './tour.js';
import './swing.js';
import './walk.js';
import './post.js';
import './quality.js';
import './screenshot.js';
import { $, S, camera, controls, renderer, timeIn, timeOut } from './core.js';
import { setTime, skyU, timeHour, timeLabel, updateEnv } from './sky.js';
import { timeU } from './ground.js';
import { updateNearLeaves } from './leaves3d.js';
import { updatePetals } from './petals.js';
import { buildTree, setSeasonUI, updateSunLight } from './tree.js';
import { updateCreatures } from './creatures.js';
import { setWeather, updateTimelapse, updateWeather } from './weather.js';
import { updateAmbience } from './ambience.js';
import { updateSound } from './audio.js';
import { resetCamera, updateCameraTween } from './camera.js';
import { setAge, updateGrowth } from './growth.js';
import { petalsOn, readState, setRotate, setWind, updateAgeUI } from './ui.js';
import { updateTour } from './tour.js';
import { setSwingEnabled, updateSwing } from './swing.js';
import { updateWalk } from './walk.js';
import { applyQuality, frameDue, trackFps } from './quality.js';
import { renderFrame, takeScreenshot } from './screenshot.js';

// ---------- Mulai ----------
// keadaan awal diambil dari URL (bila ada), selain itu memakai nilai bawaan
export const init = readState();
if (init.t !== null) timeIn.value = init.t;
setTime(+timeIn.value);
timeOut.textContent = timeLabel(+timeIn.value);
setWind(init.w ?? .3);
if (init.v !== null) { controls.autoRotateSpeed = init.v; $('speed').value = init.v; }
if (init.s) { S.season = init.s; setSeasonUI(init.s); }
if (init.seed !== null) S.treeSeed = Math.round(init.seed);
buildTree(S.treeSeed);
if (init.q) { S.qualityMode = init.q; $('quality').value = init.q; if (init.q !== 'auto') S.qualityLevel = init.q; }
applyQuality(S.qualityLevel);
setAge(init.usia ?? 1, false);
updateAgeUI();
if (init.ayunan) setSwingEnabled(true);
resetCamera(false);
if (init.kam) { camera.position.fromArray(init.kam); controls.target.fromArray(init.kam, 3); controls.update(); }
if (init.putar !== null) setRotate(init.putar);
if (init.cuaca) { setWeather(init.cuaca); S.weatherAmt = S.weatherTarget; setTime(timeHour); } // langsung, tanpa transisi

export const clock = new THREE.Clock();
export let lastLightUpdate = -1e9;
renderer.setAnimationLoop(time => {
  if (!frameDue(time) && !S.shotPending) return; // batas frame rate (Pengaturan)
  const rawDt = clock.getDelta(), dt = Math.min(rawDt, .05), t = clock.elapsedTime;
  trackFps(rawDt);
  timeU.value = t;
  skyU.uTime.value = t;
  // langit → environment map & cahaya tembus tajuk dihitung ulang paling sering tiap 150 ms
  // saat slider waktu digeser (keduanya cukup berat untuk dilakukan tiap frame)
  updateTimelapse(dt);
  updateWeather(dt);
  const now = performance.now();
  if ((S.envDirty || S.sunDirty) && now - lastLightUpdate > 150) {
    if (S.envDirty) updateEnv();
    if (S.sunDirty) { updateSunLight(); S.leaf3DDirty = true; }
    S.envDirty = S.sunDirty = false; lastLightUpdate = now;
  }
  updateGrowth(dt);
  if (petalsOn) updatePetals(dt, t);
  updateCreatures(dt, t);
  updateAmbience(dt, t);
  updateSwing(dt, t);
  updateSound(t);
  updateCameraTween(dt);
  if (!updateTour(dt) && !updateWalk(dt)) controls.update(dt);
  updateNearLeaves();
  if (S.shotPending) { S.shotPending = false; takeScreenshot(); }
  else renderFrame();
});
requestAnimationFrame(() => $('loader').classList.add('done'));
