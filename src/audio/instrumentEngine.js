// The sampler: chooses the right recording for a note (key, velocity layer, round robin) and shapes it.
import { INST } from '../instruments.js';
import { clamp, db2lin } from '../util.js';
const artOf = (map, n) => n.a === 1 && map.arts.stac ? 'stac' : 'sus';
// All round-robin candidates for a note, nearest key and layer if there is a gap.
export function candidates(map, n) {
  const art = artOf(map, n), idx = (map._ix ||= {}), k = art + n.p + '|' + n.v; if (idx[k]) return idx[k];
  const regs = map.arts[art]; let c = regs.filter(r => n.p >= r.lo && n.p <= r.hi);
  if (!c.length) { const d = Math.min(...regs.map(r => Math.abs(r.root - n.p))); if (d > 14) return idx[k] = []; c = regs.filter(r => Math.abs(r.root - n.p) === d); }
  let v = c.filter(r => n.v >= r.lov && n.v <= r.hiv); if (!v.length) { const d = Math.min(...c.map(r => Math.min(Math.abs(r.lov - n.v), Math.abs(r.hiv - n.v)))); v = c.filter(r => Math.min(Math.abs(r.lov - n.v), Math.abs(r.hiv - n.v)) === d); }
  return idx[k] = v;
}
// Starts every recording a note needs: usually one, sometimes several layers in a SoundFont. Returns the voices.
export function startVoice(ctx, out, map, n, when, dur, rr, peek, late = 0) {
  const c = candidates(map, n); if (!c.length) return []; const lays = c[0].sf ? [...new Set(c.map(r => r.lay || 0))] : [0];
  return lays.map(l => voice(ctx, out, map, n, when, dur, rr, peek, late, lays.length > 1 ? c.filter(r => (r.lay || 0) === l) : c, l)).filter(Boolean);
}
function voice(ctx, out, map, n, when, dur, rr, peek, late, c, lay) {
  const rk = map.id + n.p + (lay ? '/' + lay : ''), turn = rr[rk] = (rr[rk] ?? -1) + 1, pos = [...new Set(c.map(r => r.rr))], r = c.find(x => x.rr === pos[turn % pos.length]), b = peek(r.key); if (!b) return null;
  const I = INST[map.inst], art = artOf(map, n), short = art === 'stac', sus = I.kind === 'sus' && !short, looped = b.loop && (sus || r.sf), vel = clamp(n.v / 127, .02, 1), rate = 2 ** ((n.p - r.root) / 12 + r.tune / 1200);
  const src = ctx.createBufferSource(); src.buffer = b.buffer; src.playbackRate.value = rate;
  const g = ctx.createGain(), peak = db2lin(clamp((map.gain[art] ?? 0) + (r.vol || 0), -60, 50)) * Math.pow(vel, 1.55);
  let start = b.start, avail = (b.dur - start) / rate, node = g;
  if (n.a === 2) { const pk = (b.peakAt - start) / rate; if (pk > dur) { start += (pk - dur) * rate; avail = (b.dur - start) / rate; } else when += dur - pk; dur = avail; } // swells are lined up so their loudest point lands on the target beat
  const ring = r.env ? r.env[0] + r.env[1] * Math.min(1, r.env[2] / 100) * .6 : 1.5; // how long a looped drum keeps sounding
  let rel = sus ? clamp(r.rel, .3, 1) : short ? .35 : I.kind === 'hit' ? .5 : clamp(r.rel, .35, 1.6), hold = I.kind === 'hit' || short ? (looped ? clamp(ring, .2, 6) : avail - .02) : dur;
  if (late > 0) { start += late * rate; if (looped) { const [a, z] = b.loop; if (start > z) start = a + (start - a) % (z - a); } avail = (b.dur - start) / rate; if (avail < .05 && !looped) return null; hold = Math.min(hold, looped ? hold : avail); }
  if (looped && hold + rel > avail - .03) { src.loop = true; src.loopStart = b.loop[0]; src.loopEnd = b.loop[1]; } else if (hold + rel > avail) hold = Math.max(.03, avail - rel);
  const atk = Math.min(hold * .5, sus ? Math.max(.02 + (1 - vel) * .09, r.sf ? r.atk : 0) : r.sf ? Math.max(.002, r.atk) : .002), end = when + Math.max(hold, atk + .005);
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + atk);
  if (r.env) { // SoundFont volume envelope: hold, then fall in a straight line of decibels to the sustain level
    const [h, d, drop] = r.env, t1 = when + atk + Math.max(0, h - late), full = d * drop / 100, fall = clamp(end - t1, 0, full), at = x => Math.max(peak * db2lin(-drop * (full > 0 ? x / full : 1)), 1e-5);
    if (t1 < end) { const pre = late > 0 ? clamp(late - h, 0, full) : 0, lv = pre ? at(pre) : peak; if (pre) { g.gain.cancelScheduledValues(when); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(lv, when + atk); } g.gain.setValueAtTime(lv, t1); g.gain.exponentialRampToValueAtTime(at(Math.min(full, pre + fall)), t1 + Math.max(.002, Math.min(fall, full - pre))); }
  } else if (sus && n.e && n.e !== 1) g.gain.linearRampToValueAtTime(peak * n.e, end); else g.gain.setValueAtTime(peak, end);
  g.gain.setTargetAtTime(0, end, rel / 4);
  let cut = I.kind !== 'hit' && vel < .8 ? clamp(440 * 2 ** ((n.p - 69) / 12) * (2 + vel * 9) + 900 + vel * 5000, 900, 18000) : 0; if (r.fc) cut = cut ? Math.min(cut, r.fc) : r.fc;
  if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = r.fc && cut === r.fc ? clamp((r.q || 0) - 3, -3, 18) : .3; f.frequency.value = cut; src.connect(f); f.connect(g); } else src.connect(g);
  if (r.pan) { node = ctx.createStereoPanner(); node.pan.value = clamp(r.pan, -1, 1); g.connect(node); }
  node.connect(out); src.start(when, start); src.stop(end + rel * 1.6);
  const v = { src, g, when, end: end + rel * 1.6, v: n.v, hit: I.kind === 'hit' };
  if (r.ex) { const k = 'x' + map.id + r.ex, o = rr[k]; if (o && o.when < when) stopVoice(o, when, .03); rr[k] = v; } // a closed hi-hat silences an open one
  return v;
}
export function stopVoice(v, t, f = .04) { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, f / 3); v.src.stop(t + f * 2); } catch { /* already ended */ } }
