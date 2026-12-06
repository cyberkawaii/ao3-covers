// Memoria locale del telefono (IndexedDB): scelte per ship e fanfic, foto personali, file condivisi.
// Niente lascia il telefono, salvo quando esporti tu una copia di sicurezza.

const DB = 'copertine', VER = 1;
let dbp;
export function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['kv', 'photos', 'inbox']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out instanceof IDBRequest ? out.result : undefined);
    t.onerror = () => rej(t.error);
    // memoria piena: il salvataggio viene annullato senza "errore", e senza questo resterebbe in attesa per sempre
    t.onabort = () => rej(t.error || new Error('Not saved: the phone\'s memory may be full.'));
  });
}
export const get = (store, key) => tx(store, 'readonly', s => s.get(key));
export const put = (store, key, val) => tx(store, 'readwrite', s => { s.put(val, key); });
export const del = (store, key) => tx(store, 'readwrite', s => { s.delete(key); });
export async function all(store) {
  const d = await db();
  return new Promise((res, rej) => {
    const out = [];
    const t = d.transaction(store), r = t.objectStore(store).openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); };
    r.onerror = () => rej(r.error);
    t.onabort = () => rej(t.error || new Error('aborted'));
  });
}
export const clear = store => tx(store, 'readwrite', s => { s.clear(); });

const blobToDataUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });

// Lo stesso file di sempre, ma costruito una foto alla volta: con tante foto un testo unico gigante
// riempirebbe la memoria del telefono.
export async function exportBackup() {
  const kv = await all('kv');
  let out = new Blob([`{"app":"copertine","version":1,"date":${JSON.stringify(new Date().toISOString())},"kv":${JSON.stringify(kv)},"photos":[`]);
  let sep = '';
  for (const [k, b] of await all('photos')) {
    out = new Blob([out, sep + JSON.stringify([k, await blobToDataUrl(b)])]);
    sep = ',';
  }
  return new Blob([out, ']}'], { type: 'application/json' });
}
export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'copertine') throw new Error('This file is not an AO3 Covers backup.');
  const kv = Array.isArray(data.kv) ? data.kv : [], photos = Array.isArray(data.photos) ? data.photos : [];
  for (const [k, v] of kv) await put('kv', k, v);
  for (const [k, url] of photos) await put('photos', k, await (await fetch(url)).blob());
  return { scelte: kv.length, foto: photos.length };
}
