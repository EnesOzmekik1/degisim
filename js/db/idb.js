// IndexedDB sarmalayıcısı. Yeni şema sürümü = MIGRATIONS listesine yeni fonksiyon.
const MIGRATIONS = [
  db => {
    for (const name of ['weights', 'measures', 'calories', 'wins', 'photos']) db.createObjectStore(name, { keyPath: 'id' });
    db.createObjectStore('kv');
  },
];

let opening;
const open = () => (opening ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('degisim', MIGRATIONS.length);
  req.onupgradeneeded = e => MIGRATIONS.slice(e.oldVersion).forEach(m => m(req.result, req.transaction));
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));

/** fn senkron olmalı; dönen IDBRequest'in sonucu verilir. İşlem tamamlanınca çözülür. */
export async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = fn(name => t.objectStore(name));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}
