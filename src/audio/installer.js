// Runs one installation at a time, independent of the page being shown: pause, resume, cancel, retry, and pick up again
// after the tab was closed. The list of what is left is kept in storage; finished files are never downloaded twice.
import * as db from '../storage/db.js';
import { LIBS, RECIPES } from './libraries.js';
import { fluidRecipe } from './sf2Source.js';
import { BlockedError, openLibrary } from './sampleManager.js';
const fatal = e => e instanceof BlockedError || /limiting|storage space|verified|answered|cannot/.test(e.message);
export class Installer extends EventTarget {
  constructor(sm) { super(); this.sm = sm; this.job = null; this.src = {}; }
  get busy() { return !!this.job && ['running', 'paused'].includes(this.job.state); }
  emit() { this.dispatchEvent(new Event('change')); }
  save() { const j = this.job; return db.put('settings', 'job', j && { items: j.items, q: j.q, res: j.res, force: j.force, state: j.state }).catch(() => {}); }
  async locked() { try { return (await navigator.locks.query()).held.some(l => l.name === 'codesong-install'); } catch { return false; } }
  // At start: an unfinished list becomes "interrupted". Without one, files left behind by older versions are cleaned up.
  async restore() {
    if (await this.locked()) return; const j = await db.get('settings', 'job').catch(() => null);
    if (j?.items?.length && j.items.every(i => LIBS[i.lib])) { this.job = { ...j, state: 'stopped', why: 'The last installation was interrupted.', got: 0, now: {} }; this.emit(); } else { if (j) await db.del('settings', 'job'); await this.sm.clean().catch(() => {}); }
  }
  recipe(i) { return i.preset ? fluidRecipe(i.inst, i.preset, i.name) : RECIPES[i.lib].find(r => r.inst === i.inst); }
  left(j = this.job) { return j ? j.items.filter(i => j.res[i.inst] !== 'ok') : []; }
  concerns(lib) { return !!this.job && this.job.state !== 'done' && this.left().some(i => i.lib === lib); }
  progress() { const j = this.job; if (!j) return 0; const d = Object.values(j.res).filter(x => x === 'ok').length, n = j.now; return (d + (n?.total ? n.done / n.total : 0)) / j.items.length; }
  async start(items, q, { force = false } = {}) {
    if (this.busy) throw new Error('Another installation is still running. Pause or cancel it first.'); if (await this.locked()) throw new Error('CODESONG 2.0 is installing in another tab. Let it finish there.');
    this.job = { items, q, force, res: {}, state: 'running', got: 0, now: {} }; await this.save(); return this.run();
  }
  resume() { const j = this.job; if (!j) return; if (j.state === 'paused') { j.state = 'running'; j.open?.(); this.emit(); return; } if (j.state === 'running') return; for (const k in j.res) if (j.res[k] !== 'ok') delete j.res[k]; j.state = 'running'; j.why = ''; return this.run(); }
  pause() { const j = this.job; if (j?.state !== 'running') return; j.state = 'paused'; j.wait = new Promise(r => j.open = r); this.save(); this.emit(); }
  cancel() { this.ab?.abort(); this.job?.open?.(); }
  async discard() { this.job = null; await db.del('settings', 'job'); const n = await this.sm.clean(); this.emit(); return n; }
  run() { const go = () => this._run(); return navigator.locks?.request ? navigator.locks.request('codesong-install', { ifAvailable: true }, l => { if (!l) { this.job.state = 'stopped'; this.job.why = 'CODESONG 2.0 is installing in another tab.'; this.emit(); return this.job; } return go(); }) : go(); }
  async _run() {
    const j = this.job, sm = this.sm; this.ab = new AbortController(); const signal = this.ab.signal; let wl; const wake = async () => { try { if (!document.hidden) wl = await navigator.wakeLock?.request('screen'); } catch { /* not allowed, harmless */ } }; // keep the screen on, or a phone pauses the download
    const vis = () => { if (!document.hidden && j.state === 'running') wake(); }; document.addEventListener('visibilitychange', vis); wake(); db.persist(); this.emit(); let before = 0;
    try {
      for (const lib of new Set(this.left().map(i => i.lib))) { j.now = { text: `Connecting to ${LIBS[lib].host}` }; this.emit(); this.src[lib] ||= await openLibrary(lib); }
      for (const i of this.left()) {
        const src = this.src[i.lib]; j.now = { inst: i.inst, done: 0, total: 0 }; this.emit();
        try { await sm.install(this.recipe(i), i.lib, src, j.q, { signal, force: j.force, gate: () => j.state === 'paused' ? j.wait : null, onProgress: p => { j.now = { inst: i.inst, done: p.done, total: p.total }; j.got = before + p.got; this.emit(); } }); j.res[i.inst] = 'ok'; }
        catch (e) { if (e.name === 'AbortError' || signal.aborted) throw e; j.res[i.inst] = e.message; if (fatal(e)) throw e; }
        before = j.got; await this.save(); this.emit();
      }
      j.state = this.left().length ? 'stopped' : 'done'; if (j.state === 'stopped') j.why = 'Some instruments could not be installed.';
    } catch (e) { const stop = e.name === 'AbortError' || signal.aborted; j.state = 'stopped'; j.why = stop ? 'Stopped. Finished files are kept.' : e.message; j.blocked = e instanceof BlockedError; if (e instanceof BlockedError) this.src = {}; }
    finally { document.removeEventListener('visibilitychange', vis); wl?.release().catch(() => {}); if (j.state === 'done') await db.del('settings', 'job'); else await this.save(); this.emit(); }
    return j;
  }
}
