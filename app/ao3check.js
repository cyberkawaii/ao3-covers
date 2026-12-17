// Solo nell'app Android: controlla su AO3 tutta la libreria, piano piano.
// Fanfic: capitoli nuovi, dati aggiornati, eliminate o nascoste. Serie: fanfic nuove. Si può fermare.
// Per fare presto le fanfic si chiedono ad AO3 a gruppi di 20 (una pagina della ricerca di AO3): solo quelle
// che la ricerca non trova si guardano una per una. Mentre controlla, lo schermo resta acceso.
// Se AO3 chiede di rallentare si aspetta quanto dice AO3 e si va più piano; se ci si ferma prima della fine,
// il controllo dopo riparte da dove era rimasto (since: le fanfic controllate da allora si saltano).
// I dati della libreria arrivano da library.js: lib() = l'elenco attuale, save e importAo3 per salvare.
import { t, tr } from './i18n.js';
import { workChapters, seriesData, listPage, worksByIds, BATCH } from './ao3read.js';
import { keepAwake } from './native.js';

const $ = id => document.getElementById(id);
// pace: pausa tra una pagina e l'altra (AO3 limita le pagine per telefono, la ricerca ancora di più);
// second: un secondo delle attese. Le prove automatiche li accorciano.
export const timing = { pace: 6000, second: 1000 };
const ANSWER = 2000;        // più o meno il tempo che AO3 ci mette a rispondere (per dire quanto manca)
let checking = null;
// pausa che finisce prima se tocchi "Ferma"
const sleep = async ms => { for (let t0 = Date.now(); Date.now() - t0 < ms && !checking?.stop;) await new Promise(r => setTimeout(r, 300)); };
export const isChecking = () => !!checking;
// AO3 chiede di rallentare (errore 429): si aspetta quanto dice AO3 (se non lo dice, 1 minuto e mezzo, poi 3,
// poi 5), con il conto alla rovescia. false = meglio fermarsi (troppe volte di fila, o un'attesa troppo lunga).
async function waitForAo3(err, n, st) {
  const ask = +err.retryAfter || 0;
  if (n > 3 || ask > 600) return false;
  const secs = ask ? Math.max(ask, 30) + 5 : [90, 180, 300][n - 1];
  for (let end = Date.now() + secs * timing.second; Date.now() < end && !checking?.stop;) {
    const left = Math.ceil((end - Date.now()) / timing.second);
    st.textContent = t('AO3 asked to slow down: I\'ll go on in {time}. Keep the app open.', { time: Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') });
    await new Promise(r => setTimeout(r, Math.min(timing.second, 1000)));
  }
  return !checking?.stop;
}
// only: un elenco di numeri di fanfic da controllare (le altre no, e niente serie)
// since: si salta quello che è già stato controllato da allora (il controllo di prima si era fermato a metà)
export async function checkUpdates({ lib, save, importAo3, seriesNum, onDone, only = null, since = 0 }) {
  if (checking) return;
  if (!Array.isArray(only)) only = null;   // per esempio il tocco di un pulsante: vuol dire tutta la libreria
  const st = $('libImportStatus'), stop = $('libCheckStop');
  // Prima le serie: la pagina di una serie dice già come stanno tutte le sue fanfic, che così non si
  // chiedono ad AO3 un'altra volta. Poi le fanfic non complete e quelle salvate solo come link, poi le altre
  // (per avere i dati aggiornati e sapere se ci sono ancora).
  // Solo quello che l'autore non ha ancora finito (e le voci salvate solo come link, che non hanno ancora i dati):
  // le fanfic e le serie complete non cambiano più, e chiederle ad AO3 renderebbe il controllo lunghissimo.
  const wip = e => e.complete === false || e.stub;
  const allWorks = lib().filter(e => e.kind !== 'series' && e.workId && (only ? only.includes(e.workId) : wip(e)));
  // una serie: finché l'autore non la segna come completa su AO3 possono arrivare fanfic nuove
  const allSeries = only ? [] : lib().filter(e => e.kind === 'series' && seriesNum(e.url) && (e.stub || e.seriesDone !== true));
  if (!allSeries.length && !allWorks.length) {
    const hasAo3 = lib().some(e => e.workId || seriesNum(e.url));
    st.textContent = hasAo3 ? tr('All your fics are complete: nothing to check.') : tr('There\'s nothing from AO3 to check in your library.');
    if (hasAo3 && !only) await onDone({ chapters: 0, newFics: 0, gone: [], login: 0, fails: 0 }, false, false);
    return;
  }
  const todo = e => !(since && e.checked >= since);
  const works = allWorks.filter(todo), series = allSeries.filter(todo);
  const queue = [...works.filter(wip), ...works.filter(e => !wip(e))];

  checking = { stop: false };
  stop.hidden = false;
  keepAwake(true);
  const res = { chapters: 0, newFics: 0, gone: [], login: 0, fails: 0 };
  const covered = new Set();   // fanfic già viste nella pagina della loro serie
  const singles = [];          // fanfic da guardare una per una (la ricerca non le ha trovate)
  let si = 0, wi = 0, done = 0, again = null, useSearch = true, searchFails = 0;
  let bad = 0, slowDowns = 0, halted = false, stopped = false, pace = timing.pace;
  // controllata: si segna quando (per ripartire da qui se ci si ferma) e se non è più su AO3
  const mark = async (e, gone) => {
    const now = lib().find(x => x.id === e.id);
    if (!now) return;
    if (gone) now.gone = gone; else delete now.gone;
    now.checked = Date.now();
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
        { n: Math.min(total, done + 1), total, min: Math.ceil((pagesLeft() + 1) * (pace + ANSWER) / 60000) });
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
            await sleep(pace);
            continue;
          }
          const byId = new Map(found.map(d => [d.workId, d]));
          for (const e of step.batch) {
            const d = byId.get(e.workId), old = lib().find(x => x.id === e.id) || e;
            if (!d) { singles.push(e); continue; }
            done++;
            // la ricerca di AO3 a volte è indietro di qualche minuto: dati più vecchi dei tuoi non si usano
            if (!old.stub && d.chaptersDone < (old.chaptersDone || 0)) { await mark(e, ''); continue; }
            if (!d.authors.length && old.authors?.length) d.authors = old.authors;   // fanfic anonime
            try { await update(e, d); } catch { res.fails++; }
          }
        } else if (step.kind === 'w') {
          await update(step.e, await workChapters(step.e.workId));
          done++;
        } else {
          const e = step.e, before = e.works?.length || 0;
          const chBefore = new Map(lib().filter(x => x.workId && !x.stub).map(x => [x.workId, x.chaptersDone || 0]));
          const data = await seriesData(seriesNum(e.url), pace, () => checking?.stop);
          if (checking.stop) break;
          const r = await importAo3(data);
          const now = lib().find(x => x.id === r.id);
          if (now && !e.stub && (now.works?.length || 0) > before) res.newFics++;
          await mark(now || e, '');
          done++;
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
          // AO3 chiede di rallentare: si aspetta, poi si riprova lo stesso passo andando più piano (o ci si ferma)
          pace = Math.min(pace * 2, 30 * timing.second);
          if (await waitForAo3(err, ++slowDowns, st)) { again = step; continue; }
          if (!checking.stop) { st.textContent = tr('AO3 asked to slow down: I stopped. Try again later.'); halted = true; }
          break;
        }
        if (e && (/HTTP 404/.test(m) || m === 'notfound')) { await mark(e, m === 'notfound' ? 'hidden' : 'deleted'); res.gone.push(e.title); done++; bad = 0; }
        else if (e && m === 'login') { await mark(e, 'login'); res.login++; done++; bad = 0; }
        else {
          res.fails += step.batch ? step.batch.length : 1;
          done += step.batch ? step.batch.length : 1;
          // senza rete, o con AO3 che non risponde, non si va avanti per ore: ci si ferma subito
          if (++bad >= 4) { st.textContent = tr('AO3 isn\'t answering normally right now: I stopped. Try again later.'); halted = true; break; }
        }
      }
      await sleep(pace);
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
  if ((halted || stopped) && !only) st.textContent += ' ' + tr('Next time I\'ll go on from where I stopped.');
  await onDone(res, halted, stopped);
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
        if (/slow down|HTTP 429/i.test(m)) {
          if (await waitForAo3(err, ++slowDowns, st)) { n--; continue; }
          if (checking.stop) break;
          st.textContent = tr('AO3 asked to slow down: I stopped. Try again later.');
          return;
        }
        st.textContent = m === 'login' ? tr('AO3 logged you out: log in again from the Library tools (the three dots).')
          : tr('AO3 isn\'t answering normally right now: I stopped. Try again later.');
        return;
      }
      await onPage(d);
      pages = n; slowDowns = 0;
      if (!d.more) break;
      await sleep(timing.pace);
    }
    st.textContent = (checking.stop ? tr('Import stopped.') + ' ' : '') + t('{n} pages read from AO3.', { n: pages });
  } finally {
    checking = null; stop.hidden = true; stop.textContent = 'Stop the check';
    keepAwake(false);
  }
}