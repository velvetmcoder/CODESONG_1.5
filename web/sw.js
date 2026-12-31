// Keeps the app itself available without a connection. Sample recordings are not handled here: the app stores them in IndexedDB.
const CACHE = 'codesong-__VERSION__', SHELL = ['./', 'index.html', 'manifest.webmanifest', 'privacy.html', 'THIRD_PARTY_LICENSES.md', 'LICENSE.txt', 'licenses/VSCO-2-CE-LICENSE.txt', 'licenses/VCSL-LICENSE.txt', 'licenses/FluidR3_GM-COPYING.txt', 'licenses/FluidR3_GM-README.txt', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('codesong-') && k !== CACHE && k !== 'codesong-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || r.headers.has('range')) return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) { e.respondWith(caches.open('codesong-fonts').then(async c => { const hit = await c.match(r), net = fetch(r).then(x => { if (x.ok || x.type === 'opaque') c.put(r, x.clone()); return x; }); if (hit) { net.catch(() => {}); return hit; } return net; })); return; }
  if (u.origin !== location.origin || u.pathname.includes('/libraries/')) return;
  // Newest version first, stored copy when offline.
  e.respondWith(fetch(r).then(x => { if (x.ok) { const y = x.clone(); caches.open(CACHE).then(c => c.put(r, y)); } return x; }).catch(async () => (await caches.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
