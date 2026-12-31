// SFZ parser: reads the mapping written by the library authors (key ranges, velocity layers, round robins, loops).
// Supports #include, #define, <control> default_path, header inheritance and note names. C4 = 60, as in the SFZ format.
const SEM = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const sfzNote = v => { v = String(v).trim().toLowerCase(); if (/^-?\d+$/.test(v)) return +v; const m = v.match(/^([a-g])([#b]?)(-?\d+)$/); return m ? SEM[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12 : NaN; };
export const normPath = p => { const o = []; for (const s of p.replace(/\\/g, '/').split('/')) { if (s === '..') o.pop(); else if (s && s !== '.') o.push(s); } return o.join('/'); };

export async function parseSfz(path, readText) {
  const dir = path.replace(/\\/g, '/').split('/').slice(0, -1).join('/'), defs = {}, st = { control: {}, global: {}, master: {}, group: {} };
  let cur = st.global, region = null; const regions = [];
  const sub = s => { if (!s.includes('$')) return s; for (const k of Object.keys(defs).sort((a, b) => b.length - a.length)) s = s.split(k).join(defs[k]); return s; };
  const header = h => {
    if (region) { regions.push({ ...st.global, ...st.master, ...st.group, ...region, _dp: st.control.default_path || '' }); region = null; }
    if (h === 'region') cur = region = {}; else if (h === 'group') cur = st.group = {}; else if (h === 'master') { cur = st.master = {}; st.group = {}; } else if (h === 'global') { cur = st.global = {}; st.master = {}; st.group = {}; } else if (h === 'control') cur = st.control; else cur = {};
  };
  const run = async (text, depth) => {
    if (depth > 8) throw new Error('SFZ includes are nested too deeply');
    for (let line of text.replace(/(^|\s)\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/)) {
      line = line.trim(); if (!line) continue;
      let m = line.match(/^#define\s+(\$\w+)\s+(\S+)/); if (m) { defs[m[1]] = sub(m[2]); continue; }
      m = line.match(/^#include\s+"([^"]+)"/); if (m) { await run(await readText(normPath(dir + '/' + sub(m[1]))), depth + 1); continue; }
      line = sub(line);
      const re = /<(\w+)>|(\w+)=(.*?)(?=\s+\w+=|\s*<\w+>|$)/g; let t;
      while ((t = re.exec(line))) { if (t[1]) header(t[1]); else cur[t[2]] = t[3].trim(); if (t.index === re.lastIndex) re.lastIndex++; }
    }
  };
  await run(await readText(path), 0); header('end');
  const no = +(st.control.note_offset || 0) + 12 * +(st.control.octave_offset || 0), out = [];
  for (const r of regions) {
    if (!r.sample || r.sample.startsWith('*') || (r.trigger && r.trigger !== 'attack') || r.locc64) continue; // skip release and pedal-noise regions
    const key = r.key != null ? sfzNote(r.key) : NaN, num = (k, d) => { const x = parseFloat(r[k]); return Number.isFinite(x) ? x : d; }, nt = (k, d) => { const x = sfzNote(r[k]); return Number.isFinite(x) ? x : d; };
    let lov = num('lovel', 0), hiv = num('hivel', 127); if (r.xfin_lovel) lov = Math.round((num('xfin_lovel', 0) + num('xfin_hivel', 0)) / 2) + 1; if (r.xfout_lovel) hiv = Math.round((num('xfout_lovel', 127) + num('xfout_hivel', 127)) / 2);
    const lo = nt('lokey', Number.isFinite(key) ? key : 0) + no, hi = nt('hikey', Number.isFinite(key) ? key : 127) + no;
    if (lo > hi || hi < 0) continue;
    out.push({ path: normPath(dir + '/' + (r._dp + r.sample).replace(/\\/g, '/')), lo, hi, root: nt('pitch_keycenter', Number.isFinite(key) ? key : 60) + no, lov, hiv, tune: num('tune', 0) + 100 * num('transpose', 0), vol: num('volume', 0) + num('group_volume', 0), pan: num('pan', 0) / 100,
      rr: num('seq_position', 1) - 1, rn: num('seq_length', 1), off: num('offset', 0), rel: num('ampeg_release', .3), atk: num('ampeg_attack', 0), loop: /^loop_(continuous|sustain)/.test(r.loop_mode || '') && r.loop_end ? [num('loop_start', 0), num('loop_end', 0)] : null });
  }
  return out;
}
