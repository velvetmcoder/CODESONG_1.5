// Mixer graph. The same code builds the live mixer and the export mixer, so exports match what you hear.
import { INSTRUMENTS, INST } from '../instruments.js';
import { hallIR, widthNode, clipper } from './effects.js';
export const defaultTrackMix = i => ({ vol: i.vol, pan: i.pan, width: 1, depth: i.fam === 3 ? .6 : i.fam === 1 ? .5 : i.fam === 2 ? .35 : .2, rev: i.rev, low: 0, mid: 0, high: 0, mute: false, solo: false });
export const defaultMix = () => Object.fromEntries(INSTRUMENTS.map(i => [i.id, defaultTrackMix(i)]));
export const defaultMaster = () => ({ vol: .9, comp: .35, limit: true, rev: 1, size: 2.6, width: 1.1, fadeIn: 0, fadeOut: 4 });
export const audible = (mix, id) => { const any = Object.values(mix).some(m => m.solo); return !mix[id].mute && (!any || mix[id].solo); };

export function buildTracks(ctx, mix, master, ids) {
  const out = ctx.createGain(), send = ctx.createGain(), conv = ctx.createConvolver(), ret = ctx.createGain(), ins = {}, strips = {};
  conv.normalize = false; conv.buffer = hallIR(ctx, master.size); send.connect(conv); conv.connect(ret); ret.connect(out); ret.gain.value = master.rev * .9;
  let cur = mix; // channel strips are built when an instrument first plays, so unused ones cost nothing
  const add = id => {
    const input = ctx.createGain(), lo = ctx.createBiquadFilter(), mi = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter(), w = widthNode(ctx, 1), pan = ctx.createStereoPanner(), fader = ctx.createGain(), rs = ctx.createGain();
    lo.type = 'lowshelf'; lo.frequency.value = 180; mi.type = 'peaking'; mi.frequency.value = 1100; mi.Q.value = .8; hi.type = 'highshelf'; hi.frequency.value = 4500;
    input.connect(lo); lo.connect(mi); mi.connect(hi); hi.connect(w.input); w.output.connect(pan); pan.connect(fader); fader.connect(out); fader.connect(rs); rs.connect(send);
    ins[id] = input; strips[id] = { lo, mi, hi, w, pan, fader, rs };
  };
  const apply = (mix, t = 0, only) => { cur = mix; for (const id of only || Object.keys(strips)) { const m = mix[id], s = strips[id], f = audible(mix, id) ? m.vol * m.vol * 1.25 : 0, set = (p, v) => t ? p.setTargetAtTime(v, t, .02) : (p.value = v); set(s.lo.gain, m.low); set(s.mi.gain, m.mid); set(s.hi.gain, m.high - m.depth * 5); s.w.set(m.width); set(s.pan.pan, m.pan); set(s.fader.gain, f); set(s.rs.gain, m.rev * (.7 + m.depth * .8)); } };
  ids.forEach(add); apply(mix); return { out, ins, input(id) { if (!ins[id]) { add(id); apply(cur, 0, [id]); } return ins[id]; }, apply, setReverb(ms) { ret.gain.value = ms.rev * .9; if (conv._s !== ms.size) { conv._s = ms.size; conv.buffer = hallIR(ctx, ms.size); } } };
}
export function buildMaster(ctx, ms) {
  const input = ctx.createGain(), comp = ctx.createDynamicsCompressor(), make = ctx.createGain(), w = widthNode(ctx, 1), vol = ctx.createGain(), lim = ctx.createDynamicsCompressor(), trim = ctx.createGain(), clip = clipper(ctx);
  comp.knee.value = 18; comp.attack.value = .02; comp.release.value = .28; lim.knee.value = 0; lim.attack.value = .002; lim.release.value = .09;
  input.connect(comp); comp.connect(make); make.connect(w.input); w.output.connect(vol); vol.connect(lim); lim.connect(trim); trim.connect(clip);
  const set = m => { comp.threshold.value = -8 - m.comp * 22; comp.ratio.value = 1 + m.comp * 4; make.gain.value = 1; w.set(m.width); vol.gain.value = m.vol * 1.15; lim.threshold.value = m.limit ? -4 : 0; lim.ratio.value = m.limit ? 20 : 1; trim.gain.value = m.limit ? .8 : 1; };
  set(ms); return { input, output: clip, set };
}
export const fadeGain = (t, len, m) => Math.min(m.fadeIn > 0 ? Math.min(1, Math.max(0, t / m.fadeIn)) : 1, m.fadeOut > 0 ? Math.min(1, Math.max(0, (len - t) / m.fadeOut)) : 1) ** 1.5;
