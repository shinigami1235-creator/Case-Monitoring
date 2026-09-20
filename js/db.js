// IndexedDB storage for Case Monitor.
// Stores: meta (key/value), programs, requirements, cases, photos.
const DB_NAME = 'case-monitor';
const DB_VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('programs')) db.createObjectStore('programs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('requirements')) {
        const s = db.createObjectStore('requirements', { keyPath: 'id' });
        s.createIndex('programId', 'programId');
      }
      if (!db.objectStoreNames.contains('cases')) {
        const s = db.createObjectStore('cases', { keyPath: 'id' });
        s.createIndex('programId', 'programId');
      }
      if (!db.objectStoreNames.contains('photos')) {
        const s = db.createObjectStore('photos', { keyPath: 'id' });
        s.createIndex('caseId', 'caseId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

function reqP(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function getAll(store) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function get(store, key) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).get(key));
}

export async function getMeta(key) {
  return get('meta', key);
}

export async function setMeta(key, value) {
  const db = await open();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put(value, key);
  return done(tx);
}

// ops: [{store, put: obj}] or [{store, del: key}]
export async function write(ops) {
  if (!ops.length) return;
  const db = await open();
  const stores = [...new Set(ops.map(o => o.store))];
  const tx = db.transaction(stores, 'readwrite');
  for (const o of ops) {
    const s = tx.objectStore(o.store);
    if (o.put) { if (o.key !== undefined) s.put(o.put, o.key); else s.put(o.put); }
    else s.delete(o.del);
  }
  return done(tx);
}

export async function wipe() {
  const db = await open();
  const names = ['meta', 'programs', 'requirements', 'cases', 'photos'];
  const tx = db.transaction(names, 'readwrite');
  names.forEach(n => tx.objectStore(n).clear());
  return done(tx);
}
