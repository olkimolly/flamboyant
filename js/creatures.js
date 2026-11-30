// Makhluk kecil: kupu-kupu, burung yang hinggap, kunang-kunang.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, TAU, V3, camera, canopy, creatureSpots, isMobile, renderer, scene } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { rainAmount, skyU } from './sky.js';
import { timeU } from './ground.js';
import { windU } from './wind.js';

// ---------- Makhluk kecil ----------
// Kupu-kupu (siang), burung yang datang-hinggap-pergi (siang), kunang-kunang (malam).
// Gerakannya dihitung di CPU (jumlahnya sedikit); kepak sayap di shader.
export const _ss = THREE.MathUtils.smoothstep;
// salinan JS dari treeSway() di shader: agar burung yang hinggap ikut bergoyang bersama rantingnya
export function treeSwayJS(p, t, out) {
  const w = windU.uWindStr.value, d = windU.uWindDir.value;
  const r = Math.hypot(p.x, p.z), h = Math.max(p.y - 1.2, 0);
  const bend = h * h * .01 + r * r * .0035 * _ss(p.y, 1.5, 3);
  const along = p.x * d.x + p.z * d.y;
  const burst = 1 + .7 * Math.pow(Math.max(Math.sin(t * .17 + .8), 0), 6);
  const gust = w * burst * (.65 + .35 * Math.sin(t * .53 - along * .12) * Math.sin(t * .21 + 1.7));
  const sway = .55 + .45 * Math.sin(t * 1.05 - along * .22), flick = Math.sin(t * 2.6 + p.x * .9 + p.z * .7 + p.y * .5);
  const ox = d.x * gust * sway * bend - d.y * flick * gust * bend * .25, oz = d.y * gust * sway * bend + d.x * flick * gust * bend * .25;
  return out.set(p.x + ox, p.y - Math.hypot(ox, oz) * .12, p.z + oz);
}
export const dayFactor = () => _ss(skyU.sunDir.value.y, .02, .15);

// ----- Kupu-kupu -----
// Tekstur 3 jenis (sayap kanan; sayap kiri memakai cerminannya): jingga bergaris hitam,
// kuning belerang bertepi gelap, putih berbintik hitam. Sudut kiri-bawah tiap sel hitam = warna badan.
export function butterflyTexture() {
  const C = 128, [c, g] = makeCanvas(C * 3, C);
  const wing = (x0, fill, edge, spots) => {
    g.save(); g.translate(x0, C / 2);
    const fore = new Path2D(); fore.moveTo(4, -4); fore.bezierCurveTo(40, -62, 112, -58, 118, -30); fore.bezierCurveTo(110, -6, 60, 2, 4, 0); fore.closePath();
    const hind = new Path2D(); hind.moveTo(4, 2); hind.bezierCurveTo(60, 6, 98, 30, 84, 54); hind.bezierCurveTo(60, 64, 22, 40, 4, 8); hind.closePath();
    for (const p of [hind, fore]) {
      g.fillStyle = fill; g.fill(p);
      g.save(); g.clip(p); g.strokeStyle = edge; g.lineWidth = 9; g.stroke(p); g.restore();
    }
    g.strokeStyle = 'rgba(20,12,8,.55)'; g.lineWidth = 1.4; // urat sayap
    for (const [x, y] of [[100, -40], [90, -20], [70, -6], [80, 40], [55, 45], [35, 30]]) { g.beginPath(); g.moveTo(6, 0); g.lineTo(x, y); g.stroke(); }
    g.fillStyle = spots;
    for (const [x, y, r] of [[108, -32, 3.5], [96, -46, 3], [70, 50, 3], [84, 38, 2.5]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.restore();
    g.fillStyle = '#1a120c'; g.fillRect(x0, C - 10, 10, 10);  // badan
  };
  wing(0, '#f08a1c', '#1d120a', '#fff4e0');
  wing(C, '#f4e04a', '#5a4a18', '#5a4a18');
  wing(C * 2, '#f5f2ea', '#3a3430', '#2a2420');
  return canvasTex(c);
}
export function butterflyGeometry() {
  const parts = [], S = .055, L = .05;
  const quad = (side) => { // sayap: bidang di sumbu x (keluar badan), z = arah depan
    const g = new THREE.BufferGeometry(), x1 = side * S;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -L, x1, 0, -L, x1, 0, L, 0, 0, L], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setAttribute('aWing', new THREE.Float32BufferAttribute([side, side, side, side], 1));
    g.setIndex(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    return g;
  };
  parts.push(quad(1), quad(-1));
  const body = new THREE.CylinderGeometry(.004, .003, .036, 5).rotateX(Math.PI / 2);
  const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .01, .03);
  body.setAttribute('aWing', new THREE.Float32BufferAttribute(new Array(body.attributes.position.count).fill(0), 1));
  parts.push(body);
  return mergeGeometries(parts);
}
export const BUTTERFLIES = isMobile ? 5 : 10;
export const bfGeo = butterflyGeometry();
['aPhase', 'aSpecies', 'aFlap', 'aRate'].forEach(n => bfGeo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(BUTTERFLIES), 1)));
export const bfMat = new THREE.MeshStandardMaterial({ map: butterflyTexture(), alphaTest: .5, side: THREE.DoubleSide, roughness: .6 });
bfMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = timeU;
  sh.vertexShader = 'uniform float uTime; attribute float aWing, aPhase, aSpecies, aFlap, aRate;\n' + sh.vertexShader
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x = (vMapUv.x + aSpecies) / 3.;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (abs(aWing) > .5) { // sayap berputar pada sumbu badan; istirahat = mengatup perlahan
        float a = .35 + aFlap * sin(uTime * aRate + aPhase);
        float x = transformed.x;
        transformed.x = x * cos(a); transformed.y = abs(x) * sin(a); }`);
};
export const butterflies = new THREE.InstancedMesh(bfGeo, bfMat, BUTTERFLIES);
butterflies.frustumCulled = false; butterflies.castShadow = true;
butterflies.userData.role = 'butterfly';
scene.add(butterflies);
export const bfState = Array.from({ length: BUTTERFLIES }, (_, i) => ({
  p: new V3((Math.random() - .5) * 16, 1 + Math.random() * 4, (Math.random() - .5) * 16), v: new V3(), target: new V3(),
  rest: 0, seed: Math.random() * 100, yaw: 0,
}));
bfState.forEach((b, i) => { bfGeo.attributes.aPhase.array[i] = b.seed; bfGeo.attributes.aSpecies.array[i] = i % 3; pickBfTarget(b); });
// Titik di pohon disimpan dalam ukuran pohon dewasa; dikalikan S.treeScale saat pohon masih tumbuh.
// Hanya bunga/ranting yang sudah tumbuh (born ≤ usia) yang didatangi.
const grownSpot = p => p.born === undefined || p.born + .04 <= S.age;
export function pickBfTarget(b) {
  const fl = S.age > .55 ? creatureSpots.flowers : [];
  const f = fl.length && S.season !== 'dry' && Math.random() < .65 ? fl[Math.floor(Math.random() * fl.length)] : null;
  if (f && grownSpot(f)) {                                       // ke bunga di permukaan tajuk
    b.local = f; b.target.copy(f).multiplyScalar(S.treeScale); b.toFlower = true;
  } else {                                                       // terbang rendah di sekitar tajuk
    const a = Math.random() * TAU, r = 3 + Math.random() * (canopy.r * S.treeScale + 3);
    b.target.set(Math.cos(a) * r, .4 + Math.random() * 2.2, Math.sin(a) * r); b.toFlower = false;
  }
}
export const _bq = new THREE.Quaternion(), _be = new THREE.Euler(), _bs = new V3(1, 1, 1), _bm = new THREE.Matrix4(), _bt = new V3();
export function updateButterflies(dt, t) {
  const day = dayFactor(), active = S.creaturesOn && day > .3 && rainAmount() < .3; // berteduh saat hujan
  const want = !active ? 0 : S.season === 'dry' || S.age < .55 ? 2 : BUTTERFLIES;
  butterflies.count = want;
  if (!want) return;
  const wd = windU.uWindDir.value, w = windU.uWindStr.value;
  const at = bfGeo.attributes;
  for (let i = 0; i < want; i++) {
    const b = bfState[i];
    if (b.rest > 0) { // hinggap di bunga: ikut goyangan ranting, sayap membuka-menutup pelan
      b.rest -= dt;
      treeSwayJS(b.local, t, b.p).multiplyScalar(S.treeScale); b.p.y += .03;
      at.aFlap.array[i] = .5; at.aRate.array[i] = 2.2;
      if (b.rest <= 0) pickBfTarget(b);
    } else {
      _bt.subVectors(b.target, b.p);
      const dist = _bt.length();
      if (dist < .12) { if (b.toFlower) b.rest = 2 + Math.random() * 5; else pickBfTarget(b); }
      // terbang zig-zag khas kupu-kupu: arah ke tujuan + gangguan berkelok + terbawa angin
      _bt.normalize().multiplyScalar(Math.min(1.4, .4 + dist));
      _bt.x += Math.sin(t * 3.1 + b.seed) * .8; _bt.y += Math.sin(t * 4.3 + b.seed * 2) * .6; _bt.z += Math.cos(t * 2.7 + b.seed) * .8;
      b.v.lerp(_bt, Math.min(1, dt * 3));
      b.p.addScaledVector(b.v, dt);
      b.p.x += wd.x * w * .6 * dt; b.p.z += wd.y * w * .6 * dt;
      b.p.y = Math.max(.25, b.p.y + Math.sin(t * 9 + b.seed) * .004);
      at.aFlap.array[i] = 1.05; at.aRate.array[i] = 22 + (b.seed % 6);
      if (Math.hypot(b.v.x, b.v.z) > .05) b.yaw = Math.atan2(b.v.x, b.v.z);
    }
    _be.set(b.rest > 0 ? -.2 : -.25 - b.v.y * .3, b.yaw, 0, 'YXZ');
    _bm.compose(b.p, _bq.setFromEuler(_be), _bs.setScalar(1.15));
    butterflies.setMatrixAt(i, _bm);
  }
  butterflies.instanceMatrix.needsUpdate = true;
  at.aFlap.needsUpdate = at.aRate.needsUpdate = true;
}

// ----- Burung -----
// Burung kecil kecokelatan (±16 cm): datang dari kejauhan, hinggap di ujung ranting terbuka beberapa detik
// (kepala bergerak, sesekali berbalik arah), lalu terbang pergi. Hanya siang hari.
export function birdGeometry() {
  const parts = [], brown = new THREE.Color('#6e4c30'), dark = new THREE.Color('#3e2a1c'), belly = new THREE.Color('#d8c2a0'), beak = new THREE.Color('#2a2420');
  const add = (g, colorFn, wing = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) colorFn(p.getX(i), p.getY(i), p.getZ(i)).toArray(col, i * 3);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aWing', new THREE.Float32BufferAttribute(new Array(p.count).fill(wing), 1));
    parts.push(g);
  };
  // postur burung hinggap: badan condong ±25° (dada naik, ekor turun), kepala kecil di atas dada
  const TILT = -.45;
  add(new THREE.SphereGeometry(1, 12, 9).scale(.03, .032, .05).rotateX(TILT), (x, y) => y < -.008 ? belly : brown);   // badan
  add(new THREE.SphereGeometry(.02, 10, 8).translate(0, .04, .03), () => brown);                                     // kepala
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(.0035, 6, 4).translate(s * .0165, .044, .04), () => beak);   // mata
  add(new THREE.ConeGeometry(.0055, .015, 6).rotateX(Math.PI / 2 + .15).translate(0, .037, .055), () => beak);       // paruh
  add(new THREE.BoxGeometry(.024, .003, .055).translate(0, 0, -.068).rotateX(TILT + .1), () => dark);              // ekor
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(.0018, .0018, .026, 4).translate(s * .008, -.04, .006), () => beak); // kaki
  for (const s of [-1, 1]) { // sayap: bidang dari bahu ke samping, ujung meruncing (terlipat saat hinggap)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([s * .026, .014, .02, s * .1, .016, -.015, s * .026, .012, -.035, s * .08, .014, -.05], 3));
    g.setIndex(s > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1]); g.rotateX(TILT * .6); g.computeVertexNormals();
    add(g, () => dark, s);
  }
  return mergeGeometries(parts);
}
export const BIRDS = 3;
export const birdGeo = birdGeometry();
['aPhase', 'aFly'].forEach(n => birdGeo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(BIRDS), 1)));
export const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide });
birdMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = timeU;
  sh.vertexShader = 'uniform float uTime; attribute float aWing, aPhase, aFly;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    if (abs(aWing) > .5) { // terbang: mengepak cepat; hinggap: sayap terlipat rapat di sisi badan
      float x0 = aWing * .026, dx = (transformed.x - x0) * mix(.3, 1., aFly);
      float a = mix(-.35, sin(uTime * 22. + aPhase) * .95, aFly);
      transformed.x = x0 + dx * cos(a); transformed.y += abs(dx) * sin(a); }`);
};
export const birds = new THREE.InstancedMesh(birdGeo, birdMat, BIRDS);
birds.frustumCulled = false; birds.castShadow = true;
birds.userData.role = 'bird';
scene.add(birds);
export const birdState = Array.from({ length: BIRDS }, (_, i) => ({ mode: 'away', timer: 2 + i * 4 + Math.random() * 5, p: new V3(0, -50, 0),
  a: new V3(), b: new V3(), c: new V3(), dur: 1, k: 0, perch: null, yaw: 0, hop: 0 }));
export const bezier = (a, c, b, t, out) => out.set(
  (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
  (1 - t) * (1 - t) * a.z + 2 * (1 - t) * t * c.z + t * t * b.z);
export const _bp = new V3(), _bp2 = new V3();
export function updateBirds(dt, t) {
  const active = S.creaturesOn && dayFactor() > .4 && rainAmount() < .3 && creatureSpots.perch.length && S.age > .6;
  const sc = S.treeScale;
  const at = birdGeo.attributes;
  birdState.forEach((s, i) => {
    if (s.mode === 'away') {
      s.timer -= dt; s.p.set(0, -50, 0);
      if (s.timer <= 0 && active) { // pilih ranting kosong, datang dari arah acak di kejauhan
        const taken = birdState.map(o => o.perch);
        const free = creatureSpots.perch.filter(p => !taken.includes(p) && grownSpot(p));
        s.perch = free[Math.floor(Math.random() * free.length)];
        if (!s.perch) { s.timer = 3; return; }
        const ang = Math.random() * TAU;
        s.a.set(Math.cos(ang) * 40, 9 + Math.random() * 8, Math.sin(ang) * 40);
        s.c.copy(s.perch).multiplyScalar(sc).lerp(s.a, .35).add(new V3(0, 2.5, 0));
        s.mode = 'in'; s.k = 0; s.dur = s.a.distanceTo(_bp.copy(s.perch).multiplyScalar(sc)) / 7;
      }
    } else if (s.mode === 'in' || s.mode === 'out') {
      s.k = Math.min(1, s.k + dt / s.dur);
      // lintasan lengkung a → c → tujuan; saat datang melambat menjelang mendarat, saat pergi makin cepat
      const e = s.mode === 'in' ? 1 - Math.pow(1 - s.k, 1.6) : Math.pow(s.k, 1.3);
      const end = s.mode === 'in' ? treeSwayJS(s.perch, t, _bp2).multiplyScalar(sc) : s.b;   // ranting tujuan ikut bergoyang
      bezier(s.a, s.c, end, e, _bp);
      _bp2.subVectors(_bp, s.p); if (_bp2.lengthSq() > 1e-6) s.yaw = Math.atan2(_bp2.x, _bp2.z);
      s.p.copy(_bp);
      at.aFly.array[i] = s.mode === 'in' && s.k > .93 ? .4 : 1;
      if (s.k >= 1) {
        if (s.mode === 'in') { s.mode = 'perch'; s.timer = 5 + Math.random() * 12; }
        else { s.mode = 'away'; s.timer = 6 + Math.random() * 14; }
      }
    } else { // hinggap
      s.timer -= dt;
      treeSwayJS(s.perch, t, s.p).multiplyScalar(sc); s.p.y += .053; // kaki tepat di atas ranting
      at.aFly.array[i] = 0;
      if (Math.random() < dt * .25) s.yaw += (Math.random() - .5) * 2.4;    // berbalik arah
      s.hop = Math.max(0, s.hop - dt * 4);
      if (Math.random() < dt * .15) s.hop = 1;                             // melompat kecil
      s.p.y += Math.sin(s.hop * Math.PI) * .04;
      if (s.timer <= 0 || !active || windU.uWindStr.value > .85) { // pergi (juga saat angin badai)
        const ang = Math.random() * TAU;
        s.a.copy(s.p); s.b.set(Math.cos(ang) * 45, 10 + Math.random() * 10, Math.sin(ang) * 45);
        s.c.copy(s.p).lerp(s.b, .3).add(new V3(0, 1.5, 0));
        s.mode = 'out'; s.k = 0; s.dur = s.a.distanceTo(s.b) / 8;
      }
    }
    const pitch = s.mode === 'perch' ? -.1 : s.mode === 'in' && s.k > .9 ? -.5 : 0;
    _bm.compose(s.p, _bq.setFromEuler(_be.set(pitch, s.yaw, 0, 'YXZ')), _bs.setScalar(1));
    birds.setMatrixAt(i, _bm);
    at.aPhase.array[i] = i * 1.7;
  });
  birds.instanceMatrix.needsUpdate = true; at.aFly.needsUpdate = true; at.aPhase.needsUpdate = true;
}

// ----- Kunang-kunang -----
// Titik cahaya kekuningan yang melayang pelan di bawah & sekitar tajuk dan berkedip bergantian.
// Nilainya > 1 (HDR) sehingga efek bloom membuatnya berpendar.
export const FIREFLIES = isMobile ? 40 : 90;
export const ffGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(FIREFLIES * 3), ph = new Float32Array(FIREFLIES), sp = new Float32Array(FIREFLIES);
  for (let i = 0; i < FIREFLIES; i++) {
    const a = Math.random() * TAU, r = 1.5 + Math.sqrt(Math.random()) * 11;
    pos.set([Math.cos(a) * r, .3 + Math.random() * 2.4, Math.sin(a) * r], i * 3);
    ph[i] = Math.random() * 100; sp[i] = .6 + Math.random() * .8;
  }
  ffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  ffGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sp, 1));
}
export const ffU = { uTime: timeU, uNight: { value: 0 }, uScale: { value: 500 } };
export const fireflies = new THREE.Points(ffGeo, new THREE.ShaderMaterial({
  uniforms: ffU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float uTime, uNight, uScale; attribute float aPhase, aSpeed; varying float vI;
    void main(){
      vec3 p = position;
      p.x += sin(uTime * aSpeed * .35 + aPhase * 3.) * .7;
      p.y += sin(uTime * aSpeed * .5 + aPhase * 5.) * .3;
      p.z += cos(uTime * aSpeed * .3 + aPhase * 2.) * .7;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      float blink = pow(max(sin(uTime * aSpeed * 1.2 + aPhase * 7.), 0.), 10.);
      vI = blink * uNight;
      gl_PointSize = .16 * uScale / -mv.z * (.6 + .6 * blink);
    }`,
  fragmentShader: `varying float vI;
    void main(){
      float d = length(gl_PointCoord - .5), a = smoothstep(.5, 0., d); a *= a;
      gl_FragColor = vec4(vec3(.8, 1., .3) * a * vI * 4., a * vI);
    }`,
}));
fireflies.frustumCulled = false;
scene.add(fireflies);
export function updateFireflies() {
  ffU.uNight.value = S.creaturesOn ? _ss(skyU.night.value, .3, .8) * (1 - rainAmount()) : 0;
  fireflies.visible = ffU.uNight.value > .01;
  ffU.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
export function updateCreatures(dt, t) { updateButterflies(dt, t); updateBirds(dt, t); updateFireflies(); }
