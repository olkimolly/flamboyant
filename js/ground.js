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

export const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64),
  new THREE.MeshStandardMaterial({ map: lawn.tex, bumpMap: lawn.tex, bumpScale: .6, roughness: 1, envMapIntensity: .45 }));
ground.material.map.repeat.set(440 / LAWN_TILE, 440 / LAWN_TILE);
ground.material.onBeforeCompile = sh => {
  sh.uniforms.uMacro = { value: macro.tex };
  sh.uniforms.uDry = seasonU.uDry;
  sh.vertexShader = 'varying vec2 vGP;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vGP = (modelMatrix * vec4(transformed, 1.)).xz;');
  sh.fragmentShader = 'uniform sampler2D uMacro; uniform float uDry; varying vec2 vGP;\n' + DRY_GLSL + sh.fragmentShader.replace('#include <map_fragment>',
    `#include <map_fragment>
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
export const soil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({
  map: soilTexture(), transparent: true, depthWrite: false, roughness: 1, envMapIntensity: .45,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
}));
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
