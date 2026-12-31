// Playback engine: a look-ahead scheduler on the Web Audio clock. Every note is placed on the same sample-accurate
// clock, so instruments cannot drift apart. (This replaces Tone.js: fewer moving parts and nothing to download.)
import { INST } from '../instruments.js';
import { startVoice, stopVoice, candidates } from './instrumentEngine.js';
import { buildTracks, buildMaster, audible, fadeGain } from './mixer.js';
export class AudioEngine extends EventTarget {
  constructor() { super(); this.state = 'stopped'; this.pos = 0; this.loop = null; this.voices = new Set(); this.rr = {}; this.phone = /Android|iPhone|Mobile/i.test(navigator.userAgent); this.maxVoices = this.phone ? 72 : 220; }
  setManager(m) { this.sm = m; }
  makeBuffer() { const f = (c, n, sr) => new AudioBuffer({ numberOfChannels: c, length: n, sampleRate: sr }); f.ctx = () => this.ctx; return f; }
  async unlock() { // browsers only allow sound after a tap
    if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C({ latencyHint: this.phone ? 'playback' : 'interactive' }); this.build(); this.ctx.onstatechange = () => { if (this.ctx.state === 'interrupted' || (this.ctx.state === 'suspended' && this.state === 'playing' && !this._pausing)) this.emit('interrupted'); }; }
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((_, no) => setTimeout(() => no(new Error('The browser is blocking sound. Tap Play once more, and check that the tab is not muted.')), 3000))]);
  }
  build() { const c = this.ctx; this.tr = buildTracks(c, this.mix, this.master, []); this.ms = buildMaster(c, this.master); this.fade = c.createGain(); this.an = c.createAnalyser(); this.an.fftSize = 1024; this.tr.out.connect(this.ms.input); this.ms.output.connect(this.fade); this.fade.connect(this.an); this.an.connect(c.destination); }
  setMix(mix, master) { this.mix = mix; this.master = master; if (this.ctx) { this.tr.apply(mix, this.ctx.currentTime); this.tr.setReverb(master); this.ms.set(master); } }
  setComp(comp) { this.comp = comp; this.spb = 60 / comp.bpm; this.len = comp.beats * this.spb; this.events = comp.tracks.flatMap(t => t.notes.map(n => ({ inst: t.inst, n, t: n.t * this.spb, d: n.d * this.spb }))).sort((a, b) => a.t - b.t); if (this.state === 'playing') this.seek(this.position()); else this.pos = Math.min(this.pos, this.len); }
  emit(t, d) { this.dispatchEvent(new CustomEvent(t, { detail: d })); }
  prepare(tracks, cb) { return this.sm.prepare(tracks || this.comp.tracks, candidates, cb); }
  position() { if (this.state !== 'playing') return this.pos; const t = this.ctx.currentTime - (this.ctx.outputLatency || 0); let a = this.anchors[0]; for (const x of this.anchors) if (x.c <= t) a = x; return Math.max(a.s, Math.min(this.len, a.s + t - a.c)); }
  async play(from) {
    await this.unlock(); if (!this.comp) return; if (from != null) this.pos = from; if (this.pos >= this.len - .05) this.pos = 0;
    if (this.loop && (this.pos < this.loop[0] || this.pos >= this.loop[1])) this.pos = this.loop[0];
    this.halt(); const c = this.ctx.currentTime + .12; this.anchors = [{ c, s: this.pos }]; this.cursor = this.pos; this.i = this.events.findIndex(e => e.t >= this.pos); if (this.i < 0) this.i = this.events.length;
    this.rr = {}; this.fade.gain.cancelScheduledValues(0); this.fade.gain.setValueAtTime(fadeGain(this.pos, this.len + 1.5, this.master), this.ctx.currentTime);
    for (let k = 0; k < this.i; k++) { const e = this.events[k], late = this.pos - e.t; if (INST[e.inst].kind === 'sus' && !e.n.a && e.t + e.d > this.pos + .15) this.fire(e, c, e.d - late, late); } // pick up notes already sounding
    this.state = 'playing'; this.emit('state'); this.tick(); clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 40);
  }
  fire(e, when, dur, late) { if (!audible(this.mix, e.inst)) return; const map = this.sm.mapFor(e.inst); for (const v of startVoice(this.ctx, this.tr.input(e.inst), map, e.n, Math.max(when, this.ctx.currentTime), dur, this.rr, k => this.sm.peek(k), late)) this.track(v);
    if (this.voices.size > this.maxVoices) { let q = null; for (const x of this.voices) if (x.when < this.ctx.currentTime && (!q || x.end < q.end)) q = x; if (q) { stopVoice(q, this.ctx.currentTime); this.voices.delete(q); } } }
  track(v) { this.voices.add(v); v.src.onended = () => { this.voices.delete(v); v.g.disconnect(); }; }
  tick() {
    if (this.state !== 'playing') return; const now = this.ctx.currentTime, ahead = document.hidden ? 2.5 : this.phone ? .5 : .3;
    for (let guard = 0; guard < 4; guard++) {
      const a = this.anchors[this.anchors.length - 1], horizon = a.s + (now + ahead - a.c), stop = this.loop ? this.loop[1] : this.len;
      while (this.i < this.events.length && this.events[this.i].t < Math.min(horizon, stop)) { const e = this.events[this.i++], w = a.c + e.t - a.s; if (w > now - .15) this.fire(e, w, this.loop ? Math.min(e.d, stop - e.t + .05) : e.d, 0); }
      if (this.loop && horizon >= stop) { this.anchors.push({ c: a.c + stop - a.s, s: this.loop[0] }); if (this.anchors.length > 6) this.anchors.shift(); this.i = this.events.findIndex(e => e.t >= this.loop[0]); if (this.i < 0) this.i = this.events.length; } else break;
    }
    if (!this.loop) { const p = this.position(); this.fade.gain.setTargetAtTime(fadeGain(p, this.len + 1.5, this.master), now, .03); if (p >= this.len - .01) { if (!this.tail) { this.tail = setTimeout(() => { this.tail = 0; if (this.state === 'playing') this.stop(); }, 2200); } } }
  }
  halt() { clearInterval(this.timer); clearTimeout(this.tail); this.tail = 0; if (!this.ctx) return; const t = this.ctx.currentTime; for (const v of this.voices) stopVoice(v, t, .06); this.voices.clear(); }
  pause() { if (this.state !== 'playing') return; this.pos = this.position(); this.halt(); this.state = 'paused'; this.emit('state'); }
  stop() { this.halt(); this.state = 'stopped'; this.pos = this.loop ? this.loop[0] : 0; this.emit('state'); }
  seek(t) { t = Math.max(0, Math.min(this.len || 0, t)); if (this.state === 'playing') return this.play(t); this.pos = t; this.emit('state'); }
  setLoop(l) { this.loop = l; if (this.state === 'playing') this.play(this.position()); }
  // Play notes outside the score: key taps, instrument previews, sample tests.
  async audition(inst, notes, map) {
    await this.unlock(); map ||= this.sm.mapFor(inst); const kind = INST[inst].kind, need = [...new Set(notes.flatMap(n => candidates(map, n)))]; const r = await Promise.allSettled(need.map(x => this.sm.load(x, kind))); const bad = r.filter(x => x.status === 'rejected').length;
    this.fade.gain.cancelScheduledValues(0); this.fade.gain.setValueAtTime(1, this.ctx.currentTime); const t0 = this.ctx.currentTime + .05; let n = 0; for (const x of notes) { const vs = startVoice(this.ctx, this.tr.input(inst), map, x, t0 + x.t, x.d, this.rr, k => this.sm.peek(k)); if (vs.length) n++; vs.forEach(v => this.track(v)); } return { played: n, bad };
  }
  async auditionRegion(region, kind, gain = 0) { await this.unlock(); const b = await this.sm.load(region, kind), s = this.ctx.createBufferSource(), g = this.ctx.createGain(); this._one?.stop(); g.gain.value = Math.min(8, 10 ** ((gain + (region.vol || 0)) / 20)); s.buffer = b.buffer; s.connect(g); g.connect(this.ms.input); this.fade.gain.setValueAtTime(1, this.ctx.currentTime); s.start(0, b.start, 4); this._one = s; }
  level() { if (!this.an) return 0; const d = (this._lv ||= new Float32Array(1024)); this.an.getFloatTimeDomainData(d); let p = 0; for (const x of d) p = Math.max(p, Math.abs(x)); return p; }
}
