// Arrangement: five stages, each deciding which players join, what role they take and how loud they are.
import { clamp } from '../util.js';
export const STAGES = [
  { name: 'Introduction', w: 1, i: .28 }, { name: 'Emotional build-up', w: 1.3, i: .5 }, { name: 'Rising tension', w: 1.2, i: .72 },
  { name: 'Cinematic climax', w: 1.4, i: 1 }, { name: 'Ending', w: .9, i: .25 }];
export function planSections(duration, bpm, bpb, stages) {
  const total = Math.max(5, Math.round(duration * bpm / 60 / bpb)), sum = stages.reduce((a, s) => a + s.w, 0);
  let bars = stages.map(s => Math.max(1, Math.round(total * s.w / sum)));
  if (total >= 24) bars = bars.map(b => Math.max(2, Math.round(b / 2) * 2)); // even phrases once there is room
  let diff = total - bars.reduce((a, b) => a + b, 0), guard = 99;
  while (diff && guard--) { const step = Math.abs(diff) >= 2 && total >= 24 ? 2 : 1, k = diff > 0 ? [3, 1, 2, 0, 4][guard % 5] : bars.indexOf(Math.max(...bars)); bars[k] += Math.sign(diff) * step; diff -= Math.sign(diff) * step; }
  let start = 0; return stages.map((s, k) => { const o = { name: STAGES[k].name, bars: bars[k], start, w: s.w, i: s.i }; start += bars[k]; return o; });
}
export function dynamics(sections, intensity, curve) { // level 0..1 for any bar position
  const cmax = Math.max(1, ...curve), total = sections.reduce((a, s) => a + s.bars, 0);
  return bar => {
    const k = Math.max(0, sections.findIndex(s => bar < s.start + s.bars)), s = sections[k], f = clamp((bar - s.start) / s.bars, 0, 1), nx = sections[Math.min(4, k + 1)].i;
    const shape = [s.i * (.75 + .25 * f), s.i + (nx - s.i) * .7 * f * f, s.i + (nx - s.i) * .85 * f, s.i * (.93 + .07 * f), s.i * (1.15 - .55 * f)][k];
    const c = curve.length ? curve[Math.min(curve.length - 1, Math.floor(bar / total * curve.length))] / cmax : .5;
    return clamp(shape * (.62 + .45 * intensity) * (.95 + .1 * c), .08, 1);
  };
}
