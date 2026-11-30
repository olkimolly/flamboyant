// Ayunan ban: ban bekas tergantung tali di dahan besar (tampil lewat Pengaturan), bisa dinaiki saat jalan-jalan.
import * as THREE from 'three';
import { $, S, V3, pickables, scene, setOn } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { windU } from './wind.js';
import { hangSpots, treeBuild } from './tree.js';
import { treeSwayJS } from './creatures.js';
import { audio } from './audio.js';
import { bench } from './ground.js';
import { lamp } from './ambience.js';
import { saveState } from './ui.js';

// ---------- Ayunan ban ----------
// Tempat gantungan dipilih otomatis dari dahan besar yang cukup mendatar, ±4 m di atas tanah, cukup jauh
// dari batang, bangku, dan lampu, dan sebisanya di sisi yang menghadap kamera awal. Tali ikut goyangan
// dahan; ban berayun seperti bandul (gravitasi + redaman + dorongan angin), berputar pelan saat diam,
// dan bisa dinaiki di mode jalan-jalan: dorong maju untuk mengayun makin tinggi, tarik mundur untuk mengerem.
export const swing = {
  ready: false, build: -1, pivot0: new V3(), pivot: new V3(), dir: new V3(1, 0, 0), up: new V3(0, 1, 0),
  L: 3, theta: 0, omega: 0, twist: 0, riding: false, pump: 0, brake: false, tire: new V3(), lastSign: 0,
};
export const TIRE_R = .36, TIRE_TUBE = .09, SEAT_Y = .45;
const TIRE_C = SEAT_Y + TIRE_R;                       // tinggi pusat ban saat diam

const rubber = new THREE.MeshStandardMaterial({ color: 0x191919, roughness: .82 });
const ropeMat = new THREE.MeshStandardMaterial({ color: 0x3e3226, roughness: .95 });
const tireGeo = new THREE.TorusGeometry(TIRE_R - TIRE_TUBE, TIRE_TUBE, 16, 44).scale(1, 1, 1.45); // telapak ban lebih lebar
const tire = new THREE.Mesh(tireGeo, rubber);
const rope = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, 1, 6).translate(0, -.5, 0), ropeMat);
const knot = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), ropeMat);
const loop = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 6, 16), ropeMat); // lilitan tali di dahan
for (const m of [tire, rope, knot, loop]) { m.castShadow = true; m.receiveShadow = true; m.userData.role = 'swing'; scene.add(m); }
pickables.push(tire, rope);
// tanah gundul bekas kaki di bawah ayunan (memanjang searah ayunan)
function wornTexture() {
  const N = 256, [c, g] = makeCanvas(N, N);
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), .9) * 100, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * .6;
    const r = 8 + Math.random() * 22, l = 24 + Math.random() * 12, fall = Math.pow(1 - d / 100, 1.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsla(${24 + Math.random() * 10},${24 + Math.random() * 12}%,${l}%,${.35 * fall})`); gr.addColorStop(1, 'hsla(28,25%,30%,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return canvasTex(c);
}
const patch = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({
  map: wornTexture(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
patch.rotation.x = -Math.PI / 2; patch.position.y = .012; patch.receiveShadow = true;
scene.add(patch);

// pilih dahan
function choose() {
  swing.build = treeBuild.n; swing.ready = false;
  const cam = new V3(.66, 0, .75).normalize();
  let best = null, bs = -1e9;
  for (const h of hangSpots) {
    const { p, tan, r } = h, d = Math.hypot(p.x, p.z), flat = 1 - Math.abs(tan.y);
    if (flat < .7 || r < .07 || p.y < 3.2 || p.y > 5.6 || d < 2 || d > 5.5) continue;
    const far = (x, z) => Math.hypot(p.x - x, p.z - z);
    if (far(bench.position.x, bench.position.z) < 2.6 || far(lamp.position.x, lamp.position.z) < 2.2) continue;
    const score = flat * 1.5 - Math.abs(p.y - 4.2) * .8 - Math.abs(d - 3.2) * .5 + Math.min(r, .15) * 4
      + (p.x * cam.x + p.z * cam.z) / d * 1.6;
    if (score > bs) { bs = score; best = h; }
  }
  if (!best) return;
  swing.pivot0.copy(best.p).y -= best.r * .9;        // tali melilit di sisi bawah dahan
  swing.dir.set(-best.tan.z, 0, best.tan.x).normalize(); // berayun tegak lurus dahan
  swing.theta = swing.omega = 0; swing.ready = true;
}
export const swingVisible = () => S.swingOn && swing.ready && S.age > .9;
export function setSwingEnabled(on) {
  S.swingOn = on;
  setOn($('btnSwing'), on);
  if (!on) swing.riding = false;
}
$('btnSwing').onclick = () => { setSwingEnabled(!S.swingOn); saveState(); };

// derit tali saat ayunan berbalik arah (bila suara alam menyala)
function creak(strength) {
  if (!audio.on || !audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(420 + Math.random() * 80, t0); o.frequency.linearRampToValueAtTime(330, t0 + .25);
  bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.05 * strength, t0 + .04); g.gain.exponentialRampToValueAtTime(.001, t0 + .3);
  o.connect(bp).connect(g).connect(audio.master); o.start(t0); o.stop(t0 + .32);
}

const _top = new V3(), _q = new THREE.Quaternion(), _Y = new V3(0, -1, 0), _f = new V3(), _r = new V3(), _m = new THREE.Matrix4();
export function updateSwing(dt, t) {
  if (swing.build !== treeBuild.n) choose();
  const vis = swingVisible();
  for (const m of [tire, rope, knot, loop, patch]) m.visible = vis;
  if (!vis) { swing.riding = false; return; }
  const sc = S.treeScale;
  treeSwayJS(swing.pivot0, t, swing.pivot).multiplyScalar(sc);
  swing.L = Math.max(.8, swing.pivot.y - TIRE_C);
  // bandul: gravitasi, redaman udara/tali, angin, dan dorongan penumpang searah gerakan
  const w = windU.uWindStr.value, steps = 3, h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const damp = swing.riding ? (swing.brake ? 1.4 : .06) : .3;
    let acc = -(9.81 / swing.L) * Math.sin(swing.theta) - damp * swing.omega;
    acc += w * .25 * Math.sin(t * .8) * (1 + .5 * Math.sin(t * .31));
    // dorongan makin lemah mendekati ±50° (seperti ayunan sungguhan yang sulit dipacu lebih tinggi)
    const th = Math.abs(swing.theta), gain = 1 - THREE.MathUtils.smoothstep(th, .5, .85);
    if (swing.riding && swing.pump > 0) acc += swing.pump * 1.1 * gain * Math.sign(swing.omega || 1) * Math.cos(swing.theta);
    if (th > .9) acc -= swing.omega * 4;                               // batas aman: tidak terlalu tinggi
    swing.omega += acc * h; swing.theta += swing.omega * h;
  }
  const s = Math.sign(swing.omega);
  if (s !== swing.lastSign && Math.abs(swing.theta) > .18) creak(Math.min(1, Math.abs(swing.theta)));
  swing.lastSign = s;
  // posisi ban
  swing.tire.copy(swing.pivot).addScaledVector(swing.dir, Math.sin(swing.theta) * swing.L);
  swing.tire.y -= Math.cos(swing.theta) * swing.L;
  swing.up.subVectors(swing.pivot, swing.tire).normalize();
  // tali: dari dahan ke sisi atas ban
  _top.copy(swing.tire).addScaledVector(swing.up, TIRE_R - .02);
  rope.position.copy(swing.pivot);
  _f.subVectors(_top, swing.pivot); const len = _f.length();
  rope.quaternion.setFromUnitVectors(_Y, _f.normalize()); rope.scale.set(1, len, 1);
  knot.position.copy(_top);
  loop.position.copy(swing.pivot).y += .03; loop.rotation.set(0, Math.atan2(swing.dir.x, swing.dir.z), 0);
  // ban: lubangnya menghadap arah ayunan, berputar pelan pada talinya saat tidak dinaiki
  swing.twist += ((swing.riding ? 0 : Math.sin(t * .37) * .35 + Math.sin(t * .13) * .2) - swing.twist) * Math.min(1, dt * 1.5);
  _f.copy(swing.dir).applyAxisAngle(swing.up, swing.twist);
  _r.crossVectors(swing.up, _f).normalize(); _f.crossVectors(_r, swing.up).normalize();
  _m.makeBasis(_r, swing.up, _f); tire.quaternion.setFromRotationMatrix(_m);
  tire.position.copy(swing.tire);
  patch.position.set(swing.pivot0.x * sc, .012, swing.pivot0.z * sc);
  patch.rotation.z = Math.atan2(-swing.dir.z, swing.dir.x); // sumbu panjang bercak searah ayunan
}
// mata penumpang: duduk di ban, sedikit ke arah tali
export const riderEye = (out, child) => out.copy(swing.tire).addScaledVector(swing.up, child ? .62 : .88);
