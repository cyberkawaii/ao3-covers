// Riempie l'app sull'emulatore con una libreria finta (dati inventati: una fanfic e tante "foto" grandi),
// poi ricarica la pagina, così all'apertura parte il backup automatico. Usa gli strumenti di sviluppo della WebView.
const mb = Number(process.argv[2] || 150);
const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = pages.find(p => p.type === 'page');
if (!page) throw new Error('No page found: ' + JSON.stringify(pages));
console.log('Page:', page.url);

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let n = 0;
const waiting = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async code => {
  const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
};

console.log(await run(`(async () => {
  const d = await new Promise((res, rej) => {
    const r = indexedDB.open('copertine', 1);
    r.onupgradeneeded = () => { for (const s of ['kv', 'photos', 'inbox']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const put = (s, k, v) => new Promise((res, rej) => {
    const t = d.transaction(s, 'readwrite'); t.objectStore(s).put(v, k);
    t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error);
  });
  await put('kv', 'lib:w999999001', { id: 'w999999001', title: 'Made-up fic', authors: ['Nobody'], workId: '999999001', status: 'For Later', added: Date.now() });
  const per = 2.5 * 1048576, count = Math.ceil(${mb} * 1048576 / per);
  for (let i = 0; i < count; i++) await put('photos', 'test:' + i, new Blob([new Uint8Array(per).fill(i % 251)], { type: 'image/jpeg' }));
  d.close();
  return 'Filled with ' + count + ' made-up photos (' + ${mb} + ' MB)';
})()`));

await send('Runtime.evaluate', { expression: 'setTimeout(() => location.reload(), 200); 1' });
ws.close();
console.log('Reloaded');
