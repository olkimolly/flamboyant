// Suara alam yang disintesis (Web Audio): angin, gemerisik daun, kicau burung, jangkrik, hujan, guntur.
import { $, S, setOn } from './core.js';
import { rainAmount, skyU, timeHour } from './sky.js';
import { windU } from './wind.js';
import { dayFactor } from './creatures.js';

// ---------- Suara alam ----------
// Semua suara disintesis langsung di browser (Web Audio API), tanpa berkas audio:
//  - angin: derau cokelat lewat low-pass yang terbuka saat hembusan kencang
//  - gemerisik daun: derau putih lewat band-pass tinggi, mengikuti hembusan (lebih pelan saat meranggas)
//  - kicau burung: rangkaian nada pendek yang meluncur naik/turun, paling ramai pagi hari
//  - jangkrik: getaran nada tinggi berulang di malam hari, dari kiri-tengah-kanan
// Browser hanya mengizinkan suara setelah pengguna menekan tombol, jadi bawaannya mati.
export const audio = { ctx: null, on: false, vol: .6, nextBird: 0, crickets: [] };
export function initAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  audio.ctx = ctx;
  audio.master = ctx.createGain(); audio.master.gain.value = 0; audio.master.connect(ctx.destination);
  const len = ctx.sampleRate * 3;
  const noise = fill => { const b = ctx.createBuffer(2, len, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) fill(b.getChannelData(ch)); return b; };
  const brown = noise(d => { let last = 0; for (let i = 0; i < d.length; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; } });
  const white = noise(d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  const loop = buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
  audio.windLP = ctx.createBiquadFilter(); audio.windLP.type = 'lowpass'; audio.windLP.frequency.value = 400;
  audio.windGain = ctx.createGain(); audio.windGain.gain.value = 0;
  loop(brown).connect(audio.windLP).connect(audio.windGain).connect(audio.master);
  audio.leafBP = ctx.createBiquadFilter(); audio.leafBP.type = 'bandpass'; audio.leafBP.frequency.value = 3500; audio.leafBP.Q.value = .6;
  audio.leafGain = ctx.createGain(); audio.leafGain.gain.value = 0;
  loop(white).connect(audio.leafBP).connect(audio.leafGain).connect(audio.master);
  audio.crickets = [0, 1, 2].map(i => ({ next: 0, freq: 4300 + i * 380, pan: (i - 1) * .7 }));
  // hujan: derau putih yang dipotong frekuensi rendah & sangat tingginya (desis butiran hujan)
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  audio.rainGain = ctx.createGain(); audio.rainGain.gain.value = 0;
  loop(white).connect(hp).connect(lp).connect(audio.rainGain).connect(audio.master);
  audio.brown = brown; audio.nextThunder = 0;
}
export function thunder(t0) { // gemuruh guntur di kejauhan: derau cokelat sangat rendah dengan naik-turun pelan
  const ctx = audio.ctx, src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = audio.brown; src.playbackRate.value = .5;
  lp.type = 'lowpass'; lp.frequency.value = 160;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.9, t0 + .4); g.gain.linearRampToValueAtTime(.5, t0 + 1.2);
  g.gain.linearRampToValueAtTime(.75, t0 + 1.8); g.gain.exponentialRampToValueAtTime(.001, t0 + 5.5);
  src.connect(lp).connect(g).connect(audio.master); src.start(t0); src.stop(t0 + 5.6);
}
export function birdSong(t0) {
  const ctx = audio.ctx, osc = ctx.createOscillator(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  osc.type = 'sine'; pan.pan.value = Math.random() * 1.6 - .8; g.gain.value = 0;
  const base = 2600 + Math.random() * 2200, notes = 2 + Math.floor(Math.random() * 5), rising = Math.random() < .5;
  let t = t0;
  for (let k = 0; k < notes; k++) {
    const f1 = base * (.85 + Math.random() * .4), d = .05 + Math.random() * .06;
    osc.frequency.setValueAtTime(f1, t); osc.frequency.exponentialRampToValueAtTime(f1 * (rising ? 1.35 : .7), t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.08, t + .012); g.gain.linearRampToValueAtTime(0, t + d);
    t += d + .03 + Math.random() * .08;
  }
  osc.connect(g).connect(pan).connect(audio.master); osc.start(t0); osc.stop(t + .05);
}
export function cricketTrill(c, t0, level) {
  const ctx = audio.ctx, osc = ctx.createOscillator(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  osc.type = 'sine'; osc.frequency.value = c.freq; pan.pan.value = c.pan; g.gain.value = 0;
  const pulses = 3 + Math.floor(Math.random() * 3); let t = t0;
  for (let k = 0; k < pulses; k++) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.03 * level, t + .004); g.gain.linearRampToValueAtTime(0, t + .018); t += .03;
  }
  osc.connect(g).connect(pan).connect(audio.master); osc.start(t0); osc.stop(t + .02);
}
export function updateSound(t) {
  if (!audio.on || !audio.ctx) return;
  const now = audio.ctx.currentTime, w = windU.uWindStr.value;
  const burst = 1 + .7 * Math.pow(Math.max(Math.sin(t * .17 + .8), 0), 6);    // hembusan, sama seperti di shader
  const gust = w * burst * (.65 + .35 * Math.sin(t * .53) * Math.sin(t * .21 + 1.7));
  audio.windGain.gain.setTargetAtTime(.04 + gust * .5, now, .3);
  audio.windLP.frequency.setTargetAtTime(250 + gust * 900, now, .3);
  audio.leafGain.gain.setTargetAtTime((.004 + gust * .07) * (S.season === 'dry' ? .45 : 1), now, .2);
  const rn = rainAmount();
  audio.rainGain.gain.setTargetAtTime(rn * .3, now, .6);
  if (rn > .8 && now > audio.nextThunder) { if (audio.nextThunder) thunder(now + .1); audio.nextThunder = now + 15 + Math.random() * 30; }
  const day = dayFactor() * (1 - rn), night = skyU.night.value * (1 - rn * .8), morning = timeHour > 5.5 && timeHour < 9.5 ? 2.2 : 1;
  if (day > .2 && now > audio.nextBird) { birdSong(now + .05); audio.nextBird = now + (1.5 + Math.random() * 5) / (day * morning); }
  if (night > .4) for (const c of audio.crickets) if (now > c.next) { cricketTrill(c, now + .02, night); c.next = now + .35 + Math.random() * .9; }
}
export function setSound(on) {
  if (on && !audio.ctx) initAudio();
  audio.on = on;
  if (audio.ctx) {
    if (on) audio.ctx.resume();
    audio.master.gain.setTargetAtTime(on ? audio.vol : 0, audio.ctx.currentTime, .25);
    if (!on) setTimeout(() => { if (!audio.on) audio.ctx.suspend(); }, 900);
  }
  setOn($('btnSound'), on);
}
