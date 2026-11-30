// Tanah: variasi warna skala besar, tekstur rumput, tanah gundul, helai rumput 3D, dan bangku taman.
import * as THREE from 'three';
import { S, TAU, scene } from './core.js';
import { LAWN_TILE, canvasTex, lawn, makeCanvas } from './textures.js';

// ---------- Tanah & rumput ----------
// Variasi warna skala besar (petak rumput kering kekuningan & petak hijau gelap) agar tekstur
// rumput tidak terlihat berulang. Nilai 128 = netral; dipakai di shader tanah & warna helai rumput.
export const MACRO_SCALE = .012;
// 0 = segar, 1 = kemarau: warna hijau digeser ke kuning-cokelat (dipakai tanah, rumput, daun)
export const seasonU = { uDry: { value: 0 } };
export const DRY_GLSL = `vec3 dryColor(vec3 c, float amt){
  float l = dot(c, vec3(.3, .59, .11));
  return mix(c, l * vec3(1.45, 1.12, .5), amt); }\n`;
export const macro = (() => {
  const S = 256, [c, g] = makeCanvas(S, S);
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, S, S);
  const blob = (x, y, r, rgb, a) => {
    for (const ox of [0, x < r ? S : 0, x > S - r ? -S : 0]) for (const oy of [0, y < r ? S : 0, y > S - r ? -S : 0]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  };
  for (let i = 0; i < 70; i++) blob(Math.random() * S, Math.random() * S, 10 + Math.random() * 40, '168,152,96', .35 + Math.random() * .3);  // kering
  for (let i = 0; i < 70; i++) blob(Math.random() * S, Math.random() * S, 10 + Math.random() * 40, '96,118,90', .35 + Math.random() * .3);   // lebat
  for (let i = 0; i < 400; i++) blob(Math.random() * S, Math.random() * S, 2 + Math.random() * 6, Math.random() < .5 ? '150,140,105' : '105,120,95', .4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const data = g.getImageData(0, 0, S, S).data;
  const sample = (x, z) => { // faktor warna (0..2) di posisi dunia
    const u = ((x * MACRO_SCALE + .5) % 1 + 1) % 1, v = ((-z * MACRO_SCALE + .5) % 1 + 1) % 1; // sama dengan shader
    const i = (Math.floor((1 - v) * S) % S * S + Math.floor(u * S) % S) * 4;
    return [data[i] / 128, data[i + 1] / 128, data[i + 2] / 128];
  };
  return { tex, sample };
})();

// Detail rumput untuk tampilan dekat: ubin 40 cm (±0,8 mm per piksel) berisi ribuan helai tipis dari atas
// dengan celah gelap di antaranya. Warna rata-rata ubin dipakai untuk menyamakan dengan tekstur rumput kasar.
export const LAWN_DETAIL_TILE = .4;
export function lawnDetailTexture() {
  const S = 512, [c, g] = makeCanvas(S, S);
  g.fillStyle = '#26381a'; g.fillRect(0, 0, S, S);                       // celah gelap di dasar rumput
  const wrapDraw = (x, y, r, fn) => {
    for (const ox of [0, x < r ? S : 0, x > S - r ? -S : 0]) for (const oy of [0, y < r ? S : 0, y > S - r ? -S : 0]) fn(x + ox, y + oy);
  };
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {                                         // helai: garis tipis melengkung ke segala arah
    const x = Math.random() * S, y = Math.random() * S, L = 10 + Math.random() * 26, a = Math.random() * TAU;
    const bend = (Math.random() - .5) * 8, dx = Math.cos(a) * L, dy = Math.sin(a) * L;
    const dry = Math.random() < .07, l = 24 + Math.random() * 22 + i / 5200 * 10;  // helai belakangan (di atas) lebih terang
    const col = dry ? `hsl(${48 + Math.random() * 10},${35 + Math.random() * 15}%,${40 + Math.random() * 14}%)`
                    : `hsl(${88 + Math.random() * 22},${38 + Math.random() * 22}%,${l}%)`;
    g.strokeStyle = col; g.lineWidth = 1.3 + Math.random() * 1.4;
    wrapDraw(x, y, L + 6, (X, Y) => {
      g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + dx / 2 - dy / L * bend, Y + dy / 2 + dx / L * bend, X + dx, Y + dy); g.stroke();
    });
  }
  return canvasTex(c, true);
}
export const lawnDetail = lawnDetailTexture();
export const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64),
  new THREE.MeshStandardMaterial({ map: lawn.tex, bumpMap: lawn.tex, bumpScale: .6, roughness: 1, envMapIntensity: .45 }));
ground.material.map.repeat.set(440 / LAWN_TILE, 440 / LAWN_TILE);
ground.material.onBeforeCompile = sh => {
  sh.uniforms.uMacro = { value: macro.tex };
  sh.uniforms.uDry = seasonU.uDry;
  sh.uniforms.uLawnDetail = { value: lawnDetail };
  sh.vertexShader = 'varying vec2 vGP;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vGP = (modelMatrix * vec4(transformed, 1.)).xz;');
  sh.fragmentShader = 'uniform sampler2D uMacro; uniform sampler2D uLawnDetail; uniform float uDry; varying vec2 vGP;\n' + DRY_GLSL + sh.fragmentShader.replace('#include <map_fragment>',
    `#include <map_fragment>
     // dari dekat (< ±3 m): helai halus menggantikan tekstur kasar; warnanya disamakan dengan warna rata-rata setempat
     { float nearK = 1. - smoothstep(.8, 3.5, distance(cameraPosition.xz, vGP) + max(cameraPosition.y - 1.5, 0.));
       if (nearK > 0.) {
         vec3 low = texture2D(map, vMapUv, 4.).rgb;
         vec3 d1 = texture2D(uLawnDetail, vGP / ${LAWN_DETAIL_TILE.toFixed(2)}).rgb;
         vec3 d2 = texture2D(uLawnDetail, vGP / ${(LAWN_DETAIL_TILE * 1.43).toFixed(3)} + vec2(.37, .61)).rgb;
         vec3 det = mix(d1, d2, smoothstep(.42, .58, texture2D(uMacro, vGP * .7).g));
         vec3 avg = texture2D(uLawnDetail, vec2(.5), 12.).rgb;   // warna rata-rata ubin (mipmap terkecil)
         diffuseColor.rgb = mix(diffuseColor.rgb, det * clamp(low / max(avg, vec3(.01)), .4, 2.5), nearK);
       } }
     vec3 mac = texture2D(uMacro, vec2(vGP.x, -vGP.y) * ${MACRO_SCALE} + .5).rgb;
     diffuseColor.rgb *= mix(vec3(1.), mac * 2., .75);
     diffuseColor.rgb = dryColor(diffuseColor.rgb, uDry * (.55 + .35 * clamp((mac.r - .45) * 6., 0., 1.)));`);
};
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Tanah gundul di sekitar pangkal batang: di bawah tajuk yang rapat rumput sulit tumbuh.
// Tepinya tidak rata, dengan serpihan anak daun kering, ranting kecil dan kerikil.
export function soilTexture() {
  const S = 1024, [c, g] = makeCanvas(S, S), C = S / 2;
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * TAU, d = Math.pow(Math.random(), .8) * C * .9, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
    const fall = Math.pow(1 - d / (C * .9), 1.3), r = 20 + Math.random() * 60;
    const l = 22 + Math.random() * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsla(${24 + Math.random() * 12},${22 + Math.random() * 14}%,${l}%,${.35 * fall})`);
    gr.addColorStop(1, `hsla(30,25%,${l}%,0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) { // anak daun kering, ranting, kerikil
    const a = Math.random() * TAU, d = Math.pow(Math.random(), .7) * C * .85, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
    const al = .8 * Math.pow(1 - d / (C * .85), .6), t = Math.random();
    if (t < .7) { g.fillStyle = `hsla(${35 + Math.random() * 25},${40 + Math.random() * 25}%,${32 + Math.random() * 22}%,${al})`;
      g.beginPath(); g.ellipse(x, y, 2 + Math.random() * 2.5, 1 + Math.random(), Math.random() * TAU, 0, TAU); g.fill(); }
    else if (t < .85) { g.strokeStyle = `rgba(70,52,38,${al})`; g.lineWidth = 1.5; const l = 8 + Math.random() * 22, b = Math.random() * TAU;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); }
    else { g.fillStyle = `rgba(${150 + Math.random() * 40},${140 + Math.random() * 35},${120 + Math.random() * 30},${al})`;
      g.beginPath(); g.arc(x, y, 1 + Math.random() * 2, 0, TAU); g.fill(); }
  }
  return canvasTex(c);
}
// Detail tanah untuk tampilan dekat: satu ubin = 25 cm (±0,5 mm per piksel), bisa diulang tanpa sambungan.
// Butiran halus, gumpalan kecil bertepi terang-gelap (kesan timbul), kerikil, serpihan anak daun kering
// (±5 mm) dan ranting halus. Dipakai shader tanah gundul hanya di dekat kamera.
export const SOIL_DETAIL_TILE = .25;
export function soilDetailTexture() {
  const S = 512, [c, g] = makeCanvas(S, S);
  // dasar: butiran per piksel dengan variasi gelap-terang
  const img = g.createImageData(S, S), d = img.data;
  for (let i = 0; i < S * S; i++) {
    const v = .86 + Math.random() * .24 + (Math.random() < .03 ? -.22 : 0);
    d[i * 4] = 92 * v; d[i * 4 + 1] = 68 * v; d[i * 4 + 2] = 48 * v; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // gambar berulang di tepi agar ubin menyambung
  const wrap = (x, y, r, fn) => {
    for (const ox of [0, x < r ? S : 0, x > S - r ? -S : 0]) for (const oy of [0, y < r ? S : 0, y > S - r ? -S : 0]) fn(x + ox, y + oy);
  };
  const ell = (x, y, rx, ry, rot, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
  for (let i = 0; i < 3200; i++) { // remah & gumpalan tanah kecil: warnanya dekat warna dasar, bayangan tipis
    const x = Math.random() * S, y = Math.random() * S, r = .8 + Math.pow(Math.random(), 2.5) * 4.5, rot = Math.random() * TAU;
    const l = 24 + Math.random() * 9, h = 22 + Math.random() * 10, a = .55 + Math.random() * .35;
    wrap(x, y, r + 2, (X, Y) => {
      ell(X + r * .3, Y + r * .35, r, r * .8, rot, 'rgba(25,16,10,.22)');
      ell(X, Y, r, r * .8, rot, `hsla(${h},30%,${l}%,${a})`);
      if (r > 2) ell(X - r * .3, Y - r * .3, r * .45, r * .3, rot, `hsla(${h},26%,${l + 7}%,.3)`);
    });
  }
  for (let i = 0; i < 55; i++) { // kerikil kecil keabuan (tidak terlalu terang)
    const x = Math.random() * S, y = Math.random() * S, r = 1.2 + Math.random() * 3, rot = Math.random() * TAU;
    const l = 34 + Math.random() * 14;
    wrap(x, y, r + 2, (X, Y) => {
      ell(X + r * .35, Y + r * .4, r, r * .7, rot, 'rgba(20,14,10,.35)');
      ell(X, Y, r, r * .7, rot, `hsl(${28 + Math.random() * 12},${6 + Math.random() * 8}%,${l}%)`);
      ell(X - r * .3, Y - r * .3, r * .35, r * .22, rot, 'rgba(255,248,235,.18)');
    });
  }
  for (let i = 0; i < 45; i++) { // serpihan anak daun kering (±5 × 2 mm) dengan tulang daun
    const x = Math.random() * S, y = Math.random() * S, L = 7 + Math.random() * 6, W = 2.2 + Math.random() * 1.4, rot = Math.random() * TAU;
    const col = Math.random() < .55 ? `hsl(${30 + Math.random() * 10},${26 + Math.random() * 14}%,${26 + Math.random() * 12}%)`
                                     : `hsl(${20 + Math.random() * 10},${24 + Math.random() * 12}%,${15 + Math.random() * 8}%)`;
    wrap(x, y, L + 2, (X, Y) => {
      ell(X + 1.2, Y + 1.4, L, W, rot, 'rgba(20,12,8,.4)');
      ell(X, Y, L, W, rot, col);
      g.strokeStyle = 'rgba(30,20,12,.45)'; g.lineWidth = .7;
      g.beginPath(); g.moveTo(X - Math.cos(rot) * L * .9, Y - Math.sin(rot) * L * .9); g.lineTo(X + Math.cos(rot) * L * .9, Y + Math.sin(rot) * L * .9); g.stroke();
    });
  }
  for (let i = 0; i < 18; i++) { // ranting halus
    const x = Math.random() * S, y = Math.random() * S, L = 15 + Math.random() * 40, b = Math.random() * TAU, w = 1.2 + Math.random() * 1.3;
    const ex = Math.cos(b) * L, ey = Math.sin(b) * L, bend = (Math.random() - .5) * 10;
    wrap(x, y, L + 4, (X, Y) => {
      for (const [ox, oy, col, lw] of [[1.2, 1.4, 'rgba(15,10,6,.45)', w + .6], [0, 0, `hsl(${22 + Math.random() * 8},30%,${22 + Math.random() * 10}%)`, w]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
        g.beginPath(); g.moveTo(X + ox, Y + oy); g.quadraticCurveTo(X + ex / 2 - ey / L * bend + ox, Y + ey / 2 + ex / L * bend + oy, X + ex + ox, Y + ey + oy); g.stroke();
      }
    });
  }
  return canvasTex(c, true);
}
export const soilDetail = soilDetailTexture();
export const soil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({
  map: soilTexture(), transparent: true, depthWrite: false, roughness: 1, envMapIntensity: .45,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
}));
// Dari dekat (< ±3 m), serpihan kasar tekstur tanah diganti detail halus di koordinat dunia: warna rata-rata
// setempat diambil dari mipmap tekstur kasar (tanpa serpihannya), lalu dikalikan detail halus. Dua ubin detail
// berskala beda dipilih bergantian lewat variasi skala besar, dan terang-gelapnya diambil dari tekstur makro,
// supaya pengulangan ubin tidak terlihat.
// Tanah juga dibuat lebih rapat (tidak tembus ke tekstur rumput) di bagian tengahnya.
// Genangan air: setelah hujan, cekungan di tanah gundul terisi air yang memantulkan langit. Peta cekungan
// (tekstur lembut yang bisa diulang, 1 ubin = 7 m) diambang menurut kebasahan: makin basah, genangan makin
// luas; saat mengering genangan menyusut perlahan. Selama hujan, tetesan membuat riak melingkar.
export const wetU = { uWet: { value: 0 }, uRain: { value: 0 } };
// Tanah gundul bekas kaki di bawah ayunan (diatur swing.js): elips searah ayunan, dihitung langsung di shader
// tanah (dan rumput 3D di dalamnya direbahkan), jadi detailnya sama halusnya dengan tanah di bawah pohon.
// uWorn = (pusat x, pusat z, 0, aktif 0/1), uWornDir = arah ayunan di bidang tanah.
export const wornU = { uWorn: { value: new THREE.Vector4(0, 0, 0, 0) }, uWornDir: { value: new THREE.Vector2(1, 0) } };
export const WORN_GLSL = `
uniform vec4 uWorn; uniform vec2 uWornDir;
float wornAt(vec2 p, float wobble) {
  if (uWorn.w < .5) return 0.;
  vec2 d = p - uWorn.xy;
  float e = length(vec2(dot(d, uWornDir) / 1.25, dot(d, vec2(-uWornDir.y, uWornDir.x)) / .72));
  return 1. - smoothstep(.55, 1., e + wobble);
}
`;
export const PUDDLE_TILE = 7;
export const puddleMap = (() => {
  const N = 256, [c, g] = makeCanvas(N, N);
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = 10 + Math.random() * 26, sx = .6 + Math.random() * .8, rot = Math.random() * TAU;
    for (const ox of [0, x < r * 2 ? N : 0, x > N - r * 2 ? -N : 0]) for (const oy of [0, y < r * 2 ? N : 0, y > N - r * 2 ? -N : 0]) {
      g.save(); g.translate(x + ox, y + oy); g.rotate(rot); g.scale(sx, 1);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, 'rgba(170,170,170,1)'); gr.addColorStop(.6, 'rgba(110,110,110,1)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();
soil.material.onBeforeCompile = sh => {
  sh.uniforms.uSoilDetail = { value: soilDetail };
  sh.uniforms.uMacro = { value: macro.tex };
  sh.uniforms.uPuddle = { value: puddleMap };
  sh.uniforms.uWet = wetU.uWet; sh.uniforms.uRain = wetU.uRain; sh.uniforms.uTime = timeU;
  sh.uniforms.uWorn = wornU.uWorn; sh.uniforms.uWornDir = wornU.uWornDir;
  sh.vertexShader = 'varying vec3 vSoilWP;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vSoilWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = `uniform sampler2D uSoilDetail; uniform sampler2D uMacro; uniform sampler2D uPuddle;
    uniform float uWet; uniform float uRain; uniform float uTime; varying vec3 vSoilWP;
    ${WORN_GLSL}
    // riak tetesan hujan: tiap sel (±17 cm) satu tetes yang cincinnya melebar lalu memudar
    vec2 rainRipples(vec2 p, float t) {
      vec2 acc = vec2(0.);
      for (int k = 0; k < 2; k++) {
        vec2 q = p * (k == 0 ? 6. : 4.3) + float(k) * 17.3;
        vec2 cell = floor(q), f = fract(q) - .5;
        float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
        vec2 d = f - (vec2(fract(h * 13.7), fract(h * 71.3)) - .5) * .6;
        float ph = fract(t * (.8 + .4 * h) + h), dist = length(d), r = ph * .42;
        float ring = sin((dist - r) * 70.) * exp(-pow((dist - r) * 16., 2.)) * (1. - ph);
        acc += d / max(dist, 1e-3) * ring;
      }
      return acc;
    }
` + sh.fragmentShader.replace('#include <map_fragment>',
    `#include <map_fragment>
     // bekas kaki di bawah ayunan: tanah padat sedikit lebih gelap, tepinya tak beraturan
     float worn = wornAt(vSoilWP.xz, (texture2D(uMacro, vSoilWP.xz * 1.3).b - .5) * .35);
     const vec3 WORN_SOIL = vec3(.13, .09, .058);
     diffuseColor = mix(diffuseColor, vec4(WORN_SOIL * mix(.85, 1.1, texture2D(uMacro, vSoilWP.xz * 3.1).r), 1.), worn * .9);
     float soilCover = diffuseColor.a, puddleK = 0.;
     { float nearK = 1. - smoothstep(.6, 3.2, distance(cameraPosition, vSoilWP));
       if (nearK > 0.) {
         vec4 low = texture2D(map, vMapUv, 5.);
         low = mix(low, vec4(WORN_SOIL, 1.), worn * .9);
         vec3 d1 = texture2D(uSoilDetail, vSoilWP.xz / ${SOIL_DETAIL_TILE.toFixed(2)}).rgb;
         vec3 d2 = texture2D(uSoilDetail, vSoilWP.xz / ${(SOIL_DETAIL_TILE * 1.37).toFixed(3)} + vec2(.31, .77)).rgb;
         float pick = smoothstep(.42, .58, texture2D(uMacro, vSoilWP.xz * .9).g);
         // variasi gelap-terang skala besar dari tekstur makro (tidak berulang), bukan dari ubin detail
         vec3 det = mix(d1, d2, pick) * mix(.82, 1.18, texture2D(uMacro, vSoilWP.xz * 1.7 + .23).r);
         float lum = dot(low.rgb, vec3(.3, .59, .11));
         vec3 fine = det * clamp(lum / .06, .7, 1.3) * diffuse;
         diffuseColor.rgb = mix(diffuseColor.rgb, fine, nearK);
         diffuseColor.a = mix(diffuseColor.a, clamp(low.a * 1.8, 0., 1.), nearK);
       } }
     // tanah basah lebih gelap; genangan di cekungan (bukan di pangkal batang)
     diffuseColor.rgb *= 1. - .32 * uWet;
     { float pm = texture2D(uPuddle, vSoilWP.xz / ${PUDDLE_TILE.toFixed(1)}).r
         + (texture2D(uMacro, vSoilWP.xz * 1.9).b - .5) * .22 + (texture2D(uMacro, vSoilWP.xz * 7.3).g - .5) * .08; // tepi tak beraturan
       float th = .72 - .32 * uWet;
       float edge = smoothstep(th - .1, th, pm);
       puddleK = smoothstep(th, th + .04, pm) * smoothstep(.3, .65, soilCover) * smoothstep(.12, .5, uWet)
               * smoothstep(.7, 1.4, length(vSoilWP.xz));
       diffuseColor.rgb *= 1. - .25 * edge * uWet;                 // tepi genangan: lumpur lebih gelap
       diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .18 + vec3(.016, .013, .01), puddleK); // air keruh kecokelatan
       diffuseColor.a = mix(diffuseColor.a, 1., puddleK); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .04, puddleK);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (puddleK > 0. && uRain > 0.) {
        vec2 rp = rainRipples(vSoilWP.xz, uTime) * .45 * uRain;
        normal = normalize(normal + (viewMatrix * vec4(rp.x, 0., rp.y, 0.)).xyz * puddleK);
      }`)
    .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n radiance *= 1. + 1.1 * puddleK;'); // pantulan langit
};
soil.rotation.x = -Math.PI / 2; soil.rotation.z = Math.random() * TAU;
soil.position.y = .01; soil.receiveShadow = true;
scene.add(soil);

export const timeU = { value: 0 };

// ---------- Bangku taman ----------
export function makeBench() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b6442, roughness: .8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: .45, metalness: .6 });
  const box = (w, h, d, m, x, y, z, rx = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b);
  };
  for (let i = 0; i < 4; i++) box(1.8, .04, .1, wood, 0, .45, .18 - i * .12);
  for (let i = 0; i < 3; i++) box(1.8, .09, .03, wood, 0, .62 + i * .13, -.31 - i * .015, -.12);
  for (const x of [-.82, .82]) {
    box(.05, .45, .05, metal, x, .225, .16);
    box(.05, .9, .05, metal, x, .45, -.3, -.12);
    box(.05, .04, .5, metal, x, .43, -.06);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
export const bench = makeBench();
bench.position.set(4.6, 0, 3.2);
bench.rotation.y = -0.55;
scene.add(bench);
