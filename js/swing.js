// Ayunan ban: ban bekas tergantung tali di dahan besar (tampil lewat Pengaturan), bisa dinaiki saat jalan-jalan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { $, S, TAU, V3, pickables, scene, setOn } from './core.js';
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

// ----- Ban mobil -----
// Penampang ban (jari-jari dari sumbu, posisi melintang) diputar 360°: bibir dalam (bead) → dinding samping
// yang menggembung → bahu membulat → telapak lebar yang hampir rata → sisi lainnya. Tekstur mengikuti
// penampang itu: alur & blok telapak (aus di tengah), garis-garis dan huruf timbul di dinding samping.
const TIRE_PROFILE = [
  [.205, -.072], [.215, -.085], [.235, -.094], [.26, -.098], [.285, -.099], [.31, -.097], [.33, -.092], [.346, -.082], [.356, -.068],
  [.36, -.052], [.362, -.026], [.363, 0], [.362, .026], [.36, .052],
  [.356, .068], [.346, .082], [.33, .092], [.31, .097], [.285, .099], [.26, .098], [.235, .094], [.215, .085], [.205, .072],
  [.2, .04], [.198, 0], [.2, -.04], [.205, -.072],
];
const TREAD = [8.5, 14.5], SIDE_A = [2, 6], SIDE_B = [17, 21];   // indeks penampang (untuk tekstur)
function tireTexture() {
  const W = 2048, H = 512, [c, g] = makeCanvas(W, H), n = TIRE_PROFILE.length - 1, V = i => H - i / n * H; // v=0 di bawah kanvas
  g.fillStyle = '#333333'; g.fillRect(0, 0, W, H);
  const y0 = V(TREAD[1]), y1 = V(TREAD[0]), mid = (y0 + y1) / 2, th = y1 - y0;
  // telapak: sedikit lebih terang (aus berdebu) dengan alur melingkar & blok miring
  g.fillStyle = '#403e3a'; g.fillRect(0, y0, W, th);
  g.fillStyle = '#0b0b0b';
  for (const f of [-.27, 0, .27]) g.fillRect(0, mid + f * th - 3, W, 6);            // tiga alur melingkar
  const blocks = 72;
  for (let k = 0; k < blocks; k++) {                                                 // alur melintang zig-zag
    const x = k / blocks * W;
    for (const [a, b, off] of [[y0, mid - .27 * th, 0], [mid - .27 * th, mid, 10], [mid, mid + .27 * th, -10], [mid + .27 * th, y1, 0]]) {
      g.lineWidth = 4; g.strokeStyle = '#0d0d0d';
      g.beginPath(); g.moveTo(x + off, a); g.lineTo(x + off + 9, b); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 12, y0 + th * .06, 3, th * .12); // lamel kecil di bahu
    g.fillRect(x + 12, y1 - th * .18, 3, th * .12);
  }
  for (let i = 0; i < 900; i++) {                                                    // debu & goresan pada telapak
    g.fillStyle = `rgba(${Math.random() < .5 ? '120,110,95' : '0,0,0'},${.05 + Math.random() * .1})`;
    g.fillRect(Math.random() * W, y0 + Math.random() * th, 2 + Math.random() * 10, 1 + Math.random() * 2);
  }
  // dinding samping: garis-garis melingkar & huruf/angka timbul di setengah keliling
  for (const [i0, i1] of [SIDE_A, SIDE_B]) {
    const a = V(i1), b = V(i0);
    g.strokeStyle = 'rgba(78,78,78,.9)'; g.lineWidth = 3;
    for (const f of [.12, .88]) { g.beginPath(); g.moveTo(0, a + (b - a) * f); g.lineTo(W, a + (b - a) * f); g.stroke(); }
    g.fillStyle = '#585858';
    for (const start of [.08, .58]) {
      let x = start * W;
      for (let ch = 0; ch < 14; ch++) {
        const w = 14 + Math.random() * 14, h = (b - a) * .38;
        if (Math.random() < .2) { x += 18; continue; }                               // spasi antar kata
        g.fillRect(x, a + (b - a) * .31, w, h); g.fillStyle = '#333333';
        g.fillRect(x + 4, a + (b - a) * .31 + 4, w - 8, h - 8); g.fillStyle = '#585858'; // huruf "berongga"
        x += w + 6;
      }
    }
  }
  const t = canvasTex(c); t.wrapS = THREE.RepeatWrapping;
  return t;
}
const tireTex = tireTexture();
const rubber = new THREE.MeshStandardMaterial({ map: tireTex, bumpMap: tireTex, bumpScale: 3, roughness: .88, color: 0xffffff, envMapIntensity: .35 });
const tireGeo = new THREE.LatheGeometry(TIRE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 96).rotateX(Math.PI / 2);
const tire = new THREE.Mesh(tireGeo, rubber);

// ----- Tali tambang -----
// Tiga untai yang saling memilin (heliks), tiap untai bertekstur serat rami. Bagian atas dililitkan beberapa
// kali pada dahan, bagian bawah dililitkan pada ban.
function fiberTexture() {
  const [c, g] = makeCanvas(64, 64);
  g.fillStyle = '#8d7148'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 64, l = 40 + Math.random() * 30;
    g.strokeStyle = `hsla(${32 + Math.random() * 10},${30 + Math.random() * 20}%,${Math.random() < .5 ? 22 + Math.random() * 12 : 50 + Math.random() * 15}%,.55)`;
    g.lineWidth = .6 + Math.random();
    for (const oy of [-64, 0, 64]) { g.beginPath(); g.moveTo(-8, y + oy); g.lineTo(l, y + oy + 18); g.stroke(); }
  }
  const t = canvasTex(c, true);
  return t;
}
const fiberTex = fiberTexture();
const ropeMat = new THREE.MeshStandardMaterial({ map: fiberTex, bumpMap: fiberTex, bumpScale: 1.5, roughness: .96, color: 0xc9b89a });
const STRAND_R = .0085, ROPE_R = .017, PITCH = .07;
class PathCurve extends THREE.Curve {
  constructor(fn) { super(); this.fn = fn; }
  getPoint(t, target = new V3()) { return this.fn(t, target); }
}
// tali lurus sepanjang len ke arah -Y: tiga untai berpilin
function ropeGeometry(len) {
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const ph = k / 3 * TAU, turns = len / PITCH;
    const curve = new PathCurve((t, o) => { const a = ph + t * turns * TAU; return o.set(Math.cos(a) * STRAND_R, -t * len, Math.sin(a) * STRAND_R); });
    const g = new THREE.TubeGeometry(curve, Math.ceil(turns * 10), STRAND_R * 1.05, 6, false);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / .03); // serat berulang tiap 3 cm
    parts.push(g);
  }
  return mergeGeometries(parts);
}
// tali tunggal (tanpa untai) mengikuti lintasan: untuk lilitan
function wrapGeometry(fn, length, segs) {
  const g = new THREE.TubeGeometry(new PathCurve(fn), segs, ROPE_R * .85, 7, false);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * length / .03);
  return g;
}
const rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat);
const coil = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat);   // lilitan di dahan (dibuat saat dahan dipilih)
// lilitan di ban: dua putaran mengelilingi penampang ban di bagian atasnya (koordinat lokal ban)
const tireWrap = new THREE.Mesh(mergeGeometries([-.022, .022].map(x => {
  const ry = (.363 - .198) / 2 + ROPE_R * .7, rz = .099 + ROPE_R * .7, cy = (.363 + .198) / 2;
  return wrapGeometry((t, o) => o.set(x + (t - .5) * .02, cy + Math.cos(t * TAU) * ry, Math.sin(t * TAU) * rz), TAU * .14, 40);
})), ropeMat);
tire.add(tireWrap);
for (const m of [tire, rope, coil, tireWrap]) { m.castShadow = true; m.receiveShadow = true; m.userData.role = 'swing'; }
scene.add(tire, rope, coil);
pickables.push(tire, rope, coil);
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
  swing.pivot0.copy(best.p).y -= best.r * .9;        // tali turun dari sisi bawah dahan
  swing.dir.set(-best.tan.z, 0, best.tan.x).normalize(); // berayun tegak lurus dahan
  swing.theta = swing.omega = 0; swing.ready = true;
  // tali dibuat sepanjang jaraknya saat diam (tiap frame hanya sedikit direntang/dipendekkan)
  swing.branch0 = best.p.clone();
  swing.rope0 = Math.max(.5, swing.pivot0.y - TIRE_C - TIRE_R - .015);
  rope.geometry.dispose(); rope.geometry = ropeGeometry(swing.rope0);
  // lilitan: 3 putaran mengelilingi dahan, berpusat di sumbu dahan
  const bt = best.tan.clone().normalize(), u = new V3().crossVectors(bt, new V3(0, 1, 0)).normalize(), v = new V3().crossVectors(u, bt);
  const rr = best.r + ROPE_R * .8, turns = 3, span = .1;
  coil.geometry.dispose();
  coil.geometry = wrapGeometry((t, o) => {
    const a = -Math.PI / 2 + t * turns * TAU;                           // mulai & selesai di sisi bawah dahan
    return o.copy(bt).multiplyScalar((t - .5) * span).addScaledVector(u, Math.cos(a) * rr).addScaledVector(v, Math.sin(a) * rr);
  }, turns * TAU * rr, 120);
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
  for (const m of [tire, rope, coil, patch]) m.visible = vis;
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
  _top.copy(swing.tire).addScaledVector(swing.up, TIRE_R + .012);
  rope.position.copy(swing.pivot);
  _f.subVectors(_top, swing.pivot); const len = _f.length();
  rope.quaternion.setFromUnitVectors(_Y, _f.normalize()); rope.scale.set(1, len / swing.rope0, 1);
  treeSwayJS(swing.branch0, t, coil.position).multiplyScalar(sc);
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
