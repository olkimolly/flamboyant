// Simulasi pertumbuhan: usia pohon 0 (kecambah) → 1 (dewasa), animasi "Tumbuhkan", kamera ikut menyesuaikan.
import * as THREE from 'three';
import { S, camera, controls, growU, treeGroup } from './core.js';
import { soil } from './ground.js';
import { syncLeaf3D } from './leaves3d.js';
import { petals } from './petals.js';
import { computeCanopyLight, growthScale, treeLight, updateCounts } from './tree.js';

// ---------- Pertumbuhan ----------
// Pohon dewasa hanya dibuat sekali. Tiap cabang, daun, bunga, dan polong menyimpan "waktu tumbuh"-nya
// sendiri (lihat tree.js); shader menampilkan hanya bagian yang sudah tumbuh pada usia saat ini.
// Di sini: ukuran keseluruhan pohon, jumlah guguran, cahaya di dalam tajuk, dan kamera.
// Usia di sini adalah skala simulasi, bukan tahun: di alam, flamboyan butuh bertahun-tahun untuk dewasa.
export const STAGES = [
  [.07, 'Kecambah', 'Biji baru berkecambah: batang kecil dengan daun pertama.'],
  [.2, 'Semai', 'Bibit muda: batang ramping dengan beberapa daun majemuk.'],
  [.48, 'Pohon muda', 'Batang memanjang dan mulai bercabang; daun tumbuh di sepanjang cabang.'],
  [.85, 'Remaja', 'Tajuk payung terbentuk; bunga pertama muncul, lalu polong.'],
  [2, 'Dewasa', 'Pohon dewasa: tajuk lebar, berbunga lebat setiap musim.'],
];
export const stageOf = a => STAGES.find(s => a < s[0]);
// Seberapa besar pohon tampak (untuk kamera): ukuran keseluruhan × porsi tajuk yang sudah terbentuk.
export const viewScale = a => growthScale(a) * Math.max(.02, Math.min(1, a / .65));

// onTick: dipanggil tiap frame selama animasi; onChange(on): animasi mulai/berhenti (diisi oleh ui.js)
export const growth = { playing: false, duration: 45, lightDirty: false, lightAt: 0, onTick: null, onChange: null,
  camWant: 0, camSet: -1 };

// follow: kamera ikut mendekat/menjauh sebanding perubahan ukuran pohon, agar pohon tetap terbingkai
export function setAge(a, follow) {
  a = THREE.MathUtils.clamp(a, 0, 1);
  const prevView = S.viewScale, prevScale = S.treeScale;
  S.age = a; growU.uAge.value = a;
  S.treeScale = growthScale(a); S.viewScale = viewScale(a);
  // kelopak yang sedang melayang ikut menyesuaikan ukuran tajuk
  const k = S.treeScale / prevScale;
  if (k !== 1) for (const p of petals) if (p.y > .05) { p.x *= k; p.y *= k; p.z *= k; }
  treeGroup.scale.setScalar(S.treeScale);
  soil.scale.setScalar(Math.max(.25, S.treeScale));
  controls.minDistance = Math.max(.35, 6 * S.viewScale);
  if (follow && !S.touring && prevView > 0) {
    // Jarak "seharusnya" disimpan tanpa batas min/max, supaya saat pohon sangat kecil (jarak terbatasi)
    // lalu membesar lagi, kamera kembali ke bingkai semula — tidak ikut terlempar jauh.
    const kv = S.viewScale / prevView, off = camera.position.clone().sub(controls.target);
    const cur = off.length();
    let want = Math.abs(cur - growth.camSet) < 1e-3 ? growth.camWant : cur; // kamera digeser pengguna → mulai dari posisinya
    want *= kv;
    controls.target.multiplyScalar(kv);
    const len = THREE.MathUtils.clamp(want, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(off.setLength(len));
    growth.camWant = want; growth.camSet = len;
  }
  updateCounts();
  syncLeaf3D();
  growth.lightDirty = true;
}
export function setGrowing(on) {
  if (on && S.age >= .999) setAge(0, true); // mulai lagi dari biji
  growth.playing = on;
  S.growing = on;
  growth.onChange?.(on);
}
export function updateGrowth(dt) {
  if (growth.playing) {
    const a = Math.min(1, S.age + dt / growth.duration);
    setAge(a, true);
    growth.onTick?.();
    if (a >= 1) setGrowing(false);
  }
  // cahaya di dalam tajuk cukup berat: dihitung ulang paling sering tiap 0,35 dtk (saat animasi: 0,9 dtk)
  const now = performance.now();
  if (growth.lightDirty && now - growth.lightAt > (growth.playing ? 900 : 350)) {
    computeCanopyLight(treeLight);
    growth.lightDirty = false; growth.lightAt = now;
    S.leaf3DDirty = true;
  }
}
