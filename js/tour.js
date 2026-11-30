// Tur sinematik: rangkaian shot kamera dengan keterangan.
import { $, R, S, V3, camera, canopy, controls, creatureSpots, treeGroup } from './core.js';
import { pd } from './petals.js';
import { canopyMarch, grown } from './tree.js';
import { stageOf } from './growth.js';
import { hideCard, setInfo, setPanel, setRotate } from './ui.js';

// ---------- Tur sinematik ----------
// Kamera bergerak sendiri melalui beberapa "shot" (tiap shot: posisi & titik bidik awal → akhir, atau
// mengitari pohon). Shot disusun dari bentuk pohon saat ini dan musimnya, jadi selalu pas dengan
// pohon yang sedang tampil. Antar-shot ada peralihan gelap singkat, plus keterangan ala dokumenter.
export const tour = { on: false, i: 0, t: 0, shots: [], rotateBefore: false, lastTgt: new V3() };
export const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
export const outOf = p => { const l = Math.hypot(p.x, p.z) || 1; return new V3(p.x / l, 0, p.z / l); };
export function pickNear(list, ang, filter = () => true) { // titik yang arahnya paling dekat dengan sudut tertentu
  let best = null, bd = 1e9;
  for (const p of list) {
    if (!filter(p)) continue;
    const d = Math.abs(Math.atan2(Math.sin(Math.atan2(p.z, p.x) - ang), Math.cos(Math.atan2(p.z, p.x) - ang)));
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
// Untuk shot dekat: dari kandidat yang arahnya dekat sudut yang diinginkan, pilih yang garis pandang
// kamera → objeknya paling sedikit terhalang daun (diukur dengan grid kepadatan tajuk).
export function clearSpot(list, ang, dist, lift, filter = () => true) {
  const angOf = p => Math.abs(Math.atan2(Math.sin(Math.atan2(p.z, p.x) - ang), Math.cos(Math.atan2(p.z, p.x) - ang)));
  const cand = list.filter(filter).sort((a, b) => angOf(a) - angOf(b)).slice(0, 80);
  let best = null, bs = 1e9;
  for (const p of cand) {
    const cam = p.clone().addScaledVector(outOf(p), dist).add(new V3(0, lift, 0));
    const d = cam.clone().sub(p).normalize();
    const score = canopyMarch(p.x, p.y, p.z, [d.x, d.y, d.z], Math.ceil(dist / .5) + 1) + angOf(p) * .3;
    if (score < bs) { bs = score; best = p; }
  }
  return best;
}
export function podPositions() {
  const out = [];
  for (const o of treeGroup.children) {
    if (!o.userData.isPod || !o.visible || !o.count) continue;
    const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) if (a[i * 16 + 13] > 3.2 && grown(o, i)) out.push(new V3(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]));
  }
  return out;
}
export function buildTour() {
  // Pohon yang masih tumbuh: titik-titik di pohon (ukuran dewasa) dikali sc, jarak bingkai dikali vs.
  // Shot dekat (bunga, daun, polong, naungan) hanya untuk pohon yang sudah cukup besar.
  const sc = S.treeScale, vs = S.viewScale, big = S.age >= .75;
  const top = canopy.top * vs, R = canopy.r * vs, mid = new V3(0, top * .45, 0);
  const home = new V3(.66, 0, .75).normalize(), a0 = Math.atan2(home.z, home.x);
  const shots = [];
  const at = (dir, dist, y) => dir.clone().multiplyScalar(dist).setY(y);
  const grownSpot = p => p.born === undefined || p.born + .04 <= S.age;
  const world = p => p && p.clone().multiplyScalar(sc);
  const stage = stageOf(S.age);
  // 1. pembuka: dari jauh perlahan mendekat
  shots.push({ dur: 9, wide: true, from: { pos: at(home, 42 * Math.max(vs, .12), 1.8 * Math.max(vs, .2)), tgt: mid.clone() },
    to: { pos: at(home, Math.max(R * 2.5, .9), Math.max(3.2 * vs, .25)), tgt: mid.clone() },
    cap: S.age < .999 ? ['Flamboyan · ' + stage[1].toLowerCase(), stage[2]] : ['Flamboyan', 'Delonix regia — pohon peneduh dari Madagaskar'] });
  // 2. mengitari tajuk payung (pohon muda: mengitari batangnya)
  shots.push({ dur: 12, wide: true, orbit: { r: Math.max(R * 1.85, .7), h: top * .6, a0, a1: a0 + 1.9, tgt: new V3(0, top * .5, 0) },
    cap: big ? ['Tajuk payung', 'Sering lebih lebar daripada tingginya — peneduh favorit di taman dan tepi jalan.']
             : ['Tumbuh cepat', 'Flamboyan muda tumbuh cepat ke atas sebelum tajuknya melebar seperti payung.'] });
  // 3. bunga dari dekat (kecuali musim meranggas)
  const fl = big && S.season !== 'dry' && world(clearSpot(creatureSpots.flowers, a0 + 1.9, 1.5, .35, p => grownSpot(p) && p.y > 3 && p.y < canopy.top - .3));
  if (fl) {
    const o = outOf(fl);
    shots.push({ dur: 8, from: { pos: fl.clone().addScaledVector(o, 1.5).add(new V3(0, .35, 0)), tgt: fl.clone() },
      to: { pos: fl.clone().addScaledVector(o, .85).add(new V3(0, .15, 0)), tgt: fl.clone() },
      cap: S.season === 'bloom' ? ['Bunga', 'Empat kelopak merah-jingga dan satu kelopak “bendera” putih bergaris merah.']
                              : ['Sisa bunga', 'Selepas musim berbunga, hanya beberapa karangan bunga yang masih bertahan.'] });
  }
  // 4. daun majemuk dari dekat
  const lf = big && world(clearSpot(creatureSpots.perch, a0 + 2.6, 1.4, -.2, grownSpot));
  if (lf) {
    const o = outOf(lf), p = lf.clone().add(new V3(0, -.3, 0));
    shots.push({ dur: 7, from: { pos: p.clone().addScaledVector(o, 1.4).add(new V3(.3, .1, 0)), tgt: p.clone() },
      to: { pos: p.clone().addScaledVector(o, .9).add(new V3(-.3, .25, 0)), tgt: p.clone() },
      cap: S.season === 'dry' ? ['Meranggas', 'Saat kemarau panjang, daun menguning lalu gugur untuk menghemat air.']
                            : ['Daun majemuk', 'Satu daun berisi puluhan pasang sirip dengan anak daun kecil — lembut seperti bulu.'] });
  }
  // 5. polong yang menggantung, dilihat agak dari bawah
  const pods = big ? podPositions() : [], pd = world(clearSpot(pods, a0 + 3.3, 1.6, -.95));
  if (pd) {
    const o = outOf(pd), p = pd.clone().add(new V3(0, -.25, 0));
    shots.push({ dur: 7, from: { pos: p.clone().addScaledVector(o, 1.6).add(new V3(0, -.7, 0)), tgt: p.clone() },
      to: { pos: p.clone().addScaledVector(o, 1.1).add(new V3(.35, -.45, 0)), tgt: p.clone() },
      cap: ['Polong biji', 'Pipih dan berkayu, 30–60 cm, berisi belasan hingga puluhan biji keras.'] });
  }
  // 6. di bawah naungan, dari dekat bangku menengadah ke tajuk
  if (big) shots.push({ dur: 9, from: { pos: new V3(5.6, 1.3, 4.6), tgt: new V3(2, canopy.bottom * sc + .2, 1.5) },
    to: { pos: new V3(5, 1.25, 3.8), tgt: new V3(-1.5, canopy.bottom * sc + 1.2, -.5) },
    cap: ['Di bawah naungan', 'Cahaya menembus berbintik di sela-sela anak daun yang halus.'] });
  // 7. menyusuri tanah dekat batang
  const ga = a0 - .6, gs = Math.max(vs, .12);
  shots.push({ dur: 7, from: { pos: new V3(Math.cos(ga) * 3.6 * gs, .35 * gs, Math.sin(ga) * 3.6 * gs), tgt: new V3(0, .4 * gs, 0) },
    to: { pos: new V3(Math.cos(ga + .55) * 3.2 * gs, .3 * gs, Math.sin(ga + .55) * 3.2 * gs), tgt: new V3(0, .5 * gs, 0) },
    cap: S.age < .7 ? ['Batang muda', 'Batangnya masih ramping; seiring bertambah usia ia menebal dan membentuk akar banir.']
       : S.season === 'bloom' && S.age > .85 ? ['Hamparan kelopak', 'Kelopak dan bunga yang gugur menghampar merah di atas rumput.']
       : S.season === 'dry' ? ['Serasah kemarau', 'Anak-anak daun kering menutupi tanah di bawah pohon.']
       : ['Akar banir', 'Pangkal batang melebar dengan akar yang menonjol di permukaan tanah.'] });
  // 8. penutup: dari atas tajuk naik dan menjauh
  shots.push({ dur: 10, wide: true, from: { pos: new V3(R * .25, top + 2.5 * vs, R * .3), tgt: new V3(0, top * .55, 0) },
    to: { pos: at(home, Math.max(R * 2.6, 1.2), top * 2.2), tgt: mid.clone() },
    cap: ['Flamboyan', 'Tekan Esc kapan saja untuk kembali menjelajah sendiri.'] });
  return shots;
}
export const FADE = .6;
export function shotCamera(s, k, pos, tgt) {
  const e = smoother(k);
  if (s.orbit) {
    const o = s.orbit, a = o.a0 + (o.a1 - o.a0) * e;
    tgt.copy(o.tgt); pos.set(Math.cos(a) * o.r, o.h, Math.sin(a) * o.r);
  } else {
    pos.lerpVectors(s.from.pos, s.to.pos, e); tgt.lerpVectors(s.from.tgt, s.to.tgt, e);
  }
  // layar tegak (HP): shot lebar dimundurkan agar seluruh tajuk tetap masuk bingkai
  if (s.wide && camera.aspect < 1.2) pos.sub(tgt).multiplyScalar(Math.pow(1.2 / camera.aspect, .7)).add(tgt);
}
export const _tp = new V3(), _tt = new V3();
export function updateTour(dt) {
  if (!tour.on) return false;
  const s = tour.shots[tour.i];
  if (tour.capFor !== tour.i) { tour.capFor = tour.i; [$('capTitle').textContent, $('capText').textContent] = s.cap; }
  tour.t += dt;
  const k = Math.min(1, tour.t / s.dur);
  shotCamera(s, k, _tp, _tt);
  camera.position.copy(_tp); camera.lookAt(_tt); tour.lastTgt.copy(_tt);
  // layar gelap singkat di awal & akhir tiap shot
  const f = Math.max(1 - tour.t / FADE, (tour.t - (s.dur - FADE)) / FADE, 0);
  $('fade').style.opacity = Math.min(1, f);
  $('cap').classList.toggle('show', tour.t > 1 && tour.t < s.dur - 1.2);
  if (tour.t >= s.dur) {
    tour.i++; tour.t = 0;
    if (tour.i >= tour.shots.length) { stopTour(); return false; }
  }
  return true;
}
export function startTour() {
  hideCard(); setPanel(false); setInfo(false);
  tour.shots = buildTour(); tour.i = 0; tour.t = 0; tour.on = true;
  tour.rotateBefore = controls.autoRotate; setRotate(false);
  controls.enabled = false;
  tour.capFor = -1; S.touring = true;
  document.body.classList.add('touring');
}
export function stopTour() {
  if (!tour.on) return;
  tour.on = false; S.touring = false;
  document.body.classList.remove('touring');
  $('cap').classList.remove('show'); $('fade').style.opacity = 0;
  controls.target.copy(tour.lastTgt); controls.enabled = true; controls.update();
  setRotate(tour.rotateBefore);
  $('btnTour').focus();
}

$('btnTour').onclick = startTour;
$('tourExit').onclick = stopTour;
addEventListener('keydown', e => { if (e.key === 'Escape' && tour.on) stopTour(); });
