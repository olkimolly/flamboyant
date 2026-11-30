// Cuaca hujan (butiran, percikan, permukaan basah) dan time-lapse.
import * as THREE from 'three';
import { $, S, V3, camera, canopy, isMobile, scene, setOn, timeIn, timeOut } from './core.js';
import { onLang, t } from './i18n.js';
import { WEATHER, rainAmount, setTime, skyU, timeHour, timeLabel } from './sky.js';
import { ground, timeU, wetU } from './ground.js';
import { grass, windU } from './wind.js';
import { barkMat, flower3DMat, flowerMats, leafMats, podMat } from './foliage.js';
import { leaf3DMat } from './leaves3d.js';
import { applySeason, setSeasonUI } from './tree.js';

// ---------- Hujan ----------
// Butiran: garis tipis yang dihitung seluruhnya di shader (posisi = acak + waktu, dibungkus dalam kotak
// 30×18×30 m yang mengikuti kamera), miring searah angin, dan jarang di bawah tajuk (pohon meneduhi).
// Percikan: cincin kecil di tanah yang muncul-membesar-hilang bergantian di sekitar kamera.
export const rainU = { uTime: timeU, uAmt: { value: 0 }, uCam: { value: new V3() }, uWind: { value: new THREE.Vector2() },
  uColor: { value: new THREE.Color() }, uCanopy: { value: new THREE.Vector2(9, 5) } };
export const RAIN_N = isMobile ? 2500 : 7000, SPLASH_N = isMobile ? 200 : 500;
export function instancedQuad(n, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  for (const [name, size] of attrs) {
    const a = new Float32Array(n * size); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size));
  }
  g.instanceCount = n;
  return g;
}
export const rain = new THREE.Mesh(instancedQuad(RAIN_N, [['aOff', 3], ['aSpd', 1]]), new THREE.ShaderMaterial({
  uniforms: rainU, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime; uniform vec3 uCam; uniform vec2 uWind, uCanopy; uniform float uAmt;
    attribute vec3 aOff; attribute float aSpd; varying vec2 vUv; varying float vA;
    void main(){
      const vec3 BOX = vec3(30., 18., 30.);
      float speed = 9. + aSpd * 4.;
      vec3 vel = vec3(uWind.x, -speed, uWind.y);
      float fall = uTime * speed;
      vec3 p;
      p.y = mod(aOff.y * BOX.y - fall, BOX.y);
      p.xz = aOff.xz * BOX.xz + uWind * fall / speed;
      p.xz = mod(p.xz - (uCam.xz - BOX.xz * .5), BOX.xz) + uCam.xz - BOX.xz * .5;
      vec3 dir = normalize(vel), side = normalize(cross(dir, normalize(cameraPosition - p)));
      vec3 wp = p + dir * position.y * .55 + side * position.x * .012;
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      vUv = uv;
      float sheltered = 1. - step(length(p.xz), uCanopy.x * .85) * step(p.y, uCanopy.y) * .9;
      vA = uAmt * sheltered * (1. - smoothstep(10., 15., length(p.xz - uCam.xz))) * step(aSpd, uAmt * 1.05)
         * smoothstep(.8, 2.5, distance(p, cameraPosition));  // butiran tepat di depan lensa jangan terlalu mencolok
    }`,
  fragmentShader: `uniform vec3 uColor; varying vec2 vUv; varying float vA;
    void main(){
      float a = (1. - abs(vUv.x * 2. - 1.)) * smoothstep(0., .4, vUv.y) * vA * .55;
      if (a < .01) discard;
      gl_FragColor = vec4(uColor, a);
    }`,
}));
rain.frustumCulled = false; rain.visible = false;
scene.add(rain);
export const splash = new THREE.Mesh(instancedQuad(SPLASH_N, [['aSeed', 1]]), new THREE.ShaderMaterial({
  uniforms: rainU, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime, uAmt; uniform vec3 uCam; uniform vec2 uCanopy; attribute float aSeed; varying vec2 vUv; varying float vA;
    float h(float n){ return fract(sin(n) * 43758.5453); }
    void main(){
      float cyc = uTime * 2.2 + aSeed * 7.;
      float k = floor(cyc), ph = fract(cyc);
      float ang = h(k * 13.1 + aSeed * 91.) * 6.2832, r = sqrt(h(k * 7.7 + aSeed * 37.)) * 14.;
      vec3 c = vec3(uCam.x + cos(ang) * r, .03, uCam.z + sin(ang) * r);
      float s = .02 + ph * .14;
      vec3 wp = c + vec3(position.x * s, 0., position.y * s);
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
      vUv = uv;
      vA = (1. - ph) * uAmt * step(uCanopy.x * .8, length(c.xz)) * step(h(aSeed * 5.3), uAmt);
    }`,
  fragmentShader: `uniform vec3 uColor; varying vec2 vUv; varying float vA;
    void main(){
      float d = length(vUv - .5) * 2.;
      float ring = smoothstep(.6, .8, d) * smoothstep(1., .85, d);
      if (ring * vA < .01) discard;
      gl_FragColor = vec4(uColor, ring * vA * .6);
    }`,
}));
splash.frustumCulled = false; splash.visible = false;
scene.add(splash);

// Permukaan basah: kulit batang, tanah, rumput, daun & polong jadi lebih gelap dan mengilap.
export const wetBase = new Map();
export function applyWet(w) {
  wetU.uWet.value = w; // tanah gundul & genangan (shader tanah)
  const mats = [barkMat, ground.material, grass.material, podMat, leaf3DMat, flower3DMat, ...flowerMats, ...leafMats];
  for (const m of mats) {
    if (!wetBase.has(m)) wetBase.set(m, { r: m.roughness, c: m.color.clone() });
    const b = wetBase.get(m);
    m.roughness = THREE.MathUtils.lerp(b.r, Math.min(b.r, .42), w);
    m.color.copy(b.c).multiplyScalar(1 - (m === ground.material || m === grass.material ? .24 : m === barkMat ? .32 : .1) * w);
  }
}
export let wetNow = 0;
export function updateWeather(dt) {
  if (S.weatherAmt !== S.weatherTarget) { // transisi cuaca ±4 detik
    const step = dt / 4;
    S.weatherAmt = Math.abs(S.weatherTarget - S.weatherAmt) <= step ? S.weatherTarget : S.weatherAmt + Math.sign(S.weatherTarget - S.weatherAmt) * step;
    setTime(timeHour);
  }
  const r = rainAmount();
  rain.visible = splash.visible = r > .01;
  rainU.uAmt.value = r;
  wetU.uRain.value = r;
  rainU.uCam.value.copy(camera.position);
  rainU.uWind.value.copy(windU.uWindDir.value).multiplyScalar(1 + windU.uWindStr.value * 7);
  rainU.uColor.value.copy(skyU.horizon.value).multiplyScalar(1.4).addScalar(.06);
  rainU.uCanopy.value.set(canopy.r * S.treeScale, canopy.bottom * S.treeScale);
  // tanah & daun membasah cepat saat hujan, mengering perlahan setelahnya
  const target = r;
  wetNow += (target - wetNow) * Math.min(1, dt * (target > wetNow ? .5 : .05));
  if (Math.abs(wetNow - (applyWet.last ?? -1)) > .01) { applyWet(wetNow); applyWet.last = wetNow; }
}
export function setWeather(name) {
  S.weatherName = name; S.weatherTarget = WEATHER[name];
  document.querySelectorAll('[data-weather]').forEach(b => setOn(b, b.dataset.weather === name));
}

// ---------- Time-lapse ----------
// "Satu hari": jam terus berjalan. "Sepanjang tahun": setiap tengah malam musim berganti
// (meranggas → berbunga → berdaun → …) dan cuaca ikut musim — di musim berdaun sore hari sering hujan.
export const timelapse = { on: false, mode: 'day', hoursPerSec: .5 };
export const SEASON_ORDER = ['dry', 'bloom', 'leafy'];
export function autoWeather(h) {
  if (S.season === 'leafy') setWeather(h > 13.5 && h < 17.8 ? 'hujan' : h > 11 && h < 19 ? 'berawan' : 'cerah');
  else if (S.season === 'bloom') setWeather(h > 15 && h < 17.5 ? 'berawan' : 'cerah');
  else setWeather('cerah');
}
export function setTimelapse(on) {
  timelapse.on = on;
  setOn($('btnPlay'), on);
  $('btnPlay').setAttribute('aria-label', t(on ? 'play.stop' : 'play.start'));
}

export function updateTimelapse(dt) {
  if (!timelapse.on) return;
  let h = timeHour + dt * timelapse.hoursPerSec;
  if (h >= 24) {
    h -= 24;
    if (timelapse.mode === 'year') {
      const next = SEASON_ORDER[(SEASON_ORDER.indexOf(S.season) + 1) % SEASON_ORDER.length];
      setSeasonUI(next); applySeason(next);
    }
  }
  setTime(h);
  timeIn.value = h; timeOut.textContent = timeLabel(h);
  if (timelapse.mode === 'year') autoWeather(h);
}
onLang(() => $('btnPlay').setAttribute('aria-label', t(timelapse.on ? 'play.stop' : 'play.start')));
