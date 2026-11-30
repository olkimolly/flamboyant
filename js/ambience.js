// Suasana: lampu taman yang menyala saat gelap (dengan cahaya hangat, pendar, dan ngengat yang berputar).
import * as THREE from 'three';
import { S, TAU, scene } from './core.js';
import { canvasTex, makeCanvas } from './textures.js';
import { rainAmount, skyU } from './sky.js';

// ---------- Lampu taman ----------
// Tiang besi klasik ±3 m di samping bangku. Menyala otomatis saat matahari terbenam (atau saat hujan
// lebat membuat sore gelap), dengan kedip singkat seperti lampu yang baru dinyalakan, lalu cahayanya
// stabil. Cahaya titik hangat menerangi bangku, rumput, batang, dan sisi bawah tajuk.
const metal = new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: .45, metalness: .7 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffc27a, emissiveIntensity: 0, roughness: .15,
  transparent: true, opacity: .9 });
export const lamp = new THREE.Group();
{
  const part = (geo, mat, y, rotY = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.rotation.y = rotY; m.castShadow = true; m.receiveShadow = true; lamp.add(m); return m; };
  part(new THREE.CylinderGeometry(.13, .17, .28, 16), metal, .14);                  // alas
  part(new THREE.CylinderGeometry(.075, .1, .22, 16), metal, .39);                   // leher alas
  part(new THREE.CylinderGeometry(.04, .05, 2.45, 12), metal, 1.7);                  // tiang
  part(new THREE.SphereGeometry(.065, 14, 10), metal, 2.92);                         // sambungan kepala
  part(new THREE.CylinderGeometry(.16, .1, .06, 4), metal, 2.98, Math.PI / 4);       // dudukan lentera
  part(new THREE.CylinderGeometry(.15, .1, .34, 4, 1, true), glassMat, 3.18, Math.PI / 4); // kaca lentera (meruncing ke bawah)
  part(new THREE.ConeGeometry(.24, .2, 4), metal, 3.45, Math.PI / 4);                // atap
  part(new THREE.SphereGeometry(.035, 10, 8), metal, 3.58);                          // ujung atap
  for (let i = 0; i < 4; i++) {                                                     // rangka kaca
    const a = i / 4 * TAU + Math.PI / 4, b = new THREE.Mesh(new THREE.BoxGeometry(.014, .36, .014), metal);
    b.position.set(Math.cos(a) * .125, 3.18, Math.sin(a) * .125); b.rotation.z = Math.cos(a) * .14; b.rotation.x = -Math.sin(a) * .14;
    lamp.add(b);
  }
}
// di samping ujung kanan bangku, agak ke belakang
lamp.position.set(5.95, 0, 3.6);
scene.add(lamp);

export const lampLight = new THREE.PointLight(0xffb873, 0, 18, 2);
lampLight.position.set(5.95, 3.15, 3.6);
scene.add(lampLight);

// pendar di sekitar lentera (tetap terlihat walau efek bloom mati)
function glowTexture() {
  const [c, g] = makeCanvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(.18, 'rgba(255,190,110,.55)');
  gr.addColorStop(.5, 'rgba(255,170,90,.12)'); gr.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, opacity: 0, fog: false }));
glow.position.copy(lampLight.position); glow.scale.setScalar(1.6);
scene.add(glow);

// ngengat kecil yang berputar tak beraturan di sekitar lentera (tidak saat hujan)
const MOTHS = 9;
const mothGeo = new THREE.BufferGeometry();
mothGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MOTHS * 3), 3));
const moths = new THREE.Points(mothGeo, new THREE.PointsMaterial({ color: 0xfff0d8, size: .022, sizeAttenuation: true,
  transparent: true, opacity: 0, depthWrite: false }));
moths.frustumCulled = false;
scene.add(moths);
const mothSeed = Array.from({ length: MOTHS }, () => [Math.random() * 100, .18 + Math.random() * .35, .6 + Math.random() * 1.4]);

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
  lampLight.intensity = L * 16;
  // lampu tetap ada (intensitas 0 saat mati): mengubah jumlah lampu membuat semua shader dikompilasi ulang
  glassMat.emissiveIntensity = L * 3.2;
  glow.material.opacity = L * (.85 + .3 * ov);        // saat hujan/kabut pendarnya lebih lebar
  glow.scale.setScalar(1.5 + ov * 1.2);
  // ngengat
  const mo = L * (1 - rainAmount()) * (S.creaturesOn ? 1 : 0);
  moths.material.opacity = mo;
  moths.visible = mo > .01;
  if (moths.visible) {
    const p = mothGeo.attributes.position.array, c = lampLight.position;
    mothSeed.forEach(([sd, r, sp], i) => {
      const a = t * sp * 2.2 + sd, wob = Math.sin(t * 9 + sd * 3) * .05;
      p[i * 3] = c.x + Math.cos(a) * (r + wob) + Math.sin(t * 5.3 + sd) * .04;
      p[i * 3 + 1] = c.y - .05 + Math.sin(t * sp * 3.1 + sd * 2) * .22;
      p[i * 3 + 2] = c.z + Math.sin(a * 1.3) * (r + wob);
    });
    mothGeo.attributes.position.needsUpdate = true;
  }
}
