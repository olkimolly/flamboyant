// Angin: fungsi lenturan pohon bersama (shader + material bayangan yang ikut bergoyang).
import * as THREE from 'three';
import { TAU, growU, isMobile, scene } from './core.js';
import { lawn } from './textures.js';
import { DRY_GLSL, WORN_GLSL, macro, seasonU, timeU, wornU } from './ground.js';

// ---------- Angin ----------
// Satu fungsi lenturan untuk seluruh pohon, dihitung dari posisi dunia: makin jauh dari batang
// dan makin tinggi, makin besar ayunannya (pangkal batang & akar diam). Kekuatan angin naik-turun
// sebagai hembusan, sesekali ada hembusan kencang, dan gelombangnya merambat searah angin.
// Batang (per titik) dan daun/bunga/polong (per posisi instance) memakai fungsi yang sama,
// sehingga semuanya tetap menempel pada cabang saat bergoyang.
export const windU = { uWindStr: { value: .3 }, uWindDir: { value: new THREE.Vector2(.94, .33).normalize() } };
export const WIND_GLSL = `
uniform float uWindStr; uniform vec2 uWindDir;
vec3 treeSway(vec3 p) {
  float r = length(p.xz), h = max(p.y - 1.2, 0.);
  float bend = h * h * .01 + r * r * .0035 * smoothstep(1.5, 3., p.y);
  float along = dot(p.xz, uWindDir);
  float burst = 1. + .7 * pow(max(sin(uTime * .17 + .8), 0.), 6.);          // sesekali hembusan kencang
  float gust = uWindStr * burst * (.65 + .35 * sin(uTime * .53 - along * .12) * sin(uTime * .21 + 1.7));
  float sway = .55 + .45 * sin(uTime * 1.05 - along * .22);                  // ayunan maju-mundur searah angin
  float flick = sin(uTime * 2.6 + p.x * .9 + p.z * .7 + p.y * .5);           // getaran ranting kecil
  vec2 o = uWindDir * gust * sway * bend + vec2(-uWindDir.y, uWindDir.x) * flick * gust * bend * .25;
  return vec3(o.x, -length(o) * .12, o.y);
}
`;
// Pertumbuhan (lihat tree.js):
//  - batang ('mesh'): tiap titik membawa aBase (pangkal cabangnya), aAxis (titik sumbu cincinnya) &
//    aLife (mulai tumbuh, lama tumbuh). Cabang memanjang dari pangkalnya saat uAge melewati waktu
//    tumbuhnya, sedangkan tebalnya bertambah lebih lambat sampai pohon dewasa — pohon muda ramping.
//  - tajuk ('instance'): tiap instance membawa aLife (muncul, gugur; 0 = tidak pernah gugur) dan
//    membesar dari ukuran nol. Instance tanpa atribut ini membaca (0, 0) = selalu tampil.
const GROW_INSTANCE = `
attribute vec2 aLife; uniform float uAge;
float treeGrow() {
  float g = smoothstep(aLife.x, aLife.x + .05, uAge);
  if (aLife.y > 0.) g *= 1. - smoothstep(aLife.y, aLife.y + .06, uAge);
  return g;
}
`;
const GROW_MESH = `
attribute vec4 aBase; attribute vec3 aAxis; attribute vec2 aLife; uniform float uAge; varying float vGreen;
vec3 treeGrowMesh(vec3 p) {
  vGreen = 1. - smoothstep(.04, .26, uAge - aLife.x);                         // tunas baru masih hijau
  float g = clamp((uAge - aLife.x) / max(aLife.y, 1e-3), 0., 1.);
  g = 1. - (1. - g) * (1. - g);                                                // panjang: cepat di awal, melambat
  float f = clamp((uAge - aLife.x) / max(1. - aLife.x, .05), 0., 1.);
  float thick = (.015 + .985 * pow(f, 1.3)) * g;                           // tebal
  // ujung cabang yang sedang memanjang meruncing (u = posisi relatif di sepanjang cabang)
  float u = length(aAxis - aBase.xyz) / max(aBase.w, 1e-3);
  thick *= 1. - smoothstep(.3, 1., u) * .85 * (1. - g * g);
  return aBase.xyz + (aAxis - aBase.xyz) * g + (p - aAxis) * thick;
}
`;
// mode 'instance': geser seluruh instance sesuai posisinya; mode 'mesh': geser tiap titik (batang)
export function addTreeWind(sh, mode, needTime) {
  sh.uniforms.uTime = timeU; sh.uniforms.uWindStr = windU.uWindStr; sh.uniforms.uWindDir = windU.uWindDir;
  sh.uniforms.uAge = growU.uAge;
  sh.vertexShader = sh.vertexShader.replace('void main() {', (needTime ? 'uniform float uTime;\n' : '') + WIND_GLSL
    + (mode === 'mesh' ? GROW_MESH : GROW_INSTANCE) + 'void main() {');
  if (mode === 'mesh') {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed = treeGrowMesh(transformed);\n transformed += treeSway(transformed);');
    if (sh.fragmentShader.includes('#include <color_fragment>')) // kulit batang: tunas muda hijau, lalu berkayu
      sh.fragmentShader = 'varying float vGreen;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .34, .09) * (.6 + .4 * vColor.g), vGreen * .85);');
  } else {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= treeGrow();');
  }
  if (mode !== 'mesh' && sh.vertexShader.includes('#include <project_vertex>')) {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
      mvPosition.xyz += treeSway(instanceMatrix[3].xyz);
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  }
}
// Bayangan juga harus ikut bergoyang: material depth khusus dengan lenturan yang sama.
export const _windDepth = new Map();
export function windDepthMaterial(map, mode) {
  const key = (map ? map.uuid : 'none') + mode;
  if (_windDepth.has(key)) return _windDepth.get(key);
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: map || null, alphaTest: map ? .5 : 0 });
  m.onBeforeCompile = sh => addTreeWind(sh, mode, true);
  m.customProgramCacheKey = () => 'wind-depth-' + mode;
  _windDepth.set(key, m);
  return m;
}

// Rumput 3D: tiap instance adalah satu rumpun berisi 7 helai tipis (lebar ±1,5 cm) yang melengkung
// ke arah berbeda. Tinggi rumput yang dipangkas 5–10 cm. Warnanya diambil dari rata-rata tekstur
// tanah (ditambah variasi skala besar yang sama), jadi helai 3D dan tekstur menyatu tanpa batas.
export function tuftGeometry(blades) {
  const pos = [], col = [], nor = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = b / blades * TAU + Math.random() * .8;
    const rr = Math.random() * .06, ox = Math.cos(a) * rr, oz = Math.sin(a) * rr;
    const h = .55 + Math.random() * .45;                 // tinggi relatif (diskalakan per instance)
    const w = .005 + Math.random() * .0035;              // setengah lebar helai (meter)
    const face = Math.random() * TAU, fx = Math.cos(face), fz = Math.sin(face);
    const bend = .012 + Math.random() * .03, bx = Math.cos(a), bz = Math.sin(a); // melengkung keluar rumpun
    const base = pos.length / 3;
    [[0, w, .78], [.45, w * .8, .95], [1, 0, 1.1]].forEach(([t, ww, shade], k) => {
      const cx = ox + bx * bend * t * t, cz = oz + bz * bend * t * t, y = h * t;
      if (k < 2) {
        pos.push(cx - fx * ww, y, cz - fz * ww, cx + fx * ww, y, cz + fz * ww);
        col.push(shade, shade, shade, shade, shade, shade); nor.push(0, 1, 0, 0, 1, 0);
      } else { pos.push(cx, y, cz); col.push(shade, shade, shade); nor.push(0, 1, 0); }
    });
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); // normal ke atas: pencahayaan sama dengan tanah
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
export function makeGrass(count, radius) {
  const geo = tuftGeometry(9);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .95, envMapIntensity: .45 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = timeU;
    sh.uniforms.uWindStr = windU.uWindStr;
    sh.uniforms.uWorn = wornU.uWorn; sh.uniforms.uWornDir = wornU.uWornDir;
    sh.vertexShader = 'uniform float uTime; uniform float uWindStr;\n' + WORN_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = instanceMatrix[3].xyz; float h = position.y;
        transformed *= 1. - wornAt(ip.xz, 0.) * .97;                 // terinjak di bawah ayunan
        // gelombang hembusan merambat di atas rumput; makin kencang angin makin rebah
        float gust = (.6 + .4 * sin(uTime * .35 + ip.x * .08 - uTime * uWindStr * .8)) * (.3 + 1.6 * uWindStr);
        float s = (sin(uTime*(1.8 + uWindStr * 2.) + ip.x*.7 + ip.z*.5) + .4*sin(uTime*3.1 + ip.z*1.9)) * gust;
        transformed.x += (s + uWindStr * .8) * .02 * h * h; transformed.z += s * .012 * h * h; }`);
    // sisi belakang helai jangan dibalik normalnya (akan menghadap ke bawah dan tampak gelap)
    sh.uniforms.uDry = seasonU.uDry;
    sh.fragmentShader = 'uniform float uDry;\n' + DRY_GLSL + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = dryColor(diffuseColor.rgb, uDry * .62);');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const d = new THREE.Object3D(), col = new THREE.Color();
  const SHADE_R = 9.5; // perkiraan jari-jari tajuk
  for (let i = 0; i < count; i++) {
    let a, r, keep;
    do { // makin dekat batang makin jarang (tanah gundul), di bawah tajuk sedikit lebih jarang
      a = Math.random() * TAU; r = .5 + Math.sqrt(Math.random()) * radius;
      keep = r < 4 ? .03 + .97 * Math.pow(THREE.MathUtils.smoothstep(r, 1.4, 4), 1.5) : r < SHADE_R ? .85 : 1;
    } while (Math.random() > keep);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    d.position.set(x, 0, z);
    d.rotation.set((Math.random() - .5) * .25, Math.random() * TAU, (Math.random() - .5) * .25);
    const fade = 1 - THREE.MathUtils.smoothstep(r, radius * .6, radius);  // memudar ke tekstur di kejauhan
    const nearTrunk = THREE.MathUtils.smoothstep(r, 1.4, 5);               // rumput dekat batang lebih pendek & jarang
    const H = (.05 + Math.random() * .05) * (.2 + .8 * fade) * (.55 + .45 * nearTrunk);
    const s = .85 + Math.random() * .4;
    d.scale.set(s, H, s);
    d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    // warna = rata-rata tekstur tanah × variasi kecil × variasi skala besar (sama seperti shader tanah)
    const [mr, mg, mb] = macro.sample(x, z), v = .85 + Math.random() * .3, hueShift = (Math.random() - .5) * .08;
    col.copy(lawn.mean).multiplyScalar(v * 1.25); // kompensasi: rata-rata dihitung di ruang sRGB
    col.r *= (1 + (mr - 1) * .75) * (1 + hueShift); col.g *= 1 + (mg - 1) * .75; col.b *= (1 + (mb - 1) * .75) * (1 - hueShift);
    mesh.setColorAt(i, col);
  }
  mesh.receiveShadow = true;
  return mesh;
}
export const grass = makeGrass(isMobile ? 22000 : 80000, 26);
scene.add(grass);
