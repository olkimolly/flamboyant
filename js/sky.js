// Langit (gradasi + awan + bintang + bulan), cahaya matahari/bulan, environment map, siklus waktu 24 jam & lapisan cuaca.
import * as THREE from 'three';
import { S, V3, isMobile, renderer, scene } from './core.js';

// ---------- Langit ----------
// Gradasi langit + awan prosedural (fbm noise diproyeksikan ke "lapisan awan"), lengkap dengan
// sisi yang terkena matahari, dasar awan yang lebih gelap, tepi bercahaya di dekat matahari,
// dan menipis ke arah cakrawala. Awan bergerak sangat pelan.
export const skyU = {
  top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
  sunDir: { value: new V3() }, sunColor: { value: new THREE.Color() },
  cloudLit: { value: new THREE.Color() }, cloudShade: { value: new THREE.Color() },
  coverage: { value: .5 }, uTime: { value: 0 },
  night: { value: 0 }, moonDir: { value: new V3(0, 1, 0) }, moonI: { value: 0 },
};
export const sky = new THREE.Mesh(new THREE.SphereGeometry(350, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, horizon, bottom, sunColor, sunDir, cloudLit, cloudShade, moonDir;
    uniform float coverage, uTime, night, moonI; varying vec3 vDir;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
    float fbm(vec2 p){ float v = 0., a = .5;
      for (int i = 0; i < 6; i++){ v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 L = normalize(sunDir);
      vec3 col = h > 0. ? mix(horizon, top, pow(smoothstep(0., .45, h), .6)) : mix(horizon, bottom, smoothstep(0., .2, -h));
      float s = max(dot(d, L), 0.);
      col += sunColor * pow(s, 6.) * .35;
      float cloud = 0.;
      if (h > 0.) {
        vec2 cp = d.xz / (h + .12) * 1.1 + vec2(uTime * .006, uTime * .002);
        float n = fbm(cp + fbm(cp * .5) * .6);                       // sedikit "distorsi" agar bentuknya organik
        cloud = smoothstep(coverage, coverage + .22, n) * smoothstep(.0, .2, h);
        vec2 toSun = normalize(L.xz + 1e-4) * .09;
        float n2 = fbm(cp + toSun + fbm((cp + toSun) * .5) * .6);   // kepadatan ke arah matahari
        float lit = clamp(.55 + (n - n2) * 5., 0., 1.);              // makin tipis ke arah matahari = makin terang
        lit = mix(lit, 1., smoothstep(.55, 1., h) * .3);
        vec3 cc = mix(cloudShade, cloudLit, lit);
        cc += sunColor * pow(s, 10.) * 1.2 * (1. - cloud * .6);     // tepi keperakan di dekat matahari
        cc = mix(cc, horizon, smoothstep(.25, .0, h) * .55);         // awan jauh memudar oleh kabut
        col = mix(col, cc, cloud);
      }
      col += sunColor * pow(s, 900.) * 4. * (1. - cloud);            // piringan matahari tertutup awan
      if (night > 0. && h > 0.) {                                    // bintang (berkelip pelan)
        vec2 sc = vec2(atan(d.z, d.x), asin(clamp(h, -1., 1.))) * 150.;
        vec2 cell = floor(sc); float r = hash(cell);
        vec2 f = fract(sc) - .5 - (vec2(hash(cell + 1.7), hash(cell + 3.1)) - .5) * .6;
        float star = step(.986, r) * smoothstep(.14, 0., length(f)) * (.6 + .4 * sin(uTime * 2. + r * 60.));
        col += vec3(.9, .95, 1.) * star * night * (1. - cloud) * smoothstep(.02, .25, h) * 1.6;
      }
      float m = max(dot(d, normalize(moonDir)), 0.);                  // bulan & halonya
      col += vec3(.85, .9, 1.) * (smoothstep(.99975, .9999, m) * 2.2 + pow(m, 80.) * .12) * moonI * (1. - cloud * .75);
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = -1;
scene.add(sky);

// Pencahayaan dari langit: langit dirender ke environment map (PMREM) sehingga semua material
// standar menerima cahaya sekitar sesuai warna langit (hangat saat senja, kebiruan saat siang).
export const pmrem = new THREE.PMREMGenerator(renderer);
export const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(sky.geometry, sky.material));
export let envRT = null;
export function updateEnv() {
  const old = envRT;
  envRT = pmrem.fromScene(envScene, .04, 1, 1000);
  scene.environment = envRT.texture;
  if (old) old.dispose();
}
scene.fog = new THREE.Fog(0xffffff, 45, 170);


// ---------- Cahaya ----------
export const hemi = new THREE.HemisphereLight(0xffffff, 0x556633, 1);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

export const lightU = { uSunDir: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } };

// ---------- Waktu (0–24 jam) ----------
// Suasana di beberapa jam kunci; di antara dua jam kunci semua nilai dicampur halus.
// sunI = kuat cahaya matahari (0 saat matahari di bawah cakrawala), night = 0..1 (bintang & bulan).
export const NIGHT = { top: '#050a18', horizon: '#18213a', bottom: '#0e120d', glow: '#000000', sun: '#000000', sunI: 0,
  hemiSky: '#2f4066', hemiGround: '#0e120e', hemiI: .38, cloudLit: '#283450', cloudShade: '#0b1020', coverage: .52, exposure: 1.3, night: 1 };
export const TIME_KEYS = [
  [0, NIGHT],
  [5.0, NIGHT],
  [5.7, { top: '#1b2550', horizon: '#8c6a7c', bottom: '#2a2a22', glow: '#ff9a70', sun: '#ff9a70', sunI: 0,
    hemiSky: '#5a6890', hemiGround: '#262a1e', hemiI: .32, cloudLit: '#c98a8e', cloudShade: '#383452', coverage: .5, exposure: 1.2, night: .55 }],
  [6.4, { top: '#4a6aa0', horizon: '#ffb27a', bottom: '#7a7258', glow: '#ff9a50', sun: '#ffb070', sunI: 2.2,
    hemiSky: '#a8b8d8', hemiGround: '#5a6438', hemiI: .4, cloudLit: '#ffc49a', cloudShade: '#6d6680', coverage: .5, exposure: 1.05, night: 0 }],
  [8, { top: '#3f78c8', horizon: '#cfe0f0', bottom: '#9aa888', glow: '#fff0d0', sun: '#fff0dc', sunI: 3.2,
    hemiSky: '#cfe0ff', hemiGround: '#5f7035', hemiI: .5, cloudLit: '#ffffff', cloudShade: '#a0aabb', coverage: .52, exposure: 1, night: 0 }],
  [12, { top: '#2f6fd0', horizon: '#d2e6fb', bottom: '#9fb08a', glow: '#fff0c8', sun: '#fff6e8', sunI: 3.6,
    hemiSky: '#d8e8ff', hemiGround: '#5f7035', hemiI: .55, cloudLit: '#ffffff', cloudShade: '#9eabbd', coverage: .52, exposure: 1, night: 0 }],
  [15.5, { top: '#3a72c4', horizon: '#e3e2dc', bottom: '#9aa880', glow: '#ffe6b8', sun: '#ffeccc', sunI: 3.5,
    hemiSky: '#d0ddf2', hemiGround: '#62703a', hemiI: .5, cloudLit: '#fff8ee', cloudShade: '#9aa2b4', coverage: .51, exposure: 1, night: 0 }],
  [17.3, { top: '#5f80a8', horizon: '#f3cf9f', bottom: '#8f8a66', glow: '#ffb060', sun: '#ffc489', sunI: 3.4,
    hemiSky: '#c4d4ea', hemiGround: '#6d7a3e', hemiI: .45, cloudLit: '#ffdcb8', cloudShade: '#7d7186', coverage: .49, exposure: 1, night: 0 }],
  [18.1, { top: '#4a5a8a', horizon: '#ff9a5a', bottom: '#6a5a48', glow: '#ff7a3a', sun: '#ff9a5a', sunI: 1.6,
    hemiSky: '#a0a8c8', hemiGround: '#4a4a30', hemiI: .4, cloudLit: '#ff9a70', cloudShade: '#5a4a66', coverage: .49, exposure: 1.05, night: 0 }],
  [18.8, { top: '#1e2850', horizon: '#a86a6a', bottom: '#2c2a24', glow: '#ff7050', sun: '#ff7050', sunI: 0,
    hemiSky: '#56648a', hemiGround: '#22261c', hemiI: .33, cloudLit: '#a06070', cloudShade: '#2a2a44', coverage: .5, exposure: 1.15, night: .5 }],
  [19.7, NIGHT],
  [24, NIGHT],
];
// Lintasan matahari/bulan: terbit di timur, terbenam di barat (di belakang pohon dari sudut kamera awal),
// sedikit condong ke utara seperti di Indonesia.
export const WEST = new V3(-28, 0, -32).normalize(), EAST = WEST.clone().negate();
export const NORTH = new V3().crossVectors(new V3(0, 1, 0), EAST).normalize();
export const ARC_UP = new V3(0, .97, 0).addScaledVector(NORTH, .24).normalize();
export const arcDir = theta => EAST.clone().multiplyScalar(Math.cos(theta)).addScaledVector(ARC_UP, Math.sin(theta)).normalize();
export const MOON_COLOR = new THREE.Color('#9fb6ff');
export const _ca = new THREE.Color(), _cb = new THREE.Color();
export let timeHour = 17.3;
// cuaca: nilai sekarang bergerak perlahan menuju target (perubahan cuaca butuh beberapa detik)
export const WEATHER = { cerah: 0, berawan: .5, hujan: 1 };
export const rainAmount = () => THREE.MathUtils.smoothstep(S.weatherAmt, .6, 1);

export function setTime(hour) {
  timeHour = hour;
  let k = 0;
  while (k < TIME_KEYS.length - 2 && TIME_KEYS[k + 1][0] <= hour) k++;
  const [h0, A] = TIME_KEYS[k], [h1, B] = TIME_KEYS[k + 1];
  const t = THREE.MathUtils.smoothstep(hour, h0, h1);
  const num = key => A[key] + (B[key] - A[key]) * t;
  const colr = (key, target) => target.copy(_ca.set(A[key])).lerp(_cb.set(B[key]), t);

  colr('top', skyU.top.value); colr('horizon', skyU.horizon.value); colr('bottom', skyU.bottom.value);
  colr('glow', skyU.sunColor.value); colr('cloudLit', skyU.cloudLit.value); colr('cloudShade', skyU.cloudShade.value);
  skyU.coverage.value = num('coverage');
  colr('hemiSky', hemi.color); colr('hemiGround', hemi.groundColor); hemi.intensity = num('hemiI');
  scene.fog.color.copy(skyU.horizon.value);
  renderer.toneMappingExposure = num('exposure');
  const night = num('night');
  skyU.night.value = night;

  const sunDir = arcDir((hour - 6) / 12 * Math.PI);
  const moonDir = arcDir(((hour - 18 + 24) % 24) / 12 * Math.PI);
  skyU.sunDir.value.copy(sunDir); skyU.moonDir.value.copy(moonDir);
  const moonUp = THREE.MathUtils.smoothstep(moonDir.y, 0, .15);
  skyU.moonI.value = night * moonUp;

  // satu lampu arah: matahari di siang hari, bulan di malam hari (keduanya redup saat bergantian)
  const sunI = num('sunI') * THREE.MathUtils.smoothstep(sunDir.y, -.02, .1);
  const moonL = .65 * night * moonUp;
  const useSun = sunDir.y > 0;
  const dir = (useSun ? sunDir : moonDir).clone();
  dir.y = Math.max(dir.y, .1); dir.normalize();          // batasi bayangan agar tidak terlalu panjang
  sun.position.copy(dir).multiplyScalar(60);
  if (useSun) colr('sun', sun.color); else sun.color.copy(MOON_COLOR);
  sun.intensity = useSun ? sunI : moonL;

  // Lapisan cuaca (0 cerah … .5 berawan … 1 hujan): langit & awan memudar ke kelabu dan lebih gelap,
  // tutupan awan makin rapat, matahari/bulan tertutup, cahaya sekitar lebih rata, jarak pandang menyempit.
  const ov = S.weatherAmt;
  const grayish = (c, amt, dark) => {
    const l = c.r * .3 + c.g * .59 + c.b * .11;
    return c.lerp(_ca.setRGB(l, l * 1.03, l * 1.08), amt).multiplyScalar(dark);
  };
  grayish(skyU.top.value, ov * .75, 1 - ov * .35);
  grayish(skyU.horizon.value, ov * .7, 1 - ov * .28);
  grayish(skyU.bottom.value, ov * .5, 1 - ov * .2);
  grayish(skyU.cloudLit.value, ov * .8, 1 - ov * .45);
  grayish(skyU.cloudShade.value, ov * .6, 1 - ov * .35);
  grayish(hemi.color, ov * .6, 1);
  skyU.coverage.value = THREE.MathUtils.lerp(skyU.coverage.value, .16, ov);
  skyU.sunColor.value.multiplyScalar(1 - ov * .9);
  skyU.moonI.value *= 1 - ov;
  sun.intensity *= 1 - ov * .85;
  hemi.intensity *= 1 + ov * .35;
  scene.fog.color.copy(skyU.horizon.value);
  scene.fog.near = 45 - ov * 30; scene.fog.far = 170 - ov * 95;

  lightU.uSunDir.value.copy(dir);
  lightU.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
  S.envDirty = S.sunDirty = true;
}
export function timeLabel(h) {
  const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
