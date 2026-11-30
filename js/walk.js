// Jalan-jalan: sudut pandang orang pertama di bawah pohon (keyboard + seret di komputer, joystick di HP).
import * as THREE from 'three';
import { $, S, V3, camera, canopy, canvas, controls } from './core.js';
import { bench, soil } from './ground.js';
import { lamp } from './ambience.js';
import { audio } from './audio.js';
import { hideCard, setInfo, setPanel, setRotate } from './ui.js';
import { stopTour } from './tour.js';
import { onLang, t } from './i18n.js';
import { TIRE_R, riderEye, swing, swingVisible } from './swing.js';

// ---------- Jalan-jalan ----------
// Kamera setinggi mata (dewasa 1,6 m atau anak-anak 1,1 m) yang bisa berjalan di rumput: maju/mundur/geser,
// menoleh ke segala arah termasuk menengadah ke tajuk. Tidak bisa menembus batang, bangku, dan tiang lampu.
// Langkah membuat kamera sedikit naik-turun, dan bila suara alam menyala terdengar bunyi langkah di rumput/tanah.
export const walk = {
  on: false, pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, eye: 1.6, child: false,
  keys: new Set(), joy: { x: 0, y: 0 }, step: 0, blend: 1, from: null, saved: null,
};
const EYE_ADULT = 1.6, EYE_CHILD = 1.1, BODY_R = .28, AREA_R = 40;
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new V3();

// petunjuk singkat sesuai keadaan (berjalan / berayun) dan bahasa
function setWalkHint() {
  const hint = $('walkHint');
  hint.querySelector('.k-desk').textContent = t(swing.riding ? 'walk.ride.desk' : 'walk.hint.desk');
  hint.querySelector('.k-touch').textContent = t(swing.riding ? 'walk.ride.touch' : 'walk.hint.touch');
}
onLang(setWalkHint);
export function startWalk() {
  if (walk.on) return;
  if (S.touring) stopTour();
  hideCard(); setPanel(false); setInfo(false);
  walk.saved = { pos: camera.position.clone(), tgt: controls.target.clone(), rotate: controls.autoRotate };
  setRotate(false); controls.enabled = false;
  // mulai di tepi tajuk, di sisi kamera sekarang, menghadap batang dan sedikit menengadah
  const dir = new V3(camera.position.x, 0, camera.position.z);
  if (dir.lengthSq() < 1e-6) dir.set(1, 0, 1);
  dir.normalize();
  const d = THREE.MathUtils.clamp(canopy.r * S.treeScale * .8, 2.5, 11);
  walk.pos.set(dir.x * d, 0, dir.z * d);
  collide(walk.pos);
  walk.yaw = Math.atan2(dir.x, dir.z); walk.pitch = .12; walk.vel.set(0, 0, 0);
  walk.eye = walk.child ? EYE_CHILD : EYE_ADULT;
  walk.from = { pos: camera.position.clone(), q: camera.quaternion.clone() }; walk.blend = 0;
  walk.on = true; S.walking = true;
  document.body.classList.add('walking');
  $('walkHud').hidden = false;
  setWalkHint();
  const hint = $('walkHint'); hint.classList.remove('hide');
  clearTimeout(startWalk.t); startWalk.t = setTimeout(() => hint.classList.add('hide'), 8000);
}
export function stopWalk() {
  if (!walk.on) return;
  walk.on = false; S.walking = false; walk.keys.clear(); resetJoy();
  swing.riding = false; $('walkSwing').hidden = true;
  document.body.classList.remove('walking');
  $('walkHud').hidden = true;
  const s = walk.saved;
  camera.position.copy(s.pos); controls.target.copy(s.tgt);
  controls.enabled = true; controls.update();
  setRotate(s.rotate);
  $('btnWalk').focus();
}
export function setChildEye(on) {
  walk.child = on;
  const b = $('walkEye'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
}

// Tabrakan sederhana: lingkaran batang & tiang lampu, kotak bangku, dan batas area.
function collide(p) {
  const rT = Math.max(.22, .82 * S.treeScale) + BODY_R;                  // batang (termasuk pangkal yang melebar)
  let l = Math.hypot(p.x, p.z);
  if (l < rT) { const k = rT / Math.max(l, 1e-4); p.x *= k; p.z *= k; }
  const lx = p.x - lamp.position.x, lz = p.z - lamp.position.z, ll = Math.hypot(lx, lz), rL = .18 + BODY_R;
  if (ll < rL) { p.x = lamp.position.x + lx / Math.max(ll, 1e-4) * rL; p.z = lamp.position.z + lz / Math.max(ll, 1e-4) * rL; }
  // bangku: hitung di koordinat bangku (diputar), dorong keluar lewat sisi yang paling dekat
  const c = Math.cos(bench.rotation.y), s = Math.sin(bench.rotation.y);
  const dx = p.x - bench.position.x, dz = p.z - bench.position.z;
  let bx = dx * c - dz * s, bz = dx * s + dz * c + .07;
  const hx = .95 + BODY_R, hz = .4 + BODY_R;
  if (Math.abs(bx) < hx && Math.abs(bz) < hz) {
    if (hx - Math.abs(bx) < hz - Math.abs(bz)) bx = Math.sign(bx || 1) * hx; else bz = Math.sign(bz || 1) * hz;
    bz -= .07;
    p.x = bench.position.x + bx * c + bz * s; p.z = bench.position.z - bx * s + bz * c;
  }
  if (swingVisible() && !swing.riding) { // ban ayunan
    const tx = p.x - swing.tire.x, tz = p.z - swing.tire.z, tl = Math.hypot(tx, tz), rS = TIRE_R * .85 + BODY_R;
    if (tl < rS) { p.x = swing.tire.x + tx / Math.max(tl, 1e-4) * rS; p.z = swing.tire.z + tz / Math.max(tl, 1e-4) * rS; }
  }
  l = Math.hypot(p.x, p.z);
  if (l > AREA_R) { p.x *= AREA_R / l; p.z *= AREA_R / l; }
}

// Naik / turun ayunan (tombol E atau tombol di layar saat berada di dekat ayunan)
const nearSwing = () => swingVisible() && Math.hypot(walk.pos.x - swing.tire.x, walk.pos.z - swing.tire.z) < 1.5;
export function toggleRide() {
  if (!walk.on) return;
  walk.from = { pos: camera.position.clone(), q: camera.quaternion.clone() }; walk.blend = 0;
  if (swing.riding) { // turun: berdiri di belakang ayunan, menghadap arah yang sama
    swing.riding = false; swing.pump = 0; swing.brake = false;
    walk.pos.set(swing.tire.x - swing.dir.x * .9, 0, swing.tire.z - swing.dir.z * .9);
    collide(walk.pos); walk.vel.set(0, 0, 0);
  } else if (nearSwing()) { // naik: menghadap arah ayunan
    swing.riding = true;
    walk.yaw = Math.atan2(-swing.dir.x, -swing.dir.z); walk.pitch = .05;
  }
  // petunjuk singkat sesuai keadaan (berjalan / berayun)
  const hint = $('walkHint');
  setWalkHint();
  hint.classList.remove('hide'); clearTimeout(startWalk.t); startWalk.t = setTimeout(() => hint.classList.add('hide'), 7000);
}

// bunyi langkah: desir rumput atau langkah empuk di tanah (lebih "basah" setelah hujan)
function footstep(onSoil) {
  if (!audio.on || !audio.ctx) return;
  const ctx = audio.ctx, t0 = ctx.currentTime, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = audio.brown; src.playbackRate.value = onSoil ? 1.3 : 2.6;
  bp.type = 'bandpass'; bp.frequency.value = (onSoil ? 650 : 1900) * (.85 + Math.random() * .3); bp.Q.value = onSoil ? 1.2 : .7;
  const peak = (onSoil ? .5 : .32) * (walk.child ? .7 : 1);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + .015);
  g.gain.exponentialRampToValueAtTime(.001, t0 + (onSoil ? .16 : .24));
  src.connect(bp).connect(g).connect(audio.master);
  src.start(t0, Math.random() * 2); src.stop(t0 + .3);
}

export function updateWalk(dt) {
  if (!walk.on) return false;
  const k = walk.keys;
  const btn = $('walkSwing'), showBtn = swing.riding || nearSwing();
  if (btn.hidden === showBtn) btn.hidden = !showBtn;
  if (showBtn) btn.firstChild.textContent = t(swing.riding ? 'swing.off' : 'swing.on');
  if (swing.riding) {
    if (!swingVisible()) { swing.riding = false; return true; }
    // maju = mengayun (menambah tenaga searah gerakan), mundur = mengerem
    const push = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - walk.joy.y;
    swing.pump = Math.max(0, Math.min(1, push)); swing.brake = push < -.3;
    walk.eye += ((walk.child ? EYE_CHILD : EYE_ADULT) - walk.eye) * Math.min(1, dt * 4);
    riderEye(_p, walk.child);
    _q.setFromEuler(_e.set(walk.pitch, walk.yaw, 0, 'YXZ'));
    if (walk.blend < 1) {
      walk.blend = Math.min(1, walk.blend + dt / .8);
      const e = walk.blend * walk.blend * (3 - 2 * walk.blend);
      camera.position.lerpVectors(walk.from.pos, _p, e); camera.quaternion.slerpQuaternions(walk.from.q, _q, e);
    } else { camera.position.copy(_p); camera.quaternion.copy(_q); }
    return true;
  }
  let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - walk.joy.y;
  let r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + walk.joy.x;
  const len = Math.hypot(f, r); if (len > 1) { f /= len; r /= len; }
  const run = k.has('shift') || Math.hypot(walk.joy.x, walk.joy.y) > .92;
  const speed = (run ? 3.2 : 1.4) * (walk.child ? .8 : 1);
  const sy = Math.sin(walk.yaw), cy = Math.cos(walk.yaw);
  _p.set((-sy * f + cy * r) * speed, 0, (-cy * f - sy * r) * speed);
  walk.vel.lerp(_p, Math.min(1, dt * 8));
  walk.pos.addScaledVector(walk.vel, dt);
  collide(walk.pos);
  // langkah: kamera naik-turun sedikit; satu bunyi tiap langkah (±0,7 m, anak-anak lebih pendek)
  const sp = Math.hypot(walk.vel.x, walk.vel.z), stride = walk.child ? .5 : .7;
  const prev = Math.floor(walk.step);
  walk.step += sp * dt / stride;
  if (Math.floor(walk.step) !== prev && sp > .3) footstep(Math.hypot(walk.pos.x, walk.pos.z) < 5 * soil.scale.x * .75);
  const bob = Math.abs(Math.sin(walk.step * Math.PI)) * .035 * Math.min(sp / 1.4, 1.4);
  walk.eye += ((walk.child ? EYE_CHILD : EYE_ADULT) - walk.eye) * Math.min(1, dt * 4);
  _p.set(walk.pos.x, walk.eye + bob, walk.pos.z);
  _q.setFromEuler(_e.set(walk.pitch, walk.yaw, 0, 'YXZ'));
  if (walk.blend < 1) { // peralihan halus dari kamera orbit ke mata pejalan
    walk.blend = Math.min(1, walk.blend + dt / 1.3);
    const e = walk.blend * walk.blend * (3 - 2 * walk.blend);
    camera.position.lerpVectors(walk.from.pos, _p, e);
    camera.quaternion.slerpQuaternions(walk.from.q, _q, e);
  } else { camera.position.copy(_p); camera.quaternion.copy(_q); }
  return true;
}

// ----- masukan -----
const typing = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '');
addEventListener('keydown', e => {
  if (!walk.on || typing()) return;
  if (e.key === 'Escape') { stopWalk(); return; }
  if (e.key === 'e' || e.key === 'E') { toggleRide(); return; }
  const key = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) {
    walk.keys.add(key); e.preventDefault();
  }
});
addEventListener('keyup', e => walk.keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => walk.keys.clear());
// menoleh: seret di layar (mouse atau jari)
let look = null;
canvas.addEventListener('pointerdown', e => { if (walk.on && !look) look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
addEventListener('pointermove', e => {
  if (!look || e.pointerId !== look.id) return;
  const s = e.pointerType === 'touch' ? .0065 : .0042;
  walk.yaw -= (e.clientX - look.x) * s;
  walk.pitch = THREE.MathUtils.clamp(walk.pitch - (e.clientY - look.y) * s, -1.2, 1.35);
  look.x = e.clientX; look.y = e.clientY;
});
const endLook = e => { if (look && e.pointerId === look.id) look = null; };
addEventListener('pointerup', endLook); addEventListener('pointercancel', endLook);
// joystick (layar sentuh)
const joy = $('joy'), knob = joy.querySelector('.joy-knob');
let joyId = null;
function resetJoy() { joyId = null; walk.joy.x = walk.joy.y = 0; knob.style.transform = ''; }
function moveJoy(e) {
  const b = joy.getBoundingClientRect(), R = b.width / 2;
  let x = e.clientX - (b.left + R), y = e.clientY - (b.top + R);
  const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
  knob.style.transform = `translate(${x}px, ${y}px)`;
  walk.joy.x = x / R; walk.joy.y = y / R;
}
joy.addEventListener('pointerdown', e => {
  joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch {}
  moveJoy(e); e.preventDefault();
});
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
joy.addEventListener('pointerup', e => { if (e.pointerId === joyId) resetJoy(); });
joy.addEventListener('pointercancel', resetJoy);

$('btnWalk').onclick = startWalk;
$('walkExit').onclick = stopWalk;
$('walkEye').onclick = () => setChildEye(!walk.child);
$('walkSwing').onclick = toggleRide;
