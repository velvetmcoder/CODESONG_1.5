// Offline export. Long pieces are rendered in 20-second blocks whose tails overlap, so memory use stays flat on phones.
import { startVoice, candidates } from './instrumentEngine.js';
import { buildTracks, buildMaster, audible, fadeGain } from './mixer.js';
import { encodePcm, wavHeader } from './wavCodec.js';
import { INST } from '../instruments.js';
export async function renderWav({ comp, mix, master, sm, sr = 44100, bits = 16, from = 0, to = null, onProgress = () => {}, signal }) {
  const spb = 60 / comp.bpm, song = comp.beats * spb, a0 = from, a1 = to ?? song, whole = to == null && !from, total = a1 - a0 + (whole ? 1.5 : 0), ids = comp.tracks.map(t => t.inst).filter(i => audible(mix, i));
  const tracks = comp.tracks.filter(t => ids.includes(t.inst)); if (!tracks.length) throw new Error('Every instrument is muted, so there is nothing to export.');
  const rep = await sm.prepare(tracks, candidates, (d, n) => onProgress(.15 * d / n, 'Loading recordings'));
  const ev = tracks.flatMap(t => t.notes.map(n => ({ inst: t.inst, n, t: n.t * spb - a0, d: n.d * spb }))).filter(e => e.t >= -.001 && e.t < a1 - a0).sort((x, y) => x.t - y.t);
  const B = 20, N = Math.ceil(total * sr), step = B * sr, tailMax = master.size + 1.5, pre = Math.round(.6 * sr), parts = [], rr = {}; let carry = [new Float32Array(0), new Float32Array(0)], hist = [new Float32Array(pre), new Float32Array(pre)], i = 0, peak = 0;
  for (let k = 0, at = 0; at < N; k++, at += step) {
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    const n = Math.min(step, N - at), t0 = at / sr, mine = []; while (i < ev.length && ev[i].t < t0 + n / sr) mine.push(ev[i++]);
    const ring = mine.reduce((m, e) => Math.max(m, e.t - t0 + (INST[e.inst].kind === 'sus' && !e.n.a ? e.d + 1.6 : Math.max(e.d + 2, 6))), n / sr), len = Math.ceil((Math.max(ring, n / sr) + tailMax) * sr);
    const c = new OfflineAudioContext(2, len, sr), g = buildTracks(c, mix, master, ids); g.out.connect(c.destination);
    for (const e of mine) startVoice(c, g.ins[e.inst], sm.mapFor(e.inst), e.n, Math.max(0, e.t - t0), e.d, rr, x => sm.peek(x));
    const r = mine.length ? await c.startRendering() : c.createBuffer(2, len, sr), dry = [0, 1].map(q => { const d = r.getChannelData(q); for (let j = 0, m = Math.min(carry[q].length, len); j < m; j++) d[j] += carry[q][j]; return d; });
    const m = new OfflineAudioContext(2, pre + n, sr), b = m.createBuffer(2, pre + n, sr), s = m.createBufferSource(), M = buildMaster(m, master);
    for (let q = 0; q < 2; q++) { b.copyToChannel(hist[q], q, 0); b.copyToChannel(dry[q].subarray(0, n), q, pre); } s.buffer = b; s.connect(M.input); M.output.connect(m.destination); s.start();
    const f = await m.startRendering(), L = f.getChannelData(0).slice(pre), R = f.getChannelData(1).slice(pre);
    for (let j = 0; j < n; j++) { const x = whole ? fadeGain((at + j) / sr, total, master) : 1; L[j] *= x; R[j] *= x; const p = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (p > peak) peak = p; }
    parts.push(new Blob([encodePcm(L, R, bits)]));
    hist = dry.map(d => { const h = new Float32Array(pre), z = d.subarray(Math.max(0, n - pre), n); h.set(z, pre - z.length); return h; }); carry = dry.map(d => d.slice(n));
    onProgress(.15 + .85 * Math.min(1, (at + n) / N), 'Rendering'); await new Promise(r => setTimeout(r));
  }
  return { blob: new Blob([wavHeader(N * 2 * bits / 8, sr, 2, bits), ...parts], { type: 'audio/wav' }), seconds: N / sr, peak, missing: rep.bad };
}
