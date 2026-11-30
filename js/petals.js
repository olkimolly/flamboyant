// Kelopak/daun yang sedang berjatuhan.
import * as THREE from 'three';
import { S, TAU, canopy, isMobile, scene } from './core.js';
import { rainAmount } from './sky.js';
import { windU } from './wind.js';
import { petalTex, planeGeo } from './foliage.js';

// ---------- Kelopak yang berjatuhan ----------
export const groundPetalMat = new THREE.MeshStandardMaterial({ map: petalTex, alphaTest: .5, side: THREE.DoubleSide, roughness: .8 });
export const PETALS = isMobile ? 90 : 180;
export const fallMesh = new THREE.InstancedMesh(planeGeo, new THREE.MeshStandardMaterial({ map: petalTex, alphaTest: .5, side: THREE.DoubleSide, roughness: .7 }), PETALS);
fallMesh.frustumCulled = false;
fallMesh.castShadow = true;
scene.add(fallMesh);
export const petals = Array.from({ length: PETALS }, () => ({}));
export function spawnPetal(p, initial) {
  const sc = S.treeScale; // pohon yang masih tumbuh: tajuknya lebih kecil
  const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * canopy.r * .95 * sc;
  p.x = Math.cos(a) * r; p.z = Math.sin(a) * r;
  p.y = (initial ? Math.random() * canopy.top : canopy.bottom + Math.random() * (canopy.top - canopy.bottom)) * sc;
  p.vy = .35 + Math.random() * .45; p.ph = Math.random() * TAU;
  p.rx = Math.random() * TAU; p.ry = Math.random() * TAU; p.rz = Math.random() * TAU;
  p.sx = (Math.random() - .5) * 4; p.sy = (Math.random() - .5) * 3; p.s = .1 + Math.random() * .05;
  p.rest = 0;
}
export const pd = new THREE.Object3D();
export function updatePetals(dt, t) {
  // makin kencang angin: makin banyak yang gugur, terbawa makin jauh, dan berputar makin cepat
  const w = windU.uWindStr.value, wd = windU.uWindDir.value, drift = .1 + w * 1.6, turb = .5 + w;
  const rn = rainAmount(); // hujan merontokkan lebih banyak kelopak dan menjatuhkannya lebih cepat
  fallMesh.count = Math.round(PETALS * Math.min(1, S.fallFactor * (1 + rn * .8)) * Math.min(1, .35 + .9 * w + rn * .5));
  for (let i = 0; i < PETALS; i++) {
    const p = petals[i];
    if (p.y > .05) {
      p.y -= p.vy * dt * (1 + rn * 1.6);
      p.x += (Math.sin(t * .8 + p.ph) * .35 * turb + drift * wd.x) * dt;
      p.z += (Math.cos(t * .6 + p.ph * 1.3) * .3 * turb + drift * wd.y) * dt;
      p.rx += p.sx * dt * (.6 + w * 1.5); p.ry += p.sy * dt * (.6 + w * 1.5);
    } else if ((p.rest += dt) > 3) spawnPetal(p, false);
    pd.position.set(p.x, Math.max(p.y, .05), p.z);
    pd.rotation.set(p.y > .05 ? p.rx : -Math.PI / 2, p.ry, p.rz);
    pd.scale.setScalar(p.s * Math.min(1, S.treeScale * 1.2));
    pd.updateMatrix(); fallMesh.setMatrixAt(i, pd.matrix);
  }
  fallMesh.instanceMatrix.needsUpdate = true;
}
