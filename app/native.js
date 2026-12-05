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

// Salva in Documenti/AO3 Covers e apre "Condividi" (per mandarlo a Readest, a Drive…)
let docsOk = true;   // se Documenti non si può usare, le volte dopo si va dritti alla memoria dell'app
export async function saveFile(blob, name, { share = true } = {}) {
  const fs = plug('Filesystem');
  const data = await blobToBase64(blob);
  let uri = '';
  if (docsOk) {
    try {
      uri = (await fs.writeFile({ path: `AO3 Covers/${name}`, data, directory: 'DOCUMENTS', recursive: true })).uri;
    } catch { docsOk = false; }
  }
  if (!uri) uri = (await fs.writeFile({ path: name, data, directory: 'CACHE', recursive: true })).uri;
  if (share) {
    try { await plug('Share').share({ title: name, files: [uri], dialogTitle: name }); } catch { /* chiuso senza scegliere */ }
  }
  return uri;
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
export async function fetchText(url) {
  const r = await plug('CapacitorHttp').request({
    url, method: 'GET', responseType: 'text',
    headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en' }
  });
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
