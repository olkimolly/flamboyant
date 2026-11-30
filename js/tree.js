// Pembentukan pohon prosedural (batang, cabang, tajuk, polong, guguran di tanah), cahaya di dalam tajuk, dan musim.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { R, S, TAU, V3, canopy, creatureSpots, isMobile, mulberry32, rand, reseed, setOn, treeGroup } from './core.js';
import { lightU } from './sky.js';
import { ground, seasonU } from './ground.js';
import { windDepthMaterial } from './wind.js';
import {
  barkMat, budGeo, budMat, cotyledonGeo, cotyledonMat, flower3DMat, flowerGeo, flowerMats, foliageU, groundFlowerMat, leafMats,
  litterTex, petalTex, planeGeo, podGeos, podMat, podTwigGeo, podTwigMat, rotateAway, tubeGeo
} from './foliage.js';
import { fallMesh, groundPetalMat, pd, petals, spawnPetal } from './petals.js';

// ---------- Cahaya di dalam tajuk ----------
// Kepadatan daun & bunga dicatat di grid 3D (sel 0,5 m). Dari grid itu, untuk tiap instance dihitung:
//  - ambient occlusion: seberapa tertutup dari langit (dikalikan ke warna instance → bagian dalam lebih gelap)
//  - aSun: seberapa banyak sinar matahari tersisa setelah menembus tajuk (untuk efek cahaya tembus)
export let canopyLight = null;
export function canopyMarch(x, y, z, d, steps) {
  const L = canopyLight; let tau = 0;
  for (let s = 1; s <= steps; s++) {
    const c = L.cell(x + d[0] * s * L.cs, y + d[1] * s * L.cs, z + d[2] * s * L.cs);
    if (c >= 0) tau += L.grid[c];
  }
  return tau;
}
// Instance yang belum tumbuh (atau sudah gugur) pada usia pohon saat ini tidak ikut menaungi.
export function grown(mesh, i) {
  const L = mesh.userData.life; if (!L) return true;
  const b = L[i * 2], d = L[i * 2 + 1];
  return S.age >= b + .025 && !(d > 0 && S.age > d + .03);
}
export function computeCanopyLight(meshes) {
  const cs = .5, ext = canopy.r + 1.5, nx = Math.ceil(ext * 2 / cs), ny = Math.ceil((canopy.top + 2) / cs);
  const grid = new Float32Array(nx * ny * nx);
  const cell = (x, y, z) => {
    const i = Math.floor((x + ext) / cs), j = Math.floor(y / cs), k = Math.floor((z + ext) / cs);
    return (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nx) ? -1 : (j * nx + k) * nx + i;
  };
  for (const { mesh, weight } of meshes) {
    if (!weight) continue;
    const a = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      if (!grown(mesh, i)) continue;
      const o = i * 16, s2 = a[o] * a[o] + a[o + 1] * a[o + 1] + a[o + 2] * a[o + 2];
      const c = cell(a[o + 12], a[o + 13], a[o + 14]);
      if (c >= 0) grid[c] += weight * s2;
    }
  }
  canopyLight = { meshes, grid, cell, cs };

  const dirs = [[0, 1, 0], [.766, .643, 0], [-.766, .643, 0], [0, .643, .766], [0, .643, -.766]];
  const col = new THREE.Color();
  for (const { mesh } of meshes) {
    const a = mesh.instanceMatrix.array;
    if (mesh.userData.base) mesh.instanceColor.array.set(mesh.userData.base); // mulai dari warna asli
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16; let ao = 0;
      for (const d of dirs) ao += Math.exp(-canopyMarch(a[o + 12], a[o + 13], a[o + 14], d, 6));
      ao /= dirs.length;
      mesh.getColorAt(i, col); mesh.setColorAt(i, col.multiplyScalar(.28 + .72 * ao));
    }
    mesh.instanceColor.needsUpdate = true;
  }
  updateSunLight();
}
export function updateSunLight() {
  if (!canopyLight) return;
  const d = lightU.uSunDir.value.toArray();
  for (const { mesh, translucent } of canopyLight.meshes) {
    if (!translucent) continue;
    const a = mesh.instanceMatrix.array, attr = mesh.geometry.attributes.aSun;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16;
      attr.array[i] = Math.exp(-canopyMarch(a[o + 12], a[o + 13], a[o + 14], d, 12));
    }
    attr.needsUpdate = true;
  }
}


// Ukuran keseluruhan pohon menurut usia (0 = kecambah, 1 = dewasa): cepat di awal, melambat menjelang dewasa.
export const growthScale = a => .03 + .97 * Math.pow(Math.max(a, 0), .62);

// Batang utama (untuk biji & kotiledon di growth.js): titik tembus tanah, kurva, dan waktu tumbuhnya.
export const trunkInfo = { ground: new V3(), curve: null, born: 0, dur: .2 };
// Titik-titik di dahan besar (untuk menggantung ayunan) & penanda pohon dibuat ulang.
export const hangSpots = [], treeBuild = { n: 0 };

export function buildTree(seed) {
  reseed(seed);
  hangSpots.length = 0; treeBuild.n++;
  treeGroup.children.forEach(o => {
    if (o.isInstancedMesh) { o.dispose(); if (o.userData.ownGeo) o.geometry.dispose(); }
    else o.geometry.dispose();
  });
  treeGroup.clear();

  const geos = [], nodes = [], segs = [], juv = [];
  const MAX_DEPTH = 6;

  // Pertumbuhan: tiap cabang mulai tumbuh (born) setelah bagian induk yang ia tumpangi terbentuk,
  // lalu memanjang selama GROW_DUR (dalam satuan usia 0–1). Atribut aBase/aLife dibaca shader batang.
  // Angka acak pertumbuhan memakai generator terpisah, supaya bentuk pohon dewasa tetap sama persis.
  const grand = mulberry32((seed ^ 0x5bd1e995) >>> 0), G = (a, b) => a + (b - a) * grand();
  const GROW_DUR = [.2, .12, .1, .09, .08, .07, .07];
  // aBase.w = panjang cabang (dipakai untuk meruncingkan ujung yang sedang tumbuh)
  const lifeTag = (g, base, born, dur) => {
    const n = g.attributes.position.count, b = new Float32Array(n * 4), l = new Float32Array(n * 2), ax = g.attributes.aAxis.array;
    let len = 0;
    for (let i = 0; i < n; i++) len = Math.max(len, Math.hypot(ax[i * 3] - base.x, ax[i * 3 + 1] - base.y, ax[i * 3 + 2] - base.z));
    for (let i = 0; i < n; i++) { b[i * 4] = base.x; b[i * 4 + 1] = base.y; b[i * 4 + 2] = base.z; b[i * 4 + 3] = len; l[i * 2] = born; l[i * 2 + 1] = dur; }
    g.setAttribute('aBase', new THREE.BufferAttribute(b, 4));
    g.setAttribute('aLife', new THREE.BufferAttribute(l, 2));
    return g;
  };

  // [tubular, radial, noise] per tingkat cabang
  const TUBE_Q = [[18, 20, .07], [14, 14, .05], [9, 9, .03], [6, 6, 0], [4, 5, 0]];

  // Cabang anak tumbuh dari DALAM induknya (start = titik di sumbu induk) dan awalnya
  // searah induk lalu berbelok, dengan pangkal yang melebar -> sambungan bentuk "Y" yang menyatu.
  function grow(start, dir, len, rad, depth, pDir, o = {}) {
    const pd = pDir || dir;
    const born = o.born || 0, dur = GROW_DUR[Math.min(depth, 6)] * G(.9, 1.15), done = born + dur;
    const end = start.clone().addScaledVector(dir, len)
      .addScaledVector(rotateAway(dir, Math.PI / 2, rand() * TAU), len * R(.03, .08));
    if (depth >= 3) end.y -= len * .05;
    const d1 = pd.clone().multiplyScalar(.55).addScaledVector(dir, .45).normalize();
    const p1 = start.clone().addScaledVector(d1, len * .3);
    const p2 = p1.clone().lerp(end, .5).addScaledVector(rotateAway(dir, Math.PI / 2, rand() * TAU), len * R(.02, .06));
    const curve = new THREE.CatmullRomCurve3([start, p1, p2, end], false, 'centripetal');
    const rEnd = depth === 0 ? rad * .78 : rad * .62;
    const q = TUBE_Q[Math.min(depth, 4)];
    geos.push(lifeTag(tubeGeo(curve, rad, rEnd, q[0], q[1], {
      flare: o.flare, flareLen: o.flareLen, noise: q[2], flute: o.flute, phase: rand() * TAU,
      ao: o.ao, aoStart: o.aoStart, cap: true,
    }), start, born, dur));
    if (depth >= 1 && depth <= 3) // calon tempat menggantung ayunan (tanpa angka acak: bentuk pohon tetap)
      for (let t = .25; t <= .86; t += .15) hangSpots.push({ p: curve.getPointAt(t), tan: curve.getTangentAt(t), r: rad + (rEnd - rad) * t });
    if (depth === 0) {
      Object.assign(trunkInfo, { curve, born, dur });
      for (let t = 0; t <= 1; t += .005) { const P = curve.getPointAt(t); if (P.y >= 0) { trunkInfo.ground.set(P.x, 0, P.z); break; } }
    }
    if (depth >= 3) nodes.push({ p: end.clone(), depth, born: done });
    if (depth >= 4) nodes.push({ p: curve.getPointAt(.5), depth: 'mid', born: born + dur * .6 });
    if (depth >= 2) segs.push({ a: curve.getPointAt(.15), b: end.clone(), r: rEnd, depth, done });
    // daun muda: pohon muda berdaun di sepanjang batang & cabang besarnya (gugur saat tajuk terbentuk)
    if (depth <= 4) {
      const nJ = [12, 8, 6, 4, 3][depth];
      for (let k = 0; k < nJ; k++) {
        const t = Math.min(1, depth === 0 ? .14 + .78 * (k + grand() * .6) / nJ : .3 + .7 * (k + grand()) / nJ);
        // muncul tepat setelah bagian cabang itu terbentuk (kebalikan kurva panjang di shader)
        juv.push({ P: curve.getPointAt(t), born: born + dur * (.03 + .55 * t + .4 * t * t) + G(0, .01) });
      }
    }
    if (depth >= MAX_DEPTH) return;
    const childAt = t => born + dur * (.3 + .6 * t) + G(0, .015);
    // Bekas cabang patah: tunggul pendek di batang & dahan besar, ujungnya kayu terbuka yang lebih terang.
    // Muncul saat pohon sudah cukup tua. Memakai angka acak pertumbuhan (G), jadi bentuk pohon tidak berubah.
    if (depth <= 2) {
      const nS = depth === 0 ? 2 + (grand() < .5 ? 1 : 0) : grand() < (depth === 1 ? .6 : .3) ? 1 : 0;
      for (let k = 0; k < nS; k++) {
        const t = G(depth === 0 ? .35 : .25, .8), P = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
        const rpt = rad + (rEnd - rad) * t, sr = rpt * G(.26, .4);
        const sd = rotateAway(tan, G(.9, 1.35), grand() * TAU); sd.y = Math.max(sd.y, -.2); sd.normalize();
        const e = P.clone().addScaledVector(sd, rpt + G(.12, .32));
        const sg = tubeGeo(new THREE.CatmullRomCurve3([P, P.clone().lerp(e, .5), e]), sr, sr * .85, 5, 8,
          { flare: .6, flareLen: sr * 2.5, cap: true, ao: .2, aoStart: rpt * .8, noise: .05, phase: grand() * TAU });
        const col = sg.attributes.color.array, nv = col.length / 3;
        for (let i = nv - 18; i < nv; i++) { col[i * 3] *= 1.9; col[i * 3 + 1] *= 1.75; col[i * 3 + 2] *= 1.5; } // kayu terbuka
        geos.push(lifeTag(sg, P, Math.max(childAt(t), G(.5, .75)), .06));
      }
    }

    const endDir = curve.getTangentAt(1).normalize();
    const out = new V3(end.x, 0, end.z);
    if (out.lengthSq() > 1e-4) out.normalize();
    const shapeDir = d => {
      d.addScaledVector(out, .25).normalize();
      d.y = THREE.MathUtils.lerp(d.y, depth < 3 ? .45 : .18, .35);
      if (d.y < -.08) d.y = -.08;
      return d.normalize();
    };
    // cabang samping yang keluar dari sisi induk pada posisi t
    const lateral = (t, nd, nLen, ratio, ao = .32) => {
      const P = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
      const rpt = rad + (rEnd - rad) * t;
      const r = rpt * ratio;
      grow(P, nd, nLen, r, depth + 1, tan, {
        flare: Math.max(0, Math.min(.75, rpt * .92 / r - 1)), flareLen: rpt * 1.4, ao, aoStart: rpt * .85, born: childAt(t),
      });
    };

    if (depth === 0) {
      // batang utama bercabang menjadi beberapa dahan besar di bagian atas
      const n = 4 + (rand() < .5 ? 1 : 0), az0 = rand() * TAU;
      for (let i = 0; i < n; i++) {
        const az = az0 + i / n * TAU + R(-.3, .3), tilt = i === 0 ? R(.45, .6) : R(.62, .95);
        const nd = new V3(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));
        if (i === 0) {
          // dahan pertama melanjutkan ujung batang, menutupi puncak batang secara mulus
          const r = rEnd * R(.72, .8);
          grow(end.clone().addScaledVector(endDir, -rEnd * .9), nd, 2.6 * R(1, 1.2), r, 1, endDir, {
            flare: rEnd * 1.02 / r - 1, flareLen: rEnd * 2.4, ao: .1, born: born + dur * .85,
          });
        } else lateral(R(.62, .9), nd, 2.6 * R(.95, 1.2), R(.55, .68), .28);
      }
      return;
    }

    // lanjutan utama: hampir searah, ukurannya menyambung mulus dengan ujung induk
    const md = shapeDir(rotateAway(endDir, R(.15, .35), rand() * TAU));
    const mr = rEnd * R(.8, .9);
    grow(end.clone().addScaledVector(endDir, -rEnd * .7), md, len * R(.72, .85), mr, depth + 1, endDir, {
      flare: rEnd * 1.02 / mr - 1, flareLen: rEnd * 2.2, ao: .08, born: born + dur * .85 + G(0, .015),
    });

    // 1–2 cabang samping di sepanjang induk
    const ns = rand() < .5 ? 1 : 2, az0 = rand() * TAU;
    for (let i = 0; i < ns; i++) {
      const t = R(.45, .9), tan = curve.getTangentAt(t);
      lateral(t, shapeDir(rotateAway(tan, R(.55, .95), az0 + i * Math.PI + R(-.5, .5))), len * R(.6, .78), R(.45, .62));
    }

    // cabang "pengisi" yang tumbuh ke atas & ke arah tengah, agar tajuk tidak bolong
    if (depth === 1 || depth === 2) {
      const toAxis = new V3(-end.x, 0, -end.z);
      if (toAxis.lengthSq() > 1e-4) toAxis.normalize();
      const nd = new V3(0, 1, 0).addScaledVector(toAxis, R(.35, .7))
        .add(new V3(R(-.25, .25), 0, R(-.25, .25))).normalize();
      lateral(R(.75, .95), nd, len * R(.6, .75), R(.42, .55));
    }
  }

  // akar banir yang menyatu dengan pangkal batang
  const nRoots = 6 + Math.floor(rand() * 3);
  for (let i = 0; i < nRoots; i++) {
    const a = i / nRoots * TAU + R(-.25, .25), L = R(1.2, 2.0), dx = Math.cos(a), dz = Math.sin(a);
    const c = new THREE.CatmullRomCurve3([
      new V3(dx * .12, .9, dz * .12),
      new V3(dx * .38, .38, dz * .38),
      new V3(dx * .8, .08, dz * .8),
      new V3(dx * L, -.14, dz * L)], false, 'centripetal');
    geos.push(lifeTag(tubeGeo(c, .26, .03, 12, 8, { noise: .08, phase: rand() * TAU, flare: .4, flareLen: .45 }),
      c.points[0], G(.45, .55), .35));
  }
  const lean = new V3(R(-.1, .1), 1, R(-.1, .1)).normalize();
  grow(new V3(0, -.2, 0), lean, R(2.4, 2.9), .44, 0, new V3(0, 1, 0), { flare: .45, flareLen: .55, flute: .22, born: .02 });

  // Isi celah: titik-titik tajuk yang masih kosong diberi ranting berbunga
  // yang tersambung ke cabang terdekat.
  {
    let reach = 0;
    for (const n of nodes) reach = Math.max(reach, Math.hypot(n.p.x, n.p.z));
    const lim = reach * .88, step = .85;
    const closest = new V3(), tmp = new V3(), line = new THREE.Line3();
    const base = nodes.slice();
    for (let gx = -lim; gx <= lim; gx += step) for (let gz = -lim; gz <= lim; gz += step) {
      const x = gx + R(-.3, .3), z = gz + R(-.3, .3);
      if (Math.hypot(x, z) > lim) continue;
      let near = Infinity;
      for (const n of nodes) near = Math.min(near, Math.hypot(n.p.x - x, n.p.z - z));
      if (near < .95) continue;
      // tinggi tajuk di titik ini ≈ rata-rata simpul terdekat (tajuk payung yang datar)
      const ys = base.map(n => [Math.hypot(n.p.x - x, n.p.z - z), n.p.y]).sort((a, b) => a[0] - b[0]).slice(0, 8);
      const y = ys.reduce((s, v) => s + v[1], 0) / ys.length + R(.1, .5);
      const target = new V3(x, y, z);
      let best = Infinity, bestR = .03, bestDone = .4;
      for (const s of segs) {
        line.set(s.a, s.b); line.closestPointToPoint(target, true, tmp);
        const dd = tmp.distanceToSquared(target);
        if (dd < best) { best = dd; closest.copy(tmp); bestR = s.r; bestDone = s.done; }
      }
      const mid = closest.clone().lerp(target, .5); mid.y += .25;
      const tb = Math.max(bestDone, .3) + G(0, .06);
      geos.push(lifeTag(tubeGeo(new THREE.CatmullRomCurve3([closest, mid, target]), Math.min(bestR, .05), .012, 5, 4,
        { cap: true, ao: .25, aoStart: bestR * .8, flare: .4, flareLen: bestR * 1.5 }), closest.clone(), tb, .08));
      nodes.push({ p: target, depth: 6, born: tb + .08 });
      nodes.push({ p: mid.clone(), depth: 'mid', born: tb + .05 });
    }
  }

  const bark = new THREE.Mesh(mergeGeometries(geos), barkMat);
  bark.userData.role = 'bark';
  geos.forEach(g => g.dispose());
  bark.castShadow = bark.receiveShadow = true;
  bark.customDepthMaterial = windDepthMaterial(null, 'mesh'); // bayangan batang ikut bergoyang
  treeGroup.add(bark);

  // ukuran tajuk
  let maxR = 0, maxY = 0, minY = Infinity;
  for (const n of nodes) {
    maxR = Math.max(maxR, Math.hypot(n.p.x, n.p.z));
    maxY = Math.max(maxY, n.p.y); minY = Math.min(minY, n.p.y);
  }
  canopy.r = maxR + .8; canopy.top = maxY + .6; canopy.bottom = minY;
  foliageU.uCenter.value.set(0, maxY - 4.5, 0);
  foliageU.uAxes.value.set(canopy.r, 5, canopy.r);

  // bunga & daun
  const fl = flowerMats.map(() => []), lf = leafMats.map(() => []);
  const d = new THREE.Object3D(), col = new THREE.Color();
  // gugus bunga datar sekarang hanya pengisi di bagian dalam; bunga 3D ada di permukaan tajuk
  const COUNTS = { 3: [1, 5], 4: [3, 6], 5: [6, 7], 6: [9, 9], mid: [4, 4] };
  const place = (list, p, out, sMin, sMax, yOff, tint, b, nb) => {
    let x, y, z;
    do { x = R(-1, 1); y = R(-1, 1); z = R(-1, 1); } while (x * x + y * y + z * z > 1);
    d.position.set(p.x + x * .95 + out.x * .15, p.y + y * .5 + yOff, p.z + z * .95 + out.z * .15);
    d.rotation.set(-Math.PI / 2 + R(-1.25, 1.25), R(0, TAU), R(-.6, .6), 'YXZ');
    const s = R(sMin, sMax); d.scale.set(s, s, s);
    d.updateMatrix();
    list.push({ m: d.matrix.clone(), c: tint(), b, nb });
  };
  const flowerTint = () => { const b = R(.82, 1.08); return col.setRGB(b, b * R(.85, 1), b * R(.85, 1)).clone(); };
  const leafTint = () => { const b = R(.95, 1.2); return col.setRGB(b * R(.85, 1), b, b * R(.75, .95)).clone(); };
  for (const n of nodes) {
    const out = new V3(n.p.x, 0, n.p.z); if (out.lengthSq() > 1e-4) out.normalize();
    const [nf, nl] = COUNTS[n.depth];
    // daun muncul begitu rantingnya ada; bunga baru muncul setelah pohon cukup dewasa
    for (let i = 0; i < nf; i++) place(fl[Math.floor(rand() * fl.length)], n.p, out, .55, .95, .2, flowerTint, Math.max(n.born + .02, G(.5, .62)), n.born);
    for (let i = 0; i < nl; i++) { const b = n.born + G(0, .03); place(lf[Math.floor(rand() * lf.length)], n.p, out, .7, 1.1, -.1, leafTint, b, b); }
  }
  // tiap InstancedMesh punya salinan geometri sendiri karena membawa atribut aSun per instance
  // Urutan instance diacak, sehingga saat musim hanya menampilkan sebagian (mesh.count dikurangi)
  // yang tersisa tetap tersebar merata di seluruh tajuk. Warna dasar disimpan untuk dihitung ulang.
  const lightMeshes = [];
  const makeInst = (baseGeo, list, mat, weight, translucent, role, rnd = rand) => {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const geo = baseGeo.clone();
    if (translucent) geo.setAttribute('aSun', new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1));
    // waktu muncul & gugur tiap instance (dibaca shader lewat aLife, dan oleh CPU lewat userData.life)
    const life = new Float32Array(list.length * 2);
    list.forEach((it, i) => { life[i * 2] = it.b || 0; life[i * 2 + 1] = it.d || 0; });
    geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 2));
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    im.userData.ownGeo = true;
    im.userData.life = life;
    im.userData.role = role;
    im.userData.total = list.length;
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    im.userData.base = im.instanceColor.array.slice();
    im.castShadow = im.receiveShadow = true;
    im.customDepthMaterial = windDepthMaterial(mat.map, 'instance');
    treeGroup.add(im);
    lightMeshes.push({ mesh: im, weight, translucent });
    return im;
  };
  fl.forEach((l, i) => makeInst(planeGeo, l, flowerMats[i], .11, true, 'flower'));
  lf.forEach((l, i) => makeInst(planeGeo, l, leafMats[i], .11, true, 'leaf'));
  // daun pengisi: di musim "berdaun" bunga digantikan daun di posisi yang sama, agar tajuk tetap rimbun
  {
    const fillLists = leafMats.map(() => []);
    fl.flat().forEach((it, i) => fillLists[i % fillLists.length].push({ m: it.m, c: leafTint(), b: it.nb }));
    fillLists.forEach((l, i) => { makeInst(planeGeo, l, leafMats[i], .11, true, 'leafFill').count = 0; });
  }

  // Daun pohon muda: menempel di batang & cabang besar, pangkalnya dekat kulit batang. Ukurannya diatur
  // agar ±10–70 cm saat muncul (pohon masih kecil → skala lokalnya lebih besar). Gugur sendiri setelah
  // beberapa waktu, saat tajuk di ujung-ujung ranting mulai terbentuk.
  {
    const jl = leafMats.map(() => []), up = new V3(0, 1, 0);
    for (const j of juv) {
      const az = grand() * TAU, el = G(.15, .75);
      const dirL = new V3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
      const side = new V3().crossVectors(up, dirL).normalize(), nrm = new V3().crossVectors(side, dirL).normalize();
      const sc = growthScale(j.born + .04), s = THREE.MathUtils.clamp(sc * 1.1, .1, .7) * G(.8, 1.2) / sc;
      const m = new THREE.Matrix4().makeBasis(side.multiplyScalar(s), dirL.clone().multiplyScalar(s), nrm.multiplyScalar(s))
        .setPosition(j.P.clone().addScaledVector(dirL, s * .42));
      const b = G(1, 1.2);
      jl[Math.floor(grand() * jl.length)].push({ m, c: col.setRGB(b * G(.82, .95), b * 1.05, b * G(.6, .8)).clone(),
        b: j.born, d: Math.min(j.born + G(.22, .34), .72) });
    }
    jl.forEach((l, i) => makeInst(planeGeo, l, leafMats[i], .11, true, 'leafYoung', grand));
  }

  // Daun lembaga (kotiledon): dua daun tebal membulat yang terangkat di ujung batang kecambah, berisi
  // cadangan makanan dari biji. Panjangnya ±3 cm saat muncul; gugur setelah daun sejati tumbuh.
  {
    const c = trunkInfo.curve, t = .2, P = c.getPointAt(t);
    const bornC = trunkInfo.born + trunkInfo.dur * (.03 + .55 * t + .4 * t * t) + .004;
    const s = .03 / growthScale(bornC + .03), az0 = grand() * TAU, X = new V3(1, 0, 0), list = [];
    for (const k of [0, 1]) {
      const az = az0 + k * Math.PI, out = new V3(Math.cos(az), .3, Math.sin(az)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(X, out);
      list.push({ m: new THREE.Matrix4().compose(P.clone().addScaledVector(out, s * .56), q, new V3(s, s * .26, s * .6)),
        c: new THREE.Color(1, 1, 1), b: bornC, d: G(.2, .24) });
    }
    makeInst(cotyledonGeo, list, cotyledonMat, 0, false, 'cotyledon', grand);
  }

  // bunga 3D dalam malai (karangan) di ujung-ujung ranting, ditambah kuncup
  {
    const fM = [], fC = [], fB = [], bM = [], bC = [], bB = [];
    const q = new THREE.Quaternion(), qs = new THREE.Quaternion(), Y = new V3(0, 1, 0), S = new V3();
    const CORYMBS = { 3: 0, 4: 1, 5: 1, 6: 2, mid: 1 };
    const [fMin, fMax] = isMobile ? [3, 5] : [5, 9];
    for (const n of nodes) {
      let nc = CORYMBS[n.depth] || 0;
      if (isMobile && rand() < .4) nc = Math.max(0, nc - 1);
      const out = new V3(n.p.x, 0, n.p.z); if (out.lengthSq() > 1e-4) out.normalize();
      for (let c = 0; c < nc; c++) {
        const cb = Math.max(n.born + .02, G(.5, .62)); // karangan ini mulai mekar
        const C = n.p.clone().add(new V3(R(-.35, .35), R(.15, .45), R(-.35, .35))).addScaledVector(out, R(0, .3));
        const F = new V3(0, 1, 0).addScaledVector(out, R(.3, .9)).add(new V3(R(-.35, .35), 0, R(-.35, .35))).normalize();
        const nf = Math.floor(R(fMin, fMax + 1));
        for (let k = 0; k < nf; k++) {
          const dk = rotateAway(F, R(0, 1), rand() * TAU);
          const P = C.clone().addScaledVector(dk, R(.14, .3));
          const face = F.clone().lerp(dk, .6).add(new V3(R(-.3, .3), R(-.3, .3), R(-.3, .3))).normalize();
          q.setFromUnitVectors(Y, face).multiply(qs.setFromAxisAngle(Y, rand() * TAU));
          const s = R(.085, .12);
          fM.push(new THREE.Matrix4().compose(P, q, S.set(s, s, s)));
          const b = R(.85, 1.08); fC.push(new THREE.Color(b, b * R(.82, 1), b * R(.85, 1))); fB.push(cb + G(0, .04));
        }
        const nb = Math.floor(R(2, 6));
        for (let k = 0; k < nb; k++) {
          const dk = rotateAway(F, R(0, .6), rand() * TAU);
          const P = C.clone().addScaledVector(dk, R(.05, .18));
          q.setFromUnitVectors(Y, dk);
          const s = R(.8, 1.25);
          bM.push(new THREE.Matrix4().compose(P, q, S.set(.022 * s, .036 * s, .022 * s)));
          bC.push(rand() < .75 ? new THREE.Color().setHSL(R(0, .03), R(.6, .8), R(.2, .3))
                               : new THREE.Color().setHSL(R(.12, .2), .45, R(.22, .3)));
          bB.push(Math.max(n.born + .01, cb - G(.02, .06)));     // kuncup muncul sedikit lebih dulu
        }
      }
    }
    makeInst(flowerGeo, fM.map((m, i) => ({ m, c: fC[i], b: fB[i] })), flower3DMat, 1.2, true, 'flower');
    const buds = makeInst(budGeo, bM.map((m, i) => ({ m, c: bC[i], b: bB[i] })), budMat, 0, false, 'bud');
    buds.castShadow = false; // bayangan kuncup tidak terlihat, jadi dilewati demi performa
  }

  computeCanopyLight(lightMeshes);

  // Polong tumbuh dari bekas karangan bunga, jadi letaknya di UJUNG-UJUNG RANTING pada permukaan
  // tajuk (atas, samping, bawah), tersebar di antara daun — bukan berjajar di bawah tajuk.
  // Tiap ujung ranting menggantungkan 1–3 polong pada tangkai pendek yang menjuntai.
  // extra = kelompok polong tambahan yang hanya tampil di luar musim berbunga; warnanya disiapkan dua:
  // muda (hijau, musim berdaun) dan tua (marun gelap, musim kemarau/meranggas).
  const withLife = (geo, list) => {
    const g = geo.clone(), life = new Float32Array(list.length * 2);
    list.forEach((it, i) => { life[i * 2] = it.b; });
    g.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 2));
    return g;
  };
  const makePods = (clusters, extra) => {
    const lists = podGeos.map(() => []), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), S = new V3();
    const tips = nodes.filter(n => n.depth === 6 || n.depth === 5 || n.depth === 'mid');
    const DOWN_V = new V3(0, -1, 0), Yax = new V3(0, 1, 0);
    const AO_DIRS = [[0, 1, 0], [.766, .643, 0], [-.766, .643, 0], [0, .643, .766], [0, .643, -.766]];
    const twigs = [];
    for (let c = 0, tries = 0; c < clusters && tips.length && tries < 8000; tries++) {
      const tipN = tips[Math.floor(rand() * tips.length)], tip = tipN.p;
      if (tip.y < 3) continue;
      const pb = Math.max(tipN.born + .05, G(.64, .78)); // polong baru ada setelah pohon berbunga
      const ol = Math.hypot(tip.x, tip.z) || 1, ox = tip.x / ol, oz = tip.z / ol;
      // tangkai karangan (bekas bunga, 25–50 cm) keluar dari ujung ranting, condong keluar lalu turun,
      // sehingga polong menjuntai di bawah gugus daun ujung ranting itu
      const from = tip.clone().add(new V3(ox * R(.1, .3), R(-.1, .05), oz * R(.1, .3)));
      const twigDir = new V3(ox * R(.45, .85), -1, oz * R(.45, .85)).normalize();
      const twigLen = R(.3, .55);
      const base = from.clone().addScaledVector(twigDir, twigLen);
      if (base.y < 2.4) continue;
      // polong harus terlihat dari luar tajuk (samping-bawah), tidak tertutup gugus daun lain
      const seen = Math.exp(-canopyMarch(base.x, base.y - .2, base.z, [ox * .8, -.6, oz * .8], 8));
      if (rand() > seen * 1.2) continue;
      c++;
      twigs.push({ m: new THREE.Matrix4().compose(from, new THREE.Quaternion().setFromUnitVectors(DOWN_V, twigDir), new V3(1, twigLen, 1)), b: pb });
      // satu kelompok: umur sama (muda atau tua)
      const kind = rand(); // < .6 tua, < .75 lapuk, sisanya muda
      const r = rand(), n = r < .45 ? 1 : r < .85 ? 2 : 3, yaw0 = rand() * TAU;
      for (let k = 0; k < n; k++) {
        const P = base.clone().add(new V3(R(-.04, .04), R(-.03, .01), R(-.04, .04)));
        const young = kind >= .75;
        const v = young ? Math.floor(rand() * 2) : Math.floor(rand() * 3);
        // menggantung oleh gravitasi, sedikit condong keluar tajuk karena terdorong daun di dekatnya
        const lean = young ? R(.05, .2) : R(.05, .3), side = R(-.15, .15);
        const hang = new V3(ox * lean + side * oz, -1, oz * lean - side * ox).normalize();
        q.setFromUnitVectors(DOWN_V, hang).multiply(qy.setFromAxisAngle(Yax, yaw0 + R(-.5, .5)));
        const L = young ? R(.3, .48) : R(.36, .6), wS = young ? R(.8, .95) : R(.9, 1.15);
        const col = kind < .6 ? new THREE.Color().setHSL(R(0, .035), R(.45, .62), R(.12, .19))   // tua: marun
                  : kind < .75 ? new THREE.Color().setHSL(R(.06, .09), R(.18, .3), R(.22, .3))    // lapuk: cokelat keabuan
                  : new THREE.Color().setHSL(R(.17, .22), R(.45, .6), R(.28, .38));               // muda: hijau kekuningan
        let ao = 0;
        for (const d of AO_DIRS) ao += Math.exp(-canopyMarch(P.x, P.y, P.z, d, 6)) / AO_DIRS.length;
        const f = .55 + .45 * ao;
        const youngCol = new THREE.Color().setHSL(R(.17, .22), R(.45, .6), R(.28, .38)).multiplyScalar(f);
        const oldCol = new THREE.Color().setHSL(R(0, .035), R(.45, .62), R(.11, .18)).multiplyScalar(f);
        lists[v].push({ m: new THREE.Matrix4().compose(P, q, S.set(wS, L, wS)), c: col.multiplyScalar(f), young: youngCol, old: oldCol, b: pb + G(0, .02) });
      }
    }
    lists.forEach((list, v) => {
      if (!list.length) return;
      const pods = new THREE.InstancedMesh(withLife(podGeos[v], list), podMat, list.length);
      pods.userData.ownGeo = true; pods.userData.life = pods.geometry.attributes.aLife.array;
      list.forEach((it, i) => { pods.setMatrixAt(i, it.m); pods.setColorAt(i, it.c); });
      pods.castShadow = pods.receiveShadow = true;
      pods.customDepthMaterial = windDepthMaterial(null, 'instance');
      pods.userData.isPod = true;
      pods.userData.role = extra ? 'podExtra' : 'pod';
      if (extra) {
        const young = new Float32Array(list.length * 3), old = new Float32Array(list.length * 3);
        list.forEach((it, i) => { it.young.toArray(young, i * 3); it.old.toArray(old, i * 3); });
        pods.userData.colors = { young, old };
      }
      treeGroup.add(pods);
    });
    // ranting kecil tempat kelompok polong bergantung
    if (twigs.length) {
      const tw = new THREE.InstancedMesh(withLife(podTwigGeo, twigs), podTwigMat, twigs.length);
      tw.userData.ownGeo = true; tw.userData.life = tw.geometry.attributes.aLife.array;
      twigs.forEach((it, i) => tw.setMatrixAt(i, it.m));
      tw.castShadow = tw.receiveShadow = true;
      tw.customDepthMaterial = windDepthMaterial(null, 'instance');
      tw.userData.role = extra ? 'podExtra' : 'pod';
      treeGroup.add(tw);
    }
  };
  makePods(isMobile ? 90 : 240, false);
  makePods(isMobile ? 110 : 280, true);

  // kelopak yang sudah gugur di rumput
  // Kelopak gugur jatuh dari bunga di atasnya, jadi sebarannya mengikuti "jejak" tajuk:
  // peta kepadatan bunga (diproyeksikan ke tanah lalu dihaluskan) dipakai sebagai peluang jatuh,
  // lalu tiap kelopak bergeser sedikit searah angin (+x, sama dengan kelopak yang sedang jatuh).
  // Hasilnya rata dan menipis ke tepi tajuk, tanpa gumpalan buatan. Sebagian sudah layu.
  const GP = isMobile ? 1500 : 3000;
  const gp = new THREE.InstancedMesh(planeGeo, groundPetalMat, GP);
  const HC = .5, HEXT = canopy.r + 2, HN = Math.ceil(HEXT * 2 / HC);
  let hist = new Float32Array(HN * HN);
  for (const n of nodes) {
    if (n.depth !== 6 && n.depth !== 5 && n.depth !== 'mid') continue;
    const i = Math.floor((n.p.x + HEXT) / HC), j = Math.floor((n.p.z + HEXT) / HC);
    if (i >= 0 && j >= 0 && i < HN && j < HN) hist[j * HN + i] += 1;
  }
  for (let pass = 0; pass < 4; pass++) { // haluskan (blur kotak 5×5, 4 kali ≈ radius 2 m)
    const out = new Float32Array(HN * HN);
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      let s = 0, c = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const ii = i + di, jj = j + dj;
        if (ii >= 0 && jj >= 0 && ii < HN && jj < HN) { s += hist[jj * HN + ii]; c++; }
      }
      out[j * HN + i] = s / c;
    }
    hist = out;
  }
  const hMax = hist.reduce((m, v) => Math.max(m, v), 1e-6);
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const sampleFall = drift => { // titik jatuh: sebanding kepadatan bunga di atasnya, lalu terbawa angin
    let x, z;
    for (let tries = 0; tries < 200; tries++) {
      x = (Math.random() * 2 - 1) * HEXT; z = (Math.random() * 2 - 1) * HEXT;
      const hi = Math.floor((x + HEXT) / HC), hj = Math.floor((z + HEXT) / HC);
      if (Math.random() < Math.pow(hist[hj * HN + hi] / hMax, .8)) break;
    }
    return [x + Math.random() * drift + gauss() * .35, z + gauss() * .35];
  };
  for (let i = 0; i < GP; i++) {
    const [x, z] = sampleFall(.9);
    const onSoil = Math.hypot(x, z) < 3;
    d.position.set(x, onSoil ? .015 + Math.random() * .015 : .02 + Math.random() * .035, z);
    d.rotation.set(-Math.PI / 2 + R(-.35, .35), R(-.2, .2), Math.random() * TAU);
    const s = R(.08, .14); d.scale.set(s, s, s);
    d.updateMatrix(); gp.setMatrixAt(i, d.matrix);
    if (Math.random() < .3) { const b = R(.35, .6); col.setRGB(b, b * R(.45, .6), b * R(.35, .5)); } // layu
    else { const b = R(.65, 1.05); col.setRGB(b, b * R(.8, 1), b * R(.8, 1)); }
    gp.setColorAt(i, col);
  }
  gp.receiveShadow = true;
  gp.userData.role = 'ground';
  gp.userData.total = GP;
  treeGroup.add(gp);

  // Bunga utuh yang gugur: sebaran sama dengan kelopak (bunga utuh lebih berat → lebih sedikit
  // terbawa angin). Kebanyakan menghadap ke atas, sebagian rebah miring atau tertelungkup.
  // Model 3D-nya dipipihkan sedikit (kelopak yang jatuh merebah), dan ada yang mulai layu.
  {
    const GF = isMobile ? 120 : 380;
    const gfl = new THREE.InstancedMesh(flowerGeo, groundFlowerMat, GF);
    const Yv = new V3(0, 1, 0), qf = new THREE.Quaternion(), qy = new THREE.Quaternion(), Sf = new V3(), Pf = new V3();
    for (let i = 0; i < GF; i++) {
      const [x, z] = sampleFall(.4);
      const r = Math.random(), s = R(.085, .115);
      let up, lift;
      if (r < .7) { up = new V3((Math.random() - .5) * .7, 1, (Math.random() - .5) * .7); lift = .012; }       // menghadap atas
      else if (r < .9) { up = new V3(Math.random() - .5, .3, Math.random() - .5); lift = s * .45; }           // rebah miring
      else { up = new V3((Math.random() - .5) * .5, -1, (Math.random() - .5) * .5); lift = s * .32; }         // tertelungkup
      qf.setFromUnitVectors(Yv, up.normalize()).multiply(qy.setFromAxisAngle(Yv, Math.random() * TAU));
      Pf.set(x, (Math.hypot(x, z) < 3 ? 0 : .02) + lift, z);
      gfl.setMatrixAt(i, new THREE.Matrix4().compose(Pf, qf, Sf.set(s, s * .6, s)));
      if (Math.random() < .3) { const b = R(.4, .65); col.setRGB(b, b * R(.5, .65), b * R(.4, .55)); } // layu
      else { const b = R(.7, 1.02); col.setRGB(b, b * R(.82, 1), b * R(.85, 1)); }
      gfl.setColorAt(i, col);
    }
    gfl.castShadow = gfl.receiveShadow = true;
    gfl.userData.role = 'groundFlower';
    gfl.userData.total = GF;
    treeGroup.add(gfl);
  }

  treeLight = lightMeshes;

  // tempat bagi makhluk kecil: ujung ranting yang terbuka (hinggap burung) dan bunga di permukaan
  // tajuk (didatangi kupu-kupu) — dipilih yang jalur keluarnya tidak tertutup daun
  {
    creatureSpots.perch.length = 0; creatureSpots.flowers.length = 0;
    const exposed = (p, up) => {
      const ol = Math.hypot(p.x, p.z) || 1;
      return Math.exp(-canopyMarch(p.x, p.y, p.z, [p.x / ol * (1 - up), up, p.z / ol * (1 - up)], 8));
    };
    for (const n of nodes) {
      if ((n.depth === 5 || n.depth === 6) && n.p.y > 3 && creatureSpots.perch.length < 60 && exposed(n.p, .7) > .45) {
        // di sisi luar-atas gugus daun ujung ranting itu, supaya burungnya terlihat
        const ol = Math.hypot(n.p.x, n.p.z) || 1;
        const sp = n.p.clone().add(new V3(n.p.x / ol * .45, .42, n.p.z / ol * .45));
        sp.born = n.born; creatureSpots.perch.push(sp);
      }
    }
    const f3 = treeGroup.children.find(o => o.userData.role === 'flower' && o.geometry.attributes.position.count < 200);
    if (f3) {
      const a = f3.instanceMatrix.array, P = new V3();
      for (let i = 0; i < f3.userData.total && creatureSpots.flowers.length < 260; i += 7) {
        P.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]);
        if (exposed(P, .3) > .5) { const sp = P.clone(); sp.born = f3.userData.life[i * 2]; creatureSpots.flowers.push(sp); }
      }
    }
  }
  petals.forEach(p => spawnPetal(p, true));
  applySeason(S.season);
}

// ---------- Musim ----------
// berbunga : tajuk penuh bunga (Okt–Des di Indonesia), kelopak berguguran
// berdaun  : selesai berbunga — tajuk hijau rimbun, sisa beberapa bunga, polong muda hijau
// meranggas: kemarau — sebagian besar daun gugur & menguning, polong tua gelap bergantungan
// Bunga/daun tidak dibuat ulang: cukup jumlah instance yang ditampilkan dan warnanya yang diubah.
export let treeLight = [];
export const SEASONS = {
  bloom: { flower: 1, bud: 1, leaf: 1, leafYoung: 1, leafFill: 0, podExtra: 0, ground: 1, groundFlower: 1, litter: false, dry: 0, fall: 1, fallLitter: false },
  leafy: { flower: .035, bud: .08, leaf: 1, leafYoung: 1, leafFill: 1, podExtra: 1, podAge: 'young', ground: .05, groundFlower: .04, litter: false, dry: 0, fall: .12, fallLitter: true },
  dry: { flower: 0, bud: 0, leaf: .2, leafYoung: .2, leafFill: 0, podExtra: 1, podAge: 'old', ground: 1, groundFlower: 0, litter: true, dry: 1, fall: .5, fallLitter: true },
};
export const setSeasonUI = name => document.querySelectorAll('[data-season]').forEach(o => setOn(o, o.dataset.season === name));
// Jumlah yang tampil menurut musim & usia pohon: kelopak/bunga di tanah dan yang berjatuhan baru ada
// setelah pohon berbunga; serasah daun sudah ada sejak pohon muda.
export function updateCounts() {
  const cfg = SEASONS[S.season], ss = THREE.MathUtils.smoothstep;
  const groundAge = ss(S.age, .62, .85);
  for (const o of treeGroup.children) {
    const role = o.userData.role, ud = o.userData;
    if (!role) continue;
    if (role === 'podExtra') {
      o.visible = cfg.podExtra > 0 && S.age > .6;
      if (ud.colors && o.visible) { o.instanceColor.array.set(ud.colors[cfg.podAge]); o.instanceColor.needsUpdate = true; }
    } else if (cfg[role] !== undefined && ud.total !== undefined) {
      o.count = Math.round(ud.total * cfg[role] * (role === 'ground' || role === 'groundFlower' ? groundAge : 1));
      o.visible = o.count > 0 && !(role === 'leafYoung' && S.age > .8) && !(role === 'cotyledon' && S.age > .3); // sudah gugur
    }
  }
  S.fallFactor = cfg.fall * (cfg.fallLitter ? ss(S.age, .25, .5) : ss(S.age, .55, .75));
}
export function applySeason(name) {
  S.season = name;
  const cfg = SEASONS[name];
  updateCounts();
  seasonU.uDry.value = cfg.dry;
  groundPetalMat.map = cfg.litter ? litterTex : petalTex;
  groundPetalMat.needsUpdate = true;
  fallMesh.material.map = cfg.fallLitter ? litterTex : petalTex;
  fallMesh.material.needsUpdate = true;
  computeCanopyLight(treeLight); // tajuk menipis/menebal → bayangan & cahaya tembus dihitung ulang
  S.leaf3DDirty = true;
}
