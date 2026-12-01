// Pengaturan kualitas grafis & pemantau FPS (mode otomatis).
import { $, S, isMobile, renderer, setOn } from './core.js';
import { onLang, t } from './i18n.js';
import { sun } from './sky.js';
import { grass } from './wind.js';
import { LEAF3D_MAX } from './foliage.js';
import { syncLeaf3D } from './leaves3d.js';
import { post } from './post.js';

// ---------- Kualitas grafis ----------
// pr = batas kerapatan piksel, shadow = resolusi peta bayangan, msaa = anti-aliasing efek kamera,
// grass = porsi helai rumput yang digambar, leaf3D = batas daun 3D di dekat kamera (0 = mati).
export const QUALITY = {
  low:  { label: 'q.low', pr: 1,   shadow: 1024, post: false, ao: false, dof: false, bloom: false, msaa: 0, grass: .3,  leaf3D: 0 },
  med:  { label: 'q.med', pr: 1.5, shadow: 2048, post: true,  ao: false, dof: true,  bloom: true,  msaa: 2, grass: .65, leaf3D: 1200 },
  high: { label: 'q.high', pr: 2,   shadow: 4096, post: true,  ao: true,  dof: true,  bloom: true,  msaa: 4, grass: 1,   leaf3D: 2500 },
};
export const LEVELS = ['low', 'med', 'high'];
grass.userData.total = grass.count;
export function applyQuality(level) {
  S.qualityLevel = level;
  const q = QUALITY[level];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr));
  renderer.setSize(innerWidth, innerHeight);
  post.setSize(innerWidth, innerHeight);
  post.setSamples(q.msaa);
  Object.assign(post.fx, { ao: q.ao, dof: q.dof, bloom: q.bloom });
  S.postOn = q.post; setOn($('btnFx'), S.postOn);
  const sm = isMobile ? Math.min(q.shadow, 2048) : q.shadow;
  if (sun.shadow.mapSize.x !== sm) {
    sun.shadow.mapSize.set(sm, sm);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  grass.count = Math.round(grass.userData.total * q.grass);
  S.leaf3DLimit = Math.min(q.leaf3D, LEAF3D_MAX);
  syncLeaf3D(); S.leaf3DDirty = true;
  fpsMon.cooldown = 3; // beri waktu sebelum mode otomatis menilai lagi
  updateQualityLabel();
}
// Pemantau FPS: mode Otomatis menurunkan satu level bila FPS rata-rata di bawah 35
// selama 2 detik berturut-turut (tidak pernah menaikkan, supaya tidak bolak-balik).
export const fpsMon = { frames: 0, time: 0, fps: 60, low: 0, cooldown: 3 };
export function trackFps(dt) {
  // frame yang sangat lama = tab disembunyikan / browser menjeda animasi → bukan ukuran performa
  if (dt > .25 || document.hidden) { fpsMon.frames = 0; fpsMon.time = 0; return; }
  fpsMon.frames++; fpsMon.time += dt;
  if (fpsMon.time < 1) return;
  fpsMon.fps = fpsMon.frames / fpsMon.time; fpsMon.frames = 0; fpsMon.time = 0;
  $('fps').textContent = Math.round(fpsMon.fps) + ' fps';
  if (fpsMon.cooldown > 0) { fpsMon.cooldown--; return; }
  if (S.qualityMode !== 'auto') return;
  // dengan batas frame rate (mis. 30 fps) ambangnya ikut turun, supaya batas itu tidak dikira GPU yang kewalahan
  fpsMon.low = fpsMon.fps < (frameCap.fps ? Math.min(35, frameCap.fps * .85) : 35) ? fpsMon.low + 1 : 0;
  const i = LEVELS.indexOf(S.qualityLevel);
  if (fpsMon.low >= 2 && i > 0) { fpsMon.low = 0; applyQuality(LEVELS[i - 1]); }
}
// ---------- Batas frame rate ----------
// requestAnimationFrame sendiri sudah dibatasi refresh rate monitor; di bawahnya, frame dilewati sampai jadwal
// berikutnya tiba. Jadwal maju tepat 1/fps (bukan "sejak frame terakhir"), jadi rata-ratanya tetap pas walau
// refresh rate monitor bukan kelipatan batasnya (mis. 60 fps di monitor 144 Hz).
// Pilihan ini milik perangkat pengunjung: disimpan di browser, bukan di tautan yang dibagikan.
export const frameCap = { fps: 0, next: 0 };
export function frameDue(now) {
  if (!frameCap.fps) return true;
  const iv = 1000 / frameCap.fps;
  if (now < frameCap.next - Math.min(2, iv * .1)) return false; // sedikit toleransi untuk jadwal rAF yang meleset
  frameCap.next = now - frameCap.next > iv ? now + iv : frameCap.next + iv; // tertinggal jauh (tab dijeda) → mulai ulang
  return true;
}
export function setFrameCap(fps) {
  frameCap.fps = [30, 60, 120].includes(fps) ? fps : 0;
  frameCap.next = 0;
  $('fpsCap').value = String(frameCap.fps);
  fpsMon.frames = 0; fpsMon.time = 0; fpsMon.cooldown = 2;
  try { localStorage.setItem('flamboyant-fps', frameCap.fps); } catch { /* penyimpanan browser tidak tersedia */ }
}
{ let saved = null; try { saved = localStorage.getItem('flamboyant-fps'); } catch { /* abaikan */ }
  setFrameCap(+saved || 0); }
$('fpsCap').onchange = e => setFrameCap(+e.target.value);

export function updateQualityLabel() {
  const opt = $('quality').querySelector('option[value="auto"]');
  opt.textContent = t('q.autoOf', { q: t(QUALITY[S.qualityLevel].label) });
}
onLang(updateQualityLabel);
