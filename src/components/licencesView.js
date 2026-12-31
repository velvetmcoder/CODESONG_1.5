// Licences page: the author's own notice, then third-party facts and full licence texts, readable without a connection.
import { h } from '../util.js';
import { btn, saveFile } from './ui.js';
import { OWN, THIRD_PARTY, facts, fullText, licenceMarkdown } from '../licences.js';
export function licencesView(app) {
  const link = u => h('a', { href: u, target: '_blank', rel: 'noopener', style: 'overflow-wrap:anywhere' }, u);
  return { el: h('div.view', {}, h('div.top', {}, h('div', {}, h('h2', {}, 'Copyright and licences'), h('p.sm.dim', { style: 'max-width:70ch' }, 'First the notice for CODESONG 2.0 itself, then the sounds and fonts made by others. This page is a summary with the original texts, not legal advice.')), h('div.row.wrap', {}, btn('Back to Library', () => app.go('library')), btn('Save third-party licences', () => app.guard(() => saveFile(new Blob([licenceMarkdown()], { type: 'text/markdown' }), 'THIRD_PARTY_LICENSES.md'))))),
    h('section.note', { id: 'own' }, h('h3', {}, 'CODESONG 2.0 – Copyright Notice'), OWN.map(t => h('p.sm', {}, t))), h('h2', { style: 'margin:30px 0 6px' }, 'Third-party licences'), h('p.sm.dim', { style: 'margin-bottom:16px' }, 'These sounds and fonts belong to their authors. CODESONG 2.0 claims no ownership of them.'),
    h('div.sp', {}, THIRD_PARTY.map(t => h('section.note', {}, h('h3', {}, t.name), h('dl.kv', {}, facts(t).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, a === 'Source' ? link(b) : b)])), fullText(t) ? h('details', {}, h('summary', {}, 'Full licence text'), h('pre.lic', {}, fullText(t))) : h('p.sm', {}, link(t.url)))))) };
}
