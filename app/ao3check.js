// Solo nell'app Android: controlla su AO3 tutta la libreria, piano piano.
// Fanfic: capitoli nuovi, dati aggiornati, eliminate o nascoste. Serie: fanfic nuove. Si può fermare.
// Per fare presto le fanfic si chiedono ad AO3 a gruppi di 20 (una pagina della ricerca di AO3): solo quelle
// che la ricerca non trova si guardano una per una. Mentre controlla, lo schermo resta acceso.
// I dati della libreria arrivano da library.js: lib() = l'elenco attuale, save e importAo3 per salvare.
import { t, tr } from './i18n.js';
import { workChapters, seriesData, listPage, worksByIds, BATCH } from './ao3read.js';
import { keepAwake } from './native.js';

const $ = id => document.getElementById(id);
const PACE = 4000;          // una pagina ogni 4 secondi: AO3 non si accorge nemmeno di noi
const PAGE_TIME = PACE + 2000;   // con il tempo che AO3 ci mette a rispondere (per dire quanto manca)
let checking = null;
// pausa che finisce prima se tocchi "Ferma"
const sleep = async ms => { for (let t0 = Date.now(); Date.now() - t0 < ms && !checking?.stop;) await new Promise(r => setTimeout(r, 300)); };
export const isChecking = () => !!checking;
// only: un elenco di numeri di fanfic da controllare (le altre no, e niente serie)
export async function checkUpdates({ lib, save, importAo3, seriesNum, onDone, only = null }) {
  if (checking) return;
  if (!Array.isArray(only)) only = null;   // per esempio il tocco di un pulsante: vuol dire tutta la libreria
  const st = $('libImportStatus'), stop = $('libCheckStop');
  // Prima le serie: la pagina di una serie dice già come stanno tutte le sue fanfic, che così non si
  // chiedono ad AO3 un'altra volta. Poi le fanfic non complete e quelle salvate solo come link, poi le altre
  // (per avere i dati aggiornati e sapere se ci sono ancora).
  const works = lib().filter(e => e.kind !== 'series' && e.workId && (!only || only.includes(e.workId)));
  const series = only ? [] : lib().filter(e => e.kind === 'series' && seriesNum(e.url));
  const wip = e => e.complete === false || e.stub;
  const queue = [...works.filter(wip), ...works.filter(e => !wip(e))];
  if (!series.length && !queue.length) { st.textContent = tr('There\'s nothing from AO3 to check in your library.'); return; }
  checking = { stop: false };
  stop.hidden = false;
  keepAwake(true);
  const res = { chapters: 0, newFics: 0, gone: [], login: 0, fails: 0 };
  const covered = new Set();   // fanfic già viste nella pagina della loro serie
  const singles = [];          // fanfic da guardare una per una (la ricerca non le ha trovate)
  let si = 0, wi = 0, again = null, useSearch = true, searchFails = 0;
  let bad = 0, slowDowns = 0, halted = false, stopped = false;
  const mark = async (e, gone) => {
    const now = lib().find(x => x.id === e.id);
    if (!now || (now.gone || '') === gone) return;
    if (gone) now.gone = gone; else delete now.gone;
    await save(now);
  };
  // una fanfic con i dati appena letti da AO3
  const update = async (e, d) => {
    const old = lib().find(x => x.id === e.id) || e, before = old.chaptersDone || 0, wasStub = old.stub;
    await importAo3(d);
    const now = lib().find(x => x.id === e.id);
    if (now && !wasStub && (now.chaptersDone || 0) > before) res.chapters++;
    await mark(e, '');
  };
  // il prossimo passo: una serie, una fanfic da sola, o un gruppo di fanfic
  const next = () => {
    if (si < series.length) return { kind: 's', e: series[si++] };
    if (singles.length) return { kind: 'w', e: singles.shift() };
    const batch = [];
    while (wi < queue.length && batch.length < (useSearch ? BATCH : 1)) { const e = queue[wi++]; if (!covered.has(e.workId)) batch.push(e); }
    if (!batch.length) return null;
    return useSearch ? { kind: 'b', batch } : { kind: 'w', e: batch[0] };
  };
  const pagesLeft = () => series.length - si + singles.length
    + Math.ceil(queue.slice(wi).filter(e => !covered.has(e.workId)).length / (useSearch ? BATCH : 1));
  const total = series.length + queue.length;
  try {
    for (let step; !checking.stop && (step = again || next());) {
      again = null;
      st.textContent = t('Checking AO3… {n} of {total} (about {min} min left). Keep the app open.',
        { n: Math.min(total, si + wi - singles.length), total, min: Math.ceil((pagesLeft() + 1) * PAGE_TIME / 60000) });
      try {
        if (step.kind === 'b') {
          let found = null;
          try { found = await worksByIds(step.batch.map(e => e.workId)); searchFails = 0; }
          catch (err) {
            if (/slow down|HTTP 429/i.test(String(err.message || ''))) throw err;
            // la ricerca di AO3 non risponde: queste si guardano una per una (dopo due volte, anche tutte le altre)
            singles.push(...step.batch);
            if (++searchFails >= 2) useSearch = false;
            if (++bad >= 4) { st.textContent = tr('AO3 isn\'t answering normally right now: I stopped. Try again later.'); halted = true; break; }
            await sleep(PACE);
            continue;
          }
          const byId = new Map(found.map(d => [d.workId, d]));
          for (const e of step.batch) {
            const d = byId.get(e.workId), old = lib().find(x => x.id === e.id) || e;
            if (!d) { singles.push(e); continue; }
            // la ricerca di AO3 a volte è indietro di qualche minuto: dati più vecchi dei tuoi non si usano
            if (!old.stub && d.chaptersDone < (old.chaptersDone || 0)) { await mark(e, ''); continue; }
            if (!d.authors.length && old.authors?.length) d.authors = old.authors;   // fanfic anonime
            try { await update(e, d); } catch { res.fails++; }
          }
        } else if (step.kind === 'w') {
          await update(step.e, await workChapters(step.e.workId));
        } else {
          const e = step.e, before = e.works?.length || 0;
          const chBefore = new Map(lib().filter(x => x.workId && !x.stub).map(x => [x.workId, x.chaptersDone || 0]));
          const data = await seriesData(seriesNum(e.url));
          const r = await importAo3(data);
          const now = lib().find(x => x.id === r.id);
          if (now && !e.stub && (now.works?.length || 0) > before) res.newFics++;
          await mark(now || e, '');
          for (const w of data.works) {
            if (!w.workId) continue;
            covered.add(w.workId);
            const le = lib().find(x => x.workId === w.workId && x.kind !== 'series');
            if (!le) continue;
            if (chBefore.has(w.workId) && (le.chaptersDone || 0) > chBefore.get(w.workId)) res.chapters++;
            await mark(le, '');
          }
        }
        bad = 0; slowDowns = 0;
      } catch (err) {
        const m = String(err.message || ''), e = step.e;
        if (/slow down|HTTP 429/i.test(m)) {
          // AO3 chiede di rallentare: pausa lunga, poi si riprova lo stesso passo (o ci si ferma)
          if (++slowDowns > 2) { st.textContent = tr('AO3 asked to slow down: I stopped. Try again later.'); halted = true; break; }
          st.textContent = tr('AO3 asked to slow down: I\'ll wait a minute and a half, then go on.');
          await sleep(90000); again = step; continue;
        }
        if (e && (/HTTP 404/.test(m) || m === 'notfound')) { await mark(e, m === 'notfound' ? 'hidden' : 'deleted'); res.gone.push(e.title); bad = 0; }
        else if (e && m === 'login') { await mark(e, 'login'); res.login++; bad = 0; }
        else {
          res.fails += step.batch ? step.batch.length : 1;
          // senza rete, o con AO3 che non risponde, non si va avanti per ore: ci si ferma subito
          if (++bad >= 4) { st.textContent = tr('AO3 isn\'t answering normally right now: I stopped. Try again later.'); halted = true; break; }
        }
      }
      await sleep(PACE);
    }
  } catch (err) {
    console.warn('check failed', err);
    st.textContent = tr('AO3 isn\'t answering normally right now: I stopped. Try again later.');
    halted = true;
  } finally {
    stopped = !!checking?.stop;
    checking = null; stop.hidden = true;
    keepAwake(false);
  }
  if (!halted) {
    const parts = [];
    parts.push(res.chapters ? t('{n} fics have new chapters: they are marked “new chapters”.', { n: res.chapters }) : tr('No new chapters.'));
    if (res.newFics) parts.push(t('{n} series have new fics.', { n: res.newFics }));
    if (res.gone.length) parts.push(t('{n} are no longer on AO3 (deleted or hidden): {list}.', { n: res.gone.length, list: res.gone.slice(0, 5).join(', ') + (res.gone.length > 5 ? '…' : '') }));
    if (res.login) parts.push(t('{n} are visible only to people logged in to AO3.', { n: res.login }));
    if (res.fails) parts.push(t('{n} couldn\'t be checked: try again later.', { n: res.fails }));
    st.textContent = (stopped ? tr('Check stopped.') + ' ' : '') + parts.join(' ');
  }
  await onDone(res, halted);
}
// "Ferma il controllo"
export const stopCheck = () => { if (checking) checking.stop = true; };

// Le tue liste di AO3, pagina per pagina, con il tuo accesso (segnalibri, da leggere, cronologia, abbonamenti).
// onPage(d) riceve ogni pagina come { k: 'l', from, works, links } e la mette in libreria.
export async function importPages(kind, onPage, maxPages = 150) {
  if (checking) return;
  const st = $('libImportStatus'), stop = $('libCheckStop');
  checking = { stop: false };
  stop.textContent = 'Stop the import'; stop.hidden = false;
  keepAwake(true);
  let pages = 0, slowDowns = 0;
  try {
    for (let n = 1; n <= maxPages && !checking.stop; n++) {
      st.textContent = t('Importing from AO3… page {n}. Keep the app open.', { n });
      let d;
      try { d = await listPage(kind, n); }
      catch (err) {
        const m = String(err.message || '');
        if (/slow down|HTTP 429/i.test(m) && ++slowDowns <= 2) {
          st.textContent = tr('AO3 asked to slow down: I\'ll wait a minute and a half, then go on.');
          await sleep(90000); n--; continue;
        }
        st.textContent = m === 'login' ? tr('AO3 logged you out: log in again from the Library tools (the three dots).')
          : tr('AO3 isn\'t answering normally right now: I stopped. Try again later.');
        return;
      }
      await onPage(d);
      pages = n; slowDowns = 0;
      if (!d.more) break;
      await sleep(PACE);
    }
    st.textContent = (checking.stop ? tr('Import stopped.') + ' ' : '') + t('{n} pages read from AO3.', { n: pages });
  } finally {
    checking = null; stop.hidden = true; stop.textContent = 'Stop the check';
    keepAwake(false);
  }
}