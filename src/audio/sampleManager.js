// Sample library manager: sources (web, ZIP, SoundFont, files), installation, storage, decoding, caching and memory limits.
import * as db from '../storage/db.js';
import { INST, INSTRUMENTS } from '../instruments.js';
import { LIBS, RECIPES, QUALITY } from './libraries.js';
import { Sf2Source, recipesFor } from './sf2Source.js';
import { parseSfz, normPath } from './sfzParser.js';
import { buildRegions, parseName, thin } from './autoMapper.js';
import { decodeWav, trimWav, mix, parseWav } from './wavCodec.js';
import { ZipArchive, readStream, writeZip } from './zip.js';
import { synthMap, renderSynth } from './fallbackSynth.js';
import { pool, clamp, uid } from '../util.js';
import { licenceText } from '../licences.js';

const isWav = p => /\.wav$/i.test(p), sleep = ms => new Promise(r => setTimeout(r, ms));
export class BlockedError extends Error {}

// ---------- sources ----------
export class HttpSource { // official address of a library, then, if that fails, an optional copy on your own site
  constructor(lib) { this.lib = lib; const own = /^https?:$/.test(globalThis.location?.protocol || '') ? [new URL(`libraries/${lib}/`, location.href).href] : []; this.bases = [LIBS[lib].base, ...own]; this.at = 0; this.texts = {}; }
  url(p, k = this.at) { return this.lib === 'fluid' ? (k ? this.bases[k] + 'FluidR3_GM.sf2' : this.bases[0]) : encodeURI(this.bases[k] + p).replace(/#/g, '%23').replace(/&/g, '%26'); }
  async fetch(p, opt, tries = 4) {
    try { return await this.go(p, opt, tries, this.at); } catch (e) {
      if (e.name === 'AbortError' || opt?.signal?.aborted || this.at || !this.bases[1]) throw e;
      let r; try { r = await this.go(p, opt, 1, 1); } catch { throw e; } if (/text\/html/.test(r.headers.get('content-type') || '')) throw e; this.at = 1; return r; // no usable copy there: report the first problem
    }
  }
  async go(p, opt, tries, at) {
    const host = LIBS[this.lib].host;
    for (let k = 0; ; k++) {
      let r; try { r = await fetch(this.url(p, at), opt); } catch (e) { if (opt?.signal?.aborted) throw e; if (k >= tries - 1) throw new BlockedError(navigator.onLine === false ? 'You are offline. Finished files are kept.' : `${host}'s server could not be reached from this page.`); await sleep(700 * 2 ** k); continue; }
      if (r.ok) return r;
      if (r.status === 404) throw new Error('File is missing from the library: ' + (p || 'FluidR3_GM.sf2').split('/').pop());
      if (k >= tries - 1) throw new Error(r.status === 429 ? `${host} is limiting downloads right now. Wait a few minutes, then press Resume: finished files are kept.` : `${host}'s server answered with error ${r.status}. Try again later: finished files are kept.`);
      await sleep(r.status === 429 ? Math.min(60, +(r.headers.get('retry-after') || 8)) * 1000 : 800 * 2 ** k);
    }
  }
  async range(from, to, signal) { // exact bytes of the one big SoundFont file
    const r = await this.fetch('', { signal, headers: { Range: `bytes=${from}-${to - 1}` } }); if (r.status !== 206) { r.body?.cancel().catch(() => {}); throw new Error('This server cannot send parts of a file, so FluidR3_GM cannot be installed from it.'); }
    return readStream(r.body, to - from, n => this.onBytes?.(n));
  }
  async text(p) { return this.texts[p] ||= await (await this.fetch(p)).text(); }
  async read(p, max, onBytes, signal) {
    const cut = Number.isFinite(max) && isWav(p), r = await this.fetch(p, { signal, headers: cut ? { Range: `bytes=0-${max - 1}` } : {} });
    return readStream(r.body, cut ? max : Infinity, onBytes);
  }
  async more(p, have, need, onBytes, signal) { // continue a partial download, for example when a file turns out to be 24-bit
    const r = await this.fetch(p, { signal, headers: { Range: `bytes=${have.byteLength}-${need - 1}` } }); if (r.status !== 206) return readStream(r.body, need, onBytes);
    const b = await readStream(r.body, need - have.byteLength, onBytes), o = new Uint8Array(have.byteLength + b.byteLength); o.set(new Uint8Array(have)); o.set(new Uint8Array(b), have.byteLength); return o.buffer;
  }
}
// Looks files up by path ending, so archives with an extra top folder (as GitHub makes them) still match.
class ListSource {
  index(paths) { this.paths = paths; this.by = {}; paths.forEach((p, i) => (this.by[p.split('/').pop().toLowerCase()] ||= []).push(i)); }
  find(p) { const q = normPath(p).toLowerCase(), c = this.by[q.split('/').pop()] || []; return c.find(i => { const x = this.paths[i].toLowerCase(); return x === q || x.endsWith('/' + q); }) ?? -1; }
  has(p) { return this.find(p) >= 0; }
  at(p) { const i = this.find(p); if (i < 0) throw new Error('Not in the imported files: ' + p.split('/').pop()); return i; }
  async text(p) { return new TextDecoder().decode(await this.raw(this.at(p), Infinity)); }
  more(p, have, need) { return this.raw(this.at(p), need); }
  async read(p, max, onBytes) { const b = await this.raw(this.at(p), isWav(p) ? max : Infinity); onBytes?.(b.byteLength); return b; }
}
export class ZipSource extends ListSource { static async open(blob) { const s = new ZipSource(), z = await ZipArchive.open(blob); s.zip = z; s.index(z.entries.map(e => e.path)); return s; } raw(i, max) { return this.zip.read(this.zip.entries[i], max); } }
export class FileSource extends ListSource { constructor(files) { super(); this.files = [...files]; this.index(this.files.map(f => f.webkitRelativePath || f.name)); } raw(i, max) { const f = this.files[i]; return (Number.isFinite(max) ? f.slice(0, max) : f).arrayBuffer(); } }

export const recipesIn = src => src.font ? recipesFor(src) : Object.keys(RECIPES).filter(l => l !== 'fluid').flatMap(lib => RECIPES[lib].filter(r => { const p = r.parts[0]; return src.has(p.sfz || p.files[0]); }).map(r => ({ lib, ...r })));

// ---------- loudness and shape of a recording ----------
export function analyse(ch, sr) {
  const n = ch[0].length, w = Math.max(64, Math.round(sr * .02)), env = []; let peak = 0;
  for (let i = 0; i < n; i += w) { let s = 0, e = Math.min(n, i + w); for (const c of ch) for (let k = i; k < e; k++) { const a = Math.abs(c[k]); if (a > peak) peak = a; s += a * a; } env.push(Math.sqrt(s / ((e - i) * ch.length))); }
  let rms = 0, at = 0; for (let i = 0; i < env.length; i++) { const v = (env[i] + (env[i + 1] ?? env[i]) + (env[i + 2] ?? env[i]) + (env[i + 3] ?? env[i])) / 4; if (v > rms) { rms = v; at = i; } }
  let st = 0; const th = Math.max(rms * .035, 2e-5); while (st < env.length && env[st] < th) st++;
  // Real sections swell into a long note. "body" is the typical held level; "bow" is where the tone has formed, so melodies do not lag.
  const mid = env.slice(Math.floor(.6 * sr / w), Math.floor(4 * sr / w)).sort((x, y) => x - y), body = mid.length > 20 ? mid[mid.length >> 1] : rms; let bow = st; const cap = st + 1.1 * sr / w; while (bow < env.length && bow < cap && env[bow] < body * .32) bow++;
  const at0 = i => i >= env.length ? 0 : Math.max(0, (i * w) / sr - .012);
  return { peak, rms, body, peakAt: at * w / sr, start: at0(st), bow: at0(bow) };
}

export class SampleManager extends EventTarget {
  constructor(newBuffer) { super(); this.newBuffer = newBuffer; this.maps = {}; this.active = {}; this.cache = new Map(); this.bytes = 0; this.pinned = new Set(); this.failed = new Map();
    const gb = globalThis.navigator?.deviceMemory || 4, phone = /Android|iPhone|Mobile/i.test(globalThis.navigator?.userAgent || ''); this.limit = (phone ? gb >= 6 ? 260 : gb >= 4 ? 190 : 110 : gb >= 8 ? 900 : 450) * 1e6; this.mono = phone && gb < 4; }
  emit(t, detail) { this.dispatchEvent(new CustomEvent(t, { detail })); }
  async init() {
    for (const m of await db.all('maps')) { if (m.lib !== 'user' && !LIBS[m.lib]) { await db.del('maps', m.id); this.retired = (this.retired || 0) + 1; } else this.maps[m.id] = m; } // recordings of a library this version no longer offers
    this.active = await db.get('settings', 'active') || {}; for (const k in this.active) if (this.active[k] !== 'synth' && !this.maps[this.active[k]]) delete this.active[k];
  }
  // ---------- checking and cleaning storage ----------
  used() { return new Set(Object.values(this.maps).flatMap(m => Object.values(m.arts).flat().map(r => r.key))); }
  async orphans() { const u = this.used(); return (await db.keys('samples')).filter(k => !u.has(k)); } // files that belong to no installed instrument
  async clean() { const o = await this.orphans(); for (const k of o) { await db.del('samples', k); this.drop(k); } return o.length; }
  async missing() { const have = new Set(await db.keys('samples')), out = {}; for (const m of Object.values(this.maps)) { const n = new Set(Object.values(m.arts).flat().map(r => r.key).filter(k => !have.has(k))).size; if (n) out[m.id] = n; } return out; }
  async removeAll() { this.releaseAll(); await db.clear('samples'); await db.clear('maps'); this.maps = {}; this.active = {}; await db.put('settings', 'active', {}); this.emit('change'); }
  sizeOf(lib) { const seen = {}; for (const m of Object.values(this.maps)) if (m.lib === lib) for (const r of Object.values(m.arts).flat()) seen[r.key] = r.sz || 0; return Object.values(seen).reduce((a, b) => a + b, 0); }
  mapsFor(inst) { return Object.values(this.maps).filter(m => m.inst === inst); }
  mapFor(inst) { const id = this.active[inst]; return id === 'synth' ? synthMap(inst) : this.maps[id] || this.mapsFor(inst)[0] || synthMap(inst); }
  isReal(inst) { return this.mapFor(inst).lib !== 'synth'; }
  async setActive(inst, id) { this.active[inst] = id; await db.put('settings', 'active', this.active); this.emit('change'); }

  // ---------- installation ----------
  async plan(recipe, src, q) { // which recordings does this instrument need at this quality?
    if (src.font) return { sus: src.regions(recipe) };
    const Q = QUALITY[q], I = INST[recipe.inst], arts = {};
    for (const p of recipe.parts) {
      let regs;
      if (p.sfz) {
        regs = await parseSfz(p.sfz, x => src.text(x));
        if (p.keys) regs = regs.filter(r => p.keys[r.lo] != null && r.lo === r.hi).map(r => ({ ...r, lo: p.keys[r.lo], hi: p.keys[r.lo], root: p.keys[r.lo] }));
        if (p.lo != null) regs = regs.filter(r => r.hi >= p.lo && r.lo <= p.hi && r.root >= p.lo - 4 && r.root <= p.hi + 4).map(r => ({ ...r, lo: Math.max(r.lo, p.lo), hi: Math.min(r.hi, p.hi) })).filter(r => r.lo <= r.hi);
      } else { regs = buildRegions(p.files.map(parseName), recipe.inst); if (p.stretch) regs = regs.map(r => ({ ...r, ...p.stretch })); }
      if (!regs.length) throw new Error('No playable notes found in ' + (p.sfz || 'the file list'));
      const hit = I.kind === 'hit';
      regs = thin(regs, { layers: hit || recipe.inst === 'timpani' ? Q.percLayers : p.art === 'stac' ? Math.min(2, Q.layers + 1) : Q.layers, rr: Q.rr, step: recipe.inst === 'timpani' ? 1 : I.id === 'piano' ? Q.step + (q === 'light' ? 1 : 0) : Q.step }, !hit);
      if (p.lo != null && I.kind === 'sus') regs = regs.map(r => ({ ...r, lo: r.lo, hi: r.hi }));
      (arts[p.art] ||= []).push(...regs);
    }
    return arts;
  }
  async install(recipe, lib, src, q, { onProgress = () => {}, signal, gate, force } = {}) {
    if (src.font) q = 'full'; const Q = QUALITY[q], I = INST[recipe.inst], arts = await this.plan(recipe, src, q), regs = Object.values(arts).flat(), files = [...new Set(regs.map(r => r.path))], sec = p => !Q.sec ? Infinity : I.kind === 'hit' ? Math.max(Q.sec, 6) : Q.sec;
    let done = 0, bytes = 0, got = 0, trimmed = false; const info = {}, size = {}, loops = {}, errors = [];
    const batch = lib === 'user' ? 'user:' + uid() : null, key = p => batch ? `${batch}/${p}` : `${lib}/${q}/${p}`, start = src.rd?.bytes || 0;
    await pool(files, 4, async p => {
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      await gate?.(); if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      const k = key(p); let rec = force ? null : await db.get('samples', k);
      if (!rec && src.font) try {
        const s = await src.render(p, signal), a = decodeWav(s.buf); got = (src.rd?.bytes || 0) - start; rec = { buf: s.buf, tr: false, size: s.buf.byteLength, m: analyse(a.ch, a.sr), loop: s.loop }; await db.put('samples', k, rec); this.drop(k);
      } catch (e) { if (e.name === 'AbortError' || e instanceof BlockedError || /limiting|storage space|verified|answered|cannot/.test(e.message)) throw e; errors.push(p + ': ' + e.message); done++; return; }
      if (!rec) try {
        const off = Math.max(...regs.filter(r => r.path === p).map(r => r.off)) / 44100, max = Number.isFinite(sec(p)) ? 44 + 4096 + Math.ceil((sec(p) + off) * 44100) * 4 : Infinity;
        let buf = await src.read(p, max, n => { got += n; onProgress({ done, total: files.length, got, file: p }); }, signal), tr = false;
        if (isWav(p)) { if (Number.isFinite(max)) { const w = parseWav(buf), need = w.dataOffset + Math.min(w.fullSize, Math.ceil((sec(p) + off) * w.sr) * w.align); if (buf.byteLength < need) buf = await src.more(p, buf, need, n => { got += n; }, signal); if (buf.byteLength < need) throw new Error('the download was cut short'); } else { const w = parseWav(buf); if (w.dataSize < w.fullSize - w.align) throw new Error('the download was cut short'); }
          const t = trimWav(buf, Number.isFinite(sec(p)) ? sec(p) + off : 0, q !== 'full'); buf = t.buf; tr = t.trimmed; }
        const a = await this.decodeRaw(buf, p), m = analyse(a.ch, a.sr);
        rec = { buf, tr, size: buf.byteLength, m }; await db.put('samples', k, rec); this.drop(k);
      } catch (e) { if (e.name === 'AbortError' || e instanceof BlockedError || /limiting|storage space/.test(e.message)) throw e; errors.push(p.split('/').pop() + ': ' + e.message); done++; return; }
      info[p] = rec.m; size[p] = rec.size; loops[p] = rec.loop; bytes += rec.size; trimmed ||= rec.tr; done++; onProgress({ done, total: files.length, got, file: p });
    });
    const out = {}; for (const a in arts) { const r = arts[a].filter(x => info[x.path]).map(({ path, ...x }) => ({ ...x, key: key(path), m: info[path], sz: size[path], ...(loops[path] ? { loop: loops[path] } : {}) })); if (r.length) out[a] = r; }
    if (!out.sus) throw new Error('None of the recordings could be read. ' + (errors[0] || ''));
    const map = this.finish({ id: batch || `${lib}:${recipe.inst}`, inst: recipe.inst, lib, label: recipe.label, version: LIBS[lib]?.version, ...(recipe.preset ? { preset: recipe.preset } : {}), source: LIBS[lib]?.name || 'Your samples', licence: LIBS[lib]?.licence || 'Your own files: check their licence', quality: q, bytes, files: files.length - errors.length, trimmed, errors, arts: out });
    await this.saveMap(map); return map;
  }
  // Level every library to the same loudness so instruments balance whatever source they come from.
  finish(map) {
    map.gain = {}; const hit = INST[map.inst].kind !== 'sus';
    for (const a in map.arts) {
      const top = map.arts[a].filter(r => r.hiv >= 100), l = (top.length ? top : map.arts[a]).map(r => 20 * Math.log10(Math.max(1e-6, hit || a === 'stac' ? r.m.peak : r.m.body ?? r.m.rms)) + r.vol).sort((x, y) => x - y);
      map.gain[a] = clamp((hit ? -5 : a === 'stac' ? -9 : -19) - l[Math.floor(l.length / 2)], -40, 50);
    }
    map.at = Date.now(); return map;
  }
  async saveMap(map) { const old = this.maps[map.id]; await db.put('maps', map.id, map); this.maps[map.id] = map; if (old) await this.sweep(old); await this.setActive(map.inst, map.id); this.failed.clear(); }
  async remove(id) { const m = this.maps[id]; if (!m) return; await db.del('maps', id); delete this.maps[id]; await this.sweep(m); if (this.active[m.inst] === id) { delete this.active[m.inst]; await db.put('settings', 'active', this.active); } this.emit('change'); }
  async sweep(old) { const used = new Set(Object.values(this.maps).flatMap(m => Object.values(m.arts).flat().map(r => r.key))); for (const k of new Set(Object.values(old.arts).flat().map(r => r.key))) if (!used.has(k)) { await db.del('samples', k); this.drop(k); } }

  // Import of the person's own samples. regions carry {path, root, lo, hi, lov, hiv, rr, rn ...}
  async installCustom({ inst, label, arts, src, onProgress = () => {} }) {
    const id = 'user:' + uid(), out = {}; let bytes = 0, done = 0; const errors = [], paths = [...new Set(Object.values(arts).flat().map(r => r.path))], info = {};
    await pool(paths, 2, async p => { try { let buf = await src.read(p, Infinity); if (isWav(p)) buf = trimWav(buf, 20).buf; const a = await this.decodeRaw(buf, p); info[p] = analyse(a.ch, a.sr); await db.put('samples', id + '/' + p, { buf, size: buf.byteLength, m: info[p] }); bytes += buf.byteLength; } catch (e) { if (/storage space/.test(e.message)) throw e; errors.push(p.split('/').pop() + ': ' + e.message); } onProgress({ done: ++done, total: paths.length }); });
    for (const a in arts) { const r = arts[a].filter(x => info[x.path]).map(({ path, ...x }) => ({ ...x, key: id + '/' + path, m: info[path] })); if (r.length) out[a] = r; }
    if (!out.sus && out.stac) out.sus = out.stac; if (!out.sus) throw new Error('None of the files could be decoded. ' + (errors[0] || ''));
    const map = this.finish({ id, inst, lib: 'user', label, source: 'Your samples', licence: 'Your own files: check their licence', quality: 'full', bytes, files: Object.keys(info).length, errors, arts: out }); await this.saveMap(map); return map;
  }

  // ---------- decoding, cache ----------
  async decodeRaw(buf, name, mono = false) {
    if (new Uint8Array(buf, 0, 4).join() === '82,73,70,70') return decodeWav(buf, { mono });
    const c = this.newBuffer.ctx?.() || new OfflineAudioContext(2, 1, 44100), b = await c.decodeAudioData(buf.slice(0)).catch(() => { throw new Error('format not supported by this browser'); });
    let ch = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)); if (mono && ch.length === 2) ch = [mix(ch)]; return { sr: b.sampleRate, frames: b.length, ch };
  }
  drop(k) { const c = this.cache.get(k); if (c?.bytes) this.bytes -= c.bytes; this.cache.delete(k); }
  peek(k) { const c = this.cache.get(k); if (c?.buffer) { this.cache.delete(k); this.cache.set(k, c); return c; } return null; } // re-insert = most recently used
  async load(r, kind) {
    const k = r.key, c = this.cache.get(k); if (c) return c.promise || c;
    const e = {}; this.cache.set(k, e);
    e.promise = (async () => {
      let a, m = r.m;
      if (k.startsWith('synth/')) { a = await renderSynth(k); m = analyse(a.ch, a.sr); }
      else { const rec = await db.get('samples', k); if (!rec) throw new Error('missing'); a = await this.decodeRaw(rec.buf, k, this.mono || this.autoMono); }
      const sr = a.sr, short = a.frames / a.sr < 1.6, start = r.sf ? Math.min(m.start, r.loop ? r.loop[0] / sr : 9) : r.off ? Math.min(r.off / sr, a.frames / sr / 2) : kind === 'sus' && !short ? m.bow ?? m.start : m.start; let loop = null;
      if (r.sf) loop = r.loop && r.loop[1] <= a.frames ? r.loop.map(x => x / sr) : null; else if (kind === 'sus' && !short) loop = r.loop && r.loop[1] < a.frames - 8 ? r.loop.map(x => x / sr) : bakeLoop(a, start);
      if (!loop && a.frames > sr * .5) { const f = Math.floor(sr * .25); for (const c of a.ch) for (let i = 0; i < f; i++) c[a.frames - 1 - i] *= i / f; } // soft end for cut tails
      const buffer = this.newBuffer(a.ch.length, a.frames, sr); a.ch.forEach((x, i) => buffer.copyToChannel(x, i));
      Object.assign(e, { buffer, start, loop, dur: a.frames / sr, peakAt: m.peakAt, bytes: a.frames * a.ch.length * 4 }); delete e.promise; this.bytes += e.bytes; this.evict(); return e;
    })().catch(x => { this.cache.delete(k); this.failed.set(k, x.message); throw x; });
    return e.promise;
  }
  evict() { if (this.bytes <= this.limit) return; for (const [k, c] of this.cache) { if (this.bytes <= this.limit) break; if (c.buffer && !this.pinned.has(k)) this.drop(k); } }
  releaseAll() { this.pinned.clear(); for (const k of [...this.cache.keys()]) if (this.cache.get(k).buffer) this.drop(k); }
  // Load exactly the recordings a score needs, nothing else.
  async prepare(tracks, regionsFor, onProgress = () => {}) {
    const need = new Map(); for (const t of tracks) { const map = this.mapFor(t.inst); for (const n of t.notes) for (const r of regionsFor(map, n)) need.set(r.key, [r, INST[t.inst].kind]); }
    this.pinned = new Set(need.keys());
    // If this score would not fit in the memory limit, load the recordings in mono (half the size) instead of failing.
    const want = [...need.values()].reduce((a, [r]) => a + (r.sz ? r.sz * (/flac$/i.test(r.key) ? 5 : 2) : 4e5), 0), am = want > this.limit; if (am !== !!this.autoMono) { for (const k of [...this.cache.keys()]) if (!k.startsWith('synth/')) this.drop(k); this.autoMono = am; }
    this.evict(); const list = [...need.values()]; let done = 0, bad = 0;
    await pool(list, 3, async ([r, kind]) => { try { await this.load(r, kind); } catch { bad++; } done++; onProgress(done, list.length); if (done % 6 === 0) await sleep(0); });
    return { total: list.length, bad, over: this.bytes > this.limit, bytes: this.bytes };
  }

  // ---------- backup ----------
  async backup(onProgress = () => {}) {
    const maps = Object.values(this.maps), keys = [...new Set(maps.flatMap(m => Object.values(m.arts).flat().map(r => r.key)))], self = this; let i = 0;
    const credits = [...new Set(maps.map(m => LIBS[m.lib]?.credit || 'User samples'))].join('\n') + '\nConverted and trimmed copies made by CODESONG 2.0. Keep LICENCES.txt with these files.';
    return writeZip((async function* () { yield { path: 'codesong-pack.json', data: new TextEncoder().encode(JSON.stringify({ v: 1, maps }, (k, v) => k === '_ix' ? undefined : v)) }; yield { path: 'CREDITS.txt', data: new TextEncoder().encode(credits) }; yield { path: 'LICENCES.txt', data: new TextEncoder().encode(licenceText([...new Set(maps.map(m => m.lib))])) }; for (const k of keys) { const r = await db.get('samples', k); if (r) yield { path: 'samples/' + k, data: r.buf }; onProgress(++i, keys.length); } })());
  }
  async restore(zipSrc, onProgress = () => {}) {
    const all = JSON.parse(await zipSrc.text('codesong-pack.json')).maps, maps = (Array.isArray(all) ? all : []).filter(m => m && INST[m.inst] && m.arts?.sus && (m.lib === 'user' || LIBS[m.lib])); if (!maps.length) throw new Error('This pack has no instruments that this version can use.'); const keys = {}; for (const m of maps) if (INST[m.inst] && m.arts?.sus) for (const r of Object.values(m.arts).flat()) keys[r.key] = r; let i = 0; const ks = Object.keys(keys);
    for (const k of ks) { const buf = await zipSrc.read('samples/' + k, Infinity); await db.put('samples', k, { buf, size: buf.byteLength, m: keys[k].m, loop: keys[k].loop && keys[k].sf ? keys[k].loop : undefined }); onProgress(++i, ks.length); }
    for (const m of maps) if (INST[m.inst] && m.arts?.sus) await this.saveMap(m); return maps.length;
  }
}
// Give a held note a seamless loop: crossfade the end of the loop into the audio just before its start.
export function bakeLoop(a, start) {
  const sr = a.sr, n = a.frames, w = Math.round(sr * .05), c = a.ch[0], env = []; for (let i = 0; i + w <= n; i += w) { let s = 0; for (let k = i; k < i + w; k += 4) s += c[k] * c[k]; env.push(Math.sqrt(s * 4 / w)); }
  const mx = Math.max(...env); let last = env.length - 1; while (last > 0 && env[last] < mx * .35) last--; // ignore the natural fade at the end
  const e = (last + 1) * w, s0 = Math.round(start * sr), len = e - s0; if (len < sr * .9) return null;
  const x = Math.round(Math.min(sr * .4, len * .22)), ls = s0 + Math.round(len * .38), le = e - 1; if (ls - x < 0) return null;
  let g = 0, h = 0; for (let i = 0; i < x; i++) { g += c[le - x + i] ** 2; h += c[ls - x + i] ** 2; } const k = h > 0 ? Math.min(1.6, Math.max(.6, Math.sqrt(g / h))) : 1;
  for (const y of a.ch) for (let i = 0; i < x; i++) { const f = i / x, m = 1 + (k - 1) * (1 - f); y[le - x + i] = y[le - x + i] * Math.cos(f * Math.PI / 2) + y[ls - x + i] * Math.sin(f * Math.PI / 2) * m; }
  return [ls / sr, le / sr];
}

export async function openLibrary(lib) { const http = new HttpSource(lib); if (lib !== 'fluid') { await http.fetch(LIBS[lib].probe, { headers: { Range: 'bytes=0-99' } }, 2); return http; } return Sf2Source.web(http); }
