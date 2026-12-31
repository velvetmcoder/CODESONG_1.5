// Automatic mapping for samples that have no SFZ file: reads note, dynamics and round-robin number from file names.
import { INSTRUMENTS, INST } from '../instruments.js';
import { clamp } from '../util.js';
const SEM = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, DYN = ['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff'];
export function parseName(path) {
  const file = path.split('/').pop().replace(/\.(wav|flac|ogg|mp3|aiff?)$/i, ''), toks = file.split(/[_\s.]+|-(?=\D)|(?<=[A-Za-z#])-(?=\d)/).filter(Boolean);
  const o = { path, note: null, layer: null, rr: null, rest: [] };
  for (const t of toks) {
    let m;
    if (o.note == null && (m = t.match(/^([A-Ga-g])(#|s|b)?(-?\d)$/))) { o.note = SEM[m[1].toLowerCase()] + (m[2] ? (m[2] === 'b' ? -1 : 1) : 0) + (+m[3] + 1) * 12; continue; }
    if (o.layer == null && (m = t.match(/^(?:v|vl|vel|dyn)(\d+)$/i))) { o.layer = +m[1]; continue; }
    if (o.rr == null && (m = t.match(/^(?:rr|take)(\d+)$/i))) { o.rr = +m[1]; continue; }
    if (o.layer == null && (m = t.match(/^(p{1,4}|mp|mf|f{1,4})(\d*)$/i))) { o.layer = 100 + DYN.indexOf(m[1].toLowerCase()); if (m[2]) o.rr = +m[2]; continue; }
    if (o.rr == null && /^(lh|rh)$/i.test(t)) { o.rr = /^r/i.test(t) ? 2 : 1; continue; }
    if (/^(sum|mid|main|close|wav)$/i.test(t)) continue;
    o.rest.push(t);
  }
  o.group = path.split('/').slice(0, -1).join('/') + '|' + o.rest.join(' '); return o;
}
const WORDS = { solo: /solo ?viol(in)?\b|\bs ?violin|violin solo|svln/i, violin: /violin|vln/i, viola: /viola|vla/i, cello: /cell[oi]|vc\b/i, bass: /contrabass(?!oon)|double ?bass|basses|\bcb\b/i, strings: /strings|string ?ens/i, horn: /horn|\bhn\b/i, trumpet: /trumpet|tpt/i, trombone: /trombone|tbn/i, tuba: /tuba/i, flute: /flute|\bfl\b/i, clarinet: /clarinet|\bcl\b/i, oboe: /oboe/i, bassoon: /bassoon|\bbn\b/i, timpani: /timp/i, taiko: /taiko|tom\b|toms|frame ?drum/i, snare: /snare/i, cymbals: /cymb|piatti|crash/i, impacts: /gong|tam ?tam|impact/i, drums: /bass ?drum|bdrum/i, piano: /piano|steinway|upright/i, harp: /harp(?!si)/i, choir: /choir|chorus|voice/i, organ: /organ/i, nylon: /guitar|gtr/i, sax: /\bsax/i, celesta: /celest/i, vibes: /vibra?ph|vibes/i, bells: /tubular|chimes/i, recorder: /recorder/i, kit: /drum ?kit/i };
export const guessInstrument = s => { const t = s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-/|]+/g, ' '); for (const k in WORDS) if (WORDS[k].test(t)) return k; return null; };
export const guessArt = s => /stac|spic|short|marc/i.test(s) ? 'stac' : /pizz|trem|legno|harm|mute|gliss|roll|rub|bow|cresc|flutter|trill|fx|rel\b/i.test(s) ? null : 'sus';

// files: parsed names of one group. Returns playable regions.
export function buildRegions(items, instId, { key = null, octave = null } = {}) {
  const I = INST[instId], pitched = I.kind !== 'hit', its = items.filter(i => !pitched || i.note != null || i.root != null);
  let shift = octave; if (pitched && shift == null) { shift = 0; let best = -1; for (const s of [0, 12, -12]) { const k = its.filter(i => i.note + s >= I.lo - 3 && i.note + s <= I.hi + 3).length; if (k > best) { best = k; shift = s; } } }
  const root = i => pitched ? (i.root ?? i.note + shift) : (key ?? Object.keys(I.keys)[0] * 1);
  const roots = [...new Set(its.map(root))].sort((a, b) => a - b), out = [];
  roots.forEach((r, k) => {
    const lo = !pitched ? r : k ? Math.floor((roots[k - 1] + r) / 2) + 1 : Math.max(0, r - 7), hi = !pitched ? r : k < roots.length - 1 ? Math.floor((r + roots[k + 1]) / 2) : Math.min(127, r + 7);
    const mine = its.filter(i => root(i) === r), layers = [...new Set(mine.map(i => i.layer ?? 0))].sort((a, b) => a - b);
    layers.forEach((L, li) => {
      const g = mine.filter(i => (i.layer ?? 0) === L).sort((a, b) => (a.rr ?? 0) - (b.rr ?? 0) || a.path.localeCompare(b.path)), lov = Math.round(li * 128 / layers.length), hiv = Math.round((li + 1) * 128 / layers.length) - 1;
      // quiet recordings are already quiet, so undo most of the velocity curve for them
      const vol = clamp(-20 * Math.log10(Math.pow((lov + hiv) / 2 / 110, 1.1)), -2, 16);
      g.forEach((i, ri) => out.push({ path: i.path, lo, hi, root: r, lov, hiv, tune: 0, vol, pan: 0, rr: ri, rn: g.length, off: 0, rel: .5, atk: 0, loop: null }));
    });
  });
  return out;
}
export function groupFiles(paths) {
  const g = {}; for (const p of paths) { if (!/\.(wav|flac|ogg|mp3)$/i.test(p)) continue; const n = parseName(p); (g[n.group] ||= []).push(n); }
  return Object.entries(g).map(([id, items]) => ({ id, name: id.split('|').filter(Boolean).join(' / ') || 'Samples', items, inst: guessInstrument(id.split('|')[1] + ' ' + id), art: guessArt(id), pitched: items.filter(i => i.note != null).length })).sort((a, b) => b.items.length - a.items.length);
}
// Thin a full mapping to fit a quality setting, then re-spread keys and velocities so nothing is left silent.
export function thin(regions, { layers, rr, step }, pitched) {
  let regs = regions;
  if (pitched && step > 1) {
    const roots = [...new Set(regs.map(r => r.root))].sort((a, b) => a - b), keep = []; roots.forEach((r, i) => { if (!keep.length || r - keep[keep.length - 1] >= step || i === roots.length - 1 && r - keep[keep.length - 1] >= step / 2) keep.push(r); });
    regs = regs.filter(r => keep.includes(r.root)); const lo0 = Math.min(...regions.map(r => r.lo)), hi0 = Math.max(...regions.map(r => r.hi));
    regs = regs.map(r => { const k = keep.indexOf(r.root); return { ...r, lo: k ? Math.floor((keep[k - 1] + r.root) / 2) + 1 : lo0, hi: k < keep.length - 1 ? Math.floor((r.root + keep[k + 1]) / 2) : hi0 }; });
  }
  const zones = {}; for (const r of regs) (zones[r.lo + '-' + r.hi + '-' + r.root] ||= []).push(r);
  return Object.values(zones).flatMap(z => {
    const ls = [...new Set(z.map(r => r.lov))].sort((a, b) => a - b), n = Math.min(layers, ls.length), pick = n === ls.length ? ls : n === 1 ? [ls[Math.max(0, Math.ceil(ls.length * .7) - 1)]] : Array.from({ length: n }, (_, i) => ls[Math.round((i + .6) * (ls.length - 1) / (n - .4))]);
    const set = [...new Set(pick)];
    return set.flatMap((L, i) => { const g = z.filter(r => r.lov === L), seen = {}, u = g.filter(r => !seen[r.path] && (seen[r.path] = 1)).sort((a, b) => a.rr - b.rr).slice(0, rr); return u.map((r, k) => ({ ...r, lov: i ? L : 0, hiv: i < set.length - 1 ? set[i + 1] - 1 : 127, rr: k, rn: u.length })); });
  });
}
