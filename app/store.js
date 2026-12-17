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

const blobToDataUrl = b => new Promise((res, rej) => {
  const f = new FileReader();
  f.onload = () => res(f.result);
  f.onerror = () => rej(f.error || new Error('read failed'));
  f.readAsDataURL(b);
});
function dataUrlToBlob(url) {
  const i = String(url).indexOf(',');
  if (i < 0) throw new Error('This file is not an AO3 Covers backup.');
  const head = url.slice(0, i), b64 = url.slice(i + 1);
  const type = (head.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  return new Blob([u], { type });
}
async function keysOf(store) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, 'readonly'), r = t.objectStore(store).getAllKeys();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
    t.onabort = () => rej(t.error || new Error('aborted'));
  });
}

// Lo stesso file di sempre, ma costruito una foto alla volta: con tante foto un testo unico gigante
// riempirebbe la memoria del telefono.
export async function exportBackup() {
  const kv = await all('kv');
  const parts = [`{"app":"copertine","version":1,"date":${JSON.stringify(new Date().toISOString())},"kv":${JSON.stringify(kv)},"photos":[`];
  let sep = '';
  for (const k of await keysOf('photos')) {
    const b = await get('photos', k);
    if (!b) continue;
    parts.push(new Blob([sep + JSON.stringify([k, await blobToDataUrl(b)])]));
    sep = ',';
  }
  parts.push(']}');
  return new Blob(parts, { type: 'application/json' });
}
// Legge il backup a pezzi (una foto alla volta): così anche un backup molto grande (oltre 100 MB)
// si ripristina sul telefono senza riempire la memoria.
const READ_CHUNK = 4 * 1024 * 1024;
async function readJsonString(reader) {
  await reader.skipWs();
  if (await reader.peek() !== '"') throw new Error('This file is not an AO3 Covers backup.');
  reader.advance(1);
  return JSON.parse('"' + await reader.untilStringEnd());
}
function fileReader(file) {
  let pos = 0, buf = '', at = 0;
  const dec = new TextDecoder('utf-8');
  const fill = async () => {
    while (at >= buf.length) {
      if (pos >= file.size) return false;
      const end = Math.min(file.size, pos + READ_CHUNK);
      const bytes = await file.slice(pos, end).arrayBuffer();
      pos = end;
      buf = dec.decode(bytes, { stream: pos < file.size });
      at = 0;
    }
    return true;
  };
  return {
    async peek() { return (await fill()) ? buf[at] : ''; },
    advance(n) { at += n; },
    async skipWs() {
      while (await fill()) {
        while (at < buf.length && /\s/.test(buf[at])) at++;
        if (at < buf.length) return;
      }
    },
    async untilStringEnd() {
      let out = '', esc = false;
      while (await fill()) {
        const start = at;
        while (at < buf.length) {
          const ch = buf[at++];
          if (esc) { esc = false; continue; }
          if (ch === '\\') { esc = true; continue; }
          if (ch === '"') return out + buf.slice(start, at);
        }
        out += buf.slice(start);
      }
      throw new Error('This file is not an AO3 Covers backup.');
    },
    async readUntilMarker(marker) {
      let out = '';
      while (await fill()) {
        out += buf.slice(at); at = buf.length;
        const idx = out.indexOf(marker);
        if (idx >= 0) {
          const rest = out.slice(idx + marker.length);
          buf = rest; at = 0;
          return out.slice(0, idx);
        }
      }
      return null;
    }
  };
}
export async function importBackup(file) {
  const reader = fileReader(file);
  const head = await reader.readUntilMarker(',"photos":[');
  if (head !== null) {
    let meta;
    try { meta = JSON.parse(head + ',"photos":[]}'); } catch { meta = null; }
    if (meta) {
      if (meta.app !== 'copertine') throw new Error('This file is not an AO3 Covers backup.');
      const kv = Array.isArray(meta.kv) ? meta.kv : [];
      for (const [k, v] of kv) await put('kv', k, v);
      let foto = 0;
      await reader.skipWs();
      while (await reader.peek() !== ']') {
        if (await reader.peek() !== '[') throw new Error('This file is not an AO3 Covers backup.');
        reader.advance(1);
        const k = await readJsonString(reader);
        await reader.skipWs();
        if (await reader.peek() !== ',') throw new Error('This file is not an AO3 Covers backup.');
        reader.advance(1);
        const url = await readJsonString(reader);
        await reader.skipWs();
        if (await reader.peek() !== ']') throw new Error('This file is not an AO3 Covers backup.');
        reader.advance(1);
        await put('photos', k, dataUrlToBlob(url));
        foto++;
        await reader.skipWs();
        if (await reader.peek() === ',') { reader.advance(1); await reader.skipWs(); }
      }
      return { scelte: kv.length, foto };
    }
  }
  // formato non standard (per esempio modificato a mano): lettura classica
  const data = JSON.parse(await file.text());
  if (data.app !== 'copertine') throw new Error('This file is not an AO3 Covers backup.');
  const kv = Array.isArray(data.kv) ? data.kv : [], photos = Array.isArray(data.photos) ? data.photos : [];
  for (const [k, v] of kv) await put('kv', k, v);
  for (const [k, url] of photos) await put('photos', k, dataUrlToBlob(url));
  return { scelte: kv.length, foto: photos.length };
}
