// Melody: a two-bar motif grown from the code's tokens, then stated, sequenced, varied and brought to rest in phrases.
import { clamp } from '../util.js';
const CELLS = { // rhythm cells in beats, one bar each
  4: [[2, 1, 1], [1.5, .5, 2], [3, 1], [1, 1, 2], [1.5, .5, 1, 1], [2, 2], [1, .5, .5, 2]],
  3: [[2, 1], [1.5, .5, 1], [1, 1, 1], [3], [1, 2], [.5, .5, 1, 1]],
  5: [[3, 2], [2, 1, 2], [1.5, .5, 1, 2], [3, 1, 1]],
};
export function makeMotif(seedNums, rng, bpb, repetition) {
  const pool = CELLS[bpb], a = pool[seedNums[0] % pool.length], b = repetition > .45 ? a : pool[seedNums[1] % pool.length];
  const rhythm = [a, b], n = a.length + b.length;
  const steps = Array.from({ length: n }, (_, i) => { const v = seedNums[(i + 2) % seedNums.length] % 11; return [0, 1, 1, 2, -1, -1, -2, 3, 4, 1, -3][v]; });
  steps[0] = 0; if (steps.every(s => s <= 0)) steps[1] = 2;
  if (Math.max(...steps.map(Math.abs)) < 2) steps[Math.min(2, n - 1)] = rng.pick([3, 4]); // one characteristic leap
  return { rhythm, steps };
}
const inScale = (p, scale, key) => scale.includes((((p - key) % 12) + 12) % 12);
function scaleStep(p, d, scale, key) { const s = Math.sign(d); let k = Math.abs(d); while (k > 0) { p += s; if (inScale(p, scale, key)) k--; } return p; }
export function snapChord(p, chord) { for (let d = 0; d < 7; d++) { if (chord.pcs.includes((p + d) % 12)) return p + d; if (chord.pcs.includes((p - d + 120) % 12)) return p - d; } return p; }

// Returns notes {t,d,p,w} with t in beats. w is metric weight 0..1. stretch=2 gives the motif in long values.
export function melody({ chords, bpb, motif, scale, key, center, rng, randomness, stretch = 1, rest = 0, climb = 0 }) {
  const out = [], bars = chords.length; let p = snapChord(center, chords[0]), idx = 0;
  const lo = center - 9, hi = center + 14;
  for (let bar = 0; bar < bars; bar++) {
    const ph = bar % 4, chord = chords[bar], k = key + chord.shift;
    const cadence = ph === 3 || bar === bars - 1;
    if (rest && !cadence && rng.chance(rest)) continue;
    let cell = cadence ? (bpb === 4 ? [3, 1] : bpb === 3 ? [3] : [4, 1]) : motif.rhythm[Math.floor(bar / stretch) % 2];
    if (!cadence && ph === 2 && rng.chance(.35 + randomness * .4)) cell = rng.pick(CELLS[bpb]);
    if (stretch > 1 && !cadence) cell = bpb === 4 ? [2, 2] : bpb === 3 ? [3] : [3, 2];
    if (ph === 0) { idx = 0; const goal = center + climb * (bar / Math.max(4, bars)) * 7 + (bar % 8 === 4 ? 4 : 0); p = snapChord(Math.round((p + goal * 2) / 3), chord); }
    let t = chord.beat;
    cell.forEach((d, i) => {
      const strong = i === 0 || Math.abs((t - chord.beat) - bpb / 2) < .01;
      if (idx > 0) {
        let s = motif.steps[idx % motif.steps.length];
        if (rng.chance(randomness * .5)) s += rng.pick([-1, 1]);
        if (p > hi - 4 && s > 0 || p < lo + 4 && s < 0) s = -s;
        p = scaleStep(p, s, scale, k);
      }
      if (strong || cadence) p = snapChord(p, chord);
      const last = out[out.length - 1], prev = out[out.length - 2];
      if (last && prev && last.p === p && prev.p === p) p = snapChord(p + rng.pick([3, 4, -3]), chord);
      p = clamp(p, lo, hi); if (!chord.pcs.includes(p % 12) && !inScale(p, scale, k)) p = snapChord(p, chord);
      if (!(cadence && i > 0 && rng.chance(.5))) out.push({ t, d, p, w: strong ? 1 : .55 });
      t += d; idx++;
    });
  }
  return out;
}
// A slow second line that moves mostly in contrary motion to the tune.
export function counter({ chords, tune, center }) {
  let p = center; return chords.map(c => {
    const bar = tune.filter(n => n.t >= c.beat && n.t < c.beat + 4), dir = bar.length > 1 ? Math.sign(bar[bar.length - 1].p - bar[0].p) : 1;
    p = snapChord(Math.round((p - dir * 3 + center) / 2 + p / 2 - center / 2), c); p = clamp(p, center - 8, center + 8); return { t: c.beat, p: snapChord(p, c) };
  });
}
