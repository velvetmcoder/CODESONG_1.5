// SoundFont 2 reader. It reads the real preset, instrument and sample tables and turns a preset into the same
// {recording, key range, velocity range, root, loop} regions that the sampler already uses for SFZ libraries.
// Used: key and velocity ranges, tuning, attenuation, pan, sample offsets, loops, the volume envelope, the fixed low-pass
// filter, stereo pairs, layers and exclusive classes. Not used: LFOs, filter sweeps and modulators.
import { wavHeader } from './wavCodec.js';
const DEF = { 8: 13500, 33: -12000, 34: -12000, 35: -12000, 36: -12000, 38: -12000, 56: 100 }, RANGE = new Set([43, 44]), OWN = new Set([41, 53, 54, 57, 58]), OFFS = new Set([0, 1, 2, 3, 4, 12, 45, 50]);
const tc = x => 2 ** (x / 1200), text = (d, o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = d.getUint8(o + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };

export async function openSf2(rd) { // rd: { size, read(offset, length) -> ArrayBuffer }
  const view = async (o, n) => new DataView(await rd.read(o, n)), h = await view(0, 12);
  if (text(h, 0, 4) !== 'RIFF' || text(h, 8, 4) !== 'sfbk') throw new Error('This is not an SF2 SoundFont.');
  const T = {}, info = {}; let smpl = null, o = 12;
  while (o + 12 <= rd.size) {
    const c = await view(o, 12), n = c.getUint32(4, true), type = text(c, 8, 4);
    if (type === 'sdta') { const s = await view(o + 12, 8); if (text(s, 0, 4) === 'smpl') smpl = [o + 20, s.getUint32(4, true)]; }
    else if (type === 'INFO' || type === 'pdta') { const d = await view(o + 12, n - 4); for (let q = 0; q + 8 <= n - 4;) { const id = text(d, q, 4), m = d.getUint32(q + 4, true); if (type === 'INFO') info[id] = text(d, q + 8, m); else T[id] = new DataView(d.buffer, d.byteOffset + q + 8, m); q += 8 + m + (m & 1); } }
    o += 8 + n + (n & 1);
  }
  if (!smpl || !['phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr'].every(k => T[k])) throw new Error('This SoundFont is incomplete or damaged.');
  const zones = (hdr, size, at, bag, gen, i) => { // generator lists of one preset or instrument, first zone may be global
    const a = hdr.getUint16(i * size + at, true), z = hdr.getUint16((i + 1) * size + at, true), out = []; let glob = {};
    for (let b = a; b < z; b++) { const g = {}; for (let k = bag.getUint16(b * 4, true), e = bag.getUint16(b * 4 + 4, true); k < e; k++) { const op = gen.getUint16(k * 4, true); g[op] = RANGE.has(op) ? [gen.getUint8(k * 4 + 2), gen.getUint8(k * 4 + 3)] : op === 41 || op === 53 || op === 54 ? gen.getUint16(k * 4 + 2, true) : gen.getInt16(k * 4 + 2, true); } const link = bag === T.pbag ? 41 : 53; if (g[link] == null) { if (b === a) glob = g; } else out.push({ ...glob, ...g }); }
    return out;
  };
  const samples = Array.from({ length: T.shdr.byteLength / 46 - 1 }, (_, i) => { const q = i * 46, u = k => T.shdr.getUint32(q + k, true); return { name: text(T.shdr, q, 20), start: u(20), end: u(24), ls: u(28), le: u(32), sr: u(36), key: T.shdr.getUint8(q + 40), corr: T.shdr.getInt8(q + 41), type: T.shdr.getUint16(q + 44, true) }; });
  if (samples.some(s => s.type & 0x10)) throw new Error('Compressed SoundFonts (SF3) are not supported. Use the SF2 version.');
  const presets = Array.from({ length: T.phdr.byteLength / 38 - 1 }, (_, i) => ({ i, name: text(T.phdr, i * 38, 20), prog: T.phdr.getUint16(i * 38 + 20, true), bank: T.phdr.getUint16(i * 38 + 22, true) })).map(p => ({ ...p, id: p.bank + ':' + p.prog })).sort((a, b) => a.bank - b.bank || a.prog - b.prog);
  const cut = (a = [0, 127], b = [0, 127]) => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];

  function regions(id) {
    const p = presets.find(x => x.id === id); if (!p) throw new Error(`This SoundFont has no preset ${id}.`); const raw = [];
    for (const P of zones(T.phdr, 38, 24, T.pbag, T.pgen, p.i)) for (const I of zones(T.inst, 22, 20, T.ibag, T.igen, P[41])) {
      const s = samples[I[53]], [lo, hi] = cut(I[43], P[43]), [lov, hiv] = cut(I[44], P[44]); if (!s || lo > hi || lov > hiv || s.type & 0x8000 || s.end <= s.start) continue;
      const g = op => (I[op] ?? DEF[op] ?? 0) + (OWN.has(op) || OFFS.has(op) ? 0 : P[op] ?? 0), root = I[58] >= 0 ? I[58] : s.key <= 127 ? s.key : 60;
      const start = s.start + g(0) + 32768 * g(4), end = s.end + g(1) + 32768 * g(12), ls = s.ls + g(2) + 32768 * g(45), le = s.le + g(3) + 32768 * g(50), mode = g(54) & 3;
      const mid = (lo + hi) / 2, drop = Math.min(100, Math.max(0, g(37) / 10));
      raw.push({ s: I[53], start, end, loop: (mode === 1 || mode === 3) && le - ls >= 4 && ls >= start && le <= end ? [ls, le] : null, sr: s.sr, type: s.type & 0xff, name: s.name, lo, hi, lov, hiv, root, tune: s.corr + g(51) * 100 + g(52), scale: g(56),
        vol: -Math.max(0, g(48)) / 10 * .4, pan: Math.max(-1, Math.min(1, g(17) / 500)), atk: tc(g(34)), hold: tc(g(35) + g(39) * (60 - mid)), dec: tc(g(36) + g(40) * (60 - mid)), drop, rel: tc(g(38)), fc: g(8) < 13500 ? 8.1757989 * tc(g(8)) : 0, q: Math.max(0, g(9)) / 10, ex: g(57) });
    }
    // Left and right halves of a stereo recording become one stereo file.
    const out = [], used = new Set();
    raw.forEach((a, i) => { if (used.has(i)) return; used.add(i);
      const k = a.pan <= -.3 || a.pan >= .3 ? raw.findIndex((b, j) => !used.has(j) && b.pan * a.pan < 0 && Math.abs(b.pan) >= .3 && ['lo', 'hi', 'lov', 'hiv', 'root', 'sr', 'tune', 'fc', 'scale'].every(x => a[x] === b[x]) && Math.abs(a.vol - b.vol) < .5 && Math.abs((a.end - a.start) - (b.end - b.start)) < 64 && !a.loop === !b.loop && (!a.loop || Math.abs((a.loop[0] - a.start) - (b.loop[0] - b.start)) < 2 && Math.abs((a.loop[1] - a.start) - (b.loop[1] - b.start)) < 2)) : -1;
      if (k < 0) return out.push(a); used.add(k); const [L, R] = a.pan < 0 ? [a, raw[k]] : [raw[k], a]; out.push({ ...L, pan: 0, right: { s: R.s, start: R.start } }); });
    const all = out.flatMap(r => r.scale === 100 ? [r] : Array.from({ length: r.hi - r.lo + 1 }, (_, j) => { const key = r.lo + j; return { ...r, lo: key, hi: key, root: key, tune: r.tune + (key - r.root) * r.scale }; }));
    const lays = []; for (const r of all) { let l = lays.findIndex(L => !L.some(x => x.lo <= r.hi && r.lo <= x.hi && x.lov <= r.hiv && r.lov <= x.hiv)); if (l < 0) l = lays.push([]) - 1; lays[l].push(r); r.lay = l; } // zones that sound together
    return all;
  }
  const pcm = async (from, frames, sig) => new Int16Array(await rd.read(smpl[0] + from * 2, frames * 2, sig));
  // One region as a small WAV. The loop is kept as numbers, so a two-second recording can hold a note for ever.
  async function render(r, maxSec, sig) {
    const n0 = (r.loop ? r.loop[1] : r.end) - r.start, max = maxSec ? Math.round(maxSec * r.sr) : Infinity, looped = r.loop && n0 <= max, n = Math.min(n0, max), ls = looped ? r.loop[0] - r.start : 0, len = n - ls;
    const src = [await pcm(r.start, n, sig)]; if (r.right) src.push(await pcm(r.right.start, n, sig));
    const N = n + (looped ? 16 : 0), ch = src.length, out = new Int16Array(N * ch); src.forEach((x, c) => { for (let i = 0; i < N; i++) out[i * ch + c] = x[i < n ? i : ls + (i - n) % len]; });
    const b = new Uint8Array(44 + out.byteLength); b.set(new Uint8Array(wavHeader(out.byteLength, r.sr, ch, 16))); b.set(new Uint8Array(out.buffer), 44);
    return { buf: b.buffer, loop: looped ? [ls, n] : null, trimmed: n < n0 };
  }
  return { info, presets, samples, regions, render };
}
