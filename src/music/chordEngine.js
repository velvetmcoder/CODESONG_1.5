// Harmony: progressions per mood in Roman numerals relative to the major scale (bVI, iv ...), cadences, voice leading.
import { clamp } from '../util.js';
export const MOODS = {
  Emotional: { scale: 'minor', bpm: [60, 88], prog: ['i bVI bIII bVII', 'i v bVI iv', 'i bIII bVII iv', 'i iv bVI V'], cad: 'V' },
  Epic: { scale: 'minor', bpm: [84, 140], prog: ['i bVI bVII i', 'i bVI bIII bVII', 'i bIII iv bVI', 'bVI bVII i i'], cad: 'bVII' },
  Suspenseful: { scale: 'harmonic', bpm: [88, 140], prog: ['i bII i bVII', 'i i bVI V', 'i iv io V', 'i bvi i V'], cad: 'V' },
  Dark: { scale: 'phrygian', bpm: [56, 96], prog: ['i bII bVI V', 'i bvi i bII', 'i bVI iv V', 'i v bII i'], cad: 'V' },
  Hopeful: { scale: 'major', bpm: [70, 112], prog: ['I V vi IV', 'I iii IV V', 'IV I V vi', 'I IV vi V'], cad: 'V' },
  Mysterious: { scale: 'dorian', bpm: [60, 100], prog: ['i IV i bVII', 'i bvi i IV', 'i bIII IV i', 'isus2 bVII IV i'], cad: 'bVII' },
  Triumphant: { scale: 'major', bpm: [88, 132], prog: ['I bVI bVII I', 'I IV bVII I', 'vi IV I V', 'I V IV I'], cad: 'V' },
  Peaceful: { scale: 'major', bpm: [54, 80], prog: ['Iadd9 vi7 IVmaj7 V', 'I iii vi IV', 'IVmaj7 I ii7 V', 'I IV I Vsus4'], cad: 'Vsus4' },
};
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10] };
const DEG = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };
export function roman(sym, key) {
  const m = sym.match(/^(b?)([ivIV]+)(.*)$/), low = m[2] === m[2].toLowerCase(), q = m[3];
  const r = (DEG[m[2].toLowerCase()] - (m[1] ? 1 : 0) + key + 24) % 12;
  let iv = low ? [0, 3, 7] : [0, 4, 7];
  if (q === 'o') iv = [0, 3, 6]; else if (q === 'sus4') iv = [0, 5, 7]; else if (q === 'sus2') iv = [0, 2, 7];
  else if (q === '7') iv = [...iv, 10]; else if (q === 'maj7') iv = [...iv, 11]; else if (q === 'add9') iv = [...iv, 14];
  return { sym, root: r, iv, pcs: iv.map(x => (r + x) % 12) };
}
// One chord per bar; each stage has its own progression, ends on a cadence, and the last chord of the piece is home.
export function planHarmony(sections, mood, key, rng, beatsPerBar) {
  const M = MOODS[mood], a = rng.pick(M.prog), rest = M.prog.filter(p => p !== a), b = rng.pick(rest), c = rng.chance(.5) ? a : rng.pick(rest);
  const home = M.scale === 'major' ? 'I' : 'i', out = []; let shift = 0;
  const lift = ['Epic', 'Triumphant', 'Hopeful'].includes(mood) && rng.chance(.55) ? rng.pick([1, 2, 3]) : 0;
  sections.forEach((s, k) => {
    const prog = [a, a, b, c, a][k].split(' ');
    const slow = k === 0 || k === 4 ? (s.bars >= 8 ? 2 : 1) : 1;
    for (let i = 0; i < s.bars; i++) {
      if (k === 3 && lift && s.bars >= 8 && i === Math.floor(s.bars / 8) * 4) shift = lift; // key change half-way through the climax
      let sym = prog[Math.floor(i / slow) % prog.length];
      if (i === 0 && k !== 2 && k !== 3) sym = home === 'I' && prog[0].startsWith('I') ? prog[0] : prog[0];
      if (i === s.bars - 1 && k < 4 && s.bars > 1) sym = k === 3 ? M.cad : k === 2 ? 'V' : prog[(prog.length - 1)];
      if (k === 4 && i === 0) sym = home;
      if (k === 4 && i >= s.bars - Math.min(2, s.bars - 1)) sym = s.bars > 3 && i === s.bars - 2 ? (home === 'I' ? 'IV' : 'iv') : home;
      if (k === 4 && i === s.bars - 1 && home === 'i' && mood === 'Emotional' && rng.chance(.3)) sym = 'I'; // Picardy third
      out.push({ ...roman(sym, key + shift), bar: s.start + i, beat: (s.start + i) * beatsPerBar, shift });
    }
  });
  return out;
}
export const nearest = (pc, target) => { let p = target - ((target - pc) % 12 + 12) % 12; return target - p > 6 ? p + 12 : p; };
// Move each voice to the closest unused chord tone, keeping voices inside lo..hi and apart from one another.
export function voiceLead(prev, chord, n, lo, hi) {
  const mid = (lo + hi) / 2, tones = [];
  for (let p = lo; p <= hi; p++) if (chord.pcs.includes(p % 12)) tones.push(p);
  if (!tones.length) return [];
  const tgt = prev && prev.length === n ? prev : Array.from({ length: n }, (_, i) => mid + (i - (n - 1) / 2) * 5);
  const used = [];
  tgt.forEach((t, i) => {
    let best = null, bs = 1e9;
    for (const p of tones) {
      if (used.includes(p)) continue;
      const s = Math.abs(p - t) + (used.some(u => Math.abs(u - p) < 3) ? 4 : 0) + (i && p <= used[i - 1] ? 6 : 0) + (used.some(u => u % 12 === p % 12) ? 2.5 : 0) + Math.abs(p - mid) * .06;
      if (s < bs) { bs = s; best = p; }
    }
    if (best != null) used.push(clamp(best, lo, hi));
  });
  return used.sort((x, y) => x - y);
}
