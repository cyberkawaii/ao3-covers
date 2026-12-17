// Solo nell'app Android: legge fanfic, serie ed elenchi direttamente dalle pagine di AO3.
// Restituisce gli stessi dati del segnalibro (k='w' per una fanfic, k='s' per una serie, k='l' per un elenco):
// la lettura della pagina è la stessa (ao3parse.js).
// Le pagine si leggono senza account; con il tuo accesso ad AO3 solo quando serve (fanfic solo per utenti
// registrati, le tue liste), così il controllo degli aggiornamenti non riempie la tua cronologia di AO3.
import { fetchText, ao3Account, ao3SetUsername } from './native.js';
import { ao3Parse } from './ao3parse.js';

const AO3 = 'https://archiveofourown.org';

// Il link di AO3 dentro il testo condiviso (a volte c'è anche il titolo)
export function ao3Link(text) {
  const s = String(text || '');
  const w = s.match(/archiveofourown\.org\/(?:collections\/[^/\s]+\/)?works\/(\d+)/);
  if (w) return { kind: 'w', id: w[1] };
  const se = s.match(/archiveofourown\.org\/series\/(\d+)/);
  if (se) return { kind: 's', id: se[1] };
  return null;
}

const parse = html => new DOMParser().parseFromString(html, 'text/html');
const page = async (url, auth = false) => ao3Parse(parse(await fetchText(url, { auth })));

// Pagina senza i dati: solo per chi ha fatto l'accesso, nascosta, o una pagina strana
// (per esempio un controllo anti-robot): in quel caso non si dice che la fanfic è sparita.
function failKind(p) {
  // le fanfic "solo per utenti registrati" portano alla pagina di accesso di AO3
  if (!p.has('dl.work.meta') && !p.has('li.work.blurb') && (p.has('#loginform') || /please log in|log in to view|registered users/i.test(p.text('body')))) return 'login';
  if (p.has('#header') && p.has('#main')) return 'notfound';
  return 'strange';
}
const loggedIn = async () => (await ao3Account()).loggedIn;

// La pagina di una fanfic: senza account, e con il tuo accesso se AO3 la mostra solo agli utenti registrati
async function workPage(workId) {
  const url = `${AO3}/works/${workId}?view_adult=true`;
  let p = await page(url), d = p.work(workId), auth = false;
  if (!d && failKind(p) === 'login' && await loggedIn()) { auth = true; p = await page(url, true); d = p.work(workId); }
  if (!d) throw new Error(failKind(p));
  return { p, d, auth };
}

// Dati attuali di una fanfic. Errori: 'HTTP 404' = eliminata, 'login', 'notfound', 'strange', o di rete
export async function workChapters(workId) {
  return (await workPage(workId)).d;
}

// Fino a 20 fanfic con una pagina sola: la ricerca di AO3 per numero, id:(1 OR 2 OR …). Dà gli stessi dati
// degli elenchi di AO3. Le fanfic che non trova (solo per chi ha l'accesso, nascoste, eliminate, o appena
// pubblicate) vanno guardate una per una con workChapters. Errore 'strange' se la ricerca non risponde.
export const BATCH = 20;
export const searchUrl = ids => `${AO3}/works/search?work_search%5Bquery%5D=${encodeURIComponent(`id:(${ids.join(' OR ')})`)}`;
export async function worksByIds(ids) {
  const p = await page(searchUrl(ids));
  // una pagina di risultati dice sempre quante ne ha trovate ("3 Found", "No results found")
  if (!/\d\s*Found|No results found/.test(p.text('#main'))) throw new Error('strange');
  return p.blurbs().map(li => p.blurb(li)).filter(b => b && ids.includes(b.workId)).map(b => ({ k: 'w', ...b }));
}

// Scarica il file HTML della fanfic (lo stesso del pulsante "Download" di AO3): { meta, file }
export async function downloadWork(workId) {
  const { p, d, auth } = await workPage(workId);
  const url = p.downloadUrl();
  if (!url) throw new Error('nodownload');
  const html = await fetchText(url, { auth });
  let name = `${workId}.html`;
  try { name = decodeURIComponent(new URL(url).pathname.split('/').pop()) || name; } catch { /* nome semplice */ }
  return { meta: d, file: new File([html], name, { type: 'text/html' }) };
}

// Dati attuali di una serie, con tutte le sue fanfic (pagina per pagina, con una pausa tra una e l'altra)
export async function seriesData(seriesId, pause = 3000, shouldStop = null) {
  const surl = `${AO3}/series/${seriesId}`;
  const works = [];
  let name = '', auth = false, done = null;
  for (let n = 1; n <= 15; n++) {
    if (shouldStop?.()) break;
    let p = await page(`${surl}?page=${n}`, auth);
    if (n === 1) {
      name = p.seriesName();
      const firstItems = p.blurbs();
      const missingLocked = !auth && name && (!firstItems.length || (!p.hasNextPage() && p.seriesWorksCount() > firstItems.length));
      if (((!name && failKind(p) === 'login') || missingLocked) && await loggedIn()) {
        auth = true; p = await page(`${surl}?page=1`, true); name = p.seriesName();
      }
      if (!name) throw new Error(failKind(p));
      done = p.seriesDone();   // l'autore l'ha segnata come completa su AO3? (null = non si sa)
    }
    const items = p.blurbs();
    items.forEach(li => { const b = p.blurb(li, name, surl, works.length + 1); if (b) works.push(b); });
    if (!items.length || !p.hasNextPage() || shouldStop?.()) break;
    for (let t0 = Date.now(); Date.now() - t0 < pause && !shouldStop?.();) await new Promise(r => setTimeout(r, Math.min(300, pause)));
  }
  return { k: 's', name, url: surl, works, done };
}

// Legge una fanfic o una serie da un link. Errori: 'login' (visibile solo con un account AO3), 'notfound', o di rete.
export async function readAo3(text) {
  const link = ao3Link(text);
  if (!link) throw new Error('no link');
  if (link.kind === 'w') return workChapters(link.id);
  // una serie: le stesse pagine del controllo aggiornamenti, con pause più brevi (la stai aspettando)
  const d = await seriesData(link.id, 800);
  if (!d.works.length) throw new Error('notfound');
  return d;
}

/* ---------- le tue liste di AO3 (serve l'accesso) ---------- */
// Il tuo nome utente su AO3 (dalla pagina principale, con il tuo accesso)
export async function ao3Username() {
  const acc = await ao3Account();
  if (acc.username) return acc.username;
  const doc = parse(await fetchText(`${AO3}/`, { auth: true }));
  const a = [...doc.querySelectorAll('#greeting a[href^="/users/"]')].map(x => x.getAttribute('href')).find(h => /^\/users\/[^/?]+$/.test(h) && h !== '/users/login');
  if (!a) throw new Error('login');
  const name = decodeURIComponent(a.split('/')[2]);
  ao3SetUsername(name);
  return name;
}
export const LISTS = {
  bookmarks: u => `${AO3}/users/${encodeURIComponent(u)}/bookmarks`,
  later: u => `${AO3}/users/${encodeURIComponent(u)}/readings?show=to-read`,
  history: u => `${AO3}/users/${encodeURIComponent(u)}/readings`,
  subscriptions: u => `${AO3}/users/${encodeURIComponent(u)}/subscriptions`
};
// Una pagina di una delle tue liste: { k: 'l', from, works, links, more }
export async function listPage(kind, n) {
  const base = LISTS[kind](await ao3Username());
  const p = await page(`${base}${base.includes('?') ? '&' : '?'}page=${n}`, true);
  if (failKind(p) === 'login' && !p.has('li.work.blurb') && !p.has('li.bookmark.blurb') && !p.has('dl.subscription')) throw new Error('login');
  const l = p.listPage();
  return { k: 'l', from: kind, works: l.works, links: l.links, more: p.hasNextPage() };
}
