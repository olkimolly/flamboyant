// Simulasi pertumbuhan: usia pohon 0 (kecambah) → 1 (dewasa), animasi "Tumbuhkan", kamera ikut menyesuaikan.
import * as THREE from 'three';
import { S, TAU, camera, controls, growU, scene, treeGroup } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { soil } from './ground.js';
import { syncLeaf3D } from './leaves3d.js';
import { petals } from './petals.js';
import { computeCanopyLight, growthScale, treeLight, trunkInfo, updateCounts } from './tree.js';

// ---------- Pertumbuhan ----------
// Pohon dewasa hanya dibuat sekali. Tiap cabang, daun, bunga, dan polong menyimpan "waktu tumbuh"-nya
// sendiri (lihat tree.js); shader menampilkan hanya bagian yang sudah tumbuh pada usia saat ini.
// Di sini: ukuran keseluruhan pohon, jumlah guguran, cahaya di dalam tajuk, dan kamera.
// Usia di sini adalah skala simulasi, bukan tahun: di alam, flamboyan butuh bertahun-tahun untuk dewasa.
export const STAGES = [
  [.025, 'Biji', 'Biji keras di atas tanah. Setelah menyerap air, biji membengkak dan kulitnya merekah.'],
  [.07, 'Kecambah', 'Biji baru berkecambah: batang kecil dengan daun pertama.'],
  [.2, 'Semai', 'Bibit muda: batang ramping dengan beberapa daun majemuk.'],
  [.48, 'Pohon muda', 'Batang memanjang dan mulai bercabang; daun tumbuh di sepanjang cabang.'],
  [.85, 'Remaja', 'Tajuk payung terbentuk; bunga pertama muncul, lalu polong.'],
  [2, 'Dewasa', 'Pohon dewasa: tajuk lebar, berbunga lebat setiap musim.'],
];
export const stageOf = a => STAGES.find(s => a < s[0]);
// Seberapa besar pohon tampak (untuk kamera): ukuran keseluruhan × porsi tajuk yang sudah terbentuk.
export const viewScale = a => growthScale(a) * Math.max(.02, Math.min(1, a / .65));

// ---------- Biji ----------
// Biji flamboyan: lonjong ±2 cm, keras, cokelat belang-belang memanjang. Dibuat dari dua belahan kulit:
// belahan atas berengsel di ujung belakang dan terbuka saat biji merekah, sehingga isinya (krem) terlihat.
// Ukurannya tetap (tidak ikut skala pohon), letaknya di samping titik batang menembus tanah.
// Usia 0–0,012 membengkak, 0,012–0,04 merekah (batang muncul ±0,028), lalu membusuk & tenggelam ke tanah.
function seedTexture() {
  const [c, g] = makeCanvas(128, 64);
  g.fillStyle = '#6f4322'; g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 70; i++) { // belang memanjang (searah panjang biji = arah v tekstur)
    g.fillStyle = `rgba(${Math.random() < .55 ? '38,20,10' : '176,124,74'},${.18 + Math.random() * .35})`;
    g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 64, 1 + Math.random() * 3, 3 + Math.random() * 12, 0, 0, TAU); g.fill();
  }
  return canvasTex(c);
}
const SEED_L = .009, SEED_T = .0028, SEED_W = .0038; // setengah panjang, tebal, lebar (meter)
function seedHalf(top) {
  // bola dengan kutub di sumbu x, dibelah bidang horizontal menjadi belahan atas/bawah
  const g = new THREE.SphereGeometry(1, 28, 14, top ? 0 : Math.PI, Math.PI);
  g.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(SEED_L, SEED_T, SEED_W);
  return g;
}
const seedMat = new THREE.MeshStandardMaterial({ map: seedTexture(), roughness: .35, side: THREE.DoubleSide });
seedMat.onBeforeCompile = sh => { // bagian dalam kulit biji berwarna krem
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(.78, .7, .5);');
};
const SEED_COL = new THREE.Color(1, 1, 1), ROT_COL = new THREE.Color(.42, .36, .3);
export const seed = new THREE.Group();
const seedBottom = new THREE.Mesh(seedHalf(false), seedMat);
const lidPivot = new THREE.Object3D(), seedTop = new THREE.Mesh(seedHalf(true), seedMat);
lidPivot.position.x = -SEED_L; seedTop.position.x = SEED_L;          // engsel di ujung belakang biji
lidPivot.add(seedTop); seed.add(seedBottom, lidPivot);
for (const m of [seedBottom, seedTop]) { m.castShadow = m.receiveShadow = true; m.userData.role = 'seed'; }
export const seedMeshes = [seedBottom, seedTop];
scene.add(seed);
const ss = THREE.MathUtils.smoothstep;
export function updateSeed() {
  const a = S.age;
  seed.visible = a < .17;
  if (!seed.visible) return;
  // di samping batang: ujung depan biji (+x) menempel pada titik batang menembus tanah
  const g = trunkInfo.ground, az = Math.atan2(g.z, g.x) + 2.2;
  const dx = Math.cos(az), dz = Math.sin(az), off = SEED_L + .0025;
  seed.position.set(g.x * S.treeScale - dx * off, .01 + SEED_T * .75 - ss(a, .1, .17) * SEED_T * 2.2, g.z * S.treeScale - dz * off);
  seed.rotation.set(0, -az, .06);
  seed.scale.setScalar(1 + .14 * ss(a, 0, .012));                    // membengkak setelah menyerap air
  lidPivot.rotation.z = ss(a, .012, .04) * 1.15 + ss(a, .04, .12) * .5; // kulit merekah lalu terbuka lebar
  seedMat.color.copy(SEED_COL).lerp(ROT_COL, ss(a, .06, .15));       // kulit yang tertinggal membusuk
}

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
  controls.minDistance = Math.max(.1, 6 * S.viewScale);
  // biji & kecambah boleh dilihat dari sangat dekat: bidang potong depan kamera diperkecil sementara
  const near = S.viewScale < .03 ? .015 : .1;
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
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
  updateSeed();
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
  if (seed.visible) updateSeed(); // (posisinya ikut batang, juga setelah "Pohon baru")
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
