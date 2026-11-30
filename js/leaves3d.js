// Daun majemuk 3D untuk tampilan dekat (LOD: hanya daun di sekitar kamera).
import * as THREE from 'three';
import { S, TAU, V3, camera, isMobile, mulberry32, scene, treeGroup } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { DRY_GLSL, seasonU, timeU } from './ground.js';
import { addTreeWind } from './wind.js';
import {
  FL_FAR, FL_NEAR, LEAF3D_FAR, LEAF3D_MAX, LEAF3D_NEAR, LEAF3D_RADIUS, addTranslucency, flower3DMat, flowerGeo, flowerMats,
  foliageU, leafU, swayShader
} from './foliage.js';

// ---------- Daun 3D (untuk tampilan dekat) ----------
// Daun flamboyan majemuk menyirip ganda: tangkai utama (rakis) dengan ±9 pasang sirip (pina),
// tiap sirip berisi belasan pasang anak daun kecil. Satu instance = satu gugus berisi 3 daun,
// disusun persis seperti gambar pada bidang daun datar, sehingga bisa memakai matrix yang sama.
// Tiap sirip dibuat sebagai pita melengkung yang terlipat membentuk huruf V (anak daun sedikit
// terangkat); bentuk anak daun berasal dari alpha tekstur.
export function pinnaTexture() {
  const W = 256, H = 64, [c, g] = makeCanvas(W, H), rnd = mulberry32(31);
  g.strokeStyle = '#4b7a26'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(0, 32); g.lineTo(W, 32); g.stroke();                 // tangkai sirip (juga dipakai rakis)
  // anak daun lonjong mencuat ke samping dari tangkai sirip, rapat berpasangan, sedikit condong ke ujung
  const n = 19;
  for (let k = 0; k < n; k++) {
    const x = 9 + k * (W - 16) / n, sz = 1 - (k / n) * .4;
    for (const s of [-1, 1]) {
      const cy = 32 + s * 15 * sz, tilt = s * .28;
      g.fillStyle = `hsl(${86 + rnd() * 22},${44 + rnd() * 20}%,${26 + rnd() * 16}%)`;
      g.beginPath(); g.ellipse(x + 2 * sz, cy, 4.6 * sz, 14 * sz, tilt, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(35,65,18,.35)'; g.lineWidth = .7;               // tulang anak daun
      g.beginPath(); g.moveTo(x, 32 + s * 3); g.lineTo(x + 2 * sz + Math.sin(tilt) * 12 * sz, 32 + s * 27 * sz); g.stroke();
    }
  }
  return canvasTex(c);
}
export function leaf3DGeometry(seed) {
  const rnd = mulberry32(seed), pos = [], uv = [], idx = [];
  const strip = rows => { // baris-baris titik → pita segitiga
    const base = pos.length / 3, k = rows[0].length;
    rows.forEach(r => r.forEach(v => { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); }));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < k - 1; j++) {
      const a = base + i * k + j, b = a + k; idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  for (let f = 0; f < 3; f++) {
    // sama seperti drawFern di leafTexture: pangkal di bawah bidang, panjang 0,74–0,9, miring ±0,35 rad
    const ang = (rnd() - .5) * .7, L = (190 + rnd() * 40) / 256, bx = (rnd() - .5) * 70 / 256;
    const dx = Math.sin(ang), dy = Math.cos(ang), sx0 = dy, sy0 = -dx;
    const rach = t => [bx + dx * L * t + sx0 * .015 * Math.sin(t * 3), -.477 + dy * L * t + sy0 * .015 * Math.sin(t * 3),
      .09 * Math.sin(Math.PI * t) - .05 * t * t];                               // melengkung keluar bidang lalu merunduk
    const rows = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, p = rach(t), w = .0045 * (1 - t * .6);
      rows.push([[p[0] - sx0 * w, p[1] - sy0 * w, p[2], t, .48], [p[0] + sx0 * w, p[1] + sy0 * w, p[2], t, .52]]);
    }
    strip(rows);
    for (let i = 1; i <= 9; i++) {
      const t = i / 10, P = rach(t), P2 = rach(t + .01);
      let tx = P2[0] - P[0], ty = P2[1] - P[1]; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
      const pl = L * .27 * (1 - t * .55), hw = pl * .16;
      for (const s of [-1, 1]) {
        const a = s * (1.05 + (rnd() - .5) * .25);
        const ax = tx * Math.cos(a) - ty * Math.sin(a), ay = tx * Math.sin(a) + ty * Math.cos(a);
        const px = -ay, py = ax, fold = .38 + rnd() * .15, twist = (rnd() - .5) * .3;
        const prow = [];
        for (let k = 0; k <= 3; k++) {
          const u = k / 3, cx = P[0] + ax * pl * u, cy = P[1] + ay * pl * u, cz = P[2] - .1 * u * u * pl;
          const row = [];
          for (const w of [-1, 0, 1]) row.push([cx + px * w * hw, cy + py * w * hw,
            cz + Math.abs(w) * hw * fold + w * hw * twist * u, u, .5 + w * .5]);
          prow.push(row);
        }
        strip(prow);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export const leaf3DMat = new THREE.MeshStandardMaterial({ map: pinnaTexture(), alphaTest: .5, side: THREE.DoubleSide, roughness: .72 });
leaf3DMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, { uTime: timeU, uCenter: foliageU.uCenter, uAxes: foliageU.uAxes, uDry: seasonU.uDry });
  sh.vertexShader = 'uniform float uTime; uniform vec3 uCenter; uniform vec3 uAxes; varying float vRnd;\n' + sh.vertexShader
    .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      { vec3 ip = instanceMatrix[3].xyz; vec3 fn = normalize((ip - uCenter) / (uAxes * uAxes));
        transformedNormal = normalize(mix(normalize(transformedNormal), normalize(normalMatrix * fn), .35)); }`)
    // goyangan angin & angka acak per daun: sama persis dengan daun datar agar pergantiannya tak terlihat
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x*.35 + ip.z*.27 + ip.y*.5;
        float amp = (.6 + .4 * sin(uTime*.4 + ip.x*.05)) * (.4 + 1.3 * uWindStr);
        transformed.x += sin(uTime*(1.7 + uWindStr) + ph) * .06 * amp;
        transformed.z += cos(uTime*(1.3 + uWindStr) + ph*1.3) * .05 * amp;
        vRnd = fract(sin(dot(ip, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        // kebalikan daun datar di posisi yang sama: angka acak & jarak sama, jadi tepat saling menggantikan
        float dC = distance(cameraPosition, (modelMatrix * vec4(ip, 1.)).xyz);
        transformed *= 1. - smoothstep(vRnd - .08, vRnd + .08, smoothstep(${LEAF3D_NEAR.toFixed(2)}, ${LEAF3D_FAR.toFixed(2)}, dC)); }`);
  sh.fragmentShader = 'uniform float uDry; varying float vRnd;\n' + DRY_GLSL + sh.fragmentShader
    .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = dryColor(diffuseColor.rgb, uDry * (.35 + .65 * vRnd));');
  addTranslucency(sh, .32);
  addTreeWind(sh, 'instance', false);
};
export const leaf3DGeo = leaf3DGeometry(5);
leaf3DGeo.setAttribute('aSun', new THREE.InstancedBufferAttribute(new Float32Array(LEAF3D_MAX).fill(1), 1));
leaf3DGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(LEAF3D_MAX * 2), 2)); // selalu tampil
export const leaf3D = new THREE.InstancedMesh(leaf3DGeo, leaf3DMat, LEAF3D_MAX);
leaf3D.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LEAF3D_MAX * 3).fill(1), 3);
leaf3D.count = 0;
leaf3D.frustumCulled = false;
leaf3D.receiveShadow = true;
leaf3D.userData.role = 'leaf';
scene.add(leaf3D);

// Daun 3D hanya untuk pohon dewasa (saat tumbuh, daun datar & ukurannya terus berubah) dan bila
// pengaturan kualitas mengizinkan. Saat mati, daun datar juga tidak memudar di dekat kamera.
export function syncLeaf3D() {
  const on = S.leaf3DLimit > 0 && S.age >= .999;
  if (on === leaf3D.visible && on === leafU.uLeaf3D.value > .5) return;
  leafU.uLeaf3D.value = on ? 1 : 0; leafU.uFlower3D.value = on ? 1 : 0;
  leaf3D.visible = on; flowerLod.visible = on;
  S.leaf3DDirty = true;
}

// ---------- Bunga 3D pengganti gugus bunga datar (tampilan dekat) ----------
// Tiap gambar gugus bunga datar tahu letak & ukuran bunga-bunganya (textures.js). Saat kamera mendekat,
// gugus datar mengecil dan di tempatnya muncul bunga 3D satu per satu di posisi bunga pada gambar itu,
// menghadap arah yang sama. Angka acak per gugus sama di kedua sisi, jadi tepat saling menggantikan.
// Jumlahnya dibatasi (terdekat dulu); gugus di luar batas tetap datar (uFlowerCut).
export const FLOWER_LOD_MAX = isMobile ? 3000 : 24000;
const flowerLodMat = new THREE.MeshStandardMaterial({ map: flower3DMat.map, alphaTest: .5, side: THREE.DoubleSide, roughness: .55 });
flowerLodMat.onBeforeCompile = sh => {
  sh.vertexShader = 'attribute vec3 aCluster;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float rnd = fract(sin(dot(aCluster, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float dC = distance(cameraPosition, aCluster);
      transformed *= 1. - smoothstep(rnd - .08, rnd + .08, smoothstep(${FL_NEAR.toFixed(2)}, ${FL_FAR.toFixed(2)}, dC)); }`);
  swayShader(sh, .35, .55);
};
const flowerLodGeo = flowerGeo.clone();
flowerLodGeo.setAttribute('aSun', new THREE.InstancedBufferAttribute(new Float32Array(FLOWER_LOD_MAX).fill(1), 1));
flowerLodGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(FLOWER_LOD_MAX * 2), 2));
flowerLodGeo.setAttribute('aCluster', new THREE.InstancedBufferAttribute(new Float32Array(FLOWER_LOD_MAX * 3), 3));
export const flowerLod = new THREE.InstancedMesh(flowerLodGeo, flowerLodMat, FLOWER_LOD_MAX);
flowerLod.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLOWER_LOD_MAX * 3).fill(1), 3);
flowerLod.count = 0;
flowerLod.frustumCulled = false;
flowerLod.receiveShadow = true;
flowerLod.userData.role = 'flower';
scene.add(flowerLod);
// matriks lokal tiap bunga di dalam bidang gugus: digeser ke posisinya, menghadap +Z bidang, diputar acak
const flowerLayouts = new Map();
function layoutFor(tex) {
  if (flowerLayouts.has(tex)) return flowerLayouts.get(tex);
  const rnd = mulberry32(77), X = new THREE.Matrix4(), Y = new THREE.Matrix4(), Z = new THREE.Matrix4();
  const list = (tex.userData.flowers || []).map(f => {
    const s = f.r * 1.05;
    return new THREE.Matrix4().makeTranslation(f.x, f.y, .02 + rnd() * .03)
      .multiply(Z.makeRotationZ((rnd() - .5) * .5)).multiply(X.makeRotationX(Math.PI / 2 + (rnd() - .5) * .5))
      .multiply(Y.makeRotationY(f.rot)).multiply(new THREE.Matrix4().makeScale(s, s, s));
  });
  flowerLayouts.set(tex, list);
  return list;
}
// Matriks bunga 3D tiap gugus dihitung sekali per mesh (gugus tidak berpindah; goyangan angin di shader),
// jadi saat kamera bergerak cukup menyalin data gugus terdekat.
const flowerCache = new WeakMap(), _m = new THREE.Matrix4(), _mm = new THREE.Matrix4();
function clusterFlowers(o) {
  let c = flowerCache.get(o);
  if (c) return c;
  const lay = layoutFor(o.material.map), K = lay.length, total = o.userData.total ?? o.count;
  const mats = new Float32Array(total * K * 16), a = o.instanceMatrix.array;
  for (let i = 0; i < total; i++) {
    _m.fromArray(a, i * 16);
    for (let k = 0; k < K; k++) _mm.multiplyMatrices(_m, lay[k]).toArray(mats, (i * K + k) * 16);
  }
  c = { K, mats };
  flowerCache.set(o, c);
  return c;
}
const _fCand = [], _lastFlowerCam = new V3(1e9, 0, 0);
function updateNearFlowers(cp, dirty) {
  // cukup diperbarui tiap kamera bergeser ±0,6 m: pergantian datar ↔ 3D sendiri dihitung di shader tiap frame
  if (!dirty && cp.distanceToSquared(_lastFlowerCam) < .36) return;
  _lastFlowerCam.copy(cp);
  flowerLod.count = 0;
  leafU.uFlowerCut.value = 1e4;
  if (leafU.uFlower3D.value < .5) return;
  const budget = Math.min(FLOWER_LOD_MAX, Math.round(S.leaf3DLimit * 9.6)); // kualitas tinggi ±24.000, sedang ±11.500
  const R2 = (FL_FAR + .8) * (FL_FAR + .8);
  _fCand.length = 0;
  for (const o of treeGroup.children) {
    if (o.userData.role !== 'flower' || !o.count || !flowerMats.includes(o.material)) continue;
    const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const dx = a[i * 16 + 12] - cp.x, dy = a[i * 16 + 13] - cp.y, dz = a[i * 16 + 14] - cp.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < R2) _fCand.push([d2, o, i]);
    }
  }
  _fCand.sort((p, q) => p[0] - q[0]);
  const M = flowerLod.instanceMatrix.array, C = flowerLod.instanceColor.array;
  const SUN = flowerLodGeo.attributes.aSun.array, CL = flowerLodGeo.attributes.aCluster.array;
  let n = 0;
  for (const [d2, o, i] of _fCand) {
    const { K, mats } = clusterFlowers(o);
    if (n + K > budget) { leafU.uFlowerCut.value = Math.sqrt(d2) - .01; break; } // sisanya tetap datar
    M.set(mats.subarray(i * K * 16, (i + 1) * K * 16), n * 16);
    const a = o.instanceMatrix.array, ci = o.instanceColor.array, sun = o.geometry.attributes.aSun.array[i];
    for (let k = 0; k < K; k++, n++) {
      C[n * 3] = ci[i * 3]; C[n * 3 + 1] = ci[i * 3 + 1]; C[n * 3 + 2] = ci[i * 3 + 2];
      SUN[n] = sun;
      CL[n * 3] = a[i * 16 + 12]; CL[n * 3 + 1] = a[i * 16 + 13]; CL[n * 3 + 2] = a[i * 16 + 14];
    }
  }
  flowerLod.count = n;
  flowerLod.instanceMatrix.needsUpdate = true; flowerLod.instanceColor.needsUpdate = true;
  flowerLodGeo.attributes.aSun.needsUpdate = true; flowerLodGeo.attributes.aCluster.needsUpdate = true;
}

// Tiap kali kamera bergerak: kumpulkan daun datar (yang sedang tampil) dalam radius LEAF3D_RADIUS,
// salin matrix, warna (sudah termasuk bayangan tajuk) dan nilai cahaya tembusnya ke daun 3D.
// Bila terlalu banyak, yang terdekat didahulukan.
export const _lastLeafCam = new V3(1e9, 0, 0);
export const _cand = [];
export function updateNearLeaves() {
  const cp = camera.position;
  if (!S.leaf3DDirty && cp.distanceToSquared(_lastLeafCam) < .01) return;
  const dirty = S.leaf3DDirty;
  S.leaf3DDirty = false; _lastLeafCam.copy(cp);
  updateNearFlowers(cp, dirty);
  _cand.length = 0;
  if (leafU.uLeaf3D.value < .5) { leaf3D.count = 0; return; } // dimatikan oleh pengaturan kualitas
  const R2 = LEAF3D_RADIUS * LEAF3D_RADIUS;
  for (const o of treeGroup.children) {
    const role = o.userData.role;
    if ((role !== 'leaf' && role !== 'leafFill') || !o.count) continue;
    const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const dx = a[i * 16 + 12] - cp.x, dy = a[i * 16 + 13] - cp.y, dz = a[i * 16 + 14] - cp.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < R2) _cand.push([d2, o, i]);
    }
  }
  if (_cand.length > S.leaf3DLimit) { _cand.sort((p, q) => p[0] - q[0]); _cand.length = S.leaf3DLimit; }
  const M = leaf3D.instanceMatrix.array, C = leaf3D.instanceColor.array, SUN = leaf3DGeo.attributes.aSun.array;
  _cand.forEach(([, o, i], j) => {
    M.set(o.instanceMatrix.array.subarray(i * 16, i * 16 + 16), j * 16);
    C.set(o.instanceColor.array.subarray(i * 3, i * 3 + 3), j * 3);
    SUN[j] = o.geometry.attributes.aSun.array[i];
  });
  leaf3D.count = _cand.length;
  leaf3D.instanceMatrix.needsUpdate = true;
  leaf3D.instanceColor.needsUpdate = true;
  leaf3DGeo.attributes.aSun.needsUpdate = true;
}
