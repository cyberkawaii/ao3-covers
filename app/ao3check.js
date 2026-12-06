// Solo nell'app Android: controlla su AO3 tutta la libreria, piano piano.
// Fanfic: capitoli nuovi, dati aggiornati, eliminate o nascoste. Serie: fanfic nuove. Si può fermare.
// I dati della libreria arrivano da library.js: lib() = l'elenco attuale, save e importAo3 per salvare.
import { t, tr } from './i18n.js';
import { workChapters, seriesData, listPage } from './ao3read.js';

const $ = id => document.getElementById(id);
const PACE = 4000;          // una pagina ogni 4 secondi: AO3 non si accorge nemmeno di noi
let checking = null;
// pausa che finisce prima se tocchi "Ferma"
const sleep = async ms => { for (let t0 = Date.now(); Date.now() - t0 < ms && !checking?.stop;) await new Promise(r => setTimeout(r, 300)); };
export const isChecking = () => !!checking;
// only: un elenco di numeri di fanfic da controllare (le altre no, e niente serie)
export async function checkUpdates({ lib, save, importAo3, seriesNum, onDone, only = null }) {
  if (checking) return;
  const st = $('libImportStatus'), stop = $('libCheckStop');
  // Prima le serie: la pagina di una serie dice già come stanno tutte le sue fanfic, che così non si
  // chiedono una per una ad AO3. Poi le fanfic non complete e quelle salvate solo come link, poi le altre
  // (solo per sapere se ci sono ancora).
  const works = lib().filter(e => e.kind !== 'series' && e.workId && (!only || only.includes(e.workId)));
  const series = only ? [] : lib().filter(e => e.kind === 'series' && seriesNum(e.url));
  const todo = [
    ...series.map(e => ({ e, kind: 's' })),
    ...works.filter(e => e.complete === false || e.stub).map(e => ({ e, kind: 'w' })),
    ...works.filter(e => !(e.complete === false || e.stub)).map(e => ({ e, kind: 'w' }))
  ];
  if (!todo.length) { st.textContent = tr('There\'s nothing from AO3 to check in your library.'); return; }
  checking = { stop: false };
  stop.hidden = false;
  const res = { chapters: 0, newFics: 0, gone: [], login: 0, fails: 0 };
  const covered = new Set();   // fanfic già viste nella pagina della loro serie
  const need = x => x.kind === 's' || !covered.has(x.e.workId);
  let strange = 0, slowDowns = 0, halted = false, done = 0;
  const mark = async (e, gone) => {
    const now = lib().find(x => x.id === e.id);
    if (!now || (now.gone || '') === gone) return;
    if (gone) now.gone = gone; else delete now.gone;
    await save(now);
  };
  for (const [i, { e, kind }] of todo.entries()) {
    if (checking.stop) break;
    if (!need(todo[i])) continue;
    const remaining = todo.slice(i).filter(need).length;
    st.textContent = t('Checking AO3… {n} of {total} (about {min} min left). Keep the app open.', { n: done + 1, total: done + remaining, min: Math.ceil(remaining * PACE / 60000) });
    done++;
    try {
      if (kind === 'w') {
        const before = e.chaptersDone || 0, wasStub = e.stub;
        await importAo3(await workChapters(e.workId));
        const now = lib().find(x => x.id === e.id);
        if (now && !wasStub && (now.chaptersDone || 0) > before) res.chapters++;
        await mark(e, '');
      } else {
        const before = e.works?.length || 0;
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
      strange = 0; slowDowns = 0;
    } catch (err) {
      const m = String(err.message || '');
      if (/HTTP 404/.test(m) || m === 'notfound') { await mark(e, m === 'notfound' ? 'hidden' : 'deleted'); res.gone.push(e.title); }
      else if (m === 'login') { await mark(e, 'login'); res.login++; }
      else if (/slow down|HTTP 429/i.test(m)) {
        // AO3 chiede di rallentare: pausa lunga, poi si riprova la stessa fanfic (o ci si ferma)
        if (++slowDowns > 2) { st.textContent = tr('AO3 asked to slow down: I stopped. Try again later.'); halted = true; break; }
        st.textContent = tr('AO3 asked to slow down: I\'ll wait a minute and a half, then go on.');
        await sleep(90000); done--; todo.splice(i + 1, 0, { e, kind }); continue;
      } else {
        res.fails++;
        if (m === 'strange' && ++strange >= 4) { st.textContent = tr('AO3 isn\'t answering normally right now: I stopped. Try again later.'); halted = true; break; }
      }
    }
    await sleep(PACE);
  }
  const stopped = checking.stop;
  checking = null; stop.hidden = true;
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
  }
}