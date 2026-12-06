// Solo nell'app Android: legge una fanfic o una serie direttamente dalla sua pagina di AO3.
// Restituisce gli stessi dati del segnalibro (k='w' per una fanfic, k='s' per una serie):
// la lettura della pagina è la stessa (ao3parse.js).
import { fetchText } from './native.js';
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

const page = async url => ao3Parse(new DOMParser().parseFromString(await fetchText(url), 'text/html'));

// Pagina senza i dati: solo per chi ha fatto l'accesso, nascosta, o una pagina strana
// (per esempio un controllo anti-robot): in quel caso non si dice che la fanfic è sparita.
function failKind(p) {
  // le fanfic "solo per utenti registrati" portano alla pagina di accesso di AO3
  if (!p.has('dl.work.meta') && !p.has('li.work.blurb') && (p.has('#loginform') || /please log in|log in to view|registered users/i.test(p.text('body')))) return 'login';
  if (p.has('#header') && p.has('#main')) return 'notfound';
  return 'strange';
}

// Dati attuali di una fanfic. Errori: 'HTTP 404' = eliminata, 'login', 'notfound', 'strange', o di rete
export async function workChapters(workId) {
  const p = await page(`${AO3}/works/${workId}?view_adult=true`);
  const d = p.work(workId);
  if (!d) throw new Error(failKind(p));
  return d;
}
// Dati attuali di una serie, con tutte le sue fanfic (pagina per pagina, con una pausa tra una e l'altra)
export async function seriesData(seriesId, pause = 3000) {
  const surl = `${AO3}/series/${seriesId}`;
  const works = [];
  let name = '';
  for (let n = 1; n <= 15; n++) {
    const p = await page(`${surl}?page=${n}`);
    if (n === 1) {
      name = p.seriesName();
      if (!name) throw new Error(failKind(p));
    }
    const items = p.blurbs();
    items.forEach(li => { const b = p.blurb(li, name, surl, works.length + 1); if (b) works.push(b); });
    if (!items.length || !p.hasNextPage()) break;
    await new Promise(r => setTimeout(r, pause));   // senza fretta: AO3 rallenta chi chiede troppe pagine
  }
  return { k: 's', name, url: surl, works };
}

// Legge una fanfic o una serie da un link. Errori: 'login' (visibile solo con un account AO3), 'notfound', o di rete.
export async function readAo3(text) {
  const link = ao3Link(text);
  if (!link) throw new Error('no link');
  if (link.kind === 'w') {
    const d = await workChapters(link.id);
    return d;
  }
  // una serie: le stesse pagine del controllo aggiornamenti, con pause più brevi (la stai aspettando)
  const d = await seriesData(link.id, 800);
  if (!d.works.length) throw new Error('notfound');
  return d;
}
