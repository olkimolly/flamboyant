// Tekstur yang digambar di kanvas: kulit batang, rumput (dari atas), daun majemuk, bunga, kelopak.
import * as THREE from 'three';
import { S, TAU, mulberry32, renderer } from './core.js';

// ---------- Utilitas tekstur kanvas ----------
export const maxAniso = renderer.capabilities.getMaxAnisotropy();
export function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
export function canvasTex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Rumput taman yang dipangkas, dilihat dari atas: ribuan helai pendek ke segala arah dengan
// variasi hijau, sedikit helai kekuningan, celah gelap kecil, dan daun semanggi di sana-sini.
// Satu ubin = 3 m. Rata-rata warnanya juga dikembalikan agar helai 3D bisa disamakan warnanya.
export const LAWN_TILE = 3;
export function lawnTexture() {
  const S = 1024, [c, g] = makeCanvas(S, S);
  const wrap = (x, y, m, fn) => {
    const xs = [x], ys = [y];
    if (x < m) xs.push(x + S); if (x > S - m) xs.push(x - S);
    if (y < m) ys.push(y + S); if (y > S - m) ys.push(y - S);
    for (const px of xs) for (const py of ys) fn(px, py);
  };
  g.fillStyle = '#466e27'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) { // belang lembut skala kecil
    const x = Math.random() * S, y = Math.random() * S, r = 30 + Math.random() * 90;
    const col = `hsla(${85 + Math.random() * 22},${35 + Math.random() * 20}%,${22 + Math.random() * 14}%,`;
    wrap(x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, col + '.35)'); gr.addColorStop(1, col + '0)');
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  g.lineCap = 'round';
  for (let i = 0; i < 70000; i++) { // helai rumput
    const x = Math.random() * S, y = Math.random() * S, a = Math.random() * TAU, l = 4 + Math.random() * 9;
    const dry = Math.random() < .06;
    g.strokeStyle = dry ? `hsla(${55 + Math.random() * 15},${35 + Math.random() * 15}%,${38 + Math.random() * 12}%,.7)`
                        : `hsla(${82 + Math.random() * 28},${38 + Math.random() * 22}%,${22 + Math.random() * 16}%,.75)`;
    g.lineWidth = 1 + Math.random() * 1.2;
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    wrap(x, y, 14, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + dx, py + dy); g.stroke(); });
  }
  for (let i = 0; i < 1200; i++) { // celah gelap di antara helai
    g.fillStyle = `rgba(${25 + Math.random() * 20},${32 + Math.random() * 20},15,.25)`;
    g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 160; i++) { // semanggi kecil
    const x = Math.random() * S, y = Math.random() * S, l = 32 + Math.random() * 10;
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * TAU + Math.random();
      g.fillStyle = `hsla(95,45%,${l}%,.85)`;
      g.beginPath(); g.arc(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5, 2.4, 0, TAU); g.fill();
    }
  }
  const data = g.getImageData(0, 0, S, S).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4 * 97) { r += data[i]; gg += data[i + 1]; b += data[i + 2]; n++; }
  const tex = canvasTex(c, true);
  return { tex, mean: new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace) };
}
export const lawn = lawnTexture();

export function barkTexture() {
  // Kulit flamboyan: halus, abu-kecokelatan, berbintik, dengan lentisel melintang.
  const W = 256, H = 512, [c, g] = makeCanvas(W, H);
  const wrap = (x, y, m, fn) => { // gambar ulang di tepi agar tekstur menyambung tanpa jahitan
    const xs = [x], ys = [y];
    if (x < m) xs.push(x + W); if (x > W - m) xs.push(x - W);
    if (y < m) ys.push(y + H); if (y > H - m) ys.push(y - H);
    for (const px of xs) for (const py of ys) fn(px, py);
  };
  g.fillStyle = '#8c8276'; g.fillRect(0, 0, W, H);
  // bercak lembut
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * W, y = Math.random() * H, r = 12 + Math.random() * 40;
    const l = 36 + Math.random() * 26;
    wrap(x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, `hsla(${24 + Math.random() * 14},${8 + Math.random() * 10}%,${l}%,0.35)`);
      gr.addColorStop(1, 'hsla(30,10%,50%,0)');
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // serat memanjang halus
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * W, y = Math.random() * H, h = 20 + Math.random() * 90, w = .6 + Math.random() * 1.4;
    g.fillStyle = `hsla(28,${6 + Math.random() * 8}%,${Math.random() < .5 ? 30 + Math.random() * 12 : 58 + Math.random() * 14}%,0.18)`;
    wrap(x, y, h, (px, py) => g.fillRect(px, py, w, h));
  }
  // retakan dangkal bergelombang
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = Math.random() * W, y = Math.random() * H;
    const n = 6 + Math.random() * 10;
    g.strokeStyle = 'rgba(52,42,36,0.35)'; g.lineWidth = .8 + Math.random() * 1.2;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < n; k++) { x += (Math.random() - .5) * 6; y += 6 + Math.random() * 8; g.lineTo(x, y); }
    g.stroke();
  }
  // lentisel (garis pendek melintang)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * W, y = Math.random() * H, w = 3 + Math.random() * 10;
    wrap(x, y, w + 2, (px, py) => {
      g.fillStyle = 'rgba(60,50,44,0.45)'; g.fillRect(px, py, w, 1.4);
      g.fillStyle = 'rgba(200,190,175,0.25)'; g.fillRect(px, py + 1.4, w, 1);
    });
  }
  return canvasTex(c, true);
}

// Daun majemuk menyirip ganda (khas flamboyan)
export function drawFern(g, rnd, x, y, len, ang) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.strokeStyle = '#4b7a26'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke();
  const pairs = 9;
  for (let i = 1; i <= pairs; i++) {
    const py = -len * i / (pairs + 1);
    const pl = len * 0.27 * (1 - (i / (pairs + 1)) * 0.55);
    for (const s of [-1, 1]) {
      g.save(); g.translate(0, py); g.rotate(s * (1.05 + (rnd() - .5) * .25));
      g.lineWidth = .8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -pl); g.stroke();
      const nl = Math.max(4, Math.round(pl / 5));
      for (let k = 1; k <= nl; k++) {
        const ly = -pl * k / (nl + 1);
        for (const t of [-1, 1]) {
          g.fillStyle = `hsl(${88 + rnd() * 20},${45 + rnd() * 20}%,${26 + rnd() * 16}%)`;
          g.beginPath(); g.ellipse(t * 2.3, ly, 2.5, 1.15, -t * 0.45, 0, TAU); g.fill();
        }
      }
      g.restore();
    }
  }
  g.restore();
}

export function drawFlower(g, x, y, r, rot, rnd) {
  const hue = 4 + rnd() * 14, light = 52 + rnd() * 8;
  const std = Math.floor(rnd() * 5);
  g.save(); g.translate(x, y); g.rotate(rot);
  for (let i = 0; i < 5; i++) {
    g.save(); g.rotate(i / 5 * TAU + (rnd() - .5) * .3);
    const pr = r * (0.9 + rnd() * 0.2);
    const isStd = i === std; // kelopak "bendera" putih-kuning bergaris merah
    const grd = g.createLinearGradient(0, 0, 0, -pr);
    if (isStd) {
      grd.addColorStop(0, '#f2b63c'); grd.addColorStop(0.45, '#fff2d4'); grd.addColorStop(1, `hsl(${hue + 18},90%,${light + 22}%)`);
    } else {
      grd.addColorStop(0, `hsl(${hue - 2},88%,${light - 16}%)`);
      grd.addColorStop(0.6, `hsl(${hue},92%,${light}%)`);
      grd.addColorStop(1, `hsl(${hue + 5},95%,${light + 7}%)`);
    }
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(-pr * .18, -pr * .25, -pr * .62, -pr * .55, -pr * .38, -pr * .92);
    g.bezierCurveTo(-pr * .15, -pr * 1.12, pr * .15, -pr * 1.12, pr * .38, -pr * .92);
    g.bezierCurveTo(pr * .62, -pr * .55, pr * .18, -pr * .25, 0, 0);
    g.fill();
    g.strokeStyle = `hsla(${hue},80%,28%,0.35)`; g.lineWidth = 1; g.stroke();
    if (isStd) {
      g.strokeStyle = 'rgba(205,35,20,0.65)'; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        g.beginPath(); g.moveTo(0, -pr * .2);
        g.lineTo((rnd() - .5) * pr * .55, -pr * (.5 + rnd() * .35)); g.stroke();
      }
    }
    g.restore();
  }
  g.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, l = r * (.45 + rnd() * .35);
    g.strokeStyle = '#b3261a';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke();
    g.fillStyle = '#5a1a10'; g.beginPath(); g.arc(Math.cos(a) * l, Math.sin(a) * l, 1.7, 0, TAU); g.fill();
  }
  g.restore();
}

export function flowerTexture(seed) {
  const rnd = mulberry32(seed);
  const [c, g] = makeCanvas(256, 256);
  drawFern(g, rnd, 70, 230, 120, -0.5);
  drawFern(g, rnd, 190, 235, 110, 0.45);
  const n = 8 + Math.floor(rnd() * 4), layout = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 76;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = 22 + rnd() * 12, rot = rnd() * TAU;
    drawFlower(g, x, y, r, rot, rnd);
    layout.push({ x: (x - 128) / 256, y: (128 - y) / 256, r: r / 256, rot }); // satuan bidang (lebar 1)
  }
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU, d = 70 + rnd() * 30;
    g.fillStyle = `hsl(${2 + rnd() * 8},80%,${28 + rnd() * 10}%)`;
    g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 5, 7, a, 0, TAU); g.fill();
  }
  const t = canvasTex(c);
  t.userData.flowers = layout;
  return t;
}

export function leafTexture(seed) {
  const rnd = mulberry32(seed);
  const [c, g] = makeCanvas(256, 256);
  for (let i = 0; i < 3; i++) drawFern(g, rnd, 128 + (rnd() - .5) * 70, 250, 190 + rnd() * 40, (rnd() - .5) * 0.7);
  return canvasTex(c);
}

export function petalTexture() {
  const [c, g] = makeCanvas(64, 64);
  const grd = g.createLinearGradient(32, 60, 32, 4);
  grd.addColorStop(0, '#9e150c'); grd.addColorStop(1, '#ff4b1d');
  g.fillStyle = grd; g.beginPath(); g.moveTo(32, 60);
  g.bezierCurveTo(26, 48, 6, 30, 17, 10); g.bezierCurveTo(26, 1, 38, 1, 47, 10);
  g.bezierCurveTo(58, 30, 38, 48, 32, 60); g.fill();
  return canvasTex(c);
}
