// Ponte con l'app Android (Capacitor). Nel browser non fa niente: l'app funziona come sito.
// Nell'APK: salva i file nella cartella Documenti, legge gli appunti, riceve link e file da "Condividi"
// e legge le pagine di AO3 direttamente dal telefono (senza server).

export const isNative = !!window.Capacitor?.isNativePlatform?.();
const plug = name => window.Capacitor?.Plugins?.[name];

const blobToBase64 = b => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] || '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});
const base64ToBlob = (b64, type = '') => {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type });
};

// Un file passa alla parte Android a pezzi da 3 MB: un file grande (per esempio il backup con tutte le foto)
// in un messaggio solo riempie la memoria e Android chiude l'app.
const CHUNK = 3 * 1024 * 1024;   // multiplo di 3, così ogni pezzo si converte da solo
export async function writeBlob(fs, path, directory, blob) {
  let uri = '';
  for (let at = 0; at === 0 || at < blob.size; at += CHUNK) {
    const data = await blobToBase64(blob.slice(at, at + CHUNK));
    if (at === 0) uri = (await fs.writeFile({ path, data, directory, recursive: true })).uri;
    else await fs.appendFile({ path, data, directory });
  }
  return uri;
}

// Salva in Documenti/AO3 Covers e apre "Condividi" (per mandarlo a Readest, a Drive…).
// Restituisce { uri, inDocs }: inDocs = false se è finito solo nella memoria interna dell'app.
// Il menu "Condividi" si apre senza aspettarlo, così la schermata finale compare subito.
let docsOk = true;   // diventa false solo se Documenti non si può proprio usare
export async function saveFile(blob, name, { share = true } = {}) {
  const fs = plug('Filesystem');
  const write = (path, directory) => writeBlob(fs, path, directory, blob);
  let uri = '', inDocs = false;
  if (docsOk) {
    try { uri = await write(`AO3 Covers/${name}`, 'DOCUMENTS'); }
    catch {
      // un file con lo stesso nome che l'app non può sovrascrivere (per esempio rimasto da una vecchia
      // installazione): si salva accanto con un altro nome
      const d = new Date(), p = n => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;
      const alt = name.replace(/(\.\w+)?$/, m => ` (${stamp})${m}`);
      try { uri = await write(`AO3 Covers/${alt}`, 'DOCUMENTS'); } catch { docsOk = false; }
    }
    inDocs = !!uri;
  }
  if (!uri) uri = await write(name, 'CACHE');
  if (share) deliver([uri], name, { readest: share === 'readest' });
  return { uri, inDocs };
}
// I file pronti: direttamente a Readest (se scelto e installato), altrimenti con il menu "Condividi".
// Non si aspetta: la schermata dell'app resta libera.
export async function deliver(uris, title, { readest = false } = {}) {
  if (readest && await readestInstalled()) {
    try { await plug('SendTo').send({ package: READEST, files: uris }); return 'readest'; } catch { /* si usa "Condividi" */ }
  }
  plug('Share').share({ title, files: uris, dialogTitle: title }).catch(() => { /* chiuso senza scegliere */ });
  return 'share';
}
export const READEST = 'com.bilingify.readest';
let readestCache;
export async function readestInstalled() {
  if (!isNative) return false;
  if (readestCache === undefined) {
    try { readestCache = !!(await plug('SendTo').isInstalled({ package: READEST })).installed; } catch { readestCache = false; }
  }
  return readestCache;
}

// Copia di sicurezza automatica: Documenti › AO3 Covers › Backup, si tengono le ultime 3
export async function saveBackupFile(blob, name, keep = 3) {
  const fs = plug('Filesystem'), dir = 'AO3 Covers/Backup';
  await writeBlob(fs, `${dir}/${name}`, 'DOCUMENTS', blob);
  try {
    const files = ((await fs.readdir({ path: dir, directory: 'DOCUMENTS' })).files || [])
      .map(f => typeof f === 'string' ? f : f.name).filter(n => /^ao3-covers-backup-.*\.json$/.test(n)).sort();
    for (const old of files.slice(0, Math.max(0, files.length - keep))) await fs.deleteFile({ path: `${dir}/${old}`, directory: 'DOCUMENTS' }).catch(() => {});
  } catch { /* elenco non disponibile: le copie vecchie restano */ }
}

// Un file da tenere: nell'app Android in Documenti › AO3 Covers (vedi saveFile), nel browser nei download.
// Nell'app restituisce { uri, inDocs }; nel browser null.
export async function saveOrDownload(blob, name, { share = true } = {}) {
  if (isNative) return saveFile(blob, name, { share });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return null;
}

// Testo o immagine dagli appunti
export async function readClipboard() {
  const r = await plug('Clipboard').read();
  if (r?.type?.startsWith('image') || String(r?.value || '').startsWith('data:image')) {
    const m = String(r.value).match(/^data:([^;]+);base64,(.*)$/);
    return m ? { image: base64ToBlob(m[2], m[1]) } : {};
  }
  return { text: r?.value || '' };
}
export async function shareText(title, text) {
  await plug('Share').share({ title, text, dialogTitle: title });
}
export async function writeClipboard(text) {
  await plug('Clipboard').write({ string: text });
}

// Pagina web letta dal telefono (AO3 non permette ai siti di leggerla, a un'app sì)
// Con un tempo massimo: se la rete cade a metà, non resta in attesa per sempre.
// auth: true = con il tuo accesso ad AO3 (solo per le pagine che lo richiedono)
const withTimeout = (p, ms = 45000) => {
  let timer;
  return Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(timer));
};
export async function fetchText(url, { auth = false } = {}) {
  const r = auth
    ? await withTimeout(plug('Ao3Account').fetch({ url }), 60000)
    : await withTimeout(plug('CapacitorHttp').request({
      url, method: 'GET', responseType: 'text', connectTimeout: 20000, readTimeout: 30000,
      headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en' }
    }));
  if (auth && r.status === 401) { if (account) account.expired = true; throw new Error('login'); }
  if (r.status === 429) {
    // AO3 dice anche quanti secondi aspettare (Retry-After)
    const err = new Error('AO3 is asking to slow down: try again in a few minutes.');
    const ra = Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === 'retry-after')?.[1];
    const secs = parseInt(Array.isArray(ra) ? ra[0] : ra, 10);
    if (secs > 0) err.retryAfter = secs;
    throw err;
  }
  if (r.status >= 400) throw new Error('HTTP ' + r.status);
  return typeof r.data === 'string' ? r.data : String(r.data || '');
}
// Un'immagine da un link (nell'app i siti non possono impedirlo): { blob, type } oppure la pagina, se non è un'immagine
export async function fetchLink(url) {
  const r = await withTimeout(plug('CapacitorHttp').request({ url, method: 'GET', responseType: 'blob', connectTimeout: 20000, readTimeout: 30000 }));
  if (r.status >= 400) throw new Error('HTTP ' + r.status);
  const type = String(Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '').split(';')[0].trim();
  const blob = base64ToBlob(String(r.data || ''), type);
  return { blob, type };
}

// Accesso ad AO3 (solo app): la password si scrive sulla pagina di AO3, l'app tiene solo il "biglietto"
let account = null;   // { loggedIn, username, expired }
export async function ao3Account(refresh = false) {
  if (!isNative || !plug('Ao3Account')) return { loggedIn: false, username: '' };
  if (!account || refresh) {
    try { account = await plug('Ao3Account').status(); } catch { account = { loggedIn: false, username: '' }; }
  }
  return account;
}
export async function ao3Login(texts) {
  const r = await plug('Ao3Account').login(texts);
  account = { loggedIn: true, username: r.username || '', expired: false };
  return account;
}
export async function ao3Logout() {
  await plug('Ao3Account').logout().catch(() => {});
  account = { loggedIn: false, username: '' };
}
export const ao3SetUsername = name => { if (account) account.username = name; };

// Schermo sempre acceso mentre l'app lavora su AO3 (solo app): a schermo spento Android la mette in pausa.
// Con una versione vecchia dell'app non fa niente.
export function keepAwake(on) {
  try { plug('Watch')?.keepAwake?.({ on })?.catch?.(() => {}); } catch { /* non disponibile */ }
}

// Notifiche dei capitoli nuovi ad app chiusa (solo app)
export const watch = {
  setList: o => plug('Watch')?.setList(o),
  permission: async () => (await plug('Watch').permission()).granted,
  takeFound: async () => { try { return (await plug('Watch').takeFound()).ids || []; } catch { return []; } }
};

// Link e file arrivati da "Condividi" o da "Apri con": { text, files: [File] }
export function onShared(handler) {
  const si = plug('ShareIn');
  if (!si) return;
  const take = async () => {
    try {
      const r = await si.take();
      const files = (r.files || []).map(f => new File([base64ToBlob(f.data, f.type)], f.name || 'file', { type: f.type || '' }));
      if (r.text || files.length) handler({ text: r.text || '', files });
    } catch { /* niente da leggere */ }
  };
  si.addListener('shared', take);
  take();
}
