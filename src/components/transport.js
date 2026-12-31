// Transport bar: restart, play/pause, stop, loop, seek with stage markers, time, volume, level.
import { h, fmtTime } from '../util.js';
import { ibtn, range } from './ui.js';
import { icon } from './icons.js';
export function transport(app) {
  const E = app.engine, bar = document.getElementById('bar'), play = ibtn('play', 'Play', () => app.toggle(), { cls: 'play', id: 'play' }), loop = ibtn('loop', 'Loop', () => app.toggleLoop(), { id: 'loop' }), now = h('span.num', { id: 'now' }, '0:00'), tot = h('span.num.dim', {}, '0:00'), stat = h('div', { id: 'stat', role: 'status' }), seg = h('div.seg'), m = h('i');
  let drag = false; const seek = range(0, 0, 1000, 1, v => { drag = true; now.textContent = fmtTime(v / 1000 * (E.len || 0)); }, 'Position', v => { drag = false; E.seek(v / 1000 * (E.len || 0)); app.redraw(); });
  const vol = range(app.master.vol, 0, 1.2, .01, v => { app.master.vol = v; app.mixChanged(); }, 'Master volume');
  bar.append(h('div.btns', {}, ibtn('restart', 'Restart', () => { E.seek(E.loop ? E.loop[0] : 0); app.redraw(); }), play, ibtn('stop', 'Stop', () => { E.stop(); app.redraw(); }), loop),
    h('div.info', {}, h('div.row', { style: 'gap:12px' }, now, h('div.grow', { id: 'seek' }, seg, seek), tot), stat), h('div.right', {}, h('div', { id: 'meter', title: 'Output level' }, m), h('span.sm.dim', {}, 'Volume'), vol));
  let lp = '';
  const frame = () => { const p = E.position(); if (!drag) { seek.setv(E.len ? p / E.len * 1000 : 0); now.textContent = fmtTime(p); } if (E.state === 'playing') { app.redraw(true); m.style.transform = `scaleX(${Math.min(1, E.level())})`; } else m.style.transform = 'scaleX(0)'; requestAnimationFrame(frame); }; frame();
  return { update() { const s = app.busy ? 'x' : E.state === 'playing' ? 'pause' : 'play'; if (s !== lp) { play.replaceChildren(icon(s)); play.setAttribute('aria-label', s === 'x' ? 'Cancel loading' : s); lp = s; } loop.classList.toggle('on', !!E.loop); tot.textContent = fmtTime(E.len || 0); vol.setv(app.master.vol); seg.replaceChildren(...(app.comp?.sections || []).map(s => h('i', { style: `flex:${s.bars};opacity:${.45 + s.i * .55}` }))); stat.textContent = app.status(); } };
}
