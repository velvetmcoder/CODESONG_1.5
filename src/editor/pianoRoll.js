// Piano roll: draw, move, resize, erase and shape notes. Works with mouse, pen and touch.
import { CanvasView, COL } from './canvasBase.js';
import { INST } from '../instruments.js';
import { noteName, clamp } from '../util.js';
const RUL = 24, VEL = 58, BLACK = [1, 3, 6, 8, 10];
export class PianoRoll extends CanvasView {
  constructor(app) {
    super(); this.app = app; this.ppb = 44; this.kh = 15; this.tool = matchMedia('(pointer:coarse)').matches ? 'pan' : 'draw'; this.snap = .25; this.sel = new Set(); this.undo = []; this.redo = []; this.setTool(this.tool);
    const c = this.cv; c.addEventListener('pointerdown', e => this.down(e)); c.addEventListener('pointermove', e => this.move(e)); c.addEventListener('pointerup', e => this.up(e)); c.addEventListener('pointercancel', () => { this.drag = null; this.draw(); }); c.addEventListener('contextmenu', e => { e.preventDefault(); const n = this.hit(...this.xy(e)); if (n) this.erase([n]); });
    this.el.addEventListener('keydown', e => { const k = e.key, m = e.ctrlKey || e.metaKey; if (k === 'Delete' || k === 'Backspace') this.erase([...this.sel]); else if (m && k.toLowerCase() === 'z') e.shiftKey ? this.doRedo() : this.doUndo(); else if (m && k.toLowerCase() === 'a') { this.sel = new Set(this.notes); this.changed(false); } else if (/^Arrow/.test(k) && this.sel.size) { this.push(); const dp = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0, dt = k === 'ArrowRight' ? this.snap : k === 'ArrowLeft' ? -this.snap : 0; for (const n of this.sel) { n.p = clamp(n.p + dp * (e.shiftKey ? 12 : 1), 0, 127); n.t = Math.max(0, n.t + dt); } this.changed(); } else return; e.preventDefault(); });
  }
  get K() { return this.w < 620 ? 40 : 56; }
  get track() { return this.app.comp?.tracks.find(t => t.inst === this.inst); }
  get notes() { return this.track?.notes || []; }
  get I() { return INST[this.inst]; }
  setTool(t) { this.tool = t; this.cv.style.touchAction = t === 'pan' ? 'pan-x pan-y' : 'none'; this.cv.style.cursor = { pan: 'default', draw: 'crosshair', select: 'default', erase: 'not-allowed' }[t]; }
  forget() { this.hist = {}; this.undo = []; this.redo = []; this.inst = null; this.sel.clear(); }
  open(inst) { if (inst !== this.inst) { this.sel.clear(); const H = this.hist ||= {}; if (this.inst) H[this.inst] = [this.undo, this.redo]; [this.undo, this.redo] = H[inst] || [[], []]; } this.inst = inst; this.lo = Math.max(0, this.I.lo - 5); this.hi = Math.min(127, this.I.hi + 5); if (this.w) { this.size(); this.centre(); } else this._c = true; }
  size() { super.size(); if (this._c && this.w) { this._c = false; this.centre(); } }
  centre() { const n = this.notes, p = n.length ? n.reduce((a, x) => a + x.p, 0) / n.length : 60, b = this.app.engine.position() / this.app.engine.spb, f = n.find(x => x.t >= b) || n[0]; this.el.scrollTop = (this.hi - p) * this.kh - (this.h - RUL - VEL) / 2; this.el.scrollLeft = Math.max(0, (f ? f.t : 0) * this.ppb - 30); this.draw(); }
  extent() { const c = this.app.comp; return [this.K + (c ? c.beats * this.ppb : 0) + 60, RUL + VEL + ((this.hi ?? 90) - (this.lo ?? 30) + 1) * this.kh]; }
  zoom(f) { const m = (this.w - this.K) / 2, b = (this.el.scrollLeft + m) / this.ppb; this.ppb = clamp(this.ppb * f, 6, 260); this.size(); this.el.scrollLeft = b * this.ppb - m; this.draw(); }
  X(b) { return this.K + b * this.ppb - this.el.scrollLeft; } Y(p) { return RUL + (this.hi - p) * this.kh - this.el.scrollTop; }
  B(x) { return Math.max(0, (x - this.K + this.el.scrollLeft) / this.ppb); } Pi(y) { return clamp(this.hi - Math.floor((y - RUL + this.el.scrollTop) / this.kh), this.lo, this.hi); }
  q(b, f = Math.round) { return this.snap ? f(b / this.snap + (f === Math.floor ? 1e-6 : 0)) * this.snap : b; }
  hit(x, y) { if (y < RUL || y > this.h - VEL || x < this.K) return null; const N = this.notes; for (let i = N.length - 1; i >= 0; i--) { const n = N[i], a = this.X(n.t), y0 = this.Y(n.p); if (x >= a - 2 && x <= a + Math.max(10, n.d * this.ppb) + 2 && y >= y0 - 1 && y <= y0 + this.kh + 1) return n; } return null; }
  push() { this.undo.push(JSON.stringify(this.notes)); if (this.undo.length > 60) this.undo.shift(); this.redo = []; }
  restore(s) { this.track.notes = JSON.parse(s); this.sel.clear(); this.changed(); }
  doUndo() { if (this.undo.length) { this.redo.push(JSON.stringify(this.notes)); this.restore(this.undo.pop()); } } doRedo() { if (this.redo.length) { this.undo.push(JSON.stringify(this.notes)); this.restore(this.redo.pop()); } }
  changed(edit = true) { if (edit) { this.notes.sort((a, b) => a.t - b.t || a.p - b.p); if (this.track) this.track._r = null; this.app.edited(); } this.draw(); this.app.rollInfo?.(); }
  erase(ns) { if (!ns.length) return; this.push(); const s = new Set(ns); this.track.notes = this.notes.filter(n => !s.has(n)); ns.forEach(n => this.sel.delete(n)); this.changed(); }
  quantise() { const ns = this.sel.size ? [...this.sel] : this.notes, s = this.snap || .25; if (!ns.length) return 0; this.push(); for (const n of ns) { n.t = Math.round(n.t / s) * s; n.d = Math.max(s, Math.round(n.d / s) * s); } this.changed(); return ns.length; }
  duplicate() { if (!this.sel.size) return; this.push(); const a = [...this.sel], t0 = Math.min(...a.map(n => n.t)), t1 = Math.max(...a.map(n => n.t + n.d)), sh = Math.max(this.snap || .25, Math.ceil((t1 - t0) / (this.snap || .25) - .02) * (this.snap || .25)); const c = a.map(n => ({ ...n, t: n.t + sh })).filter(n => n.t < this.app.comp.beats); this.notes.push(...c); this.sel = new Set(c); this.changed(); }
  setVel(v) { for (const n of this.sel) n.v = Math.round(v); this.changed(); }
  hear(n) { this.app.hear(this.inst, [{ p: n.p, v: n.v, a: n.a, t: 0, d: Math.min(1, n.d) }]); }
  down(e) {
    if (!this.track || e.button > 0) return; this.el.focus({ preventScroll: true }); const [x, y] = this.xy(e), touch = e.pointerType !== 'mouse'; if (this.tool !== 'pan' || !touch) this.cv.setPointerCapture(e.pointerId);
    const D = this.drag = { x, y, tool: this.tool };
    if (y < RUL && x > this.K) { D.k = 'loop'; D.b = this.B(x); return; }
    if (x < this.K) { D.k = 'key'; return; }
    if (y > this.h - VEL) { D.k = 'vel'; this.velAt(x, y, true); return; }
    const n = this.hit(x, y); if (this.tool === 'pan') { D.k = 'tap'; D.n = n; return; }
    if (this.tool === 'erase') { D.k = 'erase'; if (n) this.erase([n]); return; }
    if (n) { if (!this.sel.has(n)) { if (!e.shiftKey) this.sel.clear(); this.sel.add(n); this.hear(n); } else if (e.shiftKey) this.sel.delete(n); const edge = this.X(n.t + n.d) - x; D.k = edge < (touch ? 14 : 7) && n.d * this.ppb > 12 ? 'size' : 'move'; D.n = n; D.o = [...this.sel].map(m => [m, m.t, m.p, m.d]); D.snap = JSON.stringify(this.notes); this.changed(false); return; }
    if (this.tool === 'draw') { this.push(); const p = this.Pi(y), last = this.lastD || Math.max(this.snap, .5), m = { t: this.q(this.B(x), Math.floor), d: last, p, v: this.lastV || 90, id: Date.now() }; if (m.t >= this.app.comp.beats) return; this.notes.push(m); this.sel = new Set([m]); D.k = 'size'; D.n = m; D.o = [[m, m.t, m.p, m.d]]; D.fresh = true; this.hear(m); this.changed(); return; }
    D.k = 'band'; if (!e.shiftKey) this.sel.clear(); this.changed(false);
  }
  move(e) {
    const D = this.drag, [x, y] = this.xy(e); if (!D) { if (e.pointerType === 'mouse' && this.tool !== 'erase') { const n = this.hit(x, y); this.cv.style.cursor = n ? this.X(n.t + n.d) - x < 7 ? 'ew-resize' : 'move' : this.tool === 'draw' ? 'crosshair' : 'default'; } return; }
    if (!D.moved && Math.hypot(x - D.x, y - D.y) < 5) return; if (!D.moved) { D.moved = 1; if (D.snap && !D.fresh) { this.undo.push(D.snap); this.redo = []; } } const db = (x - D.x) / this.ppb;
    if (D.k === 'loop') { const a = Math.min(D.b, this.B(x)), z = Math.max(D.b, this.B(x)); this.app.setLoopBeats(Math.floor(a), Math.ceil(z)); }
    else if (D.k === 'vel') this.velAt(x, y); else if (D.k === 'erase') { const n = this.hit(x, y); if (n) this.erase([n]); }
    else if (D.k === 'move') { const base = D.o.find(o => o[0] === D.n), dt = this.q(base[1] + db) - this.q(base[1]), dp = Math.round((D.y - y) / this.kh); for (const [n, t, p] of D.o) { n.t = Math.max(0, t + dt); n.p = clamp(p + dp, 0, 127); } if (D.n.p !== D.lp) { D.lp = D.n.p; this.hear(D.n); } this.draw(); }
    else if (D.k === 'size') { for (const [n, , , d] of D.o) n.d = Math.max(this.snap || .05, this.q(n.t + d + db) - n.t || .05); this.lastD = D.n.d; this.draw(); }
    else if (D.k === 'band') { D.to = [x, y]; const a = Math.min(x, D.x), z = Math.max(x, D.x), t = Math.min(y, D.y), b = Math.max(y, D.y); this.sel = new Set(this.notes.filter(n => this.X(n.t) < z && this.X(n.t + n.d) > a && this.Y(n.p) < b && this.Y(n.p) + this.kh > t)); this.draw(); this.app.rollInfo?.(); }
  }
  up(e) { const D = this.drag; this.drag = null; if (!D) return; const [x, y] = this.xy(e); if (D.k === 'loop' && !D.moved) this.app.seekBeat(this.B(x)); else if (D.k === 'key' && !D.moved) this.app.hear(this.inst, [{ p: this.Pi(y), v: 95, t: 0, d: 1 }]); else if (D.k === 'tap' && !D.moved) { if (D.n) { this.sel = new Set([D.n]); this.hear(D.n); } else this.sel.clear(); this.changed(false); } else if (['move', 'size', 'vel'].includes(D.k)) this.changed(D.moved || D.fresh || D.k === 'vel'); else this.draw(); }
  velAt(x, y, first) { if (first) this.push(); const v = clamp(Math.round((this.h - 6 - y) / (VEL - 14) * 127), 1, 127) ; let hit = this.notes.filter(n => Math.abs(this.X(n.t) - x) < 7); if (this.sel.size && hit.some(n => this.sel.has(n))) hit = hit.filter(n => this.sel.has(n)); hit.forEach(n => n.v = v); this.lastV = v; this.draw(); }
  paint(g, sx, sy) {
    const c = this.app.comp, { w, h, kh, K, ppb } = this; g.fillStyle = '#101112'; g.fillRect(0, 0, w, h); if (!c || !this.inst) return; const bot = h - VEL, col = COL[this.I.fam], b0 = this.B(K), b1 = this.B(w);
    for (let p = this.hi; p >= this.lo; p--) { const y = this.Y(p); if (y > bot || y + kh < RUL) continue; if (BLACK.includes(p % 12)) { g.fillStyle = '#0b0c0d'; g.fillRect(K, y, w, kh); } if (p % 12 === 0) { g.fillStyle = '#2a2d30'; g.fillRect(K, y + kh - 1, w, 1); } if (p < this.I.lo || p > this.I.hi) { g.fillStyle = '#ffffff06'; g.fillRect(K, y, w, kh); } }
    const st = this.snap && this.snap * ppb > 9 ? this.snap : ppb > 9 ? 1 : c.bpb; for (let b = Math.floor(b0 / st) * st; b <= Math.min(b1, c.beats); b += st) { const x = Math.round(this.X(b)); g.fillStyle = Math.abs(b % c.bpb) < 1e-6 ? '#383c40' : Math.abs(b % 1) < 1e-6 ? '#232628' : '#191b1d'; g.fillRect(x, RUL, 1, h); }
    const L = this.app.engine.loop, spb = this.app.engine.spb; if (L) { g.fillStyle = '#dd8f4e14'; g.fillRect(this.X(L[0] / spb), RUL, (L[1] - L[0]) / spb * ppb, h); }
    g.save(); g.beginPath(); g.rect(K, RUL, w - K, bot - RUL); g.clip(); g.font = '11px "Instrument Sans",system-ui,sans-serif'; g.textBaseline = 'middle';
    for (const n of this.notes) { if (n.t > b1 || n.t + n.d < b0) continue; const x = this.X(n.t), y = this.Y(n.p), ww = Math.max(3, n.d * ppb - 1), s = this.sel.has(n); g.globalAlpha = s ? 1 : .42 + n.v / 127 * .55; g.fillStyle = s ? '#f3efe8' : col; g.beginPath(); g.roundRect(x, y + 1, ww, kh - 2, 2.5); g.fill(); g.globalAlpha = 1; if (ww > 30 && kh > 11) { g.fillStyle = '#14100c'; g.fillText(this.I.keys?.[n.p] || noteName(n.p), x + 5, y + kh / 2 + .5); } }
    const D = this.drag; if (D?.k === 'band' && D.to) { g.strokeStyle = '#dd8f4e'; g.strokeRect(Math.min(D.x, D.to[0]), Math.min(D.y, D.to[1]), Math.abs(D.x - D.to[0]), Math.abs(D.y - D.to[1])); } g.restore();
    g.fillStyle = '#17191a'; g.fillRect(0, bot, w, VEL); g.fillStyle = '#2c2f32'; g.fillRect(0, bot, w, 1); for (const n of this.notes) { if (n.t > b1 || n.t < b0) continue; const x = this.X(n.t), z = n.v / 127 * (VEL - 14); g.fillStyle = this.sel.has(n) ? '#f3efe8' : col; g.fillRect(x, h - 5 - z, 2, z); g.fillRect(x - 1.5, h - 6 - z, 5, 3); }
    for (let p = this.hi; p >= this.lo; p--) { const y = this.Y(p); if (y > bot || y + kh < RUL) continue; const bl = BLACK.includes(p % 12); g.fillStyle = bl ? '#1b1d1f' : '#c9c6c0'; g.fillRect(0, y, K - 1, kh - .7); if (!bl && (p % 12 === 0 || this.I.keys?.[p])) { g.fillStyle = '#222'; g.fillText(this.I.keys?.[p] || noteName(p), 5, y + kh / 2); } else if (this.I.keys?.[p]) { g.fillStyle = '#ddd'; g.fillText(this.I.keys[p], 5, y + kh / 2); } }
    g.fillStyle = '#17191a'; g.fillRect(0, bot, K, VEL); g.fillStyle = '#8e9092'; g.fillText('Vel', 6, bot + 14); g.fillStyle = '#17191a'; g.fillRect(0, 0, w, RUL); g.fillStyle = '#2c2f32'; g.fillRect(0, RUL - 1, w, 1); g.save(); g.beginPath(); g.rect(K, 0, w, RUL); g.clip(); g.fillStyle = '#9b9c9d'; const ev = c.bpb * ppb > 60 ? 1 : c.bpb * ppb > 26 ? 2 : 4; for (let b = 0; b < c.bars; b += ev) { const x = this.X(b * c.bpb); if (x < K - 60 || x > w) continue; g.fillText(`${b + 1}${c.bpb * ppb * ev > 60 ? '  ' + c.chords[b].sym.replace(/^b/, '♭') : ''}`, x + 4, 12); } if (L) { g.fillStyle = '#dd8f4e'; g.fillRect(this.X(L[0] / spb), 0, (L[1] - L[0]) / spb * ppb, 3); } g.restore();
    const px = this.X(this.app.engine.position() / spb); if (px >= K && px <= w) { g.fillStyle = '#ebe8e3'; g.fillRect(px, 0, 1.5, h); }
  }
  follow() { const px = this.X(this.app.engine.position() / this.app.engine.spb); if (px > this.w * .86 || px < this.K) this.el.scrollLeft += px - this.K - (this.w - this.K) * .15; }
}
