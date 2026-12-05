// Solo nell'app Android: legge una fanfic o una serie direttamente dalla sua pagina di AO3.
// Restituisce gli stessi dati del segnalibro (k='w' per una fanfic, k='s' per una serie).
import { fetchText } from './native.js';

const AO3 = 'https://archiveofourown.org';
const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
const Q = (s, r) => [...r.querySelectorAll(s)];
const A = (s, r) => Q(s, r).map(T).filter(Boolean);
const O = (s, r) => r.querySelector(s);
const AB = h => new URL(h, AO3).href;
const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const DT = s => { const m = String(s).match(/(\d{1,2})\s+(\w{3})\w*\s+(\d{4})/); if (!m) return String(s).trim(); const p = n => String(n).padStart(2, '0'); return `${m[3]}-${p(MON[m[2]] || 1)}-${p(+m[1])}`; };
const NUM = s => +String(s || '0').replace(/\D/g, '') || 0;
const CX = x => { x.complete = x.chaptersTotal !== '?' && x.chaptersDone >= +x.chaptersTotal; return x; };

// Il link di AO3 dentro il testo condiviso (a volte c'è anche il titolo)
export function ao3Link(text) {
  const s = String(text || '');
  const w = s.match(/archiveofourown\.org\/(?:collections\/[^/\s]+\/)?works\/(\d+)/);
  if (w) return { kind: 'w', id: w[1] };
  const se = s.match(/archiveofourown\.org\/series\/(\d+)/);
  if (se) return { kind: 's', id: se[1] };
  return null;
}

function parse(html) { return new DOMParser().parseFromString(html, 'text/html'); }

// Una fanfic negli elenchi di AO3 (serie, ricerche)
function blurb(li, sname, surl, idx) {
  const a = O('h4.heading a[href*="/works/"]', li);
  if (!a) return null;
  const id = (a.getAttribute('href').match(/works\/(\d+)/) || [])[1] || '';
  let ser = null;
  for (const x of Q(':scope ul.series li', li)) {
    const sa = O('a', x);
    if (sa && (!sname || T(sa) === sname) && !ser) ser = { name: T(sa), index: +T(O('strong', x)) || idx || 1, url: AB(sa.getAttribute('href')) };
  }
  if (sname && !ser) ser = { name: sname, index: idx || 1, url: surl };
  const ch = T(O('dd.chapters', li)).split('/');
  const r = O('span.rating', li), cat = O('span.category', li);
  return CX({
    title: T(a), authors: A('a[rel=author]', li), url: `${AO3}/works/${id}`, workId: id,
    rating: r ? (r.getAttribute('title') || T(r)) : '', warnings: A('li.warnings a.tag', li),
    categories: cat ? (cat.getAttribute('title') || '').split(/,\s*/).filter(c => c && c !== 'No category') : [],
    fandoms: A('h5.fandoms a.tag', li), relationships: A('li.relationships a.tag', li), characters: A('li.characters a.tag', li),
    freeform: A('li.freeforms a.tag', li), language: T(O('dd.language', li)), collections: [], series: ser,
    words: NUM(T(O('dd.words', li))), chaptersDone: +ch[0] || 1, chaptersTotal: (ch[1] || '1').trim(),
    updated: DT(T(O('p.datetime', li))), published: '', summaryText: T(O('blockquote.summary', li))
  });
}

// La pagina di una fanfic
function workPage(doc, id) {
  const meta = O('dl.work.meta', doc);
  if (!meta) return null;
  const st = c => T(O('dl.stats dd.' + c, doc));
  const ch = st('chapters').split('/');
  const pos = O('dd.series span.position', doc), pa = pos ? O('a', pos) : null;
  const d = {
    k: 'w', title: T(O('h2.title', doc)), authors: A('h3.byline a[rel=author]', doc), url: `${AO3}/works/${id}`, workId: id,
    rating: A('dd.rating a.tag', doc)[0] || '', warnings: A('dd.warning a.tag', doc), categories: A('dd.category a.tag', doc),
    fandoms: A('dd.fandom a.tag', doc), relationships: A('dd.relationship a.tag', doc), characters: A('dd.character a.tag', doc),
    freeform: A('dd.freeform a.tag', doc), language: T(O('dd.language', doc)), collections: A('dd.collections a', doc),
    series: pa ? { name: T(pa), index: +((T(pos).match(/Part\s+(\d+)/) || [])[1]) || 1, url: AB(pa.getAttribute('href')) } : null,
    words: NUM(st('words')), chaptersDone: +ch[0] || 1, chaptersTotal: (ch[1] || '1').trim(),
    published: st('published'), updated: st('status') || st('published'),
    summaryText: T(O('.preface .summary blockquote', doc) || O('.summary blockquote', doc))
  };
  if (!d.authors.length) d.authors = [T(O('h3.byline', doc))].filter(Boolean);
  return CX(d);
}

function loginNeeded(doc) {
  // le fanfic "solo per utenti registrati" portano alla pagina di accesso di AO3
  if (O('dl.work.meta', doc) || O('li.work.blurb', doc)) return false;
  return !!O('#loginform', doc) || /please log in|log in to view|registered users/i.test(T(doc.body));
}

// Legge una fanfic o una serie. Errori: 'login' (visibile solo con un account AO3), 'notfound', o di rete.
export async function readAo3(text) {
  const link = ao3Link(text);
  if (!link) throw new Error('no link');
  if (link.kind === 'w') {
    const doc = parse(await fetchText(`${AO3}/works/${link.id}?view_adult=true`));
    const d = workPage(doc, link.id);
    if (d) return d;
    if (loginNeeded(doc)) throw new Error('login');
    throw new Error('notfound');
  }
  const surl = `${AO3}/series/${link.id}`;
  const works = [];
  let name = '';
  for (let page = 1; page <= 15; page++) {
    const doc = parse(await fetchText(`${surl}?page=${page}`));
    if (page === 1) {
      name = T(O('h2.heading', doc));
      if (!name && loginNeeded(doc)) throw new Error('login');
    }
    const items = Q('li.work.blurb', doc);
    items.forEach(li => { const b = blurb(li, name, surl, works.length + 1); if (b) works.push(b); });
    if (!items.length || !O('ol.pagination li.next a[href]', doc)) break;
    await new Promise(r => setTimeout(r, 800));   // senza fretta: AO3 rallenta chi chiede troppe pagine
  }
  if (!works.length) throw new Error('notfound');
  return { k: 's', name, url: surl, works };
}

// Perché una pagina non ha i dati: solo per chi ha fatto l'accesso, nascosta, o una pagina strana
// (per esempio un controllo anti-robot): in quel caso non si dice che la fanfic è sparita.
function failKind(doc) {
  if (loginNeeded(doc)) return 'login';
  if (O('#header', doc) && O('#main', doc)) return 'notfound';
  return 'strange';
}
// Dati attuali di una fanfic (per il controllo degli aggiornamenti). Errori: 'HTTP 404' = eliminata
export async function workChapters(workId) {
  const doc = parse(await fetchText(`${AO3}/works/${workId}?view_adult=true`));
  const d = workPage(doc, workId);
  if (!d) throw new Error(failKind(doc));
  return d;
}
// Dati attuali di una serie, con tutte le sue fanfic
export async function seriesData(seriesId, pause = 3000) {
  const surl = `${AO3}/series/${seriesId}`;
  const works = [];
  let name = '';
  for (let page = 1; page <= 15; page++) {
    const doc = parse(await fetchText(`${surl}?page=${page}`));
    if (page === 1) {
      name = T(O('h2.heading', doc));
      if (!name) throw new Error(failKind(doc));
    }
    const items = Q('li.work.blurb', doc);
    items.forEach(li => { const b = blurb(li, name, surl, works.length + 1); if (b) works.push(b); });
    if (!items.length || !O('ol.pagination li.next a[href]', doc)) break;
    await new Promise(r => setTimeout(r, pause));
  }
  return { k: 's', name, url: surl, works };
}
