// Standard MIDI File (format 1). 480 ticks per beat, one track per instrument, stage names as markers.
import { INST } from '../instruments.js';
const vlq = n => { const b = [n & 127]; while (n >>= 7) b.unshift((n & 127) | 128); return b; };
const str = s => [...new TextEncoder().encode(s)];
const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const chunk = (id, d) => [...str(id), ...u32(d.length), ...d];
function track(ev) { ev.sort((a, b) => a.t - b.t || a.o - b.o); let last = 0; const d = []; for (const e of ev) { d.push(...vlq(Math.max(0, e.t - last)), ...e.b); last = Math.max(last, e.t); } d.push(0, 0xff, 0x2f, 0); return chunk('MTrk', d); }
const meta = (type, data) => [0xff, type, ...vlq(data.length), ...data];
export function exportMidi(comp, title, mix = {}, programs = {}) { // programs: General MIDI program of the chosen preset, if any
  const PPQ = 480, tk = b => Math.round(b * PPQ), us = Math.round(6e7 / comp.bpm), [nn, dd] = comp.ts.split('/').map(Number);
  const head = [{ t: 0, o: 0, b: meta(3, str(title)) }, { t: 0, o: 0, b: meta(0x51, [us >> 16 & 255, us >> 8 & 255, us & 255]) }, { t: 0, o: 0, b: meta(0x58, [nn, Math.log2(dd), 24, 8]) }];
  comp.sections.forEach(s => head.push({ t: tk(s.start * comp.bpb), o: 1, b: meta(6, str(s.name)) }));
  const out = [track(head)]; let mel = 0;
  for (const tr of comp.tracks) {
    const I = INST[tr.inst], hit = I.kind === 'hit', slot = hit ? 9 : mel++, port = hit ? 0 : Math.floor(slot / 15); let ch = hit ? 9 : slot % 15; if (!hit && ch >= 9) ch++;
    const m = mix[tr.inst] || {}, ev = [{ t: 0, o: 0, b: meta(3, str(I.name)) }, { t: 0, o: 0, b: meta(0x21, [port]) }];
    if (!hit) ev.push({ t: 0, o: 1, b: [0xc0 | ch, programs[tr.inst] ?? I.gm] });
    ev.push({ t: 0, o: 1, b: [0xb0 | ch, 7, Math.round(127 * Math.min(1, m.vol ?? I.vol))] }, { t: 0, o: 1, b: [0xb0 | ch, 10, Math.round(64 + 63 * (m.pan ?? I.pan))] });
    const next = {}, stop = new Map(); for (let i = tr.notes.length - 1; i >= 0; i--) { const n = tr.notes[i]; stop.set(n, next[n.p] ?? Infinity); next[n.p] = n.t; } // a repeated key is released before it is struck again
    for (const n of tr.notes) { const p = hit ? (I.gmk[n.p] ?? n.p) : n.p; ev.push({ t: tk(n.t), o: 3, b: [0x90 | ch, p, Math.max(1, Math.min(127, n.v))] }, { t: Math.max(tk(n.t) + 1, Math.min(tk(n.t + n.d), stop.get(n) === Infinity ? Infinity : tk(stop.get(n)))), o: 2, b: [0x80 | ch, p, 0] }); }
    out.push(track(ev));
  }
  return new Uint8Array([...chunk('MThd', [0, 1, out.length >> 8, out.length & 255, PPQ >> 8, PPQ & 255]), ...out.flat()]);
}
