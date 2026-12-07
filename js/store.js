// Stockage local : IndexedDB, avec repli sur localStorage si IndexedDB est indisponible.
const Store = (() => {
  const DB = 'runcoach', ST = 'kv';
  let dbp = null;
  function open() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function get(k) {
    try {
      const db = await open();
      return await new Promise((res, rej) => {
        const q = db.transaction(ST).objectStore(ST).get(k);
        q.onsuccess = () => res(q.result ?? null);
        q.onerror = () => rej(q.error);
      });
    } catch (e) {
      try { return JSON.parse(localStorage.getItem(DB + ':' + k)); } catch (_) { return null; }
    }
  }
  async function set(k, v) {
    try {
      const db = await open();
      await new Promise((res, rej) => {
        const t = db.transaction(ST, 'readwrite');
        t.objectStore(ST).put(JSON.parse(JSON.stringify(v)), k);
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
    } catch (e) {
      try { localStorage.setItem(DB + ':' + k, JSON.stringify(v)); } catch (_) { /* stockage indisponible */ }
    }
  }
  return { get, set };
})();
