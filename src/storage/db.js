// IndexedDB with an in-memory stand-in, so the studio still runs where browser storage is blocked.
const STORES = ['samples', 'maps', 'projects', 'settings']; let db = null; const mem = Object.fromEntries(STORES.map(s => [s, new Map()]));
export const persistent = () => !!db;
export async function openDb() {
  try {
    db = await new Promise((ok, no) => { const r = indexedDB.open('codesong2', 1); r.onupgradeneeded = () => STORES.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); setTimeout(() => no(new Error('timeout')), 6000); });
    db.onversionchange = () => db.close();
  } catch (e) { db = null; console.warn('Storage unavailable, using memory only', e); }
}
const req = (s, mode, f) => new Promise((ok, no) => { const t = db.transaction(s, mode), r = f(t.objectStore(s)); if (mode === 'readwrite') { t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error || new Error('Storage write failed')); } else { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } });
export const get = (s, k) => db ? req(s, 'readonly', o => o.get(k)) : Promise.resolve(mem[s].get(k));
export const all = s => db ? req(s, 'readonly', o => o.getAll()) : Promise.resolve([...mem[s].values()]);
export const put = async (s, k, v) => { if (!db) { mem[s].set(k, v); return; } try { await req(s, 'readwrite', o => o.put(v, k)); } catch (e) { throw e?.name === 'QuotaExceededError' ? new Error('This device is out of storage space for samples. Remove some instruments or choose Light quality.') : e; } };
export const del = (s, k) => db ? req(s, 'readwrite', o => o.delete(k)) : Promise.resolve(void mem[s].delete(k));
export const keys = s => db ? req(s, 'readonly', o => o.getAllKeys()) : Promise.resolve([...mem[s].keys()]);
export const clear = s => db ? req(s, 'readwrite', o => o.clear()) : Promise.resolve(void mem[s].clear());
// Read, decide and write in one transaction, so two open tabs cannot slip between each other. fn returns the new value or null.
export const update = (s, k, fn) => { if (!db) { const v = fn(mem[s].get(k)); if (v) mem[s].set(k, v); return Promise.resolve(v); } return new Promise((ok, no) => { const t = db.transaction(s, 'readwrite'), o = t.objectStore(s), g = o.get(k); let v; g.onsuccess = () => { try { v = fn(g.result); if (v) o.put(v, k); } catch (e) { no(e); t.abort(); } }; t.oncomplete = () => ok(v); t.onabort = t.onerror = () => no(t.error || new Error('Storage write failed')); }); };
export const has = async (s, k) => db ? (await req(s, 'readonly', o => o.count(k))) > 0 : mem[s].has(k);
export async function estimate() { try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch { return { used: 0, quota: 0 }; } }
export async function persist() { try { return await navigator.storage.persist(); } catch { return false; } }
