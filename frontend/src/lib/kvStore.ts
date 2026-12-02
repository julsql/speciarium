/**
 * Mini clé/valeur sur IndexedDB (un object store). Dégrade silencieusement :
 * sans IndexedDB (jsdom, mode privé…) les lectures renvoient vide et les écritures sont ignorées.
 */
export interface KvStore<V> {
  getMany(keys: string[]): Promise<Map<string, V>>;
  setMany(entries: Iterable<[string, V]>): Promise<void>;
}

export function openKvStore<V>(dbName: string, storeName = 'kv'): KvStore<V> {
  let dbPromise: Promise<IDBDatabase | null> | null = null;

  function db(): Promise<IDBDatabase | null> {
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        try {
          if (typeof indexedDB === 'undefined') return resolve(null);
          const req = indexedDB.open(dbName, 1);
          req.onupgradeneeded = () => req.result.createObjectStore(storeName);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return dbPromise;
  }

  function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  }

  return {
    async getMany(keys) {
      const out = new Map<string, V>();
      const d = await db();
      if (!d || keys.length === 0) return out;
      try {
        const tx = d.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        for (const k of keys) {
          const req = store.get(k);
          req.onsuccess = () => { if (req.result !== undefined) out.set(k, req.result as V); };
        }
        await done(tx);
      } catch { /* ignore */ }
      return out;
    },
    async setMany(entries) {
      const d = await db();
      if (!d) return;
      try {
        const tx = d.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const [k, v] of entries) store.put(v, k);
        await done(tx);
      } catch { /* ignore */ }
    },
  };
}
