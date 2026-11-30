// Material & geometri tajuk: batang, bidang daun/bunga, bunga 3D, kuncup, polong biji.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, TAU, V3, isMobile, mulberry32 } from './core.js';
import { barkTexture, canvasTex, flowerTexture, leafTexture, makeCanvas, petalTexture } from './textures.js';
import { lightU } from './sky.js';
import { DRY_GLSL, seasonU, timeU } from './ground.js';
import { addTreeWind } from './wind.js';

// ---------- Pohon flamboyan prosedural ----------
export const barkTex = barkTexture();
export const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 3, roughness: .92, vertexColors: true, color: 0xcfcbc6 });
// Lumut tipis di pangkal batang & akar (lebih banyak di sisi teduh-lembap) dan di sisi atas dahan besar,
// plus bercak lumut kerak keabuan. Polanya dari noise 3D di ruang pohon (ikut pohon, tidak bergeser),
// hanya pada pohon yang sudah tua, dan menguning-cokelat saat kemarau.
const MOSS_GLSL = `
float mHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(mHash(i), mHash(i + vec3(1, 0, 0)), f.x), mix(mHash(i + vec3(0, 1, 0)), mHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(mHash(i + vec3(0, 0, 1)), mHash(i + vec3(1, 0, 1)), f.x), mix(mHash(i + vec3(0, 1, 1)), mHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;
barkMat.onBeforeCompile = sh => {
  addTreeWind(sh, 'mesh', true);
  sh.uniforms.uDry = seasonU.uDry;
  sh.vertexShader = 'varying vec3 vMossP; varying vec3 vMossN;\n' + sh.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n vMossP = transformed; vMossN = objectNormal;');
  sh.fragmentShader = 'uniform float uAge; uniform float uDry; varying vec3 vMossP; varying vec3 vMossN;\n' + MOSS_GLSL
    + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 N = normalize(vMossN);
        // oktaf noise diputar satu sama lain agar tidak tampak kotak-kotak
        vec3 q = vMossP, q2 = mat3(.8, .36, -.48, -.6, .48, -.64, 0., .8, .6) * q;
        float n1 = mNoise(q * 2.3) * .6 + mNoise(q2 * 4.9 + 1.7) * .4;
        float n2 = mNoise(q2 * 7.1 + 3.1) * .6 + mNoise(q * 13.3 + 5.) * .4;
        float n3 = mNoise(q * 21. + 7.7) * .5 + mNoise(q2 * 37. + 2.2) * .5;
        float shadeSide = dot(normalize(N.xz + 1e-4), normalize(vec2(-.62, -.78))) * .5 + .5;   // sisi teduh-lembap
        float base = 1. - smoothstep(.5, 3., vMossP.y);                                          // pangkal & akar
        float limbTop = smoothstep(.45, .85, N.y) * smoothstep(1.4, 2.6, vMossP.y) * (1. - smoothstep(3.6, 5.2, vMossP.y));
        float m = (base * (.45 + .75 * shadeSide) + limbTop * .8) * smoothstep(.3, .72, n1 * .7 + n2 * .3 + .1);
        m = min(m, 1.);
        m *= smoothstep(.55, .95, uAge);
        float lum = dot(diffuseColor.rgb, vec3(.3, .59, .11));
        vec3 moss = mix(vec3(.13, .19, .05), vec3(.27, .34, .1), n3) * (.75 + .9 * lum);
        moss = mix(moss, vec3(.3, .26, .14) * (.8 + .6 * lum), uDry * .7);                     // kemarau: menguning
        diffuseColor.rgb = mix(diffuseColor.rgb, moss, m * .9);
        // lumut kerak: bercak kecil keabuan-hijau pucat di batang
        float li = smoothstep(.62, .78, n3 * .55 + n2 * .45) * (1. - smoothstep(4., 6., vMossP.y)) * smoothstep(.6, 1., uAge) * (1. - m);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.58, .61, .52) * (.85 + .3 * n1) * (.7 + .6 * lum), li * .3); }`);
};

export const foliageU = { uCenter: { value: new V3(0, 3, 0) }, uAxes: { value: new V3(8, 4.5, 8) } };

// Cahaya tembus: kelopak & daun itu tipis, jadi bersinar saat matahari ada di belakangnya.
// aSun (per instance, 0..1) = seberapa banyak sinar matahari yang sampai ke daun itu setelah
// menembus tajuk — dihitung di CPU dari grid kepadatan tajuk (lihat computeCanopyLight).
export function addTranslucency(sh, strength) {
  sh.uniforms.uSunDir = lightU.uSunDir; sh.uniforms.uSunCol = lightU.uSunCol;
  sh.vertexShader = 'attribute float aSun; varying float vSun;\n'
    + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSun = aSun;');
  sh.fragmentShader = 'uniform vec3 uSunDir; uniform vec3 uSunCol; varying float vSun;\n'
    + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 V = normalize(vViewPosition);
        vec3 Ls = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz);
        float back = pow(max(dot(-V, Ls), 0.), 4.);
        totalEmissiveRadiance += diffuseColor.rgb * uSunCol * vSun * (back * ${strength.toFixed(3)} + ${(strength * .12).toFixed(3)}); }`);
}
// Jarak (meter dari kamera) tempat daun datar berganti menjadi daun 3D: di bawah NEAR sepenuhnya 3D,
// di atas FAR sepenuhnya datar, di antaranya keduanya bergantian lewat pola dithering yang sama.
export const LEAF3D_NEAR = 1.8, LEAF3D_FAR = 4.5, LEAF3D_RADIUS = 4.8, LEAF3D_MAX = isMobile ? 600 : 2500;
// diatur oleh pengaturan kualitas: uLeaf3D = 0 → daun 3D mati, daun datar tidak memudar saat dekat
export const leafU = { uLeaf3D: { value: 1 }, uFlower3D: { value: 1 }, uFlowerCut: { value: 1e4 } };
// Gugus bunga datar diganti bunga 3D (di posisi bunga-bunga pada gambarnya): di bawah FL_NEAR meter semuanya
// 3D, di atas FL_FAR semuanya datar, di antaranya tiap gugus berganti pada jarak acaknya sendiri.
export const FL_NEAR = 7, FL_FAR = 13;
S.leaf3DLimit = LEAF3D_MAX;
// fadeNear: gugus bunga datar menghilang saat kamera dekat (digantikan bunga 3D)
export function foliageMaterial(tex, fadeNear) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide, roughness: .75 });
  m.defines = fadeNear ? { FADE_NEAR: '', FL_NEAR: FL_NEAR.toFixed(2), FL_FAR: FL_FAR.toFixed(2) }
    : { LEAF_NEAR: '', LEAF3D_NEAR: LEAF3D_NEAR.toFixed(2), LEAF3D_FAR: LEAF3D_FAR.toFixed(2) };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = timeU;
    sh.uniforms.uCenter = foliageU.uCenter;
    sh.uniforms.uAxes = foliageU.uAxes;
    sh.uniforms.uLeaf3D = leafU.uLeaf3D; sh.uniforms.uFlower3D = leafU.uFlower3D; sh.uniforms.uFlowerCut = leafU.uFlowerCut;
    sh.vertexShader = 'uniform float uTime; uniform vec3 uCenter; uniform vec3 uAxes; uniform float uLeaf3D, uFlower3D, uFlowerCut;\n' + sh.vertexShader
      // normal "kubah" agar tajuk tampak menyatu dan bervolume
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        { vec3 ip = instanceMatrix[3].xyz;
          vec3 fn = normalize((ip - uCenter) / (uAxes * uAxes));
          fn += .3 * vec3(sin(ip.x*12.3 + ip.z), cos(ip.z*9.1), sin(ip.y*7.7 + ip.x));
          transformedNormal = normalize(normalMatrix * normalize(fn)); }`)
      // Memudar per gugus (bukan per piksel, supaya tidak berbintik): tiap bidang mengecil utuh bila
      //  - terlihat dari samping (tampak seperti garis pipih),
      //  - bunga datar: kamera sangat dekat (digantikan bunga 3D), tiap gugus pada jarak acaknya sendiri,
      //  - daun datar: bergantian dengan daun 3D di LEAF3D_NEAR–FAR (angka acak sama dengan daun 3D).
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ipW = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
          vec3 nW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0., 0., 1.));
          vec3 toC = cameraPosition - ipW; float dC = length(toC);
          float vis = smoothstep(.06, .28, abs(dot(nW, toC / max(dC, 1e-4))));
          float rnd = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          #ifdef FADE_NEAR
            // ada bunga 3D pengganti (kualitas sedang/tinggi): bergantian mulai FL_FAR; tanpa itu: hanya saat sangat dekat
            float flod = dC > uFlowerCut ? 1. : smoothstep(rnd - .08, rnd + .08, smoothstep(FL_NEAR, FL_FAR, dC));
            vis *= mix(smoothstep(rnd * .75, rnd * .75 + .25, smoothstep(.9, 2.6, dC)), flod, uFlower3D);
          #endif
          #ifdef LEAF_NEAR
            vis *= mix(1., smoothstep(rnd - .08, rnd + .08, smoothstep(LEAF3D_NEAR, LEAF3D_FAR, dC)), uLeaf3D);
          #endif
          transformed *= vis; }
        // kibasan daun (makin kencang anginnya makin besar); lenturan cabang ditambahkan oleh addTreeWind
        { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x*.35 + ip.z*.27 + ip.y*.5;
          float amp = (.6 + .4 * sin(uTime*.4 + ip.x*.05)) * (.4 + 1.3 * uWindStr);
          transformed.x += sin(uTime*(1.7 + uWindStr) + ph) * .06 * amp;
          transformed.z += cos(uTime*(1.3 + uWindStr) + ph*1.3) * .05 * amp; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(vNormal);');
    if (!fadeNear) { // hanya daun (bukan bunga) yang menguning saat kemarau, tiap daun berbeda kadarnya
      sh.uniforms.uDry = seasonU.uDry;
      sh.vertexShader = 'varying float vRnd;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vRnd = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);');
      sh.fragmentShader = 'uniform float uDry; varying float vRnd;\n' + DRY_GLSL + sh.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb = dryColor(diffuseColor.rgb, uDry * (.35 + .65 * vRnd));');
    }
    addTranslucency(sh, fadeNear ? .5 : .32);
    addTreeWind(sh, 'instance', false);
  };
  return m;
}
export const flowerMats = [flowerTexture(11), flowerTexture(23), flowerTexture(37)].map(t => foliageMaterial(t, true));
export const leafMats = [leafTexture(5), leafTexture(9)].map(t => foliageMaterial(t, false));
export const petalTex = petalTexture();
// serpihan daun kering (musim meranggas): potongan anak tangkai dengan beberapa anak daun menguning
export function litterTexture() {
  const [c, g] = makeCanvas(64, 64);
  g.strokeStyle = '#6b5232'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(32, 62); g.quadraticCurveTo(30, 34, 34, 4); g.stroke();
  for (let k = 0; k < 9; k++) for (const s of [-1, 1]) {
    const y = 56 - k * 6, l = 34 + (Math.random() - .5) * 26;
    g.fillStyle = `hsl(${32 + Math.random() * 18},${45 + Math.random() * 20}%,${l}%)`;
    g.beginPath(); g.ellipse(32 + s * 6, y, 5.5, 2.3, s * -.35, 0, TAU); g.fill();
  }
  return canvasTex(c);
}
export const litterTex = litterTexture();
export const planeGeo = new THREE.PlaneGeometry(1, 1);

// ---------- Bunga 3D ----------
// Atlas 1024x256: [0..216) kelopak merah biasa, [216..432) kelopak "bendera" putih-kuning,
// [512..768) benang sari. Bentuk kelopak berasal dari alpha tekstur, lengkungnya dari geometri.
export const ATLAS = { W: 1024, H: 256, petal: [0, 216], std: [216, 432], stamen: [512, 768] };

export function petalPath(g, cx, hwPx, base, top, tm, wavy) {
  const pts = 48, L = [], Rr = [];
  for (let i = 0; i <= pts; i++) {
    const t = i / pts;
    let hw = t <= tm
      ? .09 + .91 * Math.pow(Math.sin((t / tm) * Math.PI / 2), 1.6)
      : Math.sqrt(Math.max(0, 1 - Math.pow((t - tm) / (1 - tm), 2)));
    if (t > .3) hw *= 1 + wavy * Math.sin(t * 46);
    const y = base - (base - top) * t;
    L.push([cx - hw * hwPx, y]); Rr.push([cx + hw * hwPx, y]);
  }
  g.beginPath(); g.moveTo(...L[0]);
  for (const p of L) g.lineTo(...p);
  for (let i = Rr.length - 1; i >= 0; i--) g.lineTo(...Rr[i]);
  g.closePath();
}

export function flowerAtlas() {
  const { W, H } = ATLAS, [c, g] = makeCanvas(W, H);
  const rnd = mulberry32(77);
  const base = H - 4, top = 6;

  // kelopak merah biasa
  {
    const [x0, x1] = ATLAS.petal, cx = (x0 + x1) / 2, hw = (x1 - x0) / 2 - 6;
    petalPath(g, cx, hw, base, top, .62, .035);
    const gr = g.createLinearGradient(0, base, 0, top);
    gr.addColorStop(0, '#f2c24e'); gr.addColorStop(.12, '#e8a23a'); gr.addColorStop(.22, '#c9231a');
    gr.addColorStop(.55, '#e93a1f'); gr.addColorStop(1, '#ff6630');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 26; i++) { // urat kelopak menyebar
      const a = (i / 25 - .5) * 1.5;
      g.strokeStyle = `rgba(${120 + rnd() * 40},10,8,${.18 + rnd() * .18})`; g.lineWidth = .8 + rnd();
      g.beginPath(); g.moveTo(cx, base - 30);
      g.quadraticCurveTo(cx + Math.sin(a) * hw * .6, base - 130, cx + Math.sin(a) * hw * 1.1, top + 20 + Math.abs(a) * 40); g.stroke();
    }
    for (let i = 0; i < 60; i++) { // kilau halus
      g.fillStyle = `rgba(255,${150 + rnd() * 60},${90 + rnd() * 50},${.06 + rnd() * .08})`;
      g.beginPath(); g.ellipse(cx + (rnd() - .5) * hw * 1.6, top + 20 + rnd() * 150, 2 + rnd() * 6, 8 + rnd() * 16, 0, 0, TAU); g.fill();
    }
    g.restore();
    petalPath(g, cx, hw, base, top, .62, .035);
    g.strokeStyle = 'rgba(140,20,12,.55)'; g.lineWidth = 1.5; g.stroke();
  }

  // kelopak "bendera": putih-krem, bercak & garis merah, pinggir jingga
  {
    const [x0, x1] = ATLAS.std, cx = (x0 + x1) / 2, hw = (x1 - x0) / 2 - 10;
    petalPath(g, cx, hw, base, top, .68, .05);
    const gr = g.createLinearGradient(0, base, 0, top);
    gr.addColorStop(0, '#f0b640'); gr.addColorStop(.3, '#f7d77a'); gr.addColorStop(.5, '#fff6e4');
    gr.addColorStop(.85, '#fff0dc'); gr.addColorStop(1, '#ffb27a');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 34; i++) { // garis merah
      const a = (rnd() - .5) * 1.3, l = 60 + rnd() * 110;
      g.strokeStyle = `rgba(${200 + rnd() * 40},${30 + rnd() * 30},20,${.45 + rnd() * .4})`; g.lineWidth = 1 + rnd() * 2;
      g.beginPath(); g.moveTo(cx + a * 20, base - 70);
      g.quadraticCurveTo(cx + a * hw * .5, base - 70 - l * .5, cx + a * hw * 1.05, base - 70 - l); g.stroke();
    }
    for (let i = 0; i < 70; i++) { // bintik
      g.fillStyle = `rgba(210,${40 + rnd() * 40},25,${.4 + rnd() * .4})`;
      g.beginPath(); g.arc(cx + (rnd() - .5) * hw * 1.5, top + 40 + rnd() * 120, 1 + rnd() * 2.5, 0, TAU); g.fill();
    }
    const edge = g.createRadialGradient(cx, base - 110, 40, cx, base - 110, 150);
    edge.addColorStop(0, 'rgba(255,90,40,0)'); edge.addColorStop(1, 'rgba(240,70,30,.75)');
    g.fillStyle = edge; g.fillRect(x0, 0, x1 - x0, H);
    g.restore();
    petalPath(g, cx, hw, base, top, .68, .05);
    g.strokeStyle = 'rgba(180,40,20,.5)'; g.lineWidth = 1.5; g.stroke();
  }

  // benang sari: tangkai merah panjang melengkung dengan kepala sari gelap
  {
    const [x0, x1] = ATLAS.stamen, cx = (x0 + x1) / 2;
    g.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const pistil = i === 10;
      const ex = cx + (i / 9 - .5) * 150 + (rnd() - .5) * 14, ey = 26 + rnd() * 50 + Math.abs(ex - cx) * .35;
      g.strokeStyle = pistil ? '#9a3a22' : `hsl(${2 + rnd() * 8},80%,${36 + rnd() * 10}%)`;
      g.lineWidth = pistil ? 4 : 3;
      g.beginPath(); g.moveTo(cx + (rnd() - .5) * 8, H - 2);
      g.quadraticCurveTo(cx + (ex - cx) * .2, H * .45, ex, ey); g.stroke();
      if (!pistil) {
        g.fillStyle = '#4a170e';
        g.beginPath(); g.ellipse(ex, ey - 3, 4.5, 7, (ex - cx) * .006, 0, TAU); g.fill();
      }
    }
  }
  const t = canvasTex(c);
  return t;
}

export function makeFlowerGeo() {
  const { W } = ATLAS, parts = [];
  const NU = 5, NV = 2, Wd = .34;
  const jitter = [0, .09, -.06, .05, -.08];
  for (let i = 0; i < 5; i++) {
    const std = i === 0;
    const th = i / 5 * TAU + jitter[i];
    const L = std ? 1.02 : .95, lift = std ? .8 : .3;
    const [a0, a1] = std ? ATLAS.std : ATLAS.petal, u0 = a0 / W, u1 = a1 / W;
    const pos = [], uv = [], idx = [];
    for (let a = 0; a <= NU; a++) {
      const u = a / NU;
      for (let b = 0; b <= NV; b++) {
        const v = b / NV * 2 - 1;
        const f = .3 + .7 * Math.min(1, u * 1.7); // geometri ikut menyempit di pangkal (cakar kelopak)
        const z = v * Wd * f;
        const x = .05 + Math.cos(lift) * u * L;
        const y = Math.sin(lift) * u * L - .2 * u * u * L      // naik lalu melengkung keluar
          + .16 * v * v * u                                   // cekung seperti sendok
          + .035 * Math.sin(v * 3.1 + u * 8 + i) * u;          // bergelombang
        pos.push(x * Math.cos(th) - z * Math.sin(th), y, x * Math.sin(th) + z * Math.cos(th));
        uv.push(u0 + (u1 - u0) * (.5 + .5 * v * f), u);
      }
    }
    for (let a = 0; a < NU; a++) for (let b = 0; b < NV; b++) {
      const p = a * (NV + 1) + b, q = p + NV + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1); // normal menghadap ke atas (muka bunga)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    parts.push(g);
  }
  // benang sari: dua bidang bersilang, condong ke arah kelopak bendera
  const su0 = ATLAS.stamen[0] / W, su1 = ATLAS.stamen[1] / W;
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(.8, .95);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, su0 + (su1 - su0) * uv.getX(i));
    g.translate(0, .475, 0);
    g.rotateX(-.35); g.rotateY(k * Math.PI / 2 + Math.PI / 4);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export const flowerGeo = makeFlowerGeo();
export const budGeo = new THREE.SphereGeometry(1, 7, 5);
export const flower3DMat = new THREE.MeshStandardMaterial({ map: flowerAtlas(), alphaTest: .5, side: THREE.DoubleSide, roughness: .55 });
// bunga yang sudah gugur di tanah: model & tekstur sama, tapi tanpa goyangan angin dan sedikit lebih kusam
export const groundFlowerMat = new THREE.MeshStandardMaterial({ map: flower3DMat.map, alphaTest: .5, side: THREE.DoubleSide, roughness: .7 });
export const budMat = new THREE.MeshStandardMaterial({ roughness: .6 });
// goyangan angin di ruang dunia + normal sedikit diarahkan ke kubah tajuk agar pencahayaannya selaras
export function swayShader(sh, normalBlend, translucency) {
  if (translucency) addTranslucency(sh, translucency);
  sh.uniforms.uTime = timeU; sh.uniforms.uCenter = foliageU.uCenter; sh.uniforms.uAxes = foliageU.uAxes;
  sh.vertexShader = 'uniform float uTime; uniform vec3 uCenter; uniform vec3 uAxes;\n' + sh.vertexShader
    .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      { vec3 ip = instanceMatrix[3].xyz; vec3 fn = normalize((ip - uCenter) / (uAxes * uAxes));
        transformedNormal = normalize(mix(normalize(transformedNormal), normalize(normalMatrix * fn), ${normalBlend.toFixed(2)})); }`)
    .replace('#include <project_vertex>', `
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
      { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x*.35 + ip.z*.27 + ip.y*.5;
        float amp = (.6 + .4 * sin(uTime*.4 + ip.x*.05)) * (.4 + 1.3 * uWindStr);
        mvPosition.x += sin(uTime*(1.7 + uWindStr) + ph) * .045 * amp;
        mvPosition.z += cos(uTime*(1.3 + uWindStr) + ph*1.3) * .04 * amp;
        mvPosition.xyz += treeSway(ip); }                     // ikut lenturan cabang
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  addTreeWind(sh, 'instance', false);
}
flower3DMat.onBeforeCompile = sh => swayShader(sh, .35, .55);
budMat.onBeforeCompile = sh => swayShader(sh, .2, 0);

// ---------- Polong biji ----------
// Berdasarkan foto referensi (Wikimedia Commons) & deskripsi botani (NTBG, USDA FS, Agroforestree):
//  - pita pipih 30–60 cm × 5–7 cm × ±5 mm, lebarnya hampir rata sepanjang polong
//  - leher sempit di tangkai, ujung tumpul membulat, lengkung halus (sabit / huruf S)
//  - tepi menebal (bibir sambungan), garis-garis melintang halus di tiap ruang biji, agak mengilap
//  - tua: merah marun s/d hampir hitam; lapuk: cokelat keabuan; muda: hijau kekuningan
// Panjang geometri = 1 (diskalakan per instance pada sumbu Y); lebar & tebal dalam meter.
export const POD_SEEDS = 18;
export function makePodGeo(bend, sCurve, twist) {
  const NL = 40, NR = 12, W = .03, T = .0042, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NL; i++) {
    const t = .5 - .5 * Math.cos(Math.PI * i / NL); // lebih rapat di kedua ujung agar ujungnya membulat halus
    const neck = t < .07 ? .12 + .88 * THREE.MathUtils.smoothstep(t, 0, .07) : 1;
    const tip = t > .92 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - .92) / .08, 2))) : 1;
    const chamber = .5 + .5 * Math.cos(t * TAU * POD_SEEDS);           // ruang-ruang biji
    const w = W * neck * Math.max(tip, .001) * (1 + .03 * chamber);
    const cx = bend * (Math.sin(Math.PI * t) * .6 + t * t * .4) + sCurve * Math.sin(TAU * t) * .5;
    const tw = twist * t;
    for (let j = 0; j <= NR; j++) {
      const a = j / NR * TAU, c = Math.cos(a), s = Math.sin(a);
      const xn = Math.sign(c) * Math.pow(Math.abs(c), .35);               // penampang pipih bertepi tumpul
      const rim = Math.exp(-Math.pow((Math.abs(xn) - .82) / .13, 2));    // bibir tepi yang menebal
      const bulge = chamber * (1 - xn * xn);                             // tonjolan biji di tengah
      const px = w * xn;
      const pz = T * neck * Math.max(tip, .2) * Math.sign(s) * Math.pow(Math.abs(s), .7) * (.72 + .4 * rim + .3 * bulge);
      pos.push(cx + px * Math.cos(tw) - pz * Math.sin(tw), -t, px * Math.sin(tw) + pz * Math.cos(tw));
      uv.push(j / NR, t);
    }
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // tangkai kecil di pangkal polong (tidak ikut diskalakan panjang: dibuat pendek)
  const stalk = new THREE.CylinderGeometry(.005, .007, .025, 6, 1, true).translate(0, .008, 0);
  const su = stalk.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, .25, .002);
  return mergeGeometries([g, stalk]);
}
// tiga variasi bentuk: agak lurus, sabit, dan huruf S yang terpilin (polong tua)
export const podGeos = [makePodGeo(.05, 0, .25), makePodGeo(.11, .015, -.45), makePodGeo(.03, .06, 1.0)];

// Tekstur (abu-abu terang, warna asli dari warna instance): garis melintang tiap ruang biji,
// tepi lebih gelap, serat memanjang halus. Dipakai juga sebagai bump map.
export function podTexture() {
  const Wt = 128, Ht = 1024, [c, g] = makeCanvas(Wt, Ht);
  g.fillStyle = '#d6cec6'; g.fillRect(0, 0, Wt, Ht);
  for (let i = 0; i < 260; i++) { // serat memanjang
    g.fillStyle = `rgba(${Math.random() < .5 ? '60,45,40' : '255,245,235'},${.05 + Math.random() * .08})`;
    g.fillRect(Math.random() * Wt, Math.random() * Ht, 1 + Math.random() * 2, 30 + Math.random() * 160);
  }
  const lines = POD_SEEDS * 3;     // tiap ruang biji punya beberapa garis halus
  for (let k = 0; k < lines; k++) {
    const y = (k + .5) / lines * Ht + (Math.random() - .5) * 4, strong = k % 3 === 0;
    for (const side of [0, 64]) {   // dua muka polong (u 0–.5 dan .5–1)
      const x0 = side + 8, x1 = side + 56;
      g.strokeStyle = `rgba(40,25,20,${strong ? .26 : .1})`; g.lineWidth = strong ? 1.6 : 1;
      g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + (Math.random() - .5) * 10, x1, y + (Math.random() - .5) * 6); g.stroke();
      if (strong) {
        g.strokeStyle = 'rgba(255,248,240,.12)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x0, y + 2); g.lineTo(x1, y + 2); g.stroke();
      }
    }
  }
  for (const x of [0, 64, 128]) { // tepi/bibir polong lebih gelap
    const gr = g.createLinearGradient(x - 12, 0, x + 12, 0);
    gr.addColorStop(0, 'rgba(30,20,15,0)'); gr.addColorStop(.5, 'rgba(30,20,15,.35)'); gr.addColorStop(1, 'rgba(30,20,15,0)');
    g.fillStyle = gr; g.fillRect(x - 12, 0, 24, Ht);
  }
  for (let i = 0; i < 40; i++) { // bercak kecil
    g.fillStyle = `rgba(${Math.random() < .5 ? '50,35,30' : '235,225,210'},${.15 + Math.random() * .2})`;
    g.beginPath(); g.ellipse(Math.random() * Wt, Math.random() * Ht, 1 + Math.random() * 4, 2 + Math.random() * 8, 0, 0, TAU); g.fill();
  }
  return canvasTex(c);
}
export const podTex = podTexture();
export const podTwigGeo = new THREE.CylinderGeometry(.007, .01, 1, 5, 1, true).translate(0, -.5, 0);
export const podTwigMat = new THREE.MeshStandardMaterial({ color: 0x6e5c4e, roughness: .9 });
podTwigMat.onBeforeCompile = sh => addTreeWind(sh, 'instance', true);
export const podMat = new THREE.MeshStandardMaterial({ map: podTex, bumpMap: podTex, bumpScale: .8, roughness: .45, side: THREE.DoubleSide });
// Polong berayun seperti bandul dari tangkainya: condong searah angin, berayun lebih lebar
// saat angin kencang, dan pangkalnya ikut lenturan cabang.
podMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = timeU;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <project_vertex>', `
    vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
    { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x*.7 + ip.z*.5;
      float d = max(-position.y, 0.) * length(instanceMatrix[1].xyz);           // jarak dari tangkai (meter)
      float ang = uWindStr * (.28 + .18 * sin(uTime*(1.1 + uWindStr) + ph)) + .05 * sin(uTime*1.1 + ph);
      float side = .35 * sin(uTime*2.1 + ph*1.7) * (.2 + uWindStr);
      vec2 w = (uWindDir * ang + vec2(-uWindDir.y, uWindDir.x) * side) * d;
      mvPosition.xyz += vec3(w.x, -dot(w, w) * .5, w.y) + treeSway(ip); }
    mvPosition = modelViewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;`);
  addTreeWind(sh, 'instance', false);
};

/**
 * Tabung meruncing untuk batang/cabang.
 * o.flare / o.flareLen : pangkal melebar (kerah cabang / akar banir), meluruh sepanjang flareLen meter
 * o.noise              : penampang tidak bulat sempurna (alur & tonjolan kayu)
 * o.flute              : alur dalam di pangkal batang utama
 * o.ao / o.aoStart     : penggelapan di sambungan, mulai dari titik cabang keluar dari induknya
 * o.cap                : ujung ditutup kubah agar tidak terlihat bolong
 * Atribut aAxis = titik sumbu tiap cincin: dipakai shader pertumbuhan untuk memanjangkan dan
 * menebalkan cabang secara terpisah (lihat wind.js).
 */
export function tubeGeo(curve, r0, r1, tubular, radial, o = {}) {
  const flare = o.flare || 0, flareLen = o.flareLen || .3, noise = o.noise || 0, flute = o.flute || 0;
  const ph = o.phase || 0, ao = o.ao || 0, aoStart = o.aoStart || 0, aoLen = Math.max(r0 * 2.2, .05);
  const capRings = o.cap ? 3 : 0;
  const frames = curve.computeFrenetFrames(tubular, false);
  const len = curve.getLength();
  const rings = tubular + 1 + capRings, n = rings * (radial + 1);
  const pos = new Float32Array(n * 3), axis = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  const P = new V3(), uRep = Math.max(1, Math.round(r0 * 10));
  let k = 0, m = 0;

  const shape = (a, dist) => 1
    + noise * (.6 * Math.sin(3 * a + ph + dist * .9) + .4 * Math.sin(5 * a + ph * 2.1 - dist * 1.7))
    + flute * Math.exp(-dist / .9) * Math.pow(Math.abs(Math.sin(3.5 * a + ph)), 3);
  const shadeAt = (dist, y) => {
    let s = 1 - ao * Math.exp(-Math.max(0, dist - aoStart) / aoLen);
    s *= THREE.MathUtils.lerp(.72, 1, THREE.MathUtils.clamp(y / 1.4, 0, 1)); // lebih gelap dekat tanah
    return s * (.94 + .06 * Math.sin(dist * 2.3 + ph));
  };
  const pushRing = (C, N, B, T, r, dist, v, capK) => {
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * TAU, s = Math.sin(a), c = -Math.cos(a);
      let nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
      const rr = r * shape(a, dist);
      pos[k] = C.x + rr * nx; pos[k + 1] = C.y + rr * ny; pos[k + 2] = C.z + rr * nz;
      axis[k] = C.x; axis[k + 1] = C.y; axis[k + 2] = C.z; // titik sumbu cincin ini (untuk pertumbuhan)
      if (capK) { // normal kubah: campuran radial dan arah ujung
        nx = nx * Math.cos(capK) + T.x * Math.sin(capK); ny = ny * Math.cos(capK) + T.y * Math.sin(capK); nz = nz * Math.cos(capK) + T.z * Math.sin(capK);
      }
      nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      const sh = shadeAt(dist, C.y); col[k] = col[k + 1] = col[k + 2] = sh;
      k += 3;
      uv[m++] = j / radial * uRep; uv[m++] = v;
    }
  };

  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular, dist = t * len; curve.getPointAt(t, P);
    const r = (r0 + (r1 - r0) * t) * (1 + flare * Math.exp(-dist / flareLen));
    pushRing(P, frames.normals[i], frames.binormals[i], frames.tangents[i], r, dist, dist, 0);
  }
  if (capRings) {
    const T = frames.tangents[tubular], N = frames.normals[tubular], B = frames.binormals[tubular], C = new V3();
    for (let c = 1; c <= capRings; c++) {
      const ang = c / capRings * Math.PI / 2;
      C.copy(P).addScaledVector(T, r1 * .8 * Math.sin(ang));
      pushRing(C, N, B, T, Math.max(r1 * Math.cos(ang), 1e-4), len, len + r1 * ang, ang);
    }
  }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j, c = b + 1, d = a + 1;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aAxis', new THREE.BufferAttribute(axis, 3));
  g.setIndex(idx);
  return g;
}

export function rotateAway(d, ang, az) {
  const ref = Math.abs(d.y) < .9 ? new V3(0, 1, 0) : new V3(1, 0, 0);
  const u = new V3().crossVectors(d, ref).normalize();
  const v = new V3().crossVectors(d, u).normalize();
  const perp = u.multiplyScalar(Math.cos(az)).addScaledVector(v, Math.sin(az));
  return d.clone().multiplyScalar(Math.cos(ang)).addScaledVector(perp, Math.sin(ang)).normalize();
}

// Daun lembaga (kotiledon) kecambah: dua daun tebal membulat berwarna hijau, ikut lenturan angin.
// Panjang geometri = 1 pada sumbu x (diskalakan per instance).
export const cotyledonGeo = new THREE.SphereGeometry(.5, 18, 10);
export const cotyledonMat = new THREE.MeshStandardMaterial({ color: 0x6c9a32, roughness: .5 });
cotyledonMat.onBeforeCompile = sh => addTreeWind(sh, 'instance', true);
