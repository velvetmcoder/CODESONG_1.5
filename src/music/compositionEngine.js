// The composer: joins analysis, harmony, melody, rhythm and arrangement into a full multi-track score.
import { RNG, clamp, hashStr, NOTE } from '../util.js';
import { INST, INSTRUMENTS } from '../instruments.js';
import { analyzeCode } from './codeAnalyzer.js';
import { MOODS, SCALES, planHarmony, voiceLead, nearest } from './chordEngine.js';
import { makeMotif, melody, counter, snapChord } from './melodyEngine.js';
import { grid, ostinato, drumPattern } from './rhythmEngine.js';
import { STAGES, planSections, dynamics } from './arrangementEngine.js';

export const defaultSettings = () => ({ duration: 90, bpm: 0, mood: 'Auto', key: -1, timeSig: 'Auto', intensity: .75, density: .8, randomness: .25, seed: 0, variation: 0,
  instruments: INSTRUMENTS.filter(i => !i.extra).map(i => i.id), stages: STAGES.map(s => ({ w: s.w, i: s.i })) });

export function compose(text, st) {
  const an = analyzeCode(text), S = { ...defaultSettings(), ...st };
  const seed = S.seed ? S.seed >>> 0 : an.hash;
  const rng = new RNG(hashStr(seed + ':' + S.variation)), human = new RNG(seed ^ 0x5bd1e995);
  const mood = S.mood === 'Auto' ? an.suggest.mood : S.mood, M = MOODS[mood];
  const bpm = S.bpm || Math.round(clamp(an.suggest.bpm, M.bpm[0], M.bpm[1]));
  const key = S.key >= 0 ? S.key : an.suggest.root;
  const ts = S.timeSig === 'Auto' ? ['4/4', '4/4', '4/4', '3/4', '6/8'][an.hash % 5] : S.timeSig, { bpb } = grid(ts);
  const sections = planSections(S.duration, bpm, bpb, S.stages), chords = planHarmony(sections, mood, key, rng, bpb);
  const level = dynamics(sections, S.intensity, an.curve), scale = SCALES[M.scale], R = S.randomness, D = S.density;
  const motif = makeMotif(an.motifSeed.map(x => (x + (S.variation * 131 + (S.seed ? seed % 997 : 0))) % 997), rng, bpb, an.repetition);
  const on = new Set(S.instruments), T = {};
  const put = (id, t, d, p, w = 1, x) => { // w = weight of the role; velocity follows the stage level
    if (!on.has(id)) return; const I = INST[id];
    if (I.kind !== 'hit') { while (p < I.lo) p += 12; while (p > I.hi) p -= 12; }
    const lv = level(t / bpb), v = clamp(Math.round(24 + 98 * Math.pow(lv, .85) * w + human.range(-4, 4)), 12, 127);
    const tight = I.kind === 'hit' ? .004 : .010;
    (T[id] ||= []).push({ t: Math.max(0, t + human.range(-tight, tight) * bpm / 60), d, p, v, ...x });
  };
  const swell = (d, lv) => (d >= bpb * .9 ? { e: lv } : {}); // long notes breathe: end gain relative to start
  const slice = s => chords.slice(s.start, s.start + s.bars);
  const [s1, s2, s3, s4, s5] = sections, end = s => (s.start + s.bars) * bpb;
  const mel = (s, o) => melody({ chords: slice(s), bpb, motif, scale, key, rng, randomness: R, ...o });
  // Merge equal neighbouring chords so held notes are really held.
  const blocks = s => slice(s).reduce((a, c) => { const l = a[a.length - 1]; if (l && l.c.sym === c.sym && l.c.shift === c.shift && l.d < bpb * 2) l.d += bpb; else a.push({ c, d: bpb }); return a; }, []);
  const hold = (id, s, n, lo, hi, w, e, from = 0) => { let pv = null; for (const b of blocks(s)) { pv = voiceLead(pv, b.c, n, lo, hi); if (b.c.beat >= (s.start + from) * bpb) pv.forEach(p => put(id, b.c.beat, b.d * 1.02, p, w, swell(b.d, e))); } };
  const roots = (id, s, base, w, from = 0, e = 1) => { for (const b of blocks(s)) if (b.c.beat >= (s.start + from) * bpb) put(id, b.c.beat, b.d * 1.01, nearest(b.c.root, base), w, swell(b.d, e)); };
  const arp = (id, s, step, lo, w, prob = 1) => { for (const c of slice(s)) { const tones = []; for (let p = lo; tones.length < 6; p++) if (c.pcs.includes(p % 12)) tones.push(p); const n = Math.round(bpb / step), up = n > 6 ? [0, 1, 2, 3, 4, 5, 4, 3, 2, 1] : [0, 2, 3, 4, 3, 2]; for (let i = 0; i < n; i++) if (i === 0 || rng.chance(prob)) put(id, c.beat + i * step, step * (id === 'harp' ? 3 : 2.2), tones[up[i % up.length] % 6], w * (i === 0 ? 1 : .8)); } };
  const line = (id, notes, tr, w, x, leg = 1.04) => notes.forEach(n => put(id, n.t, n.d * leg, n.p + tr, w * (.82 + .18 * n.w), { ...swell(n.d, 1.12), ...x }));
  const leadOf = list => list.find(i => on.has(i));

  // ---- 1 Introduction: air, soft strings, a piano remembering the motif
  hold('pad', s1, 3, 45, 67, .7, 1.2); hold('strings', s1, 3, 52, 74, .62, 1.3);
  const m1 = mel(s1, { center: 72, stretch: 2, rest: .12 }); line('piano', m1, 0, .8, null, 1.6);
  if (D > .35) arp('piano', s1, bpb === 3 ? 1 : 1, 43, .5, .55);
  roots('cello', s1, 40, .55, Math.ceil(s1.bars / 2), 1.2); if (D > .55) arp('harp', s1, .5, 55, .5, .3);
  if (D > .6) hold('choir', s1, 2, 55, 67, .45, 1.2, Math.ceil(s1.bars / 2));
  put('impacts', 0, bpb * 2, 46, .8);

  // ---- 2 Build-up: the melody arrives over moving inner strings
  const m2 = mel(s2, { center: 74, climb: .5 }), lead = leadOf(['solo', 'violin', 'flute', 'oboe', 'cello']);
  if (lead) line(lead, m2, lead === 'cello' ? -24 : 0, 1.02);
  hold('viola', s2, 2, 55, 69, .78, 1.12); hold('cello', s2, D > .6 ? 2 : 1, 43, 58, .8, 1.12); roots('bass', s2, 34, .82, Math.min(1, s2.bars - 1), 1.1);
  if (D > .5) hold('strings', s2, 3, 57, 76, .55, 1.15, Math.floor(s2.bars / 2)); arp('piano', s2, .5, 48, .62, .85);
  if (lead !== 'violin' && D > .45) hold('violin', s2, 2, 67, 81, .6, 1.2, Math.floor(s2.bars / 2));
  if (D > .55) arp('harp', s2, .5, 60, .5, .5);
  if (D > .5) m2.filter(n => Math.floor(n.t / bpb - s2.start) % 4 >= 2).forEach(n => put(rng.chance(.5) ? 'oboe' : 'flute', n.t, n.d, n.p + (n.p < 67 ? 12 : 0), .72));
  hold('horn', s2, 2, 50, 64, .6, 1.25, Math.ceil(s2.bars * .6)); if (D > .7) hold('clarinet', s2, 1, 60, 72, .6, 1.1, Math.floor(s2.bars / 3));

  // ---- 3 Rising tension: ostinato, low brass, drums thickening bar by bar
  const fast = bpm < 100, ost = ostinato(ts, rng, fast), ost2 = ostinato(ts, rng, false);
  const drive = (s, wt) => { let pv = null; for (const c of slice(s)) { pv = voiceLead(pv, c, 4, 55, 76); for (const o of ost) { const p = pv[Math.min(o.v, pv.length - 1)]; put('violin', c.beat + o.o, o.d * .8, p + (s === s4 ? 0 : 0), wt * (o.acc ? 1.05 : .78), { a: 1 }); if (D > .4) put('viola', c.beat + o.o, o.d * .8, p - 12 < 48 ? p : p - 12, wt * (o.acc ? 1 : .72), { a: 1 }); }
    for (const o of ost2) { const r = nearest(c.root, 43); put('cello', c.beat + o.o, o.d * .8, o.v === 2 ? r + 7 : r, wt * (o.acc ? 1.05 : .8), { a: 1 }); if (o.acc || D > .6 && o.o % 1 === 0) put('bass', c.beat + o.o, .8, nearest(c.root, 33), wt, { a: 1 }); } } };
  drive(s3, .86);
  slice(s3).forEach((c, i) => { const f = i / s3.bars, r = nearest(c.root, 43); if (i % 2 === 0 || f > .5) { put('trombone', c.beat, bpb * .95, r, .85, { e: 1.35 }); put('trombone', c.beat, bpb * .95, r + 7, .8, { e: 1.35 }); put('tuba', c.beat, bpb * .95, nearest(c.root, 33), .85, { e: 1.3 }); } if (D > .6) put('bassoon', c.beat, bpb * .95, r, .7); });
  const m3 = mel(s3, { center: 60, climb: 1, rest: .15 }); line('horn', m3, 0, .9); if (D > .65) line('clarinet', m3.filter(n => n.w === 1), 12, .6);
  if (D > .75) hold('choir', s3, 3, 50, 67, .6, 1.4, Math.floor(s3.bars / 2));

  // ---- 4 Climax: tune in octaves, brass chorale, full percussion
  const m4 = mel(s4, { center: 76, climb: .7 }); drive(s4, .9);
  // the violins leave the ostinato to carry the tune; violas and cellos keep driving
  if (T.violin) T.violin = T.violin.filter(n => !(n.a && n.t >= s4.start * bpb - .05));
  line('violin', m4, 0, 1.08); line('violin', m4, 12, .92); line('trumpet', m4.filter(n => n.t / bpb >= s4.start + Math.floor(s4.bars / 4)), 0, .95); if (on.has('flute') && D > .5) line('flute', m4, 12, .8);
  const cm = counter({ chords: slice(s4), tune: m4, center: 58 }); cm.forEach(n => { put('horn', n.t, bpb * .98, n.p, 1.02, { e: 1.1 }); });
  hold('horn', s4, 2, 53, 67, .85, 1.08); hold('trombone', s4, 3, 41, 60, .95, 1.06); roots('tuba', s4, 34, 1); roots('bass', s4, 33, 1); hold('strings', s4, 4, 60, 84, .74, 1.05); hold('choir', s4, 4, 52, 77, .95, 1.06);
  if (D > .55) { hold('oboe', s4, 1, 72, 84, .7, 1); hold('clarinet', s4, 1, 62, 76, .7, 1); roots('bassoon', s4, 43, .8); }
  slice(s4).forEach((c, i) => { put('piano', c.beat, bpb, nearest(c.root, 34), .95); put('piano', c.beat, bpb, nearest(c.root, 46), .9); if (i % 4 === 0) put('harp', c.beat, 2, nearest(c.root, 48), .9); });
  // harp glissando into the climax
  if (s3.bars > 1) for (let i = 0, p = nearest(chords[s4.start].root, 48); i < 16; i++, p++) { while (!scale.includes((((p - key) % 12) + 12) % 12)) p++; put('harp', end(s3) - 1 + i / 16, 1.5, p, .55 + i * .02); }

  // ---- percussion across 3 and 4
  [[s3, 0], [s4, 2]].forEach(([s, base]) => slice(s).forEach((c, i) => {
    const f = i / s.bars, lv = s === s3 ? (f < .34 ? 0 : f < .75 ? 1 : 2) : (i % 4 === 3 ? 2 : D > .5 ? 2 : 1), fill = i === s.bars - 1;
    drumPattern(ts, lv).forEach(([q, k, w]) => put('taiko', c.beat + q / 4, .5, k, w * (s === s3 ? .85 : 1)));
    if (s === s4 || f > .3) put('drums', c.beat, 1, 36, s === s4 ? 1 : .8);
    put('timpani', c.beat, 1, nearest(c.root, 43), s === s4 ? 1 : .8); if (s === s4 || f > .5) put('timpani', c.beat + bpb - 1, .5, nearest(c.pcs[2], 43), .7); if (s === s4) put('timpani', c.beat + bpb - .5, .5, nearest(c.pcs[2], 43), .8);
    if (s === s4 && D > .4 || f > .6) for (let q = 0; q < bpb * 2; q++) if (q % 2 || rng.chance(.35)) put('snare', c.beat + q / 2, .25, 38, q % 2 ? .62 : .42);
    if (fill && s === s3) { for (let q = 0; q < bpb * 4; q++) { put('snare', c.beat + q / 4, .25, 38, .35 + .6 * q / (bpb * 4)); if (q >= bpb * 2) put('timpani', c.beat + q / 4, .25, nearest(chords[s4.start].root, 43), .4 + .5 * q / (bpb * 4)); } }
    if (s === s4 && i % 4 === 0) put('cymbals', c.beat, 4, 49, i === 0 ? 1.05 : .8);
  }));
  const swells = [[s2, end(s2)], [s3, end(s3)]]; if (s4.bars >= 8) swells.push([s4, (s4.start + Math.floor(s4.bars / 8) * 4) * bpb]);
  swells.forEach(([s, t]) => { const d = Math.min(bpb, 4); put('cymbals', t - d, d, 48, .8, { a: 2 }); });
  put('impacts', s4.start * bpb, 4, 36, 1.1); put('impacts', s4.start * bpb, 6, 46, .95); put('impacts', s3.start * bpb, 4, 36, .8);

  // ---- 5 Ending: the motif slowly lets go
  put('impacts', s5.start * bpb, 6, 46, .7); hold('strings', s5, 4, 50, 74, .9, .7); hold('pad', s5, 3, 45, 67, .8, .7); roots('bass', s5, 34, .8, 0, .7); roots('cello', s5, 43, .8, 0, .7);
  const m5 = mel(s5, { center: 72, stretch: 2 }), l5 = leadOf(['solo', 'oboe', 'violin', 'flute']); const half = (s5.start + s5.bars / 2) * bpb;
  if (l5) line(l5, m5.filter(n => n.t < half), 0, 1.1); line('piano', m5.filter(n => n.t >= half), 0, 1.15, null, 1.8); if (D > .4) arp('harp', s5, 1, 52, .75, .7); if (D > .6) hold('choir', s5, 2, 55, 67, .75, .6);

  // ---- Guitars, organs, synths and drum kit. Written last, so choosing them never changes a note of the orchestra.
  extras();
  function extras() {
    if (!INSTRUMENTS.some(i => i.extra && on.has(i.id))) return; const pulse = (id, s, base, step, w, from = 0) => slice(s).forEach((c, i) => { if (i < from) return; const r = nearest(c.root, base); for (let q = 0; q < bpb; q += step) put(id, c.beat + q, step * .85, r + (step < 1 && q % 1 && (i % 2) ? 12 : 0), w * (q === 0 ? 1 : .8)); });
    arp('epiano', s1, 1, 52, .6); hold('epiano', s2, 3, 52, 70, .66, 1); arp('epiano', s5, 1, 52, .75, .8);
    hold('organ', s3, 3, 48, 67, .6, 1.3, Math.floor(s3.bars / 2)); hold('organ', s4, 4, 48, 76, .8, 1); hold('organ', s5, 3, 48, 67, .7, .7);
    hold('drawbar', s2, 3, 52, 70, .55, 1.1, Math.floor(s2.bars / 2)); hold('drawbar', s4, 3, 55, 76, .7, 1);
    line('celesta', m1, 12, .6, null, 1.4); line('celesta', m5.filter(n => n.t >= half), 12, .9, null, 1.6);
    line('vibes', m1.filter(n => n.w === 1), 0, .6, null, 2); arp('vibes', s2, 1, 60, .55, .7);
    slice(s4).forEach((c, i) => { if (i % 2 === 0) put('bells', c.beat, bpb * 1.8, nearest(c.root, 66), .95); }); put('bells', s5.start * bpb, bpb * 2, nearest(chords[s5.start].root, 66), .9);
    arp('nylon', s1, .5, 48, .62, .8); arp('nylon', s2, .5, 48, .7); arp('nylon', s5, .5, 48, .8, .85);
    slice(s3).concat(slice(s4)).forEach(c => { const r = nearest(c.root, 46); for (const o of ost2) for (const p of [r, r + 7]) put('eguitar', c.beat + o.o, o.d * .8, p, o.acc ? .95 : .7); });
    roots('ebass', s2, 36, .8, Math.min(1, s2.bars - 1)); pulse('ebass', s3, 36, 1, .85); pulse('ebass', s4, 36, .5, .95); roots('ebass', s5, 36, .8);
    pulse('sbass', s3, 34, .5, .75); pulse('sbass', s4, 34, .5, .9);
    line('sax', m2, -12, .9); if (l5 !== 'solo') line('sax', m5.filter(n => n.t < half), -12, .9);
    line('recorder', m1.filter((n, i) => i % 2 === 0), 12, .55, null, 1.2); line('recorder', m2.filter(n => Math.floor(n.t / bpb - s2.start) % 4 < 2), 0, .7);
    hold('brass', s4, 4, 55, 77, .85, 1.05); slice(s3).forEach((c, i) => { if (i % 2) c.pcs.slice(0, 3).forEach(pc => put('brass', c.beat, .5, nearest(pc, 62), .85, { a: 1 })); });
    line('lead', m4, 0, .85); line('lead', m3, 12, .55);
    [[s2, 0], [s3, 1], [s4, 2]].forEach(([s, lv]) => slice(s).forEach((c, i) => { if (!lv && i < s.bars / 2) return; const last = i === s.bars - 1, mid = Math.floor(bpb / 2);
      for (let q = 0; q < bpb; q += lv ? .5 : 1) put('kit', c.beat + q, .25, lv === 2 && q === bpb - .5 ? 46 : lv === 2 ? 51 : 42, q % 1 ? .5 : .68); put('kit', c.beat, .5, 36, 1); if (lv) { put('kit', c.beat + mid, .5, 38, .95); if (bpb > 3) { put('kit', c.beat + bpb - 1, .5, bpb === 4 && lv === 2 ? 38 : 36, .85); } if (lv === 2) put('kit', c.beat + mid + .5, .5, 36, .8); }
      if (last) [48, 48, 45, 41].forEach((k, j) => put('kit', c.beat + bpb - 1 + j / 4, .25, k, .85 + j * .05)); if (lv === 2 && i % 4 === 0) put('kit', c.beat, 2, 49, 1); }));
  }

  const total = (s5.start + s5.bars) * bpb, tracks = INSTRUMENTS.filter(i => T[i.id]?.length).map(i => ({ inst: i.id, notes: clean(T[i.id], total, i) }));
  tracks.forEach(t => t.notes.forEach((n, k) => { n.id = k + 1; }));
  return { v: 2, seed, variation: S.variation, bpm, ts, bpb, key, mood, scale: M.scale, keyName: NOTE[key] + (M.scale === 'major' ? ' major' : ' minor'), bars: s5.start + s5.bars, beats: total, sections, chords: chords.map(c => ({ sym: c.sym, root: c.root, iv: c.iv, beat: c.beat, shift: c.shift })), tracks, analysis: an };
}
// Remove doubled notes on the same key and trim overlaps so samplers and DAWs both stay tidy.
function clean(notes, total, I) {
  notes.sort((a, b) => a.t - b.t || a.p - b.p); const last = {}, out = [];
  for (const n of notes) {
    if (n.t >= total) continue; n.t = Math.round(n.t * 960) / 960; n.d = Math.round(Math.min(n.d, total - n.t + .5) * 960) / 960;
    const q = last[n.p];
    if (q && n.t - q.t < .12) { if (n.v > q.v) q.v = n.v; q.d = Math.max(q.d, n.d); continue; }
    if (q && I.kind !== 'hit' && q.t + q.d > n.t) q.d = Math.max(.1, n.t - q.t - .01);
    out.push(last[n.p] = n);
  }
  return out;
}
