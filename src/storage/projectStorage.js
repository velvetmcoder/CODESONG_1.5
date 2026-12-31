// Projects are kept in the browser and can be exported to a file and brought back.
import * as db from './db.js';
import { uid, clamp } from '../util.js';
import { MOODS } from '../music/chordEngine.js';
import { STAGES } from '../music/arrangementEngine.js';
import { defaultSettings } from '../music/compositionEngine.js';
import { defaultMix, defaultMaster, defaultTrackMix } from '../audio/mixer.js';
import { INST, INSTRUMENTS } from '../instruments.js';
export const newProject = (name = 'Untitled score', code = '') => ({ id: uid(), name, code, settings: defaultSettings(), comp: null, mix: defaultMix(), master: defaultMaster(), created: Date.now(), updated: Date.now() });
// Each save raises a revision number. If the stored one is not the one this tab last saw, another tab changed the project.
export class ConflictError extends Error {}
export async function saveProject(p) {
  p.updated = Date.now(); const seen = p.rev || 0, copy = { ...structuredClone(p), rev: seen + 1 }; let clash = false;
  await db.update('projects', p.id, cur => { if (cur && (cur.rev || 0) !== seen) { clash = true; return null; } return copy; });
  if (clash) throw new ConflictError('This project was changed in another tab.'); p.rev = seen + 1;
}
export const listProjects = async () => (await db.all('projects')).map(p => { try { return checkProject(p); } catch { return null; } }).filter(Boolean).sort((a, b) => b.updated - a.updated);
// Repairs or drops anything damaged, so a bad file or an old save can never stop the app from starting.
const num = (v, d, lo, hi) => Number.isFinite(v) ? clamp(v, lo, hi) : d, one = (v, list, d) => list.includes(v) ? v : d;
export function checkProject(s) {
  if (!s || typeof s !== 'object' || typeof s.code !== 'string') throw new Error('This file is not a CODESONG 2.0 project.');
  const p = newProject(String(s.name || 'Imported score').slice(0, 80), s.code), d = p.settings, t = s.settings && typeof s.settings === 'object' ? s.settings : {}; for (const k of ['id', 'created', 'updated', 'rev']) if (s[k] != null) p[k] = s[k];
  p.settings = { ...d, duration: num(t.duration, d.duration, 30, 600), bpm: t.bpm ? num(t.bpm, 0, 40, 200) : 0, mood: one(t.mood, ['Auto', ...Object.keys(MOODS)], 'Auto'), key: Math.round(num(t.key, -1, -1, 11)), timeSig: one(t.timeSig, ['Auto', '4/4', '3/4', '6/8', '5/4'], 'Auto'), intensity: num(t.intensity, d.intensity, 0, 1), density: num(t.density, d.density, 0, 1), randomness: num(t.randomness, d.randomness, 0, 1), seed: Math.floor(num(t.seed, 0, 0, 4294967295)), variation: Math.floor(num(t.variation, 0, 0, 1e6)),
    instruments: Array.isArray(t.instruments) ? t.instruments.filter(i => INST[i]) : d.instruments, stages: STAGES.map((g, k) => ({ w: num(t.stages?.[k]?.w, g.w, .3, 3), i: num(t.stages?.[k]?.i, g.i, .05, 1) })) };
  for (const I of INSTRUMENTS) { const m = p.mix[I.id], x = s.mix?.[I.id]; if (x && typeof x === 'object') for (const k in m) if (typeof x[k] === typeof m[k] && (typeof x[k] !== 'number' || Number.isFinite(x[k]))) m[k] = x[k]; }
  for (const k in p.master) if (typeof s.master?.[k] === typeof p.master[k] && (typeof s.master[k] !== 'number' || Number.isFinite(s.master[k]))) p.master[k] = s.master[k]; p.master.size = clamp(p.master.size, .8, 5);
  const c = s.comp, fin = (o, ...k) => o && k.every(x => Number.isFinite(o[x]));
  if (c) { const ok = fin(c, 'bpm', 'bpb', 'bars', 'beats') && c.bpm >= 20 && c.bpm <= 400 && c.beats > 0 && c.beats < 9000 && /^\d+\/\d+$/.test(c.ts) && Array.isArray(c.sections) && c.sections.length === 5 && c.sections.every(x => fin(x, 'start', 'bars', 'i') && x.bars > 0) && Array.isArray(c.chords) && c.chords.length >= c.bars && c.chords.every(x => typeof x?.sym === 'string') && Array.isArray(c.tracks) && c.tracks.length && c.tracks.every(x => INST[x?.inst] && Array.isArray(x.notes) && x.notes.every(n => fin(n, 't', 'd', 'p', 'v') && n.t >= 0 && n.d > 0 && n.p >= 0 && n.p <= 127 && n.v >= 0 && n.v <= 127));
    if (ok) p.comp = c; else p.damaged = true; }
  return p;
}
export const deleteProject = id => db.del('projects', id);
export const duplicateProject = async p => { const q = structuredClone(p); q.id = uid(); q.name = p.name + ' copy'; q.created = Date.now(); q.rev = 0; await saveProject(q); return q; };
export const exportProject = p => new Blob([JSON.stringify({ app: 'CODESONG', format: 2, project: p })], { type: 'application/json' });
export function readProject(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('This file is not a CODESONG 2.0 project.'); } const s = j?.project; if (j?.app !== 'CODESONG' || !s || typeof s.code !== 'string') throw new Error('This file is not a CODESONG 2.0 project.');
  const p = checkProject(s); p.id = uid(); p.rev = 0; return p;
}
