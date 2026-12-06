// Minimalny wrapper IndexedDB – używany przez aplikację i przez Service Worker (share target).
const DB = 'grok-companion';
const STORES = ['inbox', 'chats'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); dbp = null; }; res(db); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const addInbox = (item) => tx('inbox', 'readwrite', (s) => s.put({ id: uid(), ts: Date.now(), ...item }));
export const listInbox = async () => (await tx('inbox', 'readonly', (s) => s.getAll())).sort((a, b) => b.ts - a.ts);
export const delInbox = (id) => tx('inbox', 'readwrite', (s) => s.delete(id));
export const clearInbox = () => tx('inbox', 'readwrite', (s) => s.clear());

export const saveChat = (c) => tx('chats', 'readwrite', (s) => s.put(c));
export const getChat = (id) => tx('chats', 'readonly', (s) => s.get(id));
export const listChats = async () => (await tx('chats', 'readonly', (s) => s.getAll())).sort((a, b) => b.ts - a.ts);
export const delChat = (id) => tx('chats', 'readwrite', (s) => s.delete(id));
export const clearChats = () => tx('chats', 'readwrite', (s) => s.clear());
