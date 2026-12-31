// Small interface kit: buttons, sliders, selects, dialogs, notices, saving files.
import { h } from '../util.js';
import { icon } from './icons.js';
export const btn = (label, onclick, o = {}) => h('button' + (o.pri ? '.pri' : '') + (o.ghost ? '.ghost' : '') + (o.on ? '.on' : ''), { type: 'button', onclick, disabled: o.disabled, title: o.title || null, id: o.id || null }, o.icon && icon(o.icon, 18), label);
export const ibtn = (name, label, onclick, o = {}) => h('button.ic' + (o.cls ? '.' + o.cls : '') + (o.on ? '.on' : ''), { type: 'button', onclick, 'aria-label': label, title: label, disabled: o.disabled, id: o.id || null }, icon(name, o.size || 20));
const paint = e => e.style.setProperty('--p', ((e.value - e.min) / (e.max - e.min) * 100) + '%');
export function range(v, min, max, step, on, label, done) { const e = h('input', { type: 'range', min, max, step, 'aria-label': label }); e.value = v; paint(e); e.oninput = () => { paint(e); on(+e.value); }; if (done) e.onchange = () => done(+e.value); e.setv = x => { e.value = x; paint(e); }; return e; }
export function field(label, v, min, max, step, fmt, on, done) { const b = h('b.num', {}, fmt(v)); return h('label.fld', {}, h('span', {}, label, b), range(v, min, max, step, x => { b.textContent = fmt(x); on(x); }, label, done)); }
export const slider = (label, v, min, max, step, fmt, on) => { const o = h('output', {}, fmt(v)); return h('label.sl', {}, h('span', {}, label), range(v, min, max, step, x => { o.textContent = fmt(x); on(x); }, label), o); };
export function select(label, value, opts, on, bare) { const s = h('select', { 'aria-label': label, onchange: () => on(s.value) }, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(value) }, t); })); return bare ? s : h('label.fld', {}, h('span', {}, label), s); }
let tt; export function toast(m, ms = 3800) { const e = document.getElementById('toast'); e.textContent = m; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), ms); }
export function dialog(title, body, foot = [], { onclose, lock } = {}) {
  const d = h('dialog', { 'aria-label': title }), b = h('div', {}, body), f = h('footer', {}, foot), x = ibtn('x', 'Close', () => d.close(), { cls: 'ghost' });
  d.append(h('header', {}, h('h3', {}, title), x), b, f); if (!foot.length) f.classList.add('hide'); document.body.append(d);
  d.addEventListener('close', () => { d.remove(); onclose?.(); }); d.addEventListener('cancel', e => { if (d.locked) e.preventDefault(); }); d.locked = lock; d.showModal();
  d.set = (body, foot = []) => { b.replaceChildren(...[body].flat(9).filter(Boolean)); f.replaceChildren(...foot.filter(Boolean)); f.classList.toggle('hide', !foot.length); b.scrollTop = 0; }; d.lock = v => { d.locked = v; x.disabled = v; }; return d;
}
// Used by the Back button: closes the top dialog. Returns true if a dialog was open (a locked one stays open).
export function closeTop() { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (!d) return false; if (!d.locked) d.close(); return true; }
export const ask = (title, text, yes, no = 'Cancel') => new Promise(r => { let v = false; const d = dialog(title, h('p', {}, text), [btn(no, () => d.close()), btn(yes, () => { v = true; d.close(); }, { pri: 1 })], { onclose: () => r(v) }); });
export const prompt = (title, value, yes = 'Save') => new Promise(r => { let v = null; const i = h('input', { type: 'text', value, maxLength: 80, 'aria-label': title }), ok = () => { v = i.value.trim() || null; d.close(); }; i.onkeydown = e => e.key === 'Enter' && ok(); const d = dialog(title, i, [btn('Cancel', () => d.close()), btn(yes, ok, { pri: 1 })], { onclose: () => r(v) }); i.select(); });
export const pickFiles = (accept, multiple, folder) => new Promise(r => { const i = h('input', { type: 'file', accept: accept || null, multiple: !!multiple, style: 'display:none' }); if (folder) i.webkitdirectory = true; i.onchange = () => { r([...i.files]); i.remove(); }; i.oncancel = () => { r([]); i.remove(); }; document.body.append(i); i.click(); });
// Saves a file. Inside a Claude artifact plain downloads are blocked, so its own save function is used there.
export async function saveFile(blob, filename) {
  if (globalThis.claude?.use) { const d = await claude.use('downloads'); if (!d) throw new Error('Saving files is not available in this view. Open the page itself, or use the downloaded version.'); await d.save({ filename, data: blob }); return; }
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
