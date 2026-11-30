// Suasana: lampu taman bola yang menyala saat gelap (dengan cahaya hangat, pendar, dan ngengat yang berputar).
import * as THREE from 'three';
import { S, TAU, scene } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { rainAmount, skyU } from './sky.js';

// ---------- Lampu taman ----------
// Lampu taman bola: tiang hitam ramping ±1 m tertancap di rumput, dudukan hitam, dan bola kaca susu putih
// (±25 cm). Menyala otomatis saat matahari terbenam (atau saat hujan lebat membuat sore gelap), dengan
// kedip singkat seperti lampu yang baru dinyalakan, lalu cahayanya stabil: bola berpendar hangat dan
// menerangi rumput, kelopak gugur, dan bangku di sekitarnya.
const blackMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .5, metalness: .25 });
const globeMat = new THREE.MeshStandardMaterial({ color: 0xf3f0ea, emissive: 0xffe0b4, emissiveIntensity: 0, roughness: .32 });
export const GLOBE_Y = 1.07;
export const lamp = new THREE.Group();
{
  const part = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; lamp.add(m); return m; };
  part(new THREE.CylinderGeometry(.03, .045, .06, 14), blackMat, .03);              // pangkal yang tertancap
  part(new THREE.CylinderGeometry(.021, .025, .88, 14), blackMat, .5);              // tiang
  part(new THREE.CylinderGeometry(.034, .026, .04, 16), blackMat, .955);            // leher
  part(new THREE.CylinderGeometry(.068, .048, .05, 20), blackMat, .99);             // dudukan bola
  part(new THREE.TorusGeometry(.066, .006, 6, 24).rotateX(Math.PI / 2), blackMat, 1.013); // bibir dudukan
  const globe = part(new THREE.SphereGeometry(.125, 32, 20), globeMat, GLOBE_Y);
  globe.castShadow = false;                                                         // cahaya ada di dalamnya
}
// di samping ujung kanan bangku, agak ke belakang
lamp.position.set(5.95, 0, 3.6);
scene.add(lamp);

export const lampLight = new THREE.PointLight(0xffc48a, 0, 12, 2);
lampLight.position.set(5.95, GLOBE_Y, 3.6);
scene.add(lampLight);

// pendar di sekitar bola lampu (tetap terlihat walau efek bloom mati)
function glowTexture() {
  const [c, g] = makeCanvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(.18, 'rgba(255,190,110,.55)');
  gr.addColorStop(.5, 'rgba(255,170,90,.12)'); gr.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, opacity: 0, fog: false }));
glow.position.copy(lampLight.position); glow.scale.setScalar(.9);
scene.add(glow);

// ngengat kecil yang berputar tak beraturan di sekitar bola lampu (tidak saat hujan)
const MOTHS = 9;
const mothGeo = new THREE.BufferGeometry();
mothGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MOTHS * 3), 3));
const moths = new THREE.Points(mothGeo, new THREE.PointsMaterial({ color: 0xfff0d8, size: .022, sizeAttenuation: true,
  transparent: true, opacity: 0, depthWrite: false }));
moths.frustumCulled = false;
scene.add(moths);
const mothSeed = Array.from({ length: MOTHS }, () => [Math.random() * 100, .16 + Math.random() * .25, .6 + Math.random() * 1.4]);

const lampState = { level: 0, on: false, since: 0 };
export function updateAmbience(dt, t) {
  // menyala saat matahari hampir terbenam, atau lebih awal bila mendung tebal/hujan
  const sy = skyU.sunDir.value.y, ov = S.weatherAmt;
  const want = sy < .05 || (ov > .75 && sy < .22);
  if (want !== lampState.on) { lampState.on = want; lampState.since = 0; }
  lampState.since += dt;
  if (lampState.on) { // menyala: berkedip sebentar, lalu naik ke terang penuh
    const s = lampState.since;
    const flick = s < 1.2 ? (Math.sin(s * 47) > .2 ? 1 : .15) * (s < .35 ? .4 : 1) : 1;
    lampState.level = Math.min(1, lampState.level + dt * 1.2) * flick;
  } else lampState.level = Math.max(0, lampState.level - dt * 1.5);
  const L = lampState.level * (.97 + .03 * Math.sin(t * 13.1) * Math.sin(t * 7.3)); // dengung halus
  lampLight.intensity = L * 4.5;
  // lampu tetap ada (intensitas 0 saat mati): mengubah jumlah lampu membuat semua shader dikompilasi ulang
  globeMat.emissiveIntensity = L * 2.6;
  glow.material.opacity = L * (.85 + .3 * ov);        // saat hujan/kabut pendarnya lebih lebar
  glow.scale.setScalar(.85 + ov * .7);
  // ngengat
  const mo = L * (1 - rainAmount()) * (S.creaturesOn ? 1 : 0);
  moths.material.opacity = mo;
  moths.visible = mo > .01;
  if (moths.visible) {
    const p = mothGeo.attributes.position.array, c = lampLight.position;
    mothSeed.forEach(([sd, r, sp], i) => {
      const a = t * sp * 2.2 + sd, wob = Math.sin(t * 9 + sd * 3) * .05;
      p[i * 3] = c.x + Math.cos(a) * (r + wob) + Math.sin(t * 5.3 + sd) * .04;
      p[i * 3 + 1] = c.y + .05 + Math.sin(t * sp * 3.1 + sd * 2) * .16;
      p[i * 3 + 2] = c.z + Math.sin(a * 1.3) * (r + wob);
    });
    mothGeo.attributes.position.needsUpdate = true;
  }
}
