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

// Salva in Documenti/AO3 Covers e apre "Condividi" (per mandarlo a Readest, a Drive…).
// Restituisce { uri, inDocs }: inDocs = false se è finito solo nella memoria interna dell'app.
// Il menu "Condividi" si apre senza aspettarlo, così la schermata finale compare subito.
let docsOk = true;   // diventa false solo se Documenti non si può proprio usare
export async function saveFile(blob, name, { share = true } = {}) {
  const fs = plug('Filesystem');
  const data = await blobToBase64(blob);
  const write = async (path, directory) => (await fs.writeFile({ path, data, directory, recursive: true })).uri;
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
  if (share) plug('Share').share({ title: name, files: [uri], dialogTitle: name }).catch(() => { /* chiuso senza scegliere */ });
  return { uri, inDocs };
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
// Con un tempo massimo: se la rete cade a metà, non resta in attesa per sempre
export async function fetchText(url) {
  let timer;
  const r = await Promise.race([
    plug('CapacitorHttp').request({
      url, method: 'GET', responseType: 'text', connectTimeout: 20000, readTimeout: 30000,
      headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en' }
    }),
    new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 45000); })
  ]).finally(() => clearTimeout(timer));
  if (r.status === 429) throw new Error('AO3 is asking to slow down: try again in a few minutes.');
  if (r.status >= 400) throw new Error('HTTP ' + r.status);
  return typeof r.data === 'string' ? r.data : String(r.data || '');
}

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
