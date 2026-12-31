// Shared base for the arrangement and piano-roll canvases: native scrolling, crisp drawing, redraw on demand.
import { h } from '../util.js';
export const COL = ['#cf8d5b', '#cdb35e', '#80ab8d', '#ad93b5', '#83a3c5', '#c98a8f'];
export class CanvasView {
  constructor() { this.cv = h('canvas'); this.pad = h('div.pad'); this.el = h('div.scr', { tabIndex: 0 }, this.pad, this.cv); this.g = this.cv.getContext('2d'); this.el.addEventListener('scroll', () => this.draw(), { passive: true }); this.ro = new ResizeObserver(() => { this.size(); this.draw(); }); this.ro.observe(this.el); }
  size() { const d = Math.min(2.5, devicePixelRatio || 1); this.w = this.el.clientWidth; this.h = this.el.clientHeight; this.cv.width = this.w * d; this.cv.height = this.h * d; this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px'; this.dpr = d; const [W, H] = this.extent(); this.pad.style.width = Math.max(this.w, W) + 'px'; this.pad.style.height = Math.max(this.h, H) + 'px'; }
  draw() { if (this._q) return; this._q = requestAnimationFrame(() => { this._q = 0; if (!this.w || !this.cv.isConnected) return; this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.paint(this.g, this.el.scrollLeft, this.el.scrollTop); }); }
  xy(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  destroy() { this.ro.disconnect(); }
}
