// Rhythm: ostinato cells and percussion patterns on a 16th-note grid.
export function grid(ts) { return { '4/4': { bpb: 4, acc: [0, 8] }, '3/4': { bpb: 3, acc: [0, 4, 8] }, '6/8': { bpb: 3, acc: [0, 6] }, '5/4': { bpb: 5, acc: [0, 12] } }[ts]; }
// index = which chord voice to play on each 8th or 16th
export function ostinato(ts, rng, fast) {
  const len = grid(ts).bpb * (fast ? 4 : 2), shapes = [[0, 1, 2, 1], [0, 2, 1, 2], [0, 0, 1, 2], [2, 1, 0, 1], [0, 1, 2, 3], [0, 0, 2, 1]];
  const s = ts === '6/8' ? rng.pick([[0, 1, 2], [0, 2, 1], [2, 1, 0]]) : rng.pick(shapes), step = fast ? .25 : .5;
  return Array.from({ length: len }, (_, i) => ({ o: i * step, d: step, v: s[i % s.length], acc: grid(ts).acc.includes(i * step * 4) }));
}
const P = { // each: [16th position, key, weight]
  '4/4': [[[0, 36, 1], [8, 36, .8]], [[0, 36, 1], [6, 41, .7], [8, 36, .85], [14, 41, .6]], [[0, 36, 1], [3, 41, .6], [6, 41, .75], [8, 36, .9], [11, 48, .6], [12, 41, .8], [14, 48, .7]]],
  '3/4': [[[0, 36, 1]], [[0, 36, 1], [8, 41, .7]], [[0, 36, 1], [4, 41, .65], [6, 41, .6], [8, 48, .8], [10, 48, .6]]],
  '6/8': [[[0, 36, 1], [6, 36, .7]], [[0, 36, 1], [4, 41, .55], [6, 36, .85], [10, 48, .6]], [[0, 36, 1], [2, 41, .5], [4, 41, .7], [6, 36, .9], [8, 48, .6], [10, 48, .75]]],
  '5/4': [[[0, 36, 1], [12, 36, .8]], [[0, 36, 1], [6, 41, .7], [12, 36, .9], [16, 41, .7]], [[0, 36, 1], [3, 41, .6], [6, 41, .8], [10, 48, .6], [12, 36, 1], [14, 41, .7], [16, 48, .8], [18, 48, .7]]],
};
export const drumPattern = (ts, level) => P[ts][Math.max(0, Math.min(2, level))];
