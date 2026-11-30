// Inti: renderer, adegan, kamera & kontrol orbit, angka acak berbenih, keadaan bersama (S), elemen DOM bersama.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;
export const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;

// ---------- Random (seeded, agar bentuk pohon bisa diulang) ----------
export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export let _rng = mulberry32(1);
export const rand = () => _rng();
export function reseed(seed) { _rng = mulberry32(seed); }
export const R = (a, b) => a + (b - a) * rand();

// ---------- Renderer, scene, kamera ----------
export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 600);

export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.autoRotate = true;
controls.autoRotateSpeed = 1;
controls.minDistance = 6;
controls.maxDistance = 60;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI * 0.495;

// ---------- Keadaan bersama ----------
// Nilai yang diubah dari beberapa bagian sekaligus dikumpulkan di satu objek S (modul ES tidak
// mengizinkan variabel hasil impor diubah langsung), plus objek adegan & elemen DOM yang dipakai bersama.
export const S = {
  envDirty: false, sunDirty: false,                            // langit/cahaya tembus perlu dihitung ulang
  weatherName: 'cerah', weatherAmt: 0, weatherTarget: 0,       // cuaca sekarang & tujuan transisi
  season: 'bloom', fallFactor: 1, treeSeed: 20241,             // musim, porsi guguran, bentuk pohon
  leaf3DLimit: 0, leaf3DDirty: true,                           // daun 3D di dekat kamera
  creaturesOn: true, postOn: true, shotPending: false, touring: false,
  qualityMode: 'auto', qualityLevel: isMobile ? 'low' : 'high',
  age: 1, treeScale: 1, viewScale: 1, growing: false, walking: false, swingOn: false,                      // pertumbuhan: 0 = kecambah … 1 = dewasa
};
// usia pohon untuk shader: tiap cabang/daun/bunga punya "waktu tumbuh" sendiri dan muncul saat uAge melewatinya
export const growU = { uAge: { value: 1 } };
export const treeGroup = new THREE.Group();
scene.add(treeGroup);
export const canopy = { r: 7, top: 7, bottom: 4 };
export const creatureSpots = { perch: [], flowers: [] };
// objek tambahan yang bisa diklik untuk kartu info (diisi modul lain, mis. ayunan)
export const pickables = [];

export const $ = id => document.getElementById(id);
export const setOn = (btn, on) => { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); };
export const timeIn = $('time'), timeOut = $('timeOut');
export function showToast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => t.classList.remove('show'), 3200);
}
