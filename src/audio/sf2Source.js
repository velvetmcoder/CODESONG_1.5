// Where SoundFont data comes from: Debian's server in verified 1 MiB blocks, a file chosen by the person, or a .tar.gz.
import { PIN } from './fluidr3.js';
import { RECIPES } from './libraries.js';
import { openSf2 } from './sf2Parser.js';
export class IntegrityError extends Error {}
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b, 0, 12)));

// Reads any range, fetching whole blocks and checking each block's fingerprint before anything uses it.
export class BlockReader {
  constructor(pin, fetchRange, keep = 28) { this.pin = pin; this.size = pin.size; this.get = fetchRange; this.keep = keep; this.map = new Map(); this.bytes = 0; }
  want(i) { return this.pin.hashes.slice(i * 16, i * 16 + 16); }
  async load(a, z, signal) { // blocks a..z in one request
    if (!globalThis.crypto?.subtle) throw new Error('This page cannot verify downloads. Open CODESONG 2.0 over https.');
    const B = this.pin.block, from = a * B, to = Math.min(this.size, (z + 1) * B);
    for (let k = 0; ; k++) {
      const buf = await this.get(from, to, signal), out = []; let ok = buf.byteLength === to - from;
      for (let i = a; ok && i <= z; i++) { const part = buf.slice((i - a) * B, Math.min(buf.byteLength, (i - a + 1) * B)); ok = b64(await crypto.subtle.digest('SHA-256', part)) === this.want(i); out.push(part); }
      if (ok) { this.bytes += buf.byteLength; return out; }
      if (k) throw new IntegrityError('The downloaded data does not match the verified FluidR3_GM 3.1 file, so it was not used.');
    }
  }
  async read(off, len, signal) {
    const B = this.pin.block, a = Math.floor(off / B), z = Math.floor((off + len - 1) / B), wait = [];
    for (let i = a; i <= z; i++) if (!this.map.has(i)) {
      let e = i; while (e < z && e - i < 3 && !this.map.has(e + 1)) e++;
      const p = this.load(i, e, signal), s = i; for (let j = i; j <= e; j++) { const q = p.then(x => x[j - s]); q.catch(() => this.map.get(j) === q && this.map.delete(j)); this.map.set(j, q); } i = e;
    }
    for (let i = a; i <= z; i++) { const q = this.map.get(i); this.map.delete(i); this.map.set(i, q); wait.push(q); }
    const parts = await Promise.all(wait), out = new Uint8Array(len); parts.forEach((p, k) => { const s = (a + k) * B, x = Math.max(off, s), y = Math.min(off + len, s + p.byteLength); out.set(new Uint8Array(p, x - s, y - x), x - off); });
    for (const k of this.map.keys()) { if (this.map.size <= this.keep) break; this.map.delete(k); } return out.buffer;
  }
}

export class Sf2Source {
  constructor(font, lib, rd) { this.font = font; this.lib = lib; this.rd = rd; this.byPath = {}; this.paths = []; }
  static async web(http) { const rd = new BlockReader(PIN, (a, z, signal) => http.range(a, z, signal)); return new Sf2Source(await openSf2(rd), 'fluid', rd); }
  static async file(blob) {
    const raw = { size: blob.size, read: (o, n) => blob.slice(o, o + n).arrayBuffer() }; if (blob.size !== PIN.size) return new Sf2Source(await openSf2(raw), 'user', raw);
    try { const rd = new BlockReader(PIN, (a, z) => blob.slice(a, z).arrayBuffer()); return new Sf2Source(await openSf2(rd), 'fluid', rd); } catch (e) { if (!(e instanceof IntegrityError)) throw e; return new Sf2Source(await openSf2(raw), 'user', raw); }
  }
  static async tarGz(blob) { return Sf2Source.file(await untar(blob, /FluidR3_GM\.sf2$/i)); }
  get presets() { return this.font.presets; }
  has() { return false; }
  // The app's regions for one instrument. hits: [source key, app key, semitones] for drums.
  regions(recipe) {
    const out = []; for (const p of recipe.presets || [recipe]) for (const r of this.font.regions(p.preset)) {
      const n = r.end - r.start, path = [r.start, r.right?.start ?? 0, n, r.loop ? r.loop[0] - r.start + '-' + (r.loop[1] - r.start) : 0].join('_') + '.wav'; this.byPath[path] = r;
      const x = { path, sf: 1, lo: r.lo, hi: r.hi, root: r.root, lov: r.lov, hiv: r.hiv, tune: r.tune, vol: r.vol, pan: r.pan, rr: 0, rn: 1, off: 0, atk: r.atk, rel: r.rel, loop: null, lay: r.lay }; if (r.drop > .5) x.env = [r.hold, r.dec, r.drop]; if (r.fc) { x.fc = Math.round(r.fc); x.q = r.q; } if (r.ex) x.ex = r.ex;
      if (!p.hits) out.push(x); else for (const [from, to, semi = 0] of p.hits) if (from >= r.lo && from <= r.hi) out.push({ ...x, lo: to, hi: to, root: to + r.root - from - semi });
    }
    return out;
  }
  render(path, signal) { return this.font.render(this.byPath[path], 0, signal); }
}
export const fluidRecipe = (inst, id, name) => ({ inst, preset: id, label: `${name} (preset ${id})`, mb: 5, custom: true });
export const recipesFor = src => src.lib === 'fluid' ? RECIPES.fluid.map(r => ({ lib: 'fluid', ...r })) : [];


// Takes one file out of a .tar.gz while it streams, so the archive never sits in memory as a whole.
async function untar(blob, re) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack .tar.gz files. Choose the .sf2 file instead.');
  const rd = blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader(); let buf = new Uint8Array(0), done = false;
  const need = async n => { const parts = [buf]; let len = buf.length; while (len < n && !done) { const x = await rd.read(); if (x.done) { done = true; break; } parts.push(x.value); len += x.value.length; } if (parts.length > 1) { const o = new Uint8Array(len); let q = 0; for (const p of parts) { o.set(p, q); q += p.length; } buf = o; } return buf.length >= n; };
  const str = (a, n) => new TextDecoder().decode(buf.subarray(a, a + n)).replace(/\0.*$/s, '');
  while (await need(512)) {
    const name = str(0, 100), size = parseInt(str(124, 12).trim() || '0', 8); if (!name) break; buf = buf.subarray(512); let left = Math.ceil(size / 512) * 512, take = size; const hit = re.test(name), out = [];
    while (left > 0) { if (!buf.length && !(await need(1))) throw new Error('This archive is cut off. Download it again.'); const k = Math.min(left, buf.length); if (hit && take > 0) out.push(new Blob([buf.slice(0, Math.min(k, take))])); take -= k; left -= k; buf = buf.subarray(k); }
    if (hit) { rd.cancel().catch(() => {}); return new Blob(out); }
  }
  throw new Error('FluidR3_GM.sf2 was not found in this archive.');
}
