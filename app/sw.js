// Service worker: fa funzionare l'app senza rete e riceve i file dal menu "Condividi" di Android.
const VERSION = 'copertine-v36';
const SHELL = [
  './', './index.html', './app.js', './epub.js', './photos.js', './covers.js', './store.js', './library.js',
  './bookmarklet.js', './i18n.js', './native.js', './ao3read.js', './ao3parse.js', './ao3check.js', './stats.js',
  './dom.js', './peek.js', './theme.js', './guide.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './fonts/fonts.css',
  './fonts/abrilfatface-normal-400-latin-ext.woff2', './fonts/abrilfatface-normal-400-latin.woff2',
  './fonts/bebasneue-normal-400-latin-ext.woff2', './fonts/bebasneue-normal-400-latin.woff2',
  './fonts/caveat-normal-600-latin-ext.woff2', './fonts/caveat-normal-600-latin.woff2',
  './fonts/cormorantgaramond-italic-500-latin-ext.woff2', './fonts/cormorantgaramond-italic-500-latin.woff2',
  './fonts/dmserifdisplay-normal-400-latin-ext.woff2', './fonts/dmserifdisplay-normal-400-latin.woff2',
  './fonts/inter-normal-500-latin-ext.woff2', './fonts/inter-normal-500-latin.woff2',
  './fonts/inter-normal-700-latin-ext.woff2', './fonts/inter-normal-700-latin.woff2',
  './fonts/playfairdisplay-normal-700-latin-ext.woff2', './fonts/playfairdisplay-normal-700-latin.woff2',
  './fonts/specialelite-normal-400-latin-ext.woff2', './fonts/specialelite-normal-400-latin.woff2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'fonts').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function putInbox(files) {
  return new Promise((res, rej) => {
    const r = indexedDB.open('copertine', 1);
    r.onupgradeneeded = () => {
      for (const s of ['kv', 'photos', 'inbox']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => {
      const t = r.result.transaction('inbox', 'readwrite');
      files.forEach((f, i) => t.objectStore('inbox').put(f, Date.now() + '-' + i));
      t.oncomplete = res; t.onerror = () => rej(t.error);
    };
    r.onerror = () => rej(r.error);
  });
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      const data = await e.request.formData();
      await putInbox(data.getAll('files').filter(f => f && f.size));
      return Response.redirect('./?inbox=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Prima la rete (per avere gli aggiornamenti), poi la copia salvata. Con poco segnale non si aspetta
    // per sempre: dopo 4 secondi si usa la copia salvata (la versione nuova arriva alla prossima apertura)
    e.respondWith((async () => {
      const saved = await caches.match(e.request, { ignoreSearch: true });
      const net = fetch(e.request).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }
        return saved || r;
      });
      if (!saved) return net;
      return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(() => r(saved), 4000))]);
    })());
  }
});
