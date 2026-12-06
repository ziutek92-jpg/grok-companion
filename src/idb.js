// Minimalny wrapper IndexedDB – używany przez aplikację i przez Service Worker (share target).
const DB = 'grok-companion';
const STORE = 'inbox';

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(out && out.result !== undefined ? out.result : undefined); };
    t.onerror = () => rej(t.error);
  });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const addInbox = (item) => tx('readwrite', (s) => s.put({ id: uid(), ts: Date.now(), ...item }));
export const listInbox = async () => (await tx('readonly', (s) => s.getAll())).sort((a, b) => b.ts - a.ts);
export const delInbox = (id) => tx('readwrite', (s) => s.delete(id));
export const clearInbox = () => tx('readwrite', (s) => s.clear());
export const putInbox = (item) => tx('readwrite', (s) => s.put(item));
