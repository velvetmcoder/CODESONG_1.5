// Arrangement timeline: five stages across the top, one lane per instrument, playhead and loop range.
import { CanvasView, COL } from './canvasBase.js';
import { INST } from '../instruments.js';
import { audible } from '../audio/mixer.js';
const HEAD = 52, LANE = 34;
export class Timeline extends CanvasView {
  constructor(app) {
    super(); this.app = app; this.ppb = 9; let down = null;
    this.cv.addEventListener('pointerdown', e => { const [x, y] = this.xy(e); down = { x, y, sl: this.el.scrollLeft }; if (y < 24 && e.pointerType === 'mouse') { this.cv.setPointerCapture(e.pointerId); down.loop = this.beat(x); } });
    this.cv.addEventListener('pointermove', e => { if (!down?.loop && down?.loop !== 0) return; const [x] = this.xy(e), b = this.beat(x), bpb = this.app.comp.bpb, a = Math.floor(Math.min(down.loop, b) / bpb) * bpb, z = Math.ceil(Math.max(down.loop, b) / bpb) * bpb; if (Math.abs(x - down.x) > 6) { this.app.setLoopBeats(a, z); down.moved = 1; } });
    this.cv.addEventListener('pointerup', e => { if (!down) return; const [x, y] = this.xy(e), d = down; down = null; if (d.moved || Math.hypot(x - d.x, y - d.y) > 7) return; if (x < this.lab) { const t = this.app.comp.tracks[Math.floor((y - HEAD + this.el.scrollTop) / LANE)]; if (y > HEAD && t) this.app.openRoll(t.inst); return; } if (y >= 24 && y < HEAD) { const bar = this.beat(x) / this.app.comp.bpb, k = this.app.comp.sections.findIndex(s => bar < s.start + s.bars); if (k >= 0) this.app.stageDialog(k); return; } if (y > HEAD && e.detail === 2) { const t = this.app.comp.tracks[Math.floor((y - HEAD + this.el.scrollTop) / LANE)]; if (t) this.app.openRoll(t.inst); return; } this.app.seekBeat(this.beat(x)); });
  }
  get lab() { return this.w < 620 ? 84 : 158; }
  beat(x) { return Math.max(0, (x - this.lab + this.el.scrollLeft) / this.ppb); }
  extent() { const c = this.app.comp; return [this.lab + (c ? c.beats * this.ppb : 0) + 40, HEAD + (c ? c.tracks.length * LANE : 0) + 12]; }
  fit() { if (this.app.comp && this.w) { this.ppb = Math.max(1.2, (this.w - this.lab - 12) / this.app.comp.beats); this.size(); this.draw(); } }
  zoom(f) { const c = (this.w - this.lab) / 2, b = (this.el.scrollLeft + c) / this.ppb; this.ppb = Math.min(60, Math.max(1.2, this.ppb * f)); this.size(); this.el.scrollLeft = b * this.ppb - c; this.draw(); }
  paint(g, sx, sy) {
    const c = this.app.comp, { w, h, ppb, lab } = this; g.fillStyle = '#101112'; g.fillRect(0, 0, w, h); if (!c) return; const X = b => lab + b * ppb - sx, bw = c.bpb * ppb, every = bw > 46 ? 1 : bw > 20 ? 2 : bw > 9 ? 4 : 8;
    c.sections.forEach((s, k) => { const a = X(s.start * c.bpb), z = X((s.start + s.bars) * c.bpb); if (k % 2) { g.fillStyle = '#141617'; g.fillRect(a, HEAD, z - a, h); } });
    g.strokeStyle = '#1f2224'; g.beginPath(); for (let b = 0; b <= c.bars; b += every) { const x = Math.round(X(b * c.bpb)) + .5; if (x > lab && x < w) { g.moveTo(x, HEAD); g.lineTo(x, h); } } g.stroke();
    c.tracks.forEach((t, i) => { const y = HEAD + i * LANE - sy; if (y > h || y + LANE < HEAD) return; const I = INST[t.inst], on = audible(this.app.project.mix, t.inst); g.fillStyle = '#212426'; g.fillRect(lab, y + LANE - 1, w, 1); g.globalAlpha = on ? 1 : .25; g.fillStyle = COL[I.fam]; const lo = Math.min(...(t._r ||= [Math.min(...t.notes.map(n => n.p)), Math.max(...t.notes.map(n => n.p))])), rg = Math.max(6, t._r[1] - lo); for (const n of t.notes) { const x = X(n.t), ww = Math.max(1.3, n.d * ppb - .6); if (x > w || x + ww < lab) continue; g.globalAlpha = (on ? .4 : .12) + n.v / 127 * (on ? .6 : .15); g.fillRect(x, y + LANE - 7 - (n.p - lo) / rg * (LANE - 13), ww, 3); } g.globalAlpha = 1; });
    const L = this.app.engine.loop; if (L) { const s = this.app.engine.spb; g.fillStyle = '#dd8f4e18'; g.fillRect(X(L[0] / s), 0, (L[1] - L[0]) / s * ppb, h); }
    // labels
    g.fillStyle = '#17191a'; g.fillRect(0, HEAD, lab, h); g.font = '13px "Instrument Sans",system-ui,sans-serif'; g.textBaseline = 'middle';
    c.tracks.forEach((t, i) => { const y = HEAD + i * LANE - sy; if (y > h || y + LANE < HEAD) return; const I = INST[t.inst], real = this.app.sm.isReal(t.inst); g.fillStyle = COL[I.fam]; g.fillRect(0, y + 5, 3, LANE - 10); g.fillStyle = audible(this.app.project.mix, t.inst) ? '#ebe8e3' : '#6a6c6e'; g.fillText(clip(g, I.name, lab - (lab > 100 ? 62 : 14)), 10, y + LANE / 2); if (lab > 100 && !real) { g.fillStyle = '#7d7f81'; g.fillText('synth', lab - 44, y + LANE / 2); } });
    // header
    g.fillStyle = '#17191a'; g.fillRect(0, 0, w, HEAD); g.fillStyle = '#2c2f32'; g.fillRect(0, HEAD - 1, w, 1); g.fillRect(lab - 1, 0, 1, h);
    g.save(); g.beginPath(); g.rect(lab, 0, w, HEAD); g.clip(); g.fillStyle = '#8e9092'; for (let b = 0; b < c.bars; b += every * (bw * every < 30 ? 2 : 1)) { const x = X(b * c.bpb); if (x > lab - 30 && x < w) g.fillText(b + 1, x + 4, 12); }
    c.sections.forEach((s, k) => { const a = X(s.start * c.bpb), z = X((s.start + s.bars) * c.bpb), lv = s.i; g.fillStyle = `rgba(221,143,78,${.1 + lv * .32})`; g.fillRect(a + 1, 25, z - a - 2, 24); g.fillStyle = '#ebe8e3'; const x = Math.max(a, lab) + 8; g.fillText(clip(g, z - a > 130 ? s.name : ['Intro', 'Build', 'Tension', 'Climax', 'Ending'][k], z - x - 4), x, 38); }); if (L) { g.fillStyle = '#dd8f4e'; const s = this.app.engine.spb; g.fillRect(X(L[0] / s), 0, (L[1] - L[0]) / s * ppb, 3); } g.restore();
    const px = X(this.app.engine.position() / this.app.engine.spb); if (px >= lab && px <= w) { g.fillStyle = '#ebe8e3'; g.fillRect(px, 0, 1.5, h); }
  }
  follow() { const px = this.lab + this.app.engine.position() / this.app.engine.spb * this.ppb - this.el.scrollLeft; if (px > this.w * .86 || px < this.lab) this.el.scrollLeft += px - this.lab - (this.w - this.lab) * .15; }
}
export function clip(g, s, w) { if (w < 8) return ''; if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s.length > 1 ? s + '…' : ''; }
