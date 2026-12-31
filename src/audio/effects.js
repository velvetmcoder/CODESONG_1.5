// Hall reverb impulse, stereo width and safety clipper.
import { RNG } from '../util.js';
const irs = {};
export function hallIR(ctx, seconds) { // generated hall: early reflections, then dense tail whose highs fade first
  const k = ctx.sampleRate + '|' + seconds.toFixed(1); if (irs[k]) return irs[k];
  const sr = ctx.sampleRate, n = Math.round(sr * (seconds + .05)), b = ctx.createBuffer(2, n, sr), rng = new RNG(77);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); for (let i = 0; i < 14; i++) { const t = .011 + i * .0062 + rng.next() * .004; d[Math.floor(t * sr)] += (rng.chance(.5) ? 1 : -1) * .5 * Math.exp(-i * .16); }
    let lp = 0; const pre = Math.floor(.024 * sr); for (let i = pre; i < n; i++) { const t = (i - pre) / sr, x = rng.next() * 2 - 1, cut = .06 + .55 * Math.exp(-t / (seconds * .22)); lp += cut * (x - lp); d[i] += lp * Math.pow(10, -3 * t / seconds) * Math.min(1, t / .035) * .32 / Math.sqrt(cut); }
  }
  let e = 0; for (let c = 0; c < 2; c++) for (const x of b.getChannelData(c)) e += x * x; const g = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; } return irs[k] = b;
}
export function widthNode(ctx, w) { // 0 = mono, 1 = as recorded, up to 1.6 = wider
  const input = ctx.createGain(), s = ctx.createChannelSplitter(2), m = ctx.createChannelMerger(2), g = [0, 1, 2, 3].map(() => ctx.createGain()); input.channelCount = 2; input.channelCountMode = 'explicit';
  input.connect(s); s.connect(g[0], 0); s.connect(g[1], 1); s.connect(g[2], 0); s.connect(g[3], 1); g[0].connect(m, 0, 0); g[1].connect(m, 0, 0); g[2].connect(m, 0, 1); g[3].connect(m, 0, 1);
  const set = x => { const a = (1 + x) / 2, b = (1 - x) / 2; g[0].gain.value = g[3].gain.value = a; g[1].gain.value = g[2].gain.value = b; }; set(w); return { input, output: m, set };
}
export function clipper(ctx) { const s = ctx.createWaveShaper(), n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < .8 ? a : .8 + .11 * Math.tanh((a - .8) / .11)); } s.curve = c; return s; } // ceiling about -0.8 dBFS
