// Application state and wiring between the composer, the audio engine and the views.
import { h, fmtTime, fmtBytes, uid } from './util.js';
import * as db from './storage/db.js';
import { AudioEngine } from './audio/audioEngine.js';
import { SampleManager } from './audio/sampleManager.js';
import { INST, INSTRUMENTS } from './instruments.js';
import { compose } from './music/compositionEngine.js';
import { newProject, saveProject, listProjects, ConflictError } from './storage/projectStorage.js';
import { Installer } from './audio/installer.js';
import { PIN } from './audio/fluidr3.js';
import { icon } from './components/icons.js';
import { btn, toast, ask, prompt, dialog, field, closeTop } from './components/ui.js';
import { licencesView } from './components/licencesView.js';
import { transport } from './components/transport.js';
import { dashboard } from './components/dashboard.js';
import { composeView } from './components/composeView.js';
import { scoreView } from './components/scoreView.js';
import { mixerView } from './editor/mixerUI.js';
import { libraryView, wizard } from './components/libraryView.js';
import { exportView } from './components/exportPanel.js';
import { settingsView } from './components/settingsView.js';
import { Timeline } from './editor/timeline.js';
import { PianoRoll } from './editor/pianoRoll.js';
const VIEWS = { home: ['Home', 'home', dashboard], compose: ['Compose', 'code', composeView], score: ['Score', 'score', scoreView], mixer: ['Mixer', 'mixer', mixerView], library: ['Library', 'library', libraryView], export: ['Export', 'export', exportView], studio: ['Settings', 'settings', settingsView], licences: ['Licences', '', licencesView] };
const FIRST = "async function crossTheStorm(ship) {\n  let courage = 1;\n  while (!ship.reachedHarbour) {\n    try {\n      await ship.sail({ wind: 'north', speed: courage * 3 });\n      courage += 1;\n    } catch (lostSignal) {\n      ship.lights.forEach(light => light.shine());\n    }\n  }\n  return 'home';\n}";
export class App {
  pin = PIN; // lets the browser tests put a stand-in file in place of FluidR3_GM
  INST = INST; scoreMode = 'arr'; rollInst = 'violin'; toast = toast;
  async start() {
    await db.openDb(); this.engine = new AudioEngine(); this.sm = new SampleManager(this.engine.makeBuffer()); this.engine.setManager(this.sm); await this.sm.init().catch(e => console.warn(e)); this.installer = new Installer(this.sm); this.installer.addEventListener('change', () => this.onInstall()); await this.installer.restore().catch(e => console.warn(e));
    for (const [k, f] of [['mono', v => this.sm.mono = v], ['limit', v => this.sm.limit = v], ['voices', v => this.engine.maxVoices = v]]) { const v = await db.get('settings', k); if (v != null) f(v); }
    const ps = await listProjects(); if (ps.length) this.project = ps[0]; else { this.project = newProject('Crossing the storm', FIRST); this.project.settings.duration = 75; this.project.comp = compose(FIRST, this.project.settings); }
    this.engine.setMix(this.project.mix, this.project.master); if (this.comp) this.engine.setComp(this.comp); this.timeline = new Timeline(this); this.roll = new PianoRoll(this); this.bar = transport(this);
    this.engine.addEventListener('state', () => { this.bar.update(); this.redraw(); }); this.engine.addEventListener('interrupted', () => { this.engine.pause(); toast('Playback was interrupted by the phone. Tap Play to continue.'); });
    const nav = document.querySelector('nav'); nav.append(...Object.entries(VIEWS).filter(([, v]) => v[1]).map(([k, [l, i]]) => h('button' + (k === 'studio' ? '.rail' : ''), { type: 'button', 'data-v': k, onclick: () => this.go(k) }, icon(i), l)));
    addEventListener('hashchange', () => { const v = location.hash.slice(1) || 'home'; if (v !== this.view && closeTop()) { history.pushState(null, '', '#' + this.view); return; } this.show(v); }); addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) || document.querySelector('dialog')) return; if (e.code === 'Space') { e.preventDefault(); this.toggle(); } });
    addEventListener('pagehide', () => { if (this._dirty) this.store().catch(() => {}); }); const v0 = location.hash.slice(1); try { this.show(v0 in VIEWS ? v0 : 'home'); } catch (e) { console.error(e); this.show('home'); } this.bar.update();
    if (this.sm.retired) toast('Recordings of a library that this version no longer includes were removed. Your projects are unchanged.', 7000);
    if (document.querySelector('link[rel=manifest]')) navigator.serviceWorker?.register('sw.js').catch(() => {}); // only present in the website package
  }
  get comp() { return this.project.comp; } get master() { return this.project.master; }
  onInstall() { const j = this.installer.job, n = Object.values(this.sm.maps).length + (j?.state || ''); this.cur?.install?.(); if (j?.state !== 'running' && n !== this._in && this.view) { if (this.engine.state === 'playing' || document.querySelector('dialog[open]')) this.readySig = ''; else this.libChanged(); } this._in = n; this.bar?.update(); }
  go(v) { if (location.hash === '#' + v) this.show(v); else location.hash = v; }
  show(v) { if (!VIEWS[v]) v = 'home'; this.view = v; this.cur?.destroy?.(); this.rollInfo = null; const main = document.querySelector('main'); this.cur = VIEWS[v][2](this); const extra = innerWidth <= 820 && v === 'home' ? h('div.view', { style: 'padding-top:0' }, btn('Settings', () => this.go('studio'), { icon: 'settings' })) : null; main.replaceChildren(this.cur.el, ...(extra ? [extra] : [])); main.scrollTop = 0; document.querySelectorAll('nav button').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); this.bar?.update(); }
  refresh() { const m = document.querySelector('main'), t = m.scrollTop; this.show(this.view); m.scrollTop = t; }
  redraw(follow) { if (this.view !== 'score') return; const v = this.scoreMode === 'roll' ? this.roll : this.timeline; if (follow) v.follow(); v.draw(); }
  touch() { this._dirty = true; clearTimeout(this._sv); this._sv = setTimeout(() => { this._dirty = false; this.store().catch(e => toast(e.message)); }, 700); }
  // If another tab saved this project meanwhile, keep both: this tab continues in a copy.
  async store(p = this.project) { try { await saveProject(p); } catch (e) { if (!(e instanceof ConflictError)) throw e; p.id = uid(); p.rev = 0; p.name = p.name.slice(0, 66) + ' (this tab)'; await saveProject(p); toast('This project was also changed in another tab. Your version here is now saved as a separate copy.', 7000); if (p === this.project) this.bar.update(); } }
  async guard(f) { try { await f(); } catch (e) { if (e?.name !== 'AbortError') toast(e?.message || 'That did not work', 6500); } }
  realCount() { return INSTRUMENTS.filter(i => this.sm.isReal(i.id)).length; }
  status() { if (this.busy) return this.busy; const c = this.comp; if (!c) return 'No score yet'; const T = c.tracks.filter(t => !INST[t.inst].synthOnly), r = T.filter(t => this.sm.isReal(t.inst)).length, n = T.length; return `${this.project.name}: ${r === n ? 'all instruments recorded' : r ? `${r} recorded, ${n - r} synth` : 'synth stand-ins only'}`; }
  // ---- projects
  newProject(name, code) { this.openProject(newProject(name, code)); this.go('compose'); if (code) this.touch(); }
  openProject(p) { this.engine.stop(); if (this._dirty) this.store().catch(() => {}); this._dirty = false; clearTimeout(this._sv); this.project = p; this.roll.forget(); this.engine.loop = null; this.engine.pos = 0; this.engine.setMix(p.mix, p.master); if (p.comp) this.engine.setComp(p.comp); else { this.engine.comp = null; this.engine.len = 0; this.engine.events = []; } this.readySig = ''; this._fit = 0; this.go(p.comp ? 'score' : 'compose'); this.bar.update(); }
  async rename() { const n = await prompt('Rename project', this.project.name); if (n) { this.project.name = n; this.touch(); this.refresh(); } }
  async generate(stay) {
    const p = this.project; if (!p.code.trim()) return toast('Paste some code or text first.'); if (!p.settings.instruments.length) return toast('Choose at least one instrument.');
    if (p.comp?.edited && !(await ask('Replace your edits?', 'You changed notes by hand. Generating again writes a new score over them.', 'Generate'))) return;
    this.engine.stop(); this.engine.loop = null; const c = compose(p.code, p.settings); if (!c.tracks.length) return toast('These instruments have nothing to play. Add a few more.'); p.comp = c; delete p.damaged; this.roll.forget(); this.engine.setComp(c); this.readySig = ''; this._fit = 0; this.touch(); if (!stay) { this.scoreMode = 'arr'; this.go('score'); } else this.refresh(); this.bar.update(); this.ready().catch(() => {});
  }
  edited() { this.comp.edited = true; this._ed = (this._ed || 0) + 1; this.engine.setComp(this.comp); this.readySig = ''; this.touch(); clearTimeout(this._el); if (this.engine.state === 'playing') this._el = setTimeout(() => this.ready().catch(() => {}), 120); } // load recordings that new notes need
  // ---- playback
  sig() { return this.comp.tracks.map(t => t.inst + this.sm.mapFor(t.inst).id + (this.sm.mapFor(t.inst).at || '') + t.notes.length).join() + this.comp.seed + this.comp.variation + '|' + (this._ed || 0); }
  async ready() { const s = this.sig(); if (this.readySig === s) return; if (this._ready?.s === s) return this._ready.p; const p = (async () => { const r = await this.engine.prepare(null, (a, n) => { this.busy = `Loading instruments ${a} of ${n}`; this.bar.update(); }); this.busy = ''; this.readySig = s; if (r.bad) toast(`${r.bad} recordings could not be loaded and will be silent. Open Library and choose Repair.`, 6500); else if (r.over && !this._warned) { this._warned = 1; toast(`This score needs ${fmtBytes(r.bytes)} of memory, more than the ${fmtBytes(this.sm.limit)} set for this device. If playback stops or the page reloads, use fewer instruments or Light quality.`, 9000); } this.bar.update(); })().finally(() => { this.busy = ''; this._ready = null; this.bar.update(); }); this._ready = { s, p }; return p; }
  async play() { if (!this.comp) return toast('Generate a soundtrack first.'); await this.guard(async () => { this.want = true; await this.engine.unlock(); await this.ready(); if (this.want) await this.engine.play(); }); this.bar.update(); }
  toggle() { if (this.engine.state === 'playing') { this.want = false; this.engine.pause(); } else if (this.busy && this.want) { this.want = false; toast('Playback cancelled'); } else return this.play(); }
  seekBeat(b) { this.engine.seek(b * this.engine.spb); this.redraw(); }
  setLoopBeats(a, z) { const s = this.engine.spb; if (a == null || z - a < .5) this.engine.setLoop(null); else this.engine.setLoop([a * s, Math.min(this.comp.beats, z) * s]); this.bar.update(); this.redraw(); }
  toggleLoop() { if (!this.comp) return; if (this.engine.loop) return this.setLoopBeats(); const c = this.comp, b = this.engine.position() / this.engine.spb, s = c.sections.find(x => b < (x.start + x.bars) * c.bpb) || c.sections[4]; this.setLoopBeats(s.start * c.bpb, (s.start + s.bars) * c.bpb); toast(`Looping: ${s.name}`); }
  hear(inst, notes) { this.guard(() => this.engine.audition(inst, notes)); }
  mixChanged() { this.engine.setMix(this.project.mix, this.project.master); this.touch(); }
  libChanged() { this.engine.pause(); this.readySig = ''; this.refresh(); this.bar.update(); }
  openRoll(inst) { this.rollInst = inst; this.scoreMode = 'roll'; this.refresh(); }
  wizard(only, lib) { return wizard(this, only, lib); }
  stageDialog(k) { const c = this.comp, s = c.sections[k], S = this.project.settings.stages[k], bpb = c.bpb, sp = this.engine.spb, w0 = S.w, i0 = S.i; const d = dialog(s.name, [h('p.dim.num', {}, `Bars ${s.start + 1} to ${s.start + s.bars}, ${fmtTime(s.start * bpb * sp)} to ${fmtTime((s.start + s.bars) * bpb * sp)}`), h('div.row.wrap', {}, btn('Play from here', () => { d.close(); this.engine.pos = s.start * bpb * sp; this.setLoopBeats(); this.engine.stop(); this.engine.pos = s.start * bpb * sp; this.play(); }), btn('Loop this stage', () => { d.close(); this.setLoopBeats(s.start * bpb, (s.start + s.bars) * bpb); this.play(); })), field('Length compared with other stages', S.w, .3, 3, .1, v => '×' + v.toFixed(1), v => S.w = v), field('Intensity', S.i, .05, 1, .01, v => Math.round(v * 100) + '%', v => S.i = v), h('p.sm.dim', {}, 'Applying writes the score again with the same seed, so the themes stay the same.')], [btn('Apply', () => { this._ap = true; d.close(); this.generate(true); }, { pri: 1 })], { onclose: () => { if (!this._ap) { S.w = w0; S.i = i0; } this._ap = false; } }); }
}
