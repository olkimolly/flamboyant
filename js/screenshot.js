// Ambil gambar resolusi tinggi (PNG).
import { $, S, camera, isMobile, renderer, scene, showToast } from './core.js';
import { timeHour, timeLabel } from './sky.js';
import { updateNearLeaves } from './leaves3d.js';
import { saveState } from './ui.js';
import { post } from './post.js';
import { applyQuality, fpsMon } from './quality.js';

// ---------- Ambil gambar ----------
// Frame berikutnya dirender sekali pada resolusi tinggi (lebar ≥ 2560 px, maks. 3840 px / 4K)
// lengkap dengan efek kamera, lalu disimpan sebagai PNG. Tampilan HTML (judul, tombol) tidak ikut.
export const SEASON_NAME = { bloom: 'berbunga', leafy: 'berdaun', dry: 'meranggas' };
export function renderFrame() {
  if (S.postOn) post.render();
  else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
}
export function takeScreenshot() {
  const prevPR = renderer.getPixelRatio();
  const targetW = Math.min(3840, Math.max(innerWidth * prevPR, 2560));
  renderer.setPixelRatio(targetW / innerWidth);
  renderer.setSize(innerWidth, innerHeight);
  post.setSize(innerWidth, innerHeight);
  S.leaf3DDirty = true; updateNearLeaves();
  renderFrame();
  const w = renderer.domElement.width, h = renderer.domElement.height;
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const name = `flamboyan-${SEASON_NAME[S.season]}-pukul-${timeLabel(timeHour).replace(':', '')}-` +
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
  // toBlob mengambil salinan isi kanvas saat itu juga, jadi ukuran layar boleh langsung dikembalikan
  renderer.domElement.toBlob(blob => {
    if (!blob) { showToast('Gagal menyimpan gambar'); return; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`Gambar tersimpan: ${name} (${w}×${h})`);
  }, 'image/png');
  renderer.setPixelRatio(prevPR);
  renderer.setSize(innerWidth, innerHeight);
  post.setSize(innerWidth, innerHeight);
  fpsMon.cooldown = 2; // frame berat ini jangan dihitung sebagai performa
  const f = $('flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
}
$('btnShot').onclick = () => { S.shotPending = true; };
addEventListener('keydown', e => {
  if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) S.shotPending = true;
});

$('quality').onchange = e => {
  S.qualityMode = e.target.value;
  applyQuality(S.qualityMode === 'auto' ? (isMobile ? 'low' : 'high') : S.qualityMode);
  saveState();
};

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  post.setSize(innerWidth, innerHeight);
});
