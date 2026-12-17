// Libreria di lettura: ogni fanfic aperta nell'app, con tutti i suoi tag di AO3, stato, voto, note e capitolo.
// Tutto resta sul telefono (IndexedDB, chiavi "lib:…"), ed entra nella copia di sicurezza.
import * as store from './store.js';
import { readBook, isEpubFile, libraryInfo, absAo3, RATINGS, ratingShort, MOST_EXPLICIT_FIRST } from './epub.js';
import { t, tr } from './i18n.js';
import { isNative, saveOrDownload, readClipboard, writeClipboard, shareText, ao3Account, ao3Login, ao3Logout } from './native.js';
import { ao3Link, readAo3 } from './ao3read.js';
import { checkUpdates, stopCheck, isChecking as checking, importPages } from './ao3check.js';
import { h } from './dom.js';
import { drawStats, top } from './stats.js';

const $ = id => document.getElementById(id);
const KEY = 'lib:';
export const STATUSES = ['For Later', 'Reading', 'Completed', 'Re-reading', 'On Hold', 'DNF', 'Lost'];
const TAG_GROUPS = [
  ['rating', 'Rating'], ['warnings', 'Archive Warnings'], ['categories', 'Categories'], ['fandoms', 'Fandoms'],
  ['relationships', 'Relationships'], ['characters', 'Characters'], ['freeform', 'Additional Tags'],
  ['language', 'Language'], ['collections', 'Collections']
];
const TAG_FIELDS = TAG_GROUPS.map(g => g[0]);

let lib = [];            // tutte le fanfic salvate
let lists = [];          // categorie create dall'utente
// filtri della libreria (lunghezza, solo complete, rating, in coda ma non iniziate) e preferenze della scelta a caso
const FILTERS0 = { len: '', complete: false, ratings: [], notStarted: false };
const RANDOM0 = { time: '', complete: false, ship: '' };
const LIST_STEP = 100;
const ui = { status: 'All', tags: [], q: '', sort: 'added', open: null, stats: false, hide: [], random: null, sel: null, selPanel: '', selMsg: '', f: { ...FILTERS0 }, rnd: { ...RANDOM0 }, limit: LIST_STEP };
let readDays = [];       // giorni in cui hai letto (per le statistiche): ['2026-12-06', …]
let lastCheck = 0;       // ultimo controllo degli aggiornamenti su AO3

/* ---------- dati ---------- */
export const libId = (meta, fileName) => meta.workId ? 'w' + meta.workId : 'f:' + (fileName || meta.title);
const asList = v => Array.isArray(v) ? v : v ? [v] : [];
// Le tue scelte per una voce nuova: stato, stelle, note, capitolo, coda, data e miniatura
const yourDefaults = () => ({ status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: Date.now(), thumb: '' });
const tagsOf = e => TAG_FIELDS.flatMap(f => asList(e[f]));

export async function saveToLibrary(meta, fileName, extra = {}) {
  const id = libId(meta, fileName);
  let old = null;
  try { old = await store.get('kv', KEY + id); } catch { return id; }
  if (meta.stub && old) return id;   // un link senza dati non cancella i dati che ci sono già
  const info = {
    id, title: meta.title, authors: meta.authors || [], url: absAo3(meta.url), workId: meta.workId || '',
    rating: meta.rating || '', ratingShort: meta.ratingShort || '',
    warnings: meta.warnings || [], categories: meta.categories || [], fandoms: meta.fandoms || [],
    relationships: meta.relationships || [], characters: meta.characters || [], freeform: meta.freeform || [],
    language: meta.language || '', collections: meta.collections || [],
    series: meta.series ? { name: meta.series.name, index: meta.series.index, url: absAo3(meta.series.url) } : null,
    words: meta.words || 0, chaptersDone: meta.chaptersDone || 1, chaptersTotal: meta.chaptersTotal || '1',
    complete: meta.complete !== false, published: meta.published || '', updated: meta.updated || '',
    summary: meta.summaryText || '', stub: !!meta.stub
  };
  let e;
  if (old) {
    // Un EPUB senza prefazione di AO3 ha pochi dati: non cancellare quelli che c'erano già
    if (!tagsOf(info).length && tagsOf(old).length) for (const f of [...TAG_FIELDS, 'summary', 'words', 'url']) info[f] = old[f];
    // dati che alcune pagine non hanno (es. la pagina di avviso di AO3): restano quelli di prima
    for (const f of ['published', 'summary', 'collections', 'categories', 'language']) if (isEmpty(info[f]) && !isEmpty(old[f])) info[f] = old[f];
    e = { ...old, ...info };
    if (!old.stub && (meta.chaptersDone || 0) > (old.chaptersDone || 0)) {
      e.newChapters = true;
      if (old.epub) e.epubStale = true;   // c'è un EPUB fatto con l'app: va aggiornato
    }
  } else {
    e = { ...info, ...yourDefaults() };
    if (!lib.length) navigator.storage?.persist?.().catch(() => {});   // la libreria non va cancellata se manca spazio
  }
  Object.assign(e, extra);
  e.seen = Date.now();
  await save(e);
  updateCount();
  return id;
}

// Un libro che contiene una serie intera: una voce per la serie, che elenca le sue fanfic,
// e una voce per ogni fanfic (trovabile con la ricerca e con i tag)
// Una serie si riconosce dal suo numero su AO3 (due serie possono chiamarsi uguali, es. "Drabbles");
// solo se il link manca (vecchi libri-serie) si usa il nome
export const seriesNum = url => { const l = ao3Link(url); return l?.kind === 's' ? l.id : ''; };
const seriesKey = (url, name) => { const n = seriesNum(url); return n ? 's:' + n : 's:' + name; };

export async function saveSeries(series, metas, thumbSrc) {
  const id = seriesKey(series.url, series.name);
  const parts = [];
  for (const m of metas) parts.push({ id: await saveToLibrary(m, null, { partOf: id }), m });
  let old = null;
  try { old = await store.get('kv', KEY + id); } catch { /* memoria non disponibile */ }
  const uniq = f => [...new Set(metas.flatMap(m => asList(m[f])))];
  const info = {
    id, kind: 'series', title: series.name, url: series.url || old?.url || '',
    authors: uniq('authors'), workId: '',
    rating: MOST_EXPLICIT_FIRST.find(r => metas.some(m => m.rating === r)) || old?.rating || '',
    words: metas.length ? metas.reduce((s, m) => s + (m.words || 0), 0) : (old?.words || 0),
    complete: metas.length ? metas.every(m => m.complete !== false) : (old?.complete ?? true),
    chaptersDone: metas.length || old?.chaptersDone || 0, chaptersTotal: String(metas.length || old?.chaptersDone || 0),
    updated: metas.map(m => m.updated || '').sort().pop() || old?.updated || '',
    summary: '', series: null, stub: false,
    works: metas.length ? parts.map(({ id: pid, m }) => ({
      id: pid, title: m.title, index: m.series?.index ?? null, authors: m.authors || [], url: m.url || '',
      words: m.words || 0, chaptersDone: m.chaptersDone || 1, chaptersTotal: m.chaptersTotal || '1', complete: m.complete !== false
    })) : (old?.works || [])
  };
  info.ratingShort = ratingShort(info.rating);
  // la serie è segnata come completa dall'autore su AO3 (true/false; se non si sa resta quello di prima)
  info.seriesDone = typeof series.done === 'boolean' ? series.done : (old?.seriesDone ?? null);
  for (const f of TAG_FIELDS) if (f !== 'rating') info[f] = f === 'language' ? (metas[0]?.language || old?.language || '') : (metas.length ? uniq(f) : (old?.[f] || []));
  const e = old ? { ...old, ...info } : { ...info, ...yourDefaults() };
  if (old && !old.stub && metas.length > (old.works?.length || 0)) e.newChapters = true;
  await save(e);
  await absorbSeriesCopies(id);
  if (thumbSrc) await setThumb([id, ...parts.map(p => p.id)], thumbSrc, true);
  updateCount();
  return id;
}
// Altre voci della stessa serie (salvata solo come link, o da un libro-serie senza link):
// diventano una sola, con il tuo stato, le stelle, le note e le liste di tutte
async function absorbSeriesCopies(id) {
  const e = lib.find(x => x.id === id), num = seriesNum(e?.url);
  if (!e || !num) return;
  const ids = new Set((e.works || []).map(w => w.id));
  for (const x of lib.filter(x => x.kind === 'series' && x.id !== id)) {
    const xn = seriesNum(x.url);
    if (xn === num || (!xn && x.title === e.title && (x.works || []).some(w => ids.has(w.id)))) {
      await mergeEntries(lib.find(y => y.id === id), x, true);
    }
  }
}

// Aggiunge alla libreria i dati di un file già letto (EPUB fatti con l'app o scaricati da AO3, HTML di AO3)
export async function addBook(book, info) {
  let thumb = null;
  if (info?.coverBlob) { try { thumb = await createImageBitmap(info.coverBlob); } catch { /* copertina non leggibile */ } }
  if (info && info.works.length > 1) return saveSeries(info.series, info.works, thumb);
  const meta = info ? { ...book.meta, ...info.works[0] } : book.meta;
  const id = await saveToLibrary(meta, book.fileName);
  if (thumb) await setThumb([id], thumb);
  return id;
}

// Miniatura della copertina (da un canvas o da un'immagine)
export async function setThumb(ids, canvas, onlyMissing = false) {
  const c = document.createElement('canvas'); c.width = 160; c.height = 240;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 240);
  x.drawImage(canvas, 0, 0, 160, 240);
  const thumb = c.toDataURL('image/jpeg', 0.8);
  for (const [i, id] of ids.entries()) {
    if (onlyMissing && i > 0 && lib.find(x => x.id === id)?.thumb) continue;
    const e = lib.find(x => x.id === id) || await store.get('kv', KEY + id).catch(() => null);
    if (!e) continue;
    e.thumb = thumb;
    await save(e);
  }
}

async function save(e) {
  await store.put('kv', KEY + e.id, e).catch(err => {
    // non si ferma niente, ma lo dice: altrimenti sembrerebbe salvato
    const st = $('libImportStatus');
    if (st) st.textContent = tr('Couldn\'t save in the app\'s memory (is the phone full?). Your last change may be lost: free some space, then try again.');
    console.warn('save failed', err);
  });
  const i = lib.findIndex(x => x.id === e.id);
  if (i >= 0) lib[i] = e; else lib.push(e);
  idCache.arr = null;   // l'elenco rapido va rifatto
  changed();
}
// Chi vuole sapere quando la libreria cambia (per esempio l'elenco delle fanfic da guardare ad app chiusa)
let changeHook = null, changeTimer = null;
export const onLibraryChange = fn => { changeHook = fn; };
const changed = () => { if (!changeHook) return; clearTimeout(changeTimer); changeTimer = setTimeout(() => changeHook(lib), 2000); };
// Le fanfic non complete da guardare ad app chiusa: [{ id, ch, title }]
export const watchList = () => lib.filter(e => e.kind !== 'series' && e.workId && e.complete === false && !e.gone && !e.stub)
  .map(e => ({ id: e.workId, ch: e.chaptersDone || 0, title: e.title }));
// La libreria si legge dalla memoria una volta (all'avvio), non a ogni apertura della scheda: dopo, le
// modifiche passano tutte da save(). Si rilegge dopo un ripristino del backup, e quando torni all'app
// (in un'altra finestra del sito potresti aver cambiato qualcosa).
let loaded = false;
const ensureLoaded = () => loaded ? Promise.resolve() : load();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') loaded = false; });
async function load() {
  loaded = true;
  try {
    const kv = await store.all('kv');
    lib = kv.filter(([k]) => typeof k === 'string' && k.startsWith(KEY)).map(([, v]) => v);
    lists = kv.find(([k]) => k === 'libLists')?.[1] || [];
    ui.hide = kv.find(([k]) => k === 'libHide')?.[1] || [];
    ui.f = { ...FILTERS0, ...(kv.find(([k]) => k === 'libFilters')?.[1] || {}) };
    ui.rnd = { ...RANDOM0, ...(kv.find(([k]) => k === 'libRandom')?.[1] || {}) };
    readDays = kv.find(([k]) => k === 'readDays')?.[1] || [];
    lastCheck = kv.find(([k]) => k === 'lastCheck')?.[1] || 0;
  } catch { lib = []; lists = []; }
  // Prima le liste erano uno stato: chi era in una lista ora ci resta, e torna "For Later" come stato
  for (const e of lib) if (lists.includes(e.status)) {
    e.lists = [...new Set([...(e.lists || []), e.status])];
    e.status = 'For Later';
    await save(e);
  }
  // Prima le serie si riconoscevano dal nome: ora dal numero su AO3 (le voci "solo link" comprese)
  for (const e of lib.filter(x => x.kind === 'series')) {
    const id = seriesKey(e.url, e.title);
    if (id === e.id || !seriesNum(e.url) || !lib.includes(e)) continue;
    const there = lib.find(x => x.id === id);
    if (!there) { await rekey(e, id); continue; }
    // la stessa serie due volte: resta quella con i dati completi, con le scelte di tutte e due
    const full = there.stub && !e.stub ? e : there;
    const m = await mergeEntries(full, full === e ? there : e, true);
    if (m.id !== id) await rekey(m, id);
  }
  updateCount();
}
// rilegge la libreria dalla memoria (usata anche dalla pagina di prove)
export const reloadLibrary = () => load();
// per la pagina di prove: l'elenco attuale e il salvataggio di una voce
export const libraryEntries = () => lib;
export const saveEntry = e => save(e);
const inList = (e, name) => (e.lists || []).includes(name);
const saveLists = () => store.put('kv', 'libLists', lists).catch(() => {});
// Elenco rapido delle chiavi della libreria (rifatto solo quando la libreria cambia), per non
// confrontare ogni fanfic con tutte le altre
let idCache = { arr: null, n: -1, map: new Map() };
const byId = () => {
  if (idCache.arr !== lib || idCache.n !== lib.length) idCache = { arr: lib, n: lib.length, map: new Map(lib.map(x => [x.id, x])) };
  return idCache.map;
};
const findById = id => id ? byId().get(id) : undefined;
// una fanfic dentro un libro-serie che è in libreria (nell'elenco "Tutte" conta una volta sola, come serie)
const inBook = e => !!e.partOf && byId().has(e.partOf);
function updateCount() {
  const el = $('tabLibN');
  // come "Tutte": le fanfic dentro un libro-serie contano una volta sola
  const n = lib.filter(e => !inBook(e)).length;
  if (el) el.textContent = n ? (n > 999 ? '999+' : String(n)) : '';
}

/* ---------- piccoli aiuti per il DOM ---------- */
const wordsTxt = n => n >= 1000 ? (n / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k words' : n + ' words';
function ago(date) {
  const d = Math.floor((Date.now() - new Date(date + 'T00:00:00').getTime()) / 86400000);
  if (!(d >= 0)) return '';
  if (d < 1) return 'today';
  if (d < 60) return d === 1 ? 'yesterday' : `${d} days ago`;
  const mo = Math.round(d / 30.4);
  return mo < 24 ? `${mo} months ago` : `${Math.floor(d / 365)} years ago`;
}
const starsTxt = n => n ? '★'.repeat(n) : '';
function chipRow(box, items, current, onPick) {
  box.innerHTML = '';
  for (const it of items) {
    const props = { 'aria-pressed': String(it.id === current), onclick: () => onPick(it.id) };
    if (it.own) props.translate = 'no';   // nomi scelti da te: non si traducono
    box.append(h('button', props, it.name));
  }
}
const ao3Btn = (url, label = 'AO3') => url ? h('a', { class: 'btn ao3', href: url, target: '_blank', rel: 'noopener', title: 'Open on AO3' }, label) : null;
function thumbEl(e, cls = '') {
  if (e.thumb) return h('img', { src: e.thumb, alt: '', class: cls });
  return h('div', { class: 'ph ' + cls }, (e.title || '?').slice(0, 1).toUpperCase());
}

/* ---------- elenco ---------- */
// Le fanfic dentro un libro-serie non si ripetono nell'elenco "All": compaiono con la ricerca, i tag e gli stati
const hiddenPart = e => e.partOf && ui.status === 'All' && !ui.q && !ui.tags.length && inBook(e);
// Fanfic nascoste perché hanno un tag che hai scelto di non vedere (a meno che tu non stia filtrando proprio quel tag)
const isHidden = e => { const t = tagsOf(e); return ui.hide.some(x => t.includes(x) && !ui.tags.includes(x)); };
const hiddenCount = () => ui.hide.length ? lib.filter(e => matches(e, { noHide: true }) && isHidden(e)).length : 0;
function matches(e, { anyStatus = false, noHide = false } = {}) {
  if (!anyStatus && (ui.status === 'Queue' ? e.queue == null
    : ui.status === 'WIP' ? e.complete !== false
    : ui.status.startsWith('list:') ? !inList(e, ui.status.slice(5))
    : ui.status !== 'All' && e.status !== ui.status)) return false;
  if (!anyStatus && hiddenPart(e)) return false;
  if (!noHide && isHidden(e)) return false;
  if (!passesFilters(e)) return false;
  const tags = tagsOf(e);
  if (!ui.tags.every(t => tags.includes(t))) return false;
  if (ui.q) {
    const inner = (e.works || []).flatMap(w => [w.title, ...(w.authors || [])]);
    const book = findById(e.partOf)?.title || '';
    const hay = [e.title, ...(e.authors || []), ...tags, e.series?.name, book, e.summary, e.note, ...inner].join('\n').toLowerCase();
    if (!ui.q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
  }
  return true;
}
const SORTS = {
  added: (a, b) => (b.added || 0) - (a.added || 0),
  updated: (a, b) => (b.updated || '').localeCompare(a.updated || ''),
  title: (a, b) => a.title.localeCompare(b.title),
  author: (a, b) => (a.authors[0] || '').localeCompare(b.authors[0] || ''),
  words: (a, b) => (b.words || 0) - (a.words || 0),
  stars: (a, b) => (b.stars || 0) - (a.stars || 0)
};

function currentRows() {
  const rows = lib.filter(e => matches(e));
  if (ui.status === 'Queue') rows.sort((a, b) => a.queue - b.queue);
  else rows.sort(SORTS[ui.status === 'WIP' && ui.sort === 'added' ? 'updated' : ui.sort] || SORTS.added);
  return rows;
}
const viewName = () => ({ All: 'All my fics', WIP: 'Not complete', Queue: 'My queue' }[ui.status] || ui.status.replace(/^list:/, '')) + (ui.tags.length ? ` · ${ui.tags.join(', ')}` : '');

/* ---------- filtri: lunghezza, solo complete, rating, in coda ma non iniziate ---------- */
const LENGTHS = { short: [0, 10000], medium: [10000, 50000], long: [50000, 100000], vlong: [100000, Infinity] };
export function passesFilters(e, f = ui.f) {
  if (f.len) {
    const [a, b] = LENGTHS[f.len] || [0, Infinity], w = e.words || 0;
    if (e.stub || w < a || w >= b) return false;
  }
  if (f.complete && (e.complete === false || e.stub)) return false;
  if (f.ratings?.length && !f.ratings.includes(e.ratingShort)) return false;
  if (f.notStarted && !(e.queue != null && !(e.chapter > 0) && ['For Later', 'On Hold'].includes(e.status))) return false;
  return true;
}
const filterCount = () => (ui.f.len ? 1 : 0) + (ui.f.complete ? 1 : 0) + (ui.f.ratings.length ? 1 : 0) + (ui.f.notStarted ? 1 : 0);
const saveFilters = () => store.put('kv', 'libFilters', ui.f).catch(() => {});
function drawFilterSheet() {
  const box = $('libFilterBox');
  box.innerHTML = '';
  const group = (label, items, isOn, onPick) => {
    const row = h('div', { class: 'chips wrap' });
    for (const [id, name] of items) row.append(h('button', { 'aria-pressed': String(isOn(id)), onclick: () => { onPick(id); saveFilters(); ui.limit = LIST_STEP; drawFilterSheet(); drawList(); } }, name));
    box.append(h('div', { class: 'ctl' }, h('span', {}, label), row));
  };
  group('Length', [['', 'Any'], ['short', 'Short (under 10k words)'], ['medium', 'Medium (10k–50k)'], ['long', 'Long (50k–100k)'], ['vlong', 'Very long (over 100k)']],
    id => ui.f.len === id, id => { ui.f.len = id; });
  group('Rating', RATINGS.map(r => [ratingShort(r), r]), id => ui.f.ratings.includes(id),
    id => { ui.f.ratings = ui.f.ratings.includes(id) ? ui.f.ratings.filter(x => x !== id) : [...ui.f.ratings, id]; });
  group('Show only', [['complete', 'Complete fics'], ['notStarted', 'In the queue, not started yet']], id => !!ui.f[id], id => { ui.f[id] = !ui.f[id]; });
  $('libFilterClear').disabled = !filterCount();
}
function drawFilterBtn() {
  const n = filterCount(), b = $('libFilterBtn');
  b.querySelector('span').textContent = n ? `Filters · ${n}` : 'Filters';
  b.setAttribute('aria-pressed', String(!!n));
}

/* ---------- tag nascosti ---------- */
function drawHidden() {
  const box = $('libHideChips');
  box.innerHTML = '';
  for (const t of ui.hide) box.append(h('button', { class: 'on', translate: 'no', onclick: async () => { ui.hide = ui.hide.filter(x => x !== t); await saveHide(); drawList(); } }, t + '  ×'));
  const n = hiddenCount();
  $('libHideNote').textContent = ui.hide.length ? `Hiding fics tagged: ${ui.hide.join(', ')}${n ? ` (${n} hidden here)` : ''}.` : '';
  $('libHideNote').hidden = !ui.hide.length;
  const dl = $('libTagList');
  if (dl.dataset.n !== String(lib.length)) {
    dl.innerHTML = '';
    for (const [t] of top(lib.map(tagsOf), 400)) dl.append(h('option', { value: t }));
    dl.dataset.n = String(lib.length);
  }
}
const saveHide = () => store.put('kv', 'libHide', ui.hide).catch(() => {});
async function addHide() {
  const t = $('libHideIn').value.trim();
  if (!t) return;
  const all = [...new Set(lib.flatMap(tagsOf))];
  const tag = all.find(x => x.toLowerCase() === t.toLowerCase()) || t;
  if (!ui.hide.includes(tag)) ui.hide.push(tag);
  $('libHideIn').value = '';
  await saveHide(); drawList();
}

/* ---------- cosa leggo adesso? (con le tue preferenze: tempo, solo complete, ship) ---------- */
const randomBase = () => ['All', 'WIP'].includes(ui.status)
  ? lib.filter(e => (e.status === 'For Later' || e.queue != null) && !e.stub && matches(e, { anyStatus: true }) && !inBook(e))
  : currentRows();
const TIMES = { short: 10000, evening: 40000 };
export const fitsRandom = (e, r) => (!r.time || !TIMES[r.time] || (e.words || 0) <= TIMES[r.time])
  && (!r.complete || e.complete !== false) && (!r.ship || (e.relationships || []).includes(r.ship));
function randomPick() {
  const base = randomBase();
  if (!base.length) { closeSheets(); $('libImportStatus').textContent = 'Nothing to pick from: add some fics to For Later or to the queue (or change the filters).'; return; }
  let pool = base.filter(e => fitsRandom(e, ui.rnd));
  if (!pool.length) { $('libRandomNote').textContent = 'Nothing matches these choices: try others.'; return; }
  closeSheets();
  if (pool.length > 1 && ui.open) pool = pool.filter(e => e.id !== ui.open);
  const e = pool[Math.floor(Math.random() * pool.length)];
  ui.random = { label: ['All', 'WIP'].includes(ui.status) ? 'For Later and your queue' : viewName() };
  openDetail(e.id, true);
}
function drawRandomSheet() {
  const box = $('libRandomBox');
  box.innerHTML = '';
  $('libRandomNote').textContent = '';
  const group = (label, items, isOn, onPick, own = false) => {
    const row = h('div', { class: 'chips wrap' });
    for (const [id, name] of items) {
      const props = { 'aria-pressed': String(isOn(id)), onclick: () => { onPick(id); store.put('kv', 'libRandom', ui.rnd).catch(() => {}); drawRandomSheet(); } };
      if (own && id) props.translate = 'no';   // i nomi delle ship non si traducono
      row.append(h('button', props, name));
    }
    box.append(h('div', { class: 'ctl' }, h('span', {}, label), row));
  };
  group('How much time do you have?', [['short', 'A little (up to 10k words)'], ['evening', 'An evening (up to 40k)'], ['', 'Lots']], id => ui.rnd.time === id, id => { ui.rnd.time = id; });
  group('Only', [['complete', 'Complete fics']], () => ui.rnd.complete, () => { ui.rnd.complete = !ui.rnd.complete; });
  const ships = top(randomBase().map(e => e.relationships || []), 6).map(([s]) => [s, s]);
  if (ui.rnd.ship && !ships.some(([s]) => s === ui.rnd.ship)) ships.push([ui.rnd.ship, ui.rnd.ship]);
  if (ships.length) group('Ship', [['', 'Any'], ...ships], id => ui.rnd.ship === id, id => { ui.rnd.ship = id; }, true);
  const n = randomBase().filter(e => fitsRandom(e, ui.rnd)).length;
  $('libRandomGo').textContent = t('Pick one ({n} to choose from)', { n });
}

/* ---------- condividere una lista, esportare la libreria ---------- */
async function shareList() {
  const rows = currentRows().slice(0, 300);
  if (!rows.length) { $('libImportStatus').textContent = 'This list is empty.'; return; }
  const text = `${tr(viewName())} (${rows.length})\n\n` + rows.map(e => {
    const info = [e.relationships?.[0] || e.fandoms?.[0], e.words ? tr(wordsTxt(e.words)) : '', e.kind === 'series' ? `${tr('series')}, ${tr(`${e.works.length} fics`)}` : e.complete ? '' : 'WIP', e.stars ? starsTxt(e.stars) : ''].filter(Boolean).join(' · ');
    return `• ${e.title}${e.authors?.length ? ' — ' + e.authors.join(', ') : ''}${info ? '\n  ' + info : ''}${e.url ? '\n  ' + e.url : ''}`;
  }).join('\n\n');
  try {
    if (isNative) { await shareText(tr(viewName()), text); return; }
    if (navigator.share) { await navigator.share({ title: tr(viewName()), text }); return; }
  } catch (err) { if (err?.name === 'AbortError' || isNative) return; }
  try { await navigator.clipboard.writeText(text); $('libImportStatus').textContent = `List copied (${rows.length} fics): paste it in a chat.`; }
  catch { $('libImportStatus').textContent = 'Couldn\'t share or copy the list in this browser.'; }
}
function exportSheet() {
  const cols = [['Title', e => e.title], ['Authors', e => (e.authors || []).join(', ')], ['Type', e => tr(e.kind === 'series' ? 'Series' : 'Fic')],
    ['Status', e => tr(e.status)], ['Lists', e => (e.lists || []).join(', ')], ['Stars', e => e.stars || ''], ['Read up to chapter', e => e.chapter || ''],
    ['Chapters', e => e.kind === 'series' ? '' : `${e.chaptersDone}/${e.chaptersTotal}`], ['Complete', e => e.complete === false ? 'No' : 'Yes'],
    ['Words', e => e.words || ''], ['Rating', e => e.rating], ['Warnings', e => asList(e.warnings).join(', ')],
    ['Categories', e => asList(e.categories).join(', ')], ['Fandoms', e => asList(e.fandoms).join(', ')],
    ['Relationships', e => asList(e.relationships).join(', ')], ['Characters', e => asList(e.characters).join(', ')],
    ['Additional tags', e => asList(e.freeform).join(', ')], ['Series', e => e.series?.name || ''], ['Part', e => e.series?.index || ''],
    ['Fics in series', e => (e.works || []).map(w => w.title).join(' | ')], ['Language', e => e.language || ''],
    ['Published', e => e.published || ''], ['Updated on AO3', e => e.updated || ''],
    ['Added', e => e.added ? new Date(e.added).toLocaleDateString('sv') : ''], ['In queue', e => e.queue != null ? 'Yes' : ''],
    ['Notes', e => e.note || ''], ['AO3 link', e => e.url || '']];
  const cell = v => {
    let s = String(v ?? '');
    // un titolo o un tag che inizia con = + - @ sarebbe letto da Excel come una formula: così resta testo
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = '\'' + s;
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows = [...lib].sort((a, b) => a.title.localeCompare(b.title));
  const yn = v => v === 'Yes' || v === 'No' ? tr(v) : v;
  const csv = '﻿' + [cols.map(c => tr(c[0])), ...rows.map(e => cols.map(c => yn(c[1](e))))].map(r => r.map(cell).join(';')).join('\r\n');
  const csvName = `ao3-covers-library-${new Date().toLocaleDateString('sv')}.csv`;
  saveOrDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), csvName).then(r => {
    $('libImportStatus').textContent = !r ? `Spreadsheet saved to your downloads (${rows.length} rows). It opens in Excel, Google Sheets or Numbers.`
      : r.inDocs ? `Spreadsheet saved in Documents › AO3 Covers (${rows.length} rows).`
      : tr('Couldn\'t save in Documents: the file is only inside the app. In the menu that opened, send it where you want it (Files, Drive, Readest…).');
  }).catch(() => { $('libImportStatus').textContent = 'Couldn\'t save the spreadsheet.'; });
}

function drawList() {
  const counts = { All: lib.filter(e => !inBook(e)).length, Queue: lib.filter(e => e.queue != null).length };
  for (const s of STATUSES) counts[s] = lib.filter(e => e.status === s).length;
  counts.WIP = lib.filter(e => e.complete === false).length;
  if (ui.status.startsWith('list:') && !lists.includes(ui.status.slice(5))) ui.status = 'All';
  const items = [{ id: 'All', name: `All · ${counts.All}` }, { id: 'WIP', name: `Not complete · ${counts.WIP}` }, { id: 'Queue', name: `Queue · ${counts.Queue}` },
    ...STATUSES.map(s => ({ id: s, name: `${s} · ${counts[s]}` })),
    ...lists.map(l => ({ id: 'list:' + l, name: `${l} · ${lib.filter(e => inList(e, l)).length}`, own: true }))];
  chipRow($('libStatus'), items, ui.status, id => { ui.status = id; ui.limit = LIST_STEP; drawList(); });
  $('libStatus').append(h('button', { onclick: async () => { const n = await newList(); if (n) { ui.status = 'list:' + n; ui.limit = LIST_STEP; drawList(); } } }, '+ New list'));
  // Lista tua aperta: si può rinominare o cancellare
  const lt = $('libListTools');
  lt.hidden = !ui.status.startsWith('list:');
  if (!lt.hidden) {
    const name = ui.status.slice(5);
    lt.innerHTML = '';
    lt.append(h('button', { onclick: () => renameList(name) }, 'Rename list'), h('button', { class: 'danger', onclick: () => deleteList(name) }, 'Delete list'));
  }

  const tb = $('libTags');
  tb.innerHTML = '';
  tb.hidden = !ui.tags.length;
  for (const t of ui.tags) tb.append(h('button', { class: 'on', translate: 'no', onclick: () => { ui.tags = ui.tags.filter(x => x !== t); ui.limit = LIST_STEP; drawList(); } }, t + '  ×'));

  $('libSort').hidden = ui.status === 'Queue';
  const rows = currentRows();
  $('libWipNote').hidden = ui.status !== 'WIP' || !rows.length;
  drawHidden();
  drawFilterBtn();
  drawHints();

  const ul = $('libList');
  ul.innerHTML = '';
  $('libEmpty').hidden = rows.length > 0;
  $('libEmpty').textContent = !lib.length
    ? 'Your library is empty. Every fic you open in the Covers tab is saved here, with all its AO3 tags.'
    : filterCount() ? 'No fics match the filters.'
    : ui.status === 'Queue' ? 'The queue is empty. Open a fic and tap “Add to queue”.'
    : ui.status === 'WIP' ? 'All your fics and series are complete.'
    : hiddenCount() ? 'No fics match (some are hidden by your hidden tags).' : 'No fics match.';
  const visible = rows.slice(0, ui.limit);
  visible.forEach((e, i) => {
    const ship = e.relationships?.[0] || e.fandoms?.[0] || '';
    const isSeries = e.kind === 'series';
    const bits = e.stub ? [] : isSeries
      ? [e.ratingShort, `${e.works.length} fics`, e.words ? wordsTxt(e.words) : '', e.complete ? '' : 'has WIPs']
      : [e.ratingShort, e.words ? wordsTxt(e.words) : '', `${e.chaptersDone}/${e.chaptersTotal} ch.`, e.complete ? '' : 'WIP', e.chapter ? `read up to ch. ${e.chapter}` : ''];
    if (ui.status === 'WIP' && e.updated) bits.push(`last update ${e.updated} (${ago(e.updated)})`);
    const book = findById(e.partOf) || null;
    const title = h('b', {}, h('span', { translate: 'no' }, e.title), isSeries ? h('span', { class: 'tag soft' }, 'series') : null,
      e.newChapters ? h('span', { class: 'tag' }, isSeries ? 'new fics' : 'new chapters') : null,
      e.gone ? h('span', { class: 'tag warn' }, e.gone === 'login' ? 'login only' : 'no longer on AO3') : null);
    const picked = ui.sel?.has(e.id);
    const chk = ui.sel ? h('span', { class: 'chk', 'aria-hidden': 'true' }, picked ? '✓' : '') : null;
    const btn = h('button', ui.sel
      ? { class: 'it', 'aria-pressed': String(!!picked) }
      : { class: 'it', onclick: () => openDetail(e.id) },
      chk,
      thumbEl(e),
      h('div', { class: 't' }, title,
        h('small', { translate: 'no' }, (e.authors || []).join(', '), ship && e.authors?.length ? ' · ' : '', ship ? h('span', { class: 'ship' }, ship) : null),
        h('small', {}, bits.filter(Boolean).join(' · ')),
        book ? h('small', {}, `in the series book “${book.title}”`) : null,
        e.stub ? h('small', { class: 'gold' }, 'Only the link so far: open it on AO3 and tap the bookmark to add the details') : null,
        h('small', { class: 'st' }, e.status, e.stars ? h('span', { class: 'gold' }, '  ' + starsTxt(e.stars)) : null),
        e.lists?.length ? h('small', { translate: 'no' }, '☰ ' + e.lists.join(', ')) : null));
    const li = h('li', { class: ui.sel ? 'selmode' + (picked ? ' picked' : '') : '' }, btn, ui.sel ? null : ao3Btn(e.url));
    if (ui.sel) btn.onclick = () => {
      const now = !ui.sel.has(e.id);
      if (now) ui.sel.add(e.id); else ui.sel.delete(e.id);
      li.classList.toggle('picked', now);
      btn.setAttribute('aria-pressed', String(now));
      chk.textContent = now ? '✓' : '';
      ui.selMsg = '';
      drawSelBar(rows);
    };
    if (ui.status === 'Queue' && !ui.sel) {
      li.append(h('div', { class: 'qbtns' },
        h('button', { 'aria-label': 'Move up', disabled: i === 0, onclick: () => moveQueue(rows, i, -1) }, '↑'),
        h('button', { 'aria-label': 'Move down', disabled: i === rows.length - 1, onclick: () => moveQueue(rows, i, 1) }, '↓')));
    }
    ul.append(li);
  });
  if (rows.length > visible.length) {
    const rest = rows.length - visible.length;
    ul.append(h('li', { style: 'justify-content:center;padding:12px 0' },
      h('button', { onclick: () => { ui.limit += LIST_STEP; drawList(); } }, t('Show more fics ({n} left)', { n: rest }))));
  }
  drawSelBar(rows);
}

/* ---------- per le statistiche nel tempo: quando inizi e finisci una fanfic, e i giorni in cui leggi ---------- */
function noteStatus(e, s) {
  if (s === 'Reading' && !e.startedAt) e.startedAt = Date.now();
  if (s === 'Completed' && e.status !== 'Completed') e.finishedAt = Date.now();
  if (['Reading', 'Completed', 'Re-reading'].includes(s) && s !== e.status) noteReadDay();
  e.status = s;
}
function noteReadDay() {
  const d = new Date().toLocaleDateString('sv');
  if (readDays[readDays.length - 1] === d) return;
  readDays = [...readDays.filter(x => x !== d), d].sort().slice(-400);
  store.put('kv', 'readDays', readDays).catch(() => {});
}

/* ---------- avvisi in cima alla libreria (solo app): EPUB da aggiornare, controllo da rifare ---------- */
// Le fanfic con capitoli nuovi di cui hai già un EPUB fatto con l'app
export const staleEpubs = () => lib.filter(e => e.epubStale && e.workId && !e.gone);
const CHECK_EVERY = 3 * 86400000;
export const checkIsOld = () => Date.now() - lastCheck > CHECK_EVERY;
function drawHints() {
  const row = $('libUpdateRow'), hint = $('libCheckHint');
  if (!isNative) { row.hidden = hint.hidden = true; return; }
  const stale = staleEpubs();
  row.hidden = !stale.length || !!checking();
  row.innerHTML = '';
  if (stale.length) row.append(h('span', {}, t('{n} EPUBs to update with the new chapters.', { n: stale.length })),
    h('button', { class: 'main', onclick: () => makeEpubs(stale.map(e => e.workId)) }, 'Update them'));
  const ao3 = lib.some(e => e.workId || seriesNum(e.url));
  hint.hidden = !ao3 || !checkIsOld() || !!checking() || !row.hidden;
  hint.innerHTML = '';
  if (!hint.hidden) hint.append(h('span', {}, lastCheck ? t('Last AO3 check: {when}.', { when: tr(ago(new Date(lastCheck).toLocaleDateString('sv'))) }) : 'You haven\'t checked AO3 for updates yet.'),
    h('button', { onclick: () => startCheck() }, 'Check now'));
}
// Scarica le fanfic da AO3 e ne fa l'EPUB (lo fa la scheda Copertine, in app.js)
const makeEpubs = (workIds, opts = {}) => document.dispatchEvent(new CustomEvent('ao3c-make', { detail: { ids: workIds, ...opts } }));
// Fino a che capitolo hai letto una fanfic (per il segno nell'indice dell'EPUB)
export const readUpTo = workId => (workId && findById('w' + workId)?.chapter) || 0;
// Dopo aver fatto l'EPUB: queste fanfic sono aggiornate
export async function markEpubMade(ids) {
  for (const id of ids) {
    const e = findById(id);
    if (!e) continue;
    e.epub = Date.now(); e.epubStale = false;
    await save(e);
  }
}

/* ---------- più fanfic insieme: seleziona e cambia stato, liste, coda ---------- */
function drawSelBar(rows = currentRows()) {
  const bar = $('libSelBar');
  $('libAddBtn').hidden = !!ui.sel;
  $('libSelBtn').setAttribute('aria-pressed', String(!!ui.sel));
  bar.hidden = !ui.sel;
  if (!ui.sel) return;
  // restano selezionate solo le fanfic che si vedono nell'elenco
  ui.sel = new Set([...ui.sel].filter(id => rows.some(e => e.id === id)));
  const picked = rows.filter(e => ui.sel.has(e.id)), n = picked.length;
  const all = n > 0 && n === rows.length;
  bar.innerHTML = '';
  bar.append(h('div', { class: 'selhead' },
    h('b', {}, `${n} selected`),
    h('button', { disabled: !rows.length, onclick: () => { ui.sel = all ? new Set() : new Set(rows.map(e => e.id)); ui.selMsg = ''; drawList(); } }, all ? 'Select none' : 'Select all'),
    h('button', { class: 'main', onclick: () => { ui.sel = null; ui.selPanel = ''; ui.selMsg = ''; drawList(); } }, 'Done')));
  const tab = (id, name) => h('button', { 'aria-pressed': String(ui.selPanel === id), disabled: !n, onclick: () => { ui.selPanel = ui.selPanel === id ? '' : id; drawSelBar(); } }, name);
  bar.append(h('div', { class: 'chips wrap' }, tab('status', 'Status'), tab('lists', 'Lists'), tab('queue', 'Queue'),
    h('button', { class: 'danger', disabled: !n, onclick: () => bulkRemove(picked) }, 'Remove from library')));
  if (n && ui.selPanel) {
    const panel = h('div', { class: 'chips wrap selpanel' });
    const apply = async (fn, msg) => {
      for (const e of picked) { fn(e); await save(e); }
      ui.selMsg = msg || `Done: ${n} updated.`;
      drawList();
    };
    if (ui.selPanel === 'status') {
      for (const s of STATUSES) panel.append(h('button', { 'aria-pressed': String(picked.every(e => e.status === s)), onclick: () => apply(e => { noteStatus(e, s); }) }, s));
    } else if (ui.selPanel === 'lists') {
      for (const l of lists) {
        const allIn = picked.every(e => inList(e, l));
        panel.append(h('button', { translate: 'no', 'aria-pressed': String(allIn),
          onclick: () => apply(e => { e.lists = allIn ? (e.lists || []).filter(x => x !== l) : [...new Set([...(e.lists || []), l])]; }) }, (allIn ? '✓ ' : '') + l));
      }
      panel.append(h('button', { onclick: async () => { const nm = await newList(); if (nm) apply(e => { e.lists = [...new Set([...(e.lists || []), nm])]; }); } }, '+ New list'));
    } else if (ui.selPanel === 'queue') {
      let q = Math.max(0, ...lib.map(x => x.queue ?? 0));
      panel.append(
        h('button', { onclick: () => apply(e => { if (e.queue == null) e.queue = ++q; }) }, 'Add to queue'),
        h('button', { onclick: () => apply(e => { e.queue = null; }) }, 'Remove from queue'));
    }
    bar.append(panel);
  }
  if (ui.selMsg) bar.append(h('p', { class: 'note' }, ui.selMsg));
  else if (!n) bar.append(h('p', { class: 'note' }, 'Tap the fics you want to change.'));
}
async function bulkRemove(picked) {
  if (!window.confirm(t('Remove {n} fics from your library? Their status, rating and notes will be deleted.', { n: picked.length }))) return;
  for (const e of picked) await store.del('kv', KEY + e.id).catch(() => {});
  const gone = new Set(picked.map(e => e.id));
  lib = lib.filter(x => !gone.has(x.id));
  ui.selMsg = `Removed ${gone.size}.`;
  changed(); updateCount(); drawList();
}
async function moveQueue(rows, i, d) {
  const a = rows[i], b = rows[i + d];
  [a.queue, b.queue] = [b.queue, a.queue];
  await save(a); await save(b);
  drawList();
}
// Liste tue: una fanfic o una serie può stare in quante liste vuoi
async function newList() {
  const name = (prompt(t('Name of the new list (for example “Favourites”):')) || '').trim();
  if (!name) return null;
  if (!lists.includes(name)) { lists.push(name); await saveLists(); }
  return name;
}
async function renameList(old) {
  const name = (prompt(t('New name for the list “{name}”:', { name: old }), old) || '').trim();
  if (!name || name === old) return;
  lists = lists.includes(name) ? lists.filter(l => l !== old) : lists.map(l => l === old ? name : l);
  await saveLists();
  for (const e of lib.filter(e => inList(e, old))) { e.lists = [...new Set(e.lists.map(l => l === old ? name : l))]; await save(e); }
  ui.status = 'list:' + name; drawList();
}
async function deleteList(name) {
  if (!window.confirm(t('Delete the list “{name}”? The fics in it stay in your library.', { name }))) return;
  lists = lists.filter(l => l !== name);
  await saveLists();
  for (const e of lib.filter(e => inList(e, name))) { e.lists = e.lists.filter(l => l !== name); await save(e); }
  ui.status = 'All'; drawList();
}

/* ---------- statistiche (disegnate da stats.js) ---------- */
export async function showStats() {
  await ensureLoaded();
  drawStats($('libStats'), lib, { inBook, onTag: showTag, readDays });
}
// Dalle statistiche alla libreria, filtrata per una ship, un fandom o un tag
function showTag(t) {
  ui.tags = [t]; ui.status = 'All'; ui.q = ''; ui.open = null;
  if ($('libSearch')) $('libSearch').value = '';
  document.dispatchEvent(new Event('ao3c-show-lib'));
}

/* ---------- scheda della fanfic ---------- */
function addTag(t) {
  if (!ui.tags.includes(t)) ui.tags.push(t);
  ui.status = 'All';
  closeDetail();
}
function closeDetail() {
  ui.open = null; ui.random = null;
  $('libDetail').hidden = true; $('libMain').hidden = false;
  drawList();
}
async function openDetail(id, isRandom = false) {
  const e = lib.find(x => x.id === id);
  if (!e) return;
  ui.open = id;
  if (!isRandom) ui.random = null;
  if (e.newChapters) { e.newChapters = false; await save(e); }
  $('libMain').hidden = true; $('libDetail').hidden = false;
  drawDetail(e);
  $('libDetail').scrollIntoView({ block: 'start' });
}
function drawDetail(e) {
  const box = $('libDetail');
  box.innerHTML = '';
  const upd = async () => { await save(e); };

  // stato
  const stBox = h('div', { class: 'chips wrap' });
  const drawSt = () => chipRow(stBox, STATUSES.map(s => ({ id: s, name: s })), e.status, async s => { noteStatus(e, s); await upd(); drawSt(); });
  drawSt();

  // liste tue: si possono scegliere più liste insieme
  const listBox = h('div', { class: 'chips wrap' });
  const drawLists = () => {
    listBox.innerHTML = '';
    for (const l of lists) {
      listBox.append(h('button', { translate: 'no', 'aria-pressed': String(inList(e, l)), onclick: async () => {
        e.lists = inList(e, l) ? e.lists.filter(x => x !== l) : [...(e.lists || []), l];
        await upd(); drawLists();
      } }, (inList(e, l) ? '✓ ' : '') + l));
    }
    listBox.append(h('button', { onclick: async () => {
      const n = await newList();
      if (n && !inList(e, n)) { e.lists = [...(e.lists || []), n]; await upd(); }
      drawLists();
    } }, '+ New list'));
  };
  drawLists();
  const listsCtl = h('div', { class: 'ctl' }, h('span', {}, 'Your lists'),
    lists.length ? null : h('p', { class: 'note', style: 'margin:0 0 6px' }, 'Make lists like “Favourites” or “To recommend”: a fic or a series can be in as many lists as you like.'),
    listBox);

  // stelle
  const stars = h('div', { class: 'stars', role: 'group', 'aria-label': 'Your rating' });
  const drawStars = () => {
    stars.innerHTML = '';
    for (let i = 1; i <= 5; i++) stars.append(h('button', { class: i <= e.stars ? 'on' : '', 'aria-label': `${i} star${i > 1 ? 's' : ''}`, onclick: async () => { e.stars = e.stars === i ? 0 : i; await upd(); drawStars(); } }, '★'));
  };
  drawStars();

  // capitolo a cui sei arrivata
  const total = e.chaptersDone || 1;
  const chIn = h('input', { type: 'number', min: '0', max: String(total), value: String(e.chapter || 0), inputmode: 'numeric', 'aria-label': 'Chapter' });
  const setCh = async v => {
    const before = e.chapter || 0;
    e.chapter = Math.max(0, Math.min(total, v | 0)); chIn.value = e.chapter;
    if (e.chapter > before) { noteReadDay(); if (!e.startedAt) e.startedAt = Date.now(); }
    await upd();
  };
  chIn.onchange = () => setCh(+chIn.value);
  const prog = h('div', { class: 'row prog' },
    h('button', { 'aria-label': 'One chapter less', onclick: () => setCh((e.chapter || 0) - 1) }, '−'), chIn,
    h('button', { 'aria-label': 'One chapter more', onclick: () => setCh((e.chapter || 0) + 1) }, '+'),
    h('span', { class: 'note', style: 'margin:0' }, `of ${e.chaptersDone}${e.complete ? '' : e.chaptersTotal === '?' ? ' posted so far' : ` posted (${e.chaptersTotal} planned)`}`));

  // note
  const note = h('textarea', { rows: '4', placeholder: 'What you liked, what happened, why you stopped…' });
  note.value = e.note || '';
  let noteTimer;
  const saveNote = () => { clearTimeout(noteTimer); if (e.note !== note.value) { e.note = note.value; upd(); } };
  note.oninput = () => { clearTimeout(noteTimer); noteTimer = setTimeout(saveNote, 400); };
  note.onblur = saveNote;

  // coda
  const qBtn = h('button', {});
  const drawQ = () => { qBtn.textContent = e.queue != null ? 'Remove from queue' : 'Add to queue'; };
  qBtn.onclick = async () => {
    e.queue = e.queue != null ? null : Math.max(0, ...lib.map(x => x.queue ?? 0)) + 1;
    await upd(); drawQ();
  };
  drawQ();

  // tag
  const tagSecs = TAG_GROUPS.map(([f, label]) => {
    const vals = asList(e[f]);
    if (!vals.length) return null;
    return h('div', { class: 'tg' }, h('h3', {}, label), h('div', { class: 'tagwrap', translate: 'no' }, vals.map(v => h('button', { onclick: () => addTag(v) }, v))));
  });

  const isSeries = e.kind === 'series';
  const seriesUrl = isSeries ? e.url : e.series?.url || '';
  const head = h('div', { class: 'dhead' }, thumbEl(e, 'big'),
    h('div', {},
      h('h2', { translate: 'no' }, e.title),
      e.stub ? null : h('p', { class: 'by' }, 'by ' + ((e.authors || []).join(', ') || 'Anonymous')),
      !isSeries && e.series ? h('p', { class: 'note', style: 'margin:2px 0' }, h('span', { translate: 'no' }, e.series.name), ` · part ${e.series.index}`) : null,
      e.stub ? null : h('p', { class: 'note', style: 'margin:2px 0' }, (isSeries
        ? ['Series', `${e.works.length} fics`, e.words ? wordsTxt(e.words) : '', e.updated ? 'updated ' + e.updated : '']
        : [e.words ? wordsTxt(e.words) : '', `${e.chaptersDone}/${e.chaptersTotal} chapters`, e.complete ? 'complete' : 'WIP', e.updated ? 'updated ' + e.updated : '']).filter(Boolean).join(' · ')),
      h('div', { class: 'row', style: 'margin-top:8px' },
        isSeries ? null : ao3Btn(e.url, 'Open on AO3'),
        isNative && !isSeries && e.workId ? h('button', { class: 'main', onclick: () => makeEpubs([e.workId], { manual: true }) }, e.epub ? 'Update the EPUB from AO3' : 'Make the EPUB from AO3') : null,
        seriesUrl ? ao3Btn(seriesUrl, isSeries ? 'Open series on AO3' : 'Series on AO3') : null,
        !isSeries && !e.url ? h('span', { class: 'note', style: 'margin:0' }, 'No AO3 link in this file') : null)));

  // Le fanfic della serie: quelle dentro il libro-serie, oppure le altre parti già in libreria
  const partRow = (p, label) => {
    const le = findById(p.id);
    return h('li', {},
      h('button', { class: 'it', onclick: () => le && openDetail(le.id), disabled: !le },
        h('div', { class: 't' }, h('b', {}, h('span', { translate: 'no' }, label), le?.newChapters ? h('span', { class: 'tag' }, 'new chapters') : null),
          h('small', {}, [p.words ? wordsTxt(p.words) : '', `${p.chaptersDone}/${p.chaptersTotal} ch.`, p.complete ? '' : 'WIP'].filter(Boolean).join(' · ')),
          le ? h('small', { class: 'st' }, le.status, le.stars ? h('span', { class: 'gold' }, '  ' + starsTxt(le.stars)) : null) : null)),
      ao3Btn(p.url));
  };
  let seriesSec = null;
  if (isSeries) {
    seriesSec = h('div', { class: 'tg' }, h('h3', {}, `Fics in this series (${e.works.length})`),
      h('ul', { class: 'lib parts' }, e.works.map((p, i) => partRow(p, `${p.index ?? i + 1}. ${p.title}`))));
  } else if (e.series || e.partOf) {
    const book = lib.find(x => x.id === e.partOf) || lib.find(x => x.kind === 'series' && x.title === e.series?.name);
    const others = lib.filter(x => x.id !== e.id && x.kind !== 'series' && e.series && x.series?.name === e.series.name)
      .sort((a, b) => (a.series.index || 0) - (b.series.index || 0));
    if (book || others.length) {
      seriesSec = h('div', { class: 'tg' }, h('h3', {}, `Series: ${e.series?.name || book.title}`),
        h('ul', { class: 'lib parts' },
          book ? h('li', {}, h('button', { class: 'it', onclick: () => openDetail(book.id) },
            thumbEl(book), h('div', { class: 't' }, h('b', {}, h('span', { translate: 'no' }, book.title), h('span', { class: 'tag soft' }, 'series book')), h('small', {}, `${book.works.length} fics in one book`)))) : null,
          others.map(o => partRow(o, `${o.series.index}. ${o.title}`))));
    }
  }

  const mergeBox = isSeries ? null : mergeControls(e);
  // Stessa fanfic salvata due volte (es. da un file senza link e da AO3)?
  const dupes = isSeries ? [] : lib.filter(x => x.id !== e.id && x.kind !== 'series' && !e.stub && normTitle(x.title) === normTitle(e.title));
  const dupNote = dupes.length ? h('p', { class: 'notice' },
    `This might be the same fic as another one in your library: “${dupes[0].title}”${dupes[0].authors?.length ? ' by ' + dupes[0].authors.join(', ') : ''}. `,
    h('button', { style: 'margin-top:8px', onclick: async () => {
      if (!window.confirm(t('Merge the two into one? The more complete details are kept, with your status, stars and notes from both.'))) return;
      const m = await mergeEntries(e, dupes[0]);
      openDetail(m.id);
    } }, 'Merge them')) : null;

  box.append(h('div', {},
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { onclick: closeDetail }, '← Library')),
    ui.random ? h('div', { class: 'notice row', style: 'justify-content:space-between' },
      h('span', {}, `Random pick from ${ui.random.label}.`), h('button', { onclick: randomPick }, 'Pick another')) : null,
    head,
    dupNote,
    e.gone === 'login' ? h('p', { class: 'notice' }, 'On AO3 this is now visible only to people logged in, so the app can\'t check it. Your details here stay as they are.') : null,
    e.gone && e.gone !== 'login' ? h('p', { class: 'notice' }, 'This is no longer on AO3: it was deleted or hidden by its author. Keep your EPUB copy safe, and your details here stay as they are. If it comes back, the next check removes this notice.') : null,
    e.stub ? h('p', { class: 'notice' }, 'This was added with just its link, so title and tags are missing. Open it on AO3, tap the “Add to AO3 Covers” bookmark, then “Copy for the app” and “Paste from AO3” here: the details are filled in and your status, stars and notes stay. (Opening its downloaded file in the app works too.)') : null,
    h('div', { class: 'ctl' }, h('span', {}, 'Status'), stBox),
    listsCtl,
    h('div', { class: 'ctl' }, h('span', {}, 'Your rating'), stars),
    isSeries || e.stub ? null : h('div', { class: 'ctl' }, h('span', {}, 'Read up to chapter'), prog),
    isSeries ? seriesSec : null,
    h('div', { class: 'ctl' }, h('span', {}, 'Private notes'), note),
    h('div', { class: 'row', style: 'margin:4px 0 8px' }, qBtn),
    e.summary ? h('div', { class: 'tg' }, h('h3', {}, 'Summary'), h('p', { class: 'sum', translate: 'no' }, e.summary)) : null,
    isSeries ? null : seriesSec,
    ...tagSecs.filter(Boolean),
    h('div', { class: 'tg' }, h('h3', {}, 'More'),
      h('div', { class: 'row' },
        isSeries ? null : h('button', { onclick: () => drawEdit(e) }, 'Edit details'),
        isSeries ? null : h('button', { onclick: () => { mergeBox.hidden = !mergeBox.hidden; } }, 'Merge with…'),
        h('button', { class: 'danger', onclick: async () => {
          if (!window.confirm(t('Remove “{title}” from your library? Your status, rating and notes for it will be deleted.', { title: e.title }))) return;
          await store.del('kv', KEY + e.id).catch(() => {});
          lib = lib.filter(x => x.id !== e.id); changed(); updateCount(); closeDetail();
        } }, 'Remove from library')),
      mergeBox)));
}

/* ---------- doppioni e modifica a mano ---------- */
const normTitle = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const isEmpty = v => v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length);
// Unisce due voci della stessa fanfic: i dati più completi, e le tue scelte di tutte e due
async function mergeEntries(a, b, keepA = false) {
  const score = x => (x.workId ? 4 : 0) + (x.stub ? -4 : 0) + (tagsOf(x).length ? 2 : 0) + (x.summary ? 1 : 0);
  const [base, other] = keepA || score(a) >= score(b) ? [a, b] : [b, a];
  const m = { ...base };
  for (const [k, v] of Object.entries(other)) if (isEmpty(m[k]) && !isEmpty(v)) m[k] = v;
  m.status = a.status !== 'For Later' ? a.status : b.status;
  m.stars = Math.max(a.stars || 0, b.stars || 0);
  m.chapter = Math.max(a.chapter || 0, b.chapter || 0);
  m.note = [...new Set([a.note, b.note].map(n => (n || '').trim()).filter(Boolean))].join('\n\n');
  const qs = [a.queue, b.queue].filter(q => q != null);
  m.queue = qs.length ? Math.min(...qs) : null;
  m.added = Math.min(a.added || Date.now(), b.added || Date.now());
  m.thumb = base.thumb || other.thumb || '';
  m.stub = !!(a.stub && b.stub);
  m.lists = [...new Set([...(a.lists || []), ...(b.lists || [])])];
  m.newChapters = !!(a.newChapters || b.newChapters) && !m.stub;
  if (!a.gone || !b.gone) delete m.gone;
  // prima si salva la voce unita, poi si toglie l'altra (così niente va perso se l'app si chiude a metà)
  lib = lib.filter(x => x.id !== other.id);
  await save(m);
  await store.del('kv', KEY + other.id).catch(() => {});
  await pointTo(other.id, m.id);
  if (ui.open === other.id) ui.open = m.id;
  updateCount();
  return m;
}
// I libri-serie che elencavano la voce tolta, e le fanfic dentro una serie tolta, ora puntano a quella rimasta
async function pointTo(oldId, newId) {
  for (const s of lib.filter(x => x.kind === 'series' && x.works?.some(w => w.id === oldId))) {
    s.works = s.works.map(w => w.id === oldId ? { ...w, id: newId } : w);
    await save(s);
  }
  for (const w of lib.filter(x => x.partOf === oldId)) { w.partOf = newId; await save(w); }
}
// Cambia la chiave di una voce (es. un file senza link che ora ha il link di AO3)
async function rekey(e, newId) {
  const existing = lib.find(x => x.id === newId);
  if (existing) return mergeEntries(e, existing);
  const oldId = e.id;
  const n = { ...e, id: newId };
  lib = lib.filter(x => x.id !== oldId);
  await save(n);
  await store.del('kv', KEY + oldId).catch(() => {});
  await pointTo(oldId, newId);
  if (ui.open === oldId) ui.open = newId;
  return n;
}
function mergeControls(e) {
  const others = lib.filter(x => x.id !== e.id && x.kind !== 'series').sort((a, b) => a.title.localeCompare(b.title));
  const sel = h('select', { 'aria-label': 'Fic to merge with' }, h('option', { value: '' }, 'Choose the other copy…'),
    others.map(o => h('option', { value: o.id, translate: 'no' }, `${o.title}${o.authors?.length ? ' — ' + o.authors.join(', ') : ''}`)));
  return h('div', { class: 'row', hidden: true, style: 'margin-top:10px' }, sel,
    h('button', { class: 'main', onclick: async () => {
      const o = lib.find(x => x.id === sel.value);
      if (!o) return;
      if (!window.confirm(t('Merge “{a}” and “{b}” into one? The more complete details are kept, with your status, stars and notes from both.', { a: e.title, b: o.title }))) return;
      const m = await mergeEntries(e, o);
      openDetail(m.id);
    } }, 'Merge'));
}
function drawEdit(e) {
  const box = $('libDetail');
  box.innerHTML = '';
  const field = (label, el) => h('label', { class: 'ctl editf' }, h('span', {}, label), el);
  const inp = (v, ph = '') => { const i = h('input', { type: 'text', placeholder: ph }); i.value = v ?? ''; return i; };
  const area = (vals, ph) => { const t = h('textarea', { rows: '3', placeholder: ph }); t.value = asList(vals).join('\n'); return t; };
  const lines = t => t.value.split('\n').map(x => x.trim()).filter(Boolean);
  const f = {
    title: inp(e.stub ? '' : e.title, 'Title'), authors: inp((e.authors || []).join(', '), 'Author, other author'),
    url: inp(e.url, 'https://archiveofourown.org/works/…'), words: inp(e.words || '', '12000'),
    chapters: inp(e.stub ? '' : `${e.chaptersDone}/${e.chaptersTotal}`, '7/12, or 7/? if the total is unknown'),
    rating: h('select', {}, ['', ...RATINGS].map(r => h('option', { value: r }, r || '—'))),
    fandoms: area(e.fandoms, 'One per line'), relationships: area(e.relationships, 'One per line'),
    characters: area(e.characters, 'One per line'), freeform: area(e.freeform, 'One per line'),
    summary: h('textarea', { rows: '4' })
  };
  f.rating.value = e.rating || ''; f.summary.value = e.summary || '';
  box.append(h('div', {},
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { onclick: () => openDetail(e.id) }, '← Back')),
    h('h2', {}, 'Edit details'),
    field('Title', f.title), field('Authors (separated by commas)', f.authors), field('AO3 link', f.url),
    field('Words', f.words), field('Chapters', f.chapters), field('Rating', f.rating),
    field('Fandoms', f.fandoms), field('Relationships', f.relationships), field('Characters', f.characters),
    field('Additional tags', f.freeform), field('Summary', f.summary),
    h('div', { class: 'row', style: 'margin-top:12px' },
      h('button', { class: 'main', onclick: async () => {
        e.title = f.title.value.trim() || e.title;
        e.authors = f.authors.value.split(',').map(x => x.trim()).filter(Boolean);
        const url = absAo3(f.url.value.trim());
        e.url = url;
        const ch = f.chapters.value.replace(/\s/g, '').split('/');
        if (ch[0]) {
          e.chaptersDone = +ch[0] || 1; e.chaptersTotal = ch[1] || String(e.chaptersDone);
          const tot = +e.chaptersTotal;
          e.complete = e.chaptersTotal !== '?' && tot > 0 && e.chaptersDone >= tot;
        }
        e.words = +String(f.words.value).replace(/\D/g, '') || 0;
        e.rating = f.rating.value;
        e.ratingShort = ratingShort(e.rating);
        for (const k of ['fandoms', 'relationships', 'characters', 'freeform']) e[k] = lines(f[k]);
        e.summary = f.summary.value.trim();
        e.stub = false;
        const wid = (url.match(/works\/(\d+)/) || [])[1] || '';
        e.workId = url ? (wid || e.workId) : '';
        await save(e);
        const res = wid && e.id !== 'w' + wid ? await rekey(e, 'w' + wid) : e;
        openDetail(res.id);
      } }, 'Save'),
      h('button', { onclick: () => openDetail(e.id) }, 'Cancel'))));
  box.scrollIntoView({ block: 'start' });
}

/* ---------- avvio ---------- */
/* ---------- fanfic dal segnalibro di AO3 o da un link ---------- */
// d: i dati letti dal segnalibro sulla pagina di AO3 (una fanfic, k='w', o una serie, k='s')
export async function importAo3(d) {
  if (!d || typeof d !== 'object') throw new Error('bad data');
  const s = v => typeof v === 'string' ? v.slice(0, 5000) : '';
  const arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').map(x => x.slice(0, 500)) : [];
  const meta = x => ({
    title: s(x.title) || 'Untitled', authors: arr(x.authors), url: absAo3(s(x.url)), workId: s(x.workId).replace(/\D/g, ''),
    rating: s(x.rating), ratingShort: ratingShort(s(x.rating)),
    warnings: arr(x.warnings), categories: arr(x.categories), fandoms: arr(x.fandoms), relationships: arr(x.relationships),
    characters: arr(x.characters), freeform: arr(x.freeform), language: s(x.language), collections: arr(x.collections),
    series: x.series && typeof x.series === 'object' ? { name: s(x.series.name), index: +x.series.index || 1, url: absAo3(s(x.series.url)) } : null,
    words: +x.words || 0, chaptersDone: +x.chaptersDone || 1, chaptersTotal: s(String(x.chaptersTotal ?? '1')) || '1',
    complete: !!x.complete, published: s(x.published), updated: s(x.updated), summaryText: s(x.summaryText)
  });
  if (d.k === 's' && Array.isArray(d.works)) {
    const works = d.works.slice(0, 500).map(meta);
    return { id: await saveSeries({ name: s(d.name) || works[0]?.series?.name || 'Series', url: absAo3(s(d.url)), done: typeof d.done === 'boolean' ? d.done : null }, works), title: s(d.name), series: true };
  }
  if (d.k === 'l') {
    // un elenco di AO3 (segnalibri, da leggere, cronologia, abbonamenti…): tutte le fanfic della pagina,
    // e se l'elenco è uno dei tuoi finiscono anche nella lista con lo stesso nome
    const list = listNameFor(d.from);
    if (list && !lists.includes(list)) { lists.push(list); await saveLists(); }
    const put = async id => { const e = findById(id); if (list && e && !inList(e, list)) { e.lists = [...(e.lists || []), list]; await save(e); } };
    let count = 0;
    for (const m of (Array.isArray(d.works) ? d.works : []).slice(0, 500).map(meta)) { await put(await saveToLibrary(m, null)); count++; }
    for (const u of (Array.isArray(d.links) ? d.links : []).slice(0, 500)) {
      try { await put((await addByLink(String(u))).id); count++; } catch { /* non è un link di AO3 */ }
    }
    return { list: true, listName: list, count, title: list };
  }
  const m = meta(d);
  return { id: await saveToLibrary(m, null), title: m.title };
}
// Il nome della lista per un elenco di AO3 (nella lingua dell'app quando la importi)
function listNameFor(from) {
  const it = document.documentElement.lang === 'it';
  return {
    bookmarks: it ? 'Segnalibri AO3' : 'AO3 bookmarks', later: it ? 'Da leggere (AO3)' : 'AO3 Marked for Later',
    history: it ? 'Cronologia AO3' : 'AO3 history', subscriptions: it ? 'Abbonamenti AO3' : 'AO3 subscriptions'
  }[from] || '';
}
// Solo il link: si salva subito, i dati arrivano dopo (segnalibro o file)
export async function addByLink(text) {
  const link = ao3Link(text);
  const w = link?.kind === 'w' ? [, link.id] : null, se = link?.kind === 's' ? [, link.id] : null;
  if (w) {
    const meta = { stub: true, title: `AO3 work ${w[1]}`, authors: [], workId: w[1], url: `https://archiveofourown.org/works/${w[1]}`, chaptersDone: 0, chaptersTotal: '?', complete: true };
    return { id: await saveToLibrary(meta, null), title: lib.find(x => x.id === 'w' + w[1])?.title || meta.title };
  }
  if (se) {
    const url = `https://archiveofourown.org/series/${se[1]}`;
    const have = lib.find(x => x.kind === 'series' && seriesNum(x.url) === se[1]);
    if (have) return { id: have.id, title: have.title };
    const id = seriesKey(url);
    await save({ id, kind: 'series', stub: true, title: `AO3 series ${se[1]}`, url, authors: [], works: [],
      words: 0, complete: true, chaptersDone: 0, chaptersTotal: '0', ...yourDefaults() });
    updateCount();
    return { id, title: `AO3 series ${se[1]}` };
  }
  throw new Error('no link');
}
// Testo incollato: dati del segnalibro, oppure un link di AO3
export async function addFromText(text) {
  text = String(text || '').trim();
  const i = text.indexOf('AO3COVERS:');
  if (i >= 0) {
    // (una serie che era salvata solo come link si completa, e tiene il tuo stato, le stelle e le note)
    let data;
    try { data = JSON.parse(text.slice(i + 10).trim().split(/\r?\n/)[0]); } catch { data = JSON.parse(text.slice(i + 10)); }
    return importAo3(data);
  }
  // Nell'app Android: i dati si leggono direttamente da AO3
  if (isNative && ao3Link(text)) {
    try {
      return await importAo3(await readAo3(text));
    } catch (e) {
      const r = await addByLink(text);
      r.why = e.message === 'login' ? 'login' : 'offline';
      return r;
    }
  }
  return addByLink(text);
}
function showAdded(r, how) {
  if (r.list) {
    // un elenco intero: si apre la sua lista (o tutta la libreria)
    $('libImportStatus').textContent = t('Added {n} fics from AO3.', { n: r.count }) + (r.listName ? ' ' + t('They are in the list “{name}”.', { name: r.listName }) : '');
    ui.status = r.listName ? 'list:' + r.listName : 'All'; ui.tags = []; ui.q = ''; $('libSearch').value = '';
    closeDetail();
    return;
  }
  $('libImportStatus').textContent = `${how}: “${r.title}”.` + (r.why === 'login'
    ? ' ' + tr('Only the link is saved: this fic is visible only to people logged in to AO3. Download it from AO3 and open it in the app to get the details.')
    : r.why ? ' ' + tr('Only the link is saved: I couldn\'t reach AO3 (are you offline?). Share the link again later to get the details.') : '');
  ui.status = 'All'; ui.tags = []; ui.q = ''; $('libSearch').value = '';
  openDetail(r.id);
}
// Link condiviso da un'altra app ("Condividi → AO3 Covers")
export async function addFromShare(text) {
  await ensureLoaded();
  $('libImportStatus').textContent = tr('Reading the fic from AO3…');
  try { showAdded(await addFromText(text), 'Added from AO3'); }
  catch { $('libImportStatus').textContent = tr('That isn\'t an AO3 link (it should contain archiveofourown.org/works/… or /series/…).'); }
}
export async function addFromHash(json) {
  await ensureLoaded();
  const r = await importAo3(JSON.parse(json));
  showAdded(r, 'Added from AO3');
}

/* ---------- controllo degli aggiornamenti e importazione dalle tue liste (solo app, in ao3check.js) ---------- */
// only: solo queste fanfic (per esempio quelle segnalate dalla notifica)
// Se il controllo di prima si era fermato a metà (AO3 ha chiesto di rallentare, o l'hai fermato tu), entro un
// giorno si riparte da lì: le fanfic già controllate non si chiedono di nuovo ad AO3.
const RESUME_FOR = 86400000;
export async function startCheck(only = null) {
  if (!Array.isArray(only)) only = null;
  await ensureLoaded();
  const started = Date.now();
  const before = Number(await store.get('kv', 'checkResume').catch(() => 0)) || 0;
  const since = !only && before && started - before < RESUME_FOR ? before : 0;
  await checkUpdates({
    lib: () => lib, save, importAo3, seriesNum, only, since,
    onDone: async (res, halted, stopped) => {
      if (!only) {
        if (halted || stopped) await store.put('kv', 'checkResume', since || started).catch(() => {});
        else {
          lastCheck = Date.now();
          await store.put('kv', 'lastCheck', lastCheck).catch(() => {});
          await store.del('kv', 'checkResume').catch(() => {});
        }
      }
      if (res.chapters || res.newFics) ui.status = 'WIP';
      if ($('library') && !$('library').hidden) drawList();
    }
  });
}
export const isCheckRunning = () => !!checking();
async function importLists(kind) {
  closeSheets();
  await ensureLoaded();
  let total = 0, listName = '';
  await importPages(kind, async d => { const r = await importAo3(d); total += r.count; listName = r.listName; drawList(); });
  if (listName) { ui.status = 'list:' + listName; ui.tags = []; ui.q = ''; $('libSearch').value = ''; }
  closeDetail();
  if (total) $('libImportStatus').textContent += ' ' + t('Added {n} fics from AO3.', { n: total });
}

/* ---------- accesso ad AO3 (solo app) ---------- */
async function drawAccount() {
  const acc = await ao3Account(), b = $('ao3LoginTxt');
  b.innerHTML = '';
  if (acc.loggedIn) {
    b.append(h('span', {}, 'Logged in to AO3'), acc.username ? h('span', { translate: 'no' }, ' · ' + acc.username) : null,
      h('small', {}, acc.expired ? 'AO3 logged you out: tap to log in again.' : 'Tap to log out. Your password was never saved in the app.'));
  } else {
    b.append(h('span', {}, 'Log in to AO3'), h('small', {}, 'For fics only for registered users, and to import your AO3 lists. You type your password on AO3\'s own page: the app never sees it.'));
  }
}
async function accountTap() {
  const acc = await ao3Account();
  if (acc.loggedIn && !acc.expired) {
    if (!window.confirm(t('Log out of AO3 in this app? Fics only for registered users won\'t update until you log in again.'))) return;
    await ao3Logout();
    $('libImportStatus').textContent = tr('Logged out of AO3.');
  } else await ensureLoggedIn(true);
  drawAccount();
}
// Se serve l'accesso: apre la pagina di accesso di AO3
async function ensureLoggedIn(force = false) {
  const acc = await ao3Account();
  if (acc.loggedIn && !acc.expired && !force) return true;
  try {
    const r = await ao3Login({ title: tr('Log in to AO3'), cancel: tr('Cancel') });
    $('libImportStatus').textContent = r.username ? t('Logged in to AO3 as {name}.', { name: r.username }) : tr('Logged in to AO3.');
    drawAccount();
    return true;
  } catch {
    $('libImportStatus').textContent = tr('Not logged in to AO3.');
    return false;
  }
}

// Fanfic già pronte (EPUB con copertina fatti con l'app, EPUB o HTML di AO3): solo nella libreria, senza rifare nulla
async function importFiles(files) {
  const st = $('libImportStatus');
  let ok = 0, series = 0;
  const bad = [];
  for (const [i, f] of files.entries()) {
    st.textContent = `Adding ${i + 1} of ${files.length}…`;
    try {
      const b = await readBook(f);
      const info = isEpubFile(f) ? await libraryInfo(b) : null;
      await addBook(b, info);
      if (info?.works.length > 1) series++;
      ok++;
    } catch (e) { bad.push(f.name); }
  }
  st.textContent = `Added ${ok} book${ok === 1 ? '' : 's'}${series ? ` (${series} series)` : ''}.` + (bad.length ? ` Couldn't read: ${bad.join(', ')}.` : '');
  ui.status = 'All'; ui.tags = []; ui.q = ''; $('libSearch').value = '';
  closeDetail();
}

export async function initLibrary() {
  await load();
  // Incolla dal segnalibro di AO3 (o un link)
  $('libPasteBtn').onclick = async () => {
    let text = '';
    try { text = isNative ? (await readClipboard()).text || '' : await navigator.clipboard.readText(); } catch { /* il browser non lo permette: si incolla a mano */ }
    if (!text) { $('libPasteBox').hidden = false; $('libPasteIn').focus(); $('libImportStatus').textContent = 'Paste here (long-press → Paste), then tap Add.'; return; }
    try { showAdded(await addFromText(text), 'Added'); }
    catch { $('libPasteBox').hidden = false; $('libPasteIn').value = ''; $('libImportStatus').textContent = 'Nothing from AO3 to paste. On a fic\'s AO3 page tap the bookmark, then “Copy for the app”. Or paste a fic\'s link here.'; }
  };
  if (isNative) {
    $('libCheckBtn').hidden = false;
    $('libCheckBtn').onclick = () => startCheck();
    $('ao3LoginBtn').hidden = false;
    $('ao3LoginBtn').onclick = accountTap;
    $('ao3ImportBtn').hidden = false;
    $('ao3ImportBtn').onclick = async () => { if (await ensureLoggedIn()) setTimeout(() => openSheet('sheetImport'), 60); };
    for (const b of document.querySelectorAll('[data-import]')) b.onclick = () => importLists(b.dataset.import);
    drawAccount();
  }
  $('libCheckStop').onclick = stopCheck;
  // filtri e scelta a caso: menu che salgono dal basso
  $('libFilterBtn').onclick = () => { drawFilterSheet(); openSheet('sheetFilters'); };
  $('libFilterClear').onclick = () => { ui.f = { ...FILTERS0, ratings: [] }; saveFilters(); drawFilterSheet(); drawList(); };
  $('libRandomBtn').onclick = () => { drawRandomSheet(); openSheet('sheetRandom'); };
  $('libRandomGo').onclick = randomPick;
  $('libSelBtn').onclick = () => { ui.sel = ui.sel ? null : new Set(); ui.selPanel = ''; ui.selMsg = ''; drawList(); if (ui.sel) $('libList').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('libShareBtn').onclick = shareList;
  $('libExportBtn').onclick = exportSheet;
  $('libHideBtn').onclick = () => { $('libHideBox').hidden = !$('libHideBox').hidden; if (!$('libHideBox').hidden) $('libHideIn').focus(); };
  $('libHideAdd').onclick = addHide;
  $('libHideIn').onkeydown = e => { if (e.key === 'Enter') addHide(); };
  $('libLinkBtn').onclick = () => { $('libPasteBox').hidden = !$('libPasteBox').hidden; if (!$('libPasteBox').hidden) $('libPasteIn').focus(); };
  $('libPasteAdd').onclick = async () => {
    try {
      const r = await addFromText($('libPasteIn').value);
      $('libPasteIn').value = ''; $('libPasteBox').hidden = true;
      showAdded(r, r.title.startsWith('AO3 work') || r.title.startsWith('AO3 series') ? 'Saved the link' : 'Added');
    } catch { $('libImportStatus').textContent = 'That isn\'t an AO3 link (it should contain archiveofourown.org/works/… or /series/…).'; }
  };
  $('libPasteIn').onkeydown = e => { if (e.key === 'Enter') $('libPasteAdd').click(); };
  $('libImportIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); };
  let st;
  $('libSearch').oninput = e => { clearTimeout(st); st = setTimeout(() => { ui.q = e.target.value.trim(); ui.limit = LIST_STEP; drawList(); }, 200); };
  $('libSort').onchange = e => { ui.sort = e.target.value; drawList(); };
  // Menu che salgono dal basso: "Aggiungi" e gli strumenti della libreria
  $('libAddBtn').onclick = () => openSheet('sheetAdd');
  $('libToolsBtn').onclick = () => openSheet('sheetTools');
  $('sheetBg').onclick = closeSheets;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });
  // i menu con scelte (filtri, scelta a caso) restano aperti mentre scegli; gli altri si chiudono al tocco
  for (const s of document.querySelectorAll('.sheet')) s.addEventListener('click', e => { if (!s.classList.contains('stay') && e.target.closest('button,label')) setTimeout(closeSheets, 0); });
  for (const b of document.querySelectorAll('[data-close-sheet]')) b.onclick = closeSheets;
}
function openSheet(id) {
  closeSheets();
  $('sheetBg').hidden = false; $(id).classList.add('open');
  $(id).querySelector('button,label')?.focus({ preventScroll: true });
}
function closeSheets() {
  $('sheetBg').hidden = true;
  document.querySelectorAll('.sheet.open').forEach(s => s.classList.remove('open'));
}
export async function showLibrary() {
  await ensureLoaded();
  if (ui.open && lib.some(e => e.id === ui.open)) openDetail(ui.open); else closeDetail();
}
