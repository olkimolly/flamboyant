// Antarmuka: tombol bar utama, panel pengaturan, panel info & kartu info, keadaan di URL.
import * as THREE from 'three';
import { $, S, camera, canvas, controls, isMobile, pickables, setOn, showToast, timeIn, timeOut, treeGroup } from './core.js';
import { WEATHER, setTime, timeLabel } from './sky.js';
import { i18n, onLang, t } from './i18n.js';
import { ground } from './ground.js';
import { windU } from './wind.js';
import { flowerLod, leaf3D } from './leaves3d.js';
import { fallMesh } from './petals.js';
import { applySeason, buildTree, grown, setSeasonUI } from './tree.js';
import { birds, butterflies } from './creatures.js';
import { setTimelapse, setWeather, timelapse } from './weather.js';
import { audio, setSound } from './audio.js';
import { resetCamera } from './camera.js';
import { growth, seedMeshes, setAge, setGrowing, stageOf } from './growth.js';

// ---------- UI ----------
export const setRotate = on => { controls.autoRotate = on; setOn($('btnRotate'), on); };
$('btnRotate').onclick = () => { setRotate(!controls.autoRotate); saveState(); };
$('speed').oninput = e => { controls.autoRotateSpeed = +e.target.value; saveState(); };
export let petalsOn = true;
$('btnPetals').onclick = e => { petalsOn = !petalsOn; fallMesh.visible = petalsOn; setOn(e.currentTarget, petalsOn); };
timeIn.oninput = () => { setTime(+timeIn.value); timeOut.textContent = timeLabel(+timeIn.value); saveState(); };
export const windLabel = w => t(w < .12 ? 'wind.calm' : w < .4 ? 'wind.breeze' : w < .72 ? 'wind.strong' : 'wind.storm');
export const setWind = w => { windU.uWindStr.value = w; $('wind').value = w; $('windOut').textContent = windLabel(w); };
$('wind').oninput = e => { setWind(+e.target.value); saveState(); };
document.querySelectorAll('[data-season]').forEach(b => b.onclick = () => {
  setSeasonUI(b.dataset.season);
  applySeason(b.dataset.season);
  saveState();
});
$('btnNew').onclick = () => { S.treeSeed = Math.floor(Math.random() * 1e9); buildTree(S.treeSeed); resetCamera(true); saveState(); };
$('btnReset').onclick = () => resetCamera(true);
$('btnSound').onclick = () => setSound(!audio.on);
$('vol').oninput = e => {
  audio.vol = +e.target.value;
  if (audio.on) audio.master.gain.setTargetAtTime(audio.vol, audio.ctx.currentTime, .1);
};
$('btnLife').onclick = e => { S.creaturesOn = !S.creaturesOn; setOn(e.currentTarget, S.creaturesOn); };
document.querySelectorAll('[data-weather]').forEach(b => b.onclick = () => { setWeather(b.dataset.weather); saveState(); });
$('btnPlay').onclick = () => { setTimelapse(!timelapse.on); if (!timelapse.on) saveState(); };
$('tlMode').onchange = e => { timelapse.mode = e.target.value; if (!timelapse.on) setTimelapse(true); };
export const tlLabel = v => v >= 1 ? t('tl.fast', { v: +v.toFixed(1) }) : t('tl.slow', { v: +(1 / v).toFixed(1) });
$('tlSpeed').oninput = e => { timelapse.hoursPerSec = +e.target.value; $('tlOut').textContent = tlLabel(timelapse.hoursPerSec); };
// usia pohon: slider (geser = berhenti tumbuh otomatis) dan tombol Tumbuhkan
export function updateAgeUI() {
  const st = stageOf(S.age);
  $('age').value = S.age; $('ageOut').textContent = st[1]; $('ageOut').title = st[2];
}
$('age').oninput = e => { if (growth.playing) setGrowing(false); setAge(+e.target.value, true); updateAgeUI(); saveState(); };
$('age').onchange = () => { growth.lightAt = 0; };  // lepas slider → cahaya tajuk langsung dihitung ulang
$('btnGrow').onclick = () => {
  setGrowing(!growth.playing);
  if (growth.playing) showToast(t('toast.grow'));
};
growth.onTick = updateAgeUI;
growth.onChange = on => {
  setOn($('btnGrow'), on);
  $('btnGrow').setAttribute('aria-label', t(on ? 'grow.pause' : 'grow.start'));
  if (!on) saveState();
};
export const hint = $('hint');
if (isMobile) { // petunjuk untuk layar sentuh, hilang sendiri setelah beberapa detik
  hint.textContent = t('hint.touch');
  setTimeout(() => hint.classList.add('hide'), 9000);
}
controls.addEventListener('start', () => hint.classList.add('hide'), { once: true });
// Slider di layar sentuh digambar sendiri (jempol besar); bagian yang sudah terisi diwarnai lewat --fill.
// Nilai slider juga bisa berubah dari kode (time-lapse, pertumbuhan), jadi disinkronkan berkala.
export function syncRanges() {
  for (const el of document.querySelectorAll('input[type=range]'))
    el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%');
}
if (matchMedia('(pointer: coarse)').matches) { syncRanges(); addEventListener('input', syncRanges); setInterval(syncRanges, 300); }
// di HP, judul disembunyikan selama panel pengaturan/info terbuka (keduanya hampir setinggi layar)
const syncSheet = () => document.body.classList.toggle('sheet-open', !$('panel').hidden || !$('info').hidden);
const barTop = () => { // bar disembunyikan saat jalan-jalan → pakai posisi cadangan di atas joystick
  const r = document.querySelector('.bar').getBoundingClientRect();
  return r.height ? r.top : innerHeight - (S.walking ? 170 : 20);
};

// panel pengaturan: buka/tutup lewat tombol, tombol ×, Esc, atau klik di luar panel
export const panel = $('panel'), btnSettings = $('btnSettings');
export const placePanel = () => { // selalu tepat di atas bar utama, berapa pun tinggi bar (bisa 1–3 baris)
  const top = barTop();
  panel.style.bottom = (innerHeight - top + 10) + 'px';
  panel.style.maxHeight = Math.max(160, top - 20) + 'px'; // sisanya digulir di dalam panel
};
addEventListener('resize', () => { if (!panel.hidden) placePanel(); });
export function setPanel(open) {
  if (open) { setInfo(false); placePanel(); }
  panel.hidden = !open;
  syncSheet();
  btnSettings.setAttribute('aria-expanded', open);
  btnSettings.classList.toggle('on', open);
  if (open) panel.querySelector('input, select, button:not(.x)')?.focus({ preventScroll: true });
}
btnSettings.onclick = () => setPanel(panel.hidden);
$('btnClose').onclick = () => { setPanel(false); btnSettings.focus(); };
addEventListener('pointerdown', e => {
  if (!panel.hidden && !panel.contains(e.target) && !btnSettings.contains(e.target)) setPanel(false);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { setPanel(false); btnSettings.focus(); } });

// ---------- Info edukasi ----------
export const info = $('info'), btnInfo = $('btnInfo');
export function placeInfo() { // di layar lebar: kolom kiri di atas bar; di HP: lembar di atas bar
  const barTop = document.querySelector('.bar').getBoundingClientRect().top;
  if (innerWidth <= 680) { info.style.top = ''; info.style.bottom = (innerHeight - barTop + 10) + 'px'; info.style.maxHeight = Math.min(innerHeight * .62, barTop - 20) + 'px'; }
  else { // layar pendek (HP mendatar): mulai dari atas, menutupi judul
    const top = innerHeight < 500 ? 10 : 100;
    info.style.top = top + 'px'; info.style.bottom = 'auto'; info.style.maxHeight = Math.max(140, barTop - top - 12) + 'px';
  }
}
addEventListener('resize', () => { if (!info.hidden) placeInfo(); });
export function showSection(id) {
  const s = $(id); if (!s) return;
  s.scrollIntoView({ block: 'start', behavior: 'smooth' });
  s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash');
}
export function setInfo(open, sectionId) {
  if (open) { setPanel(false); placeInfo(); }
  info.hidden = !open;
  syncSheet();
  btnInfo.setAttribute('aria-expanded', open);
  btnInfo.classList.toggle('on', open);
  if (open && sectionId) requestAnimationFrame(() => showSection(sectionId));
}
btnInfo.onclick = () => setInfo(info.hidden);
// tombol Info ada di dalam panel pengaturan (yang tertutup saat info dibuka), jadi fokus kembali ke tombol Pengaturan
$('btnInfoClose').onclick = () => { setInfo(false); btnSettings.focus(); };
// daftar isi menggulir di dalam panel saja (tanpa mengubah # di URL yang menyimpan keadaan tampilan)
info.querySelectorAll('.toc a').forEach(a => a.onclick = e => { e.preventDefault(); showSection(a.getAttribute('href').slice(1)); });

// Klik (bukan seret) pada bagian pohon → kartu info singkat di dekat kursor.
// [bagian di panel info] — judul & teks kartu ada di i18n.js (part.<kunci> & part.<kunci>.d)
export const PART_INFO = {
  flower: 'i-bunga', bud: 'i-bunga', leaf: 'i-daun', leafDry: 'i-musim', pod: 'i-polong', seed: 'i-tumbuh', cotyledon: 'i-tumbuh',
  bark: 'i-batang', ground: 'i-bunga', groundDry: 'i-musim', groundFlower: 'i-bunga', butterfly: 'i-satwa', swing: 'i-kenangan', bird: 'i-satwa',
};
export const ROLE_KEY = r => r === 'leafFill' || r === 'leafYoung' ? 'leaf' : r === 'podExtra' ? 'pod' : r;
export const card = $('card');
export let cardSection = null, rotateBeforeCard = null;
export function hideCard() {
  if (card.hidden) return;
  card.hidden = true;
  if (rotateBeforeCard !== null) { setRotate(rotateBeforeCard); rotateBeforeCard = null; }
}
export function showCard(role, x, y) {
  let key = ROLE_KEY(role);
  if (S.season === 'dry' && (key === 'leaf' || key === 'ground')) key += 'Dry';
  if (!PART_INFO[key]) { hideCard(); return; }
  $('cardTitle').textContent = t('part.' + key); $('cardText').textContent = t('part.' + key + '.d'); cardSection = PART_INFO[key];
  card.hidden = false;
  card.style.left = Math.min(Math.max(12, x + 16), innerWidth - card.offsetWidth - 12) + 'px';
  card.style.top = Math.min(Math.max(12, y + 16), innerHeight - card.offsetHeight - 12) + 'px';
  if (innerWidth <= 680) card.style.bottom = (innerHeight - barTop() + 10) + 'px'; // HP: lembar tepat di atas bar
  if (rotateBeforeCard === null) { rotateBeforeCard = controls.autoRotate; setRotate(false); } // tahan putaran agar mudah dibaca
}
$('cardClose').onclick = hideCard;
$('cardMore').onclick = () => { const s = cardSection; hideCard(); setInfo(true, s); };
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!card.hidden) hideCard();
  else if (!info.hidden) { setInfo(false); btnSettings.focus(); }
});
export const raycaster = new THREE.Raycaster(), _ndc = new THREE.Vector2();
export let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), quick = performance.now() - downAt.t < 450;
  downAt = null;
  if (moved < 6 && quick) pickAt(e.clientX, e.clientY);
});
export function pickAt(x, y) {
  if (S.touring) return;
  _ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  raycaster.setFromCamera(_ndc, camera);
  for (const o of [leaf3D, flowerLod, butterflies, birds]) o.boundingSphere = null; // objek bergerak: batasnya dihitung ulang
  const objs = [...treeGroup.children, ...seedMeshes, ...pickables, leaf3D, flowerLod, butterflies, birds]
    .filter(o => o.visible && o.userData.role && (!o.isInstancedMesh || o.count > 0));
  // bagian pohon yang belum tumbuh (pohon muda) tidak tampil, jadi juga tidak bisa diklik
  const hit = raycaster.intersectObjects(objs, false).find(h => {
    const o = h.object;
    if (o.parent !== treeGroup) return true;
    if (h.instanceId !== undefined) return grown(o, h.instanceId);
    const L = o.geometry.attributes.aLife;
    return !L || !h.face || S.age >= L.getX(h.face.a) + L.getY(h.face.a) * .5;
  });
  if (hit) showCard(hit.object.userData.role, x, y); else hideCard();
}

// ---------- Keadaan di URL ----------
// Waktu, musim, angin, kualitas, pohon (seed), putar otomatis & sudut kamera disimpan di bagian #
// alamat halaman: muat ulang halaman atau bagikan tautan → tampilan yang sama persis.
export const r2 = v => Math.round(v * 100) / 100;
export function stateString(withCamera = true) {
  const p = new URLSearchParams();
  p.set('t', r2(+timeIn.value)); p.set('s', S.season); p.set('w', r2(windU.uWindStr.value));
  p.set('q', S.qualityMode); p.set('pohon', S.treeSeed);
  if (S.age < 1) p.set('usia', Math.round(S.age * 1000) / 1000);
  if (S.swingOn) p.set('ayunan', 1);
  if (i18n.lang !== 'en') p.set('lang', i18n.lang);
  p.set('putar', controls.autoRotate ? 1 : 0); p.set('v', r2(controls.autoRotateSpeed)); p.set('cuaca', S.weatherName);
  if (withCamera) p.set('kam', [...camera.position.toArray(), ...controls.target.toArray()].map(r2).join(','));
  return p.toString();
}
export let saveTimer = 0;
export function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => history.replaceState(null, '', '#' + stateString()), 400);
}
controls.addEventListener('end', saveState);
export function readState() {
  const p = new URLSearchParams(location.hash.slice(1)), num = (k, lo, hi) => {
    const v = parseFloat(p.get(k)); return Number.isFinite(v) && v >= lo && v <= hi ? v : null;
  };
  const kam = (p.get('kam') || '').split(',').map(Number);
  return {
    t: num('t', 0, 24), w: num('w', 0, 1), v: num('v', .2, 5),
    s: ['bloom', 'leafy', 'dry'].includes(p.get('s')) ? p.get('s') : null,
    q: ['auto', 'low', 'med', 'high'].includes(p.get('q')) ? p.get('q') : null,
    seed: num('pohon', 0, 1e9), usia: num('usia', 0, 1), ayunan: p.get('ayunan') === '1', putar: p.has('putar') ? p.get('putar') === '1' : null,
    cuaca: p.get('cuaca') in WEATHER ? p.get('cuaca') : null,
    kam: kam.length === 6 && kam.every(Number.isFinite) ? kam : null,
  };
}
export async function copyLink() {
  const url = location.href.split('#')[0] + '#' + stateString();
  history.replaceState(null, '', url);
  try { await navigator.clipboard.writeText(url); showToast(t('toast.link')); }
  catch { // cadangan bila clipboard tidak diizinkan
    const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    showToast(t(ok ? 'toast.link' : 'toast.linkManual'));
  }
}
$('btnLink').onclick = copyLink;

// ganti bahasa: perbarui teks yang dibuat JavaScript, tutup kartu info, simpan ke URL
onLang(() => {
  setWind(windU.uWindStr.value);
  $('tlOut').textContent = tlLabel(timelapse.hoursPerSec);
  updateAgeUI();
  $('btnGrow').setAttribute('aria-label', t(growth.playing ? 'grow.pause' : 'grow.start'));
  if (isMobile) hint.textContent = t('hint.touch');
  hideCard();
  saveState();
});
