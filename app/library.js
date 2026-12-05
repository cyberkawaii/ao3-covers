// Libreria di lettura: ogni fanfic aperta nell'app, con tutti i suoi tag di AO3, stato, voto, note e capitolo.
// Tutto resta sul telefono (IndexedDB, chiavi "lib:…"), ed entra nella copia di sicurezza.
import * as store from './store.js';
import { readEpub, readAO3Html, libraryInfo, absAo3 } from './epub.js';
import { t, tr, getLang } from './i18n.js';
import { isNative, saveFile, readClipboard, writeClipboard, shareText } from './native.js';
import { ao3Link, readAo3, workChapters, seriesData } from './ao3read.js';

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
const ui = { status: 'All', tags: [], q: '', sort: 'added', open: null, stats: false, hide: [], random: null, sel: null, selPanel: '', selMsg: '' };

/* ---------- dati ---------- */
export const libId = (meta, fileName) => meta.workId ? 'w' + meta.workId : 'f:' + (fileName || meta.title);
const asList = v => Array.isArray(v) ? v : v ? [v] : [];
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
    if (!old.stub && (meta.chaptersDone || 0) > (old.chaptersDone || 0)) e.newChapters = true;
  } else {
    e = { ...info, status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: Date.now(), thumb: '' };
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
const seriesNum = url => (String(url || '').match(/archiveofourown\.org\/series\/(\d+)/) || [])[1] || '';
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
    rating: ['Explicit', 'Mature', 'Teen And Up Audiences', 'General Audiences', 'Not Rated'].find(r => metas.some(m => m.rating === r)) || '',
    words: metas.reduce((s, m) => s + (m.words || 0), 0), complete: metas.every(m => m.complete !== false),
    chaptersDone: metas.length, chaptersTotal: String(metas.length), updated: metas.map(m => m.updated || '').sort().pop() || '',
    summary: '', series: null, stub: false,
    works: parts.map(({ id: pid, m }) => ({
      id: pid, title: m.title, index: m.series?.index ?? null, authors: m.authors || [], url: m.url || '',
      words: m.words || 0, chaptersDone: m.chaptersDone || 1, chaptersTotal: m.chaptersTotal || '1', complete: m.complete !== false
    }))
  };
  info.ratingShort = { Explicit: 'E', Mature: 'M', 'Teen And Up Audiences': 'T', 'General Audiences': 'G', 'Not Rated': 'NR' }[info.rating] || '';
  for (const f of TAG_FIELDS) if (f !== 'rating') info[f] = f === 'language' ? (metas[0].language || '') : uniq(f);
  const e = old ? { ...old, ...info } : { ...info, status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: Date.now(), thumb: '' };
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
}
async function load() {
  try {
    const kv = await store.all('kv');
    lib = kv.filter(([k]) => typeof k === 'string' && k.startsWith(KEY)).map(([, v]) => v);
    lists = kv.find(([k]) => k === 'libLists')?.[1] || [];
    ui.hide = kv.find(([k]) => k === 'libHide')?.[1] || [];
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
const inList = (e, name) => (e.lists || []).includes(name);
const saveLists = () => store.put('kv', 'libLists', lists).catch(() => {});
function updateCount() {
  const el = $('tabLibN');
  // come "Tutte": le fanfic dentro un libro-serie contano una volta sola
  const n = lib.filter(e => !(e.partOf && lib.some(x => x.id === e.partOf))).length;
  if (el) el.textContent = n ? (n > 999 ? '999+' : String(n)) : '';
}

/* ---------- piccoli aiuti per il DOM ---------- */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el[k] = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
}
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
const hiddenPart = e => e.partOf && ui.status === 'All' && !ui.q && !ui.tags.length && lib.some(x => x.id === e.partOf);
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
  const tags = tagsOf(e);
  if (!ui.tags.every(t => tags.includes(t))) return false;
  if (ui.q) {
    const inner = (e.works || []).flatMap(w => [w.title, ...(w.authors || [])]);
    const book = e.partOf ? lib.find(x => x.id === e.partOf)?.title : '';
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

/* ---------- cosa leggo adesso? ---------- */
function randomPick() {
  let pool = ['All', 'WIP'].includes(ui.status)
    ? lib.filter(e => (e.status === 'For Later' || e.queue != null) && !e.stub && matches(e, { anyStatus: true }) && !(e.partOf && lib.some(x => x.id === e.partOf)))
    : currentRows();
  if (!pool.length) { $('libImportStatus').textContent = 'Nothing to pick from: add some fics to For Later or to the queue (or change the filters).'; return; }
  if (pool.length > 1 && ui.open) pool = pool.filter(e => e.id !== ui.open);
  const e = pool[Math.floor(Math.random() * pool.length)];
  ui.random = { label: ['All', 'WIP'].includes(ui.status) ? 'For Later and your queue' : viewName() };
  openDetail(e.id, true);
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
  if (isNative) {
    saveFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), csvName)
      .then(r => { $('libImportStatus').textContent = r.inDocs ? `Spreadsheet saved in Documents › AO3 Covers (${rows.length} rows).` : tr('Couldn\'t save in Documents: the file is only inside the app. In the menu that opened, send it where you want it (Files, Drive, Readest…).'); })
      .catch(() => { $('libImportStatus').textContent = 'Couldn\'t save the spreadsheet.'; });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = csvName;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  $('libImportStatus').textContent = `Spreadsheet saved to your downloads (${rows.length} rows). It opens in Excel, Google Sheets or Numbers.`;
}

function drawList() {
  const counts = { All: lib.filter(e => !(e.partOf && lib.some(x => x.id === e.partOf))).length, Queue: lib.filter(e => e.queue != null).length };
  for (const s of STATUSES) counts[s] = lib.filter(e => e.status === s).length;
  counts.WIP = lib.filter(e => e.complete === false).length;
  if (ui.status.startsWith('list:') && !lists.includes(ui.status.slice(5))) ui.status = 'All';
  const items = [{ id: 'All', name: `All · ${counts.All}` }, { id: 'WIP', name: `Not complete · ${counts.WIP}` }, { id: 'Queue', name: `Queue · ${counts.Queue}` },
    ...STATUSES.map(s => ({ id: s, name: `${s} · ${counts[s]}` })),
    ...lists.map(l => ({ id: 'list:' + l, name: `${l} · ${lib.filter(e => inList(e, l)).length}`, own: true }))];
  chipRow($('libStatus'), items, ui.status, id => { ui.status = id; drawList(); });
  $('libStatus').append(h('button', { onclick: async () => { const n = await newList(); if (n) { ui.status = 'list:' + n; drawList(); } } }, '+ New list'));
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
  for (const t of ui.tags) tb.append(h('button', { class: 'on', translate: 'no', onclick: () => { ui.tags = ui.tags.filter(x => x !== t); drawList(); } }, t + '  ×'));

  $('libSort').hidden = ui.status === 'Queue';
  const rows = currentRows();
  $('libWipNote').hidden = ui.status !== 'WIP' || !rows.length;
  drawHidden();

  const ul = $('libList');
  ul.innerHTML = '';
  $('libEmpty').hidden = rows.length > 0;
  $('libEmpty').textContent = !lib.length
    ? 'Your library is empty. Every fic you open in the Covers tab is saved here, with all its AO3 tags.'
    : ui.status === 'Queue' ? 'The queue is empty. Open a fic and tap “Add to queue”.'
    : ui.status === 'WIP' ? 'All your fics and series are complete.'
    : hiddenCount() ? 'No fics match (some are hidden by your hidden tags).' : 'No fics match.';
  rows.forEach((e, i) => {
    const ship = e.relationships?.[0] || e.fandoms?.[0] || '';
    const isSeries = e.kind === 'series';
    const bits = e.stub ? [] : isSeries
      ? [e.ratingShort, `${e.works.length} fics`, e.words ? wordsTxt(e.words) : '', e.complete ? '' : 'has WIPs']
      : [e.ratingShort, e.words ? wordsTxt(e.words) : '', `${e.chaptersDone}/${e.chaptersTotal} ch.`, e.complete ? '' : 'WIP', e.chapter ? `read up to ch. ${e.chapter}` : ''];
    if (ui.status === 'WIP' && e.updated) bits.push(`last update ${e.updated} (${ago(e.updated)})`);
    const book = e.partOf ? lib.find(x => x.id === e.partOf) : null;
    const title = h('b', {}, h('span', { translate: 'no' }, e.title), isSeries ? h('span', { class: 'tag soft' }, 'series') : null,
      e.newChapters ? h('span', { class: 'tag' }, isSeries ? 'new fics' : 'new chapters') : null,
      e.gone ? h('span', { class: 'tag warn' }, e.gone === 'login' ? 'login only' : 'no longer on AO3') : null);
    const picked = ui.sel?.has(e.id);
    const li = h('li', { class: ui.sel ? 'selmode' + (picked ? ' picked' : '') : '' },
      h('button', ui.sel
        ? { class: 'it', 'aria-pressed': String(!!picked), onclick: () => { if (picked) ui.sel.delete(e.id); else ui.sel.add(e.id); ui.selMsg = ''; drawList(); } }
        : { class: 'it', onclick: () => openDetail(e.id) },
        ui.sel ? h('span', { class: 'chk', 'aria-hidden': 'true' }, picked ? '✓' : '') : null,
        thumbEl(e),
        h('div', { class: 't' }, title,
          h('small', { translate: 'no' }, (e.authors || []).join(', '), ship && e.authors?.length ? ' · ' : '', ship ? h('span', { class: 'ship' }, ship) : null),
          h('small', {}, bits.filter(Boolean).join(' · ')),
          book ? h('small', {}, `in the series book “${book.title}”`) : null,
          e.stub ? h('small', { class: 'gold' }, 'Only the link so far: open it on AO3 and tap the bookmark to add the details') : null,
          h('small', { class: 'st' }, e.status, e.stars ? h('span', { class: 'gold' }, '  ' + starsTxt(e.stars)) : null),
          e.lists?.length ? h('small', { translate: 'no' }, '☰ ' + e.lists.join(', ')) : null)),
      ui.sel ? null : ao3Btn(e.url));
    if (ui.status === 'Queue' && !ui.sel) {
      li.append(h('div', { class: 'qbtns' },
        h('button', { 'aria-label': 'Move up', disabled: i === 0, onclick: () => moveQueue(rows, i, -1) }, '↑'),
        h('button', { 'aria-label': 'Move down', disabled: i === rows.length - 1, onclick: () => moveQueue(rows, i, 1) }, '↓')));
    }
    ul.append(li);
  });
  drawSelBar(rows);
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
      for (const s of STATUSES) panel.append(h('button', { 'aria-pressed': String(picked.every(e => e.status === s)), onclick: () => apply(e => { e.status = s; }) }, s));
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
  updateCount(); drawList();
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

/* ---------- statistiche ---------- */
function top(arrs, n) {
  const m = new Map();
  for (const a of arrs) for (const t of new Set(a)) m.set(t, (m.get(t) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
}
export async function showStats() {
  await load();
  drawStats();
}
// Dalle statistiche alla libreria, filtrata per una ship, un fandom o un tag
function showTag(t) {
  ui.tags = [t]; ui.status = 'All'; ui.q = ''; ui.open = null;
  if ($('libSearch')) $('libSearch').value = '';
  document.dispatchEvent(new Event('ao3c-show-lib'));
}
const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
function drawStats() {
  const box = $('libStats');
  box.innerHTML = '';
  // le fanfic dentro un libro-serie contano una volta sola (come voce della serie)
  const all = lib.filter(e => !(e.partOf && lib.some(x => x.id === e.partOf)));
  if (!lib.length) { box.append(h('p', { class: 'empty' }, 'Your library is empty: the stats appear when you add some fics.')); return; }
  const loc = getLang() === 'it' ? 'it-IT' : 'en-US';
  const read = lib.filter(e => e.kind !== 'series' && (e.status === 'Completed' || e.status === 'Re-reading'));
  const rated = all.filter(e => e.stars);
  const words = read.reduce((s, e) => s + (e.words || 0), 0);
  const compact = n => n.toLocaleString(loc, { notation: 'compact', maximumFractionDigits: 1 });
  const nums = [
    ['Words read', compact(words)], ['Read', read.length],
    ['Average stars', rated.length ? (rated.reduce((s, e) => s + e.stars, 0) / rated.length).toLocaleString(loc, { maximumFractionDigits: 1 }) + '★' : '–'],
    ['Fics', all.length], ['Not complete', all.filter(e => e.complete === false).length], ['In queue', all.filter(e => e.queue != null).length]
  ];
  box.append(h('div', { class: 'nums' }, nums.map(([k, v]) => h('div', {}, h('b', {}, String(v)), h('small', {}, k)))));

  // stati: grafico a ciambella
  const cols = ['var(--acc)', 'color-mix(in srgb,var(--acc) 62%,var(--line))', 'color-mix(in srgb,var(--acc) 38%,var(--line))', 'var(--gold)', 'color-mix(in srgb,var(--gold) 50%,var(--line))', 'var(--soft)', 'var(--line)'];
  const order = ['Completed', 'For Later', 'Reading', 'Re-reading', 'On Hold', 'DNF', 'Lost'];
  const counts = order.map((s, i) => [s, all.filter(e => e.status === s).length, cols[i]]).filter(x => x[1]);
  const tot = counts.reduce((s, x) => s + x[1], 0), R = 38, C = 2 * Math.PI * R;
  const ring = svg('svg', { width: 124, height: 124, viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Statuses' });
  ring.append(svg('circle', { r: R, cx: 50, cy: 50, fill: 'none', stroke: 'var(--field)', 'stroke-width': 14 }));
  let off = 0;
  for (const [, n, c] of counts) {
    const l = n / tot * C;
    ring.append(svg('circle', { r: R, cx: 50, cy: 50, fill: 'none', stroke: c, 'stroke-width': 14, 'stroke-dasharray': `${Math.max(l - (counts.length > 1 ? 1.5 : 0), .5)} ${C}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 50 50)' }));
    off += l;
  }
  const big = svg('text', { x: 50, y: 50, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 700, fill: 'currentColor', 'font-family': 'Georgia,serif' }); big.textContent = tot;
  const lab = svg('text', { x: 50, y: 63, 'text-anchor': 'middle', 'font-size': 9, fill: 'var(--soft)' }); lab.textContent = 'fanfic';
  ring.append(big, lab);
  box.append(h('h3', {}, 'Statuses'), h('div', { class: 'donut' }, ring,
    h('ul', { class: 'legend' }, counts.map(([s, n, c]) => h('li', {}, h('i', { style: `background:${c}` }), s, h('span', {}, String(n)))))));

  // classifiche a barre (si toccano per vedere quelle fanfic)
  const bars = (title, rows) => {
    if (!rows.length) return;
    const max = rows[0][1];
    box.append(h('h3', {}, title), h('div', { class: 'hbars' }, rows.map(([t, n]) =>
      h('button', { onclick: () => showTag(t), title: t }, h('em', { translate: 'no' }, t), h('s', { style: `width:${n / max * 100}%` }), h('span', {}, String(n))))));
  };
  bars('Ships you read most', top(all.map(e => e.relationships || []), 6));
  bars('Fandoms', top(all.map(e => e.fandoms || []), 5));

  // colonne: rating e fanfic aggiunte negli ultimi 12 mesi
  const columns = (title, data) => {
    const max = Math.max(1, ...data.map(d => d[1]));
    box.append(h('h3', {}, title),
      h('div', { class: 'cols' }, data.map(([, n]) => h('div', {}, h('b', {}, n ? String(n) : ''), h('i', { style: `height:${n / max * 100}%` })))),
      h('div', { class: 'colLab' }, data.map(([l]) => h('span', {}, l))));
  };
  const ratings = ['G', 'T', 'M', 'E', 'NR'].map(r => [r, all.filter(e => e.ratingShort === r).length]);
  if (ratings.some(r => r[1])) columns('Ratings', ratings);
  const now = new Date(), months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const n = all.filter(e => { const a = new Date(e.added || 0); return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth(); }).length;
    months.push([d.toLocaleString(loc, { month: 'narrow' }), n]);
  }
  columns('Added in the last 12 months', months);

  const tags = top(all.map(e => e.freeform || []), 14);
  if (tags.length) box.append(h('h3', {}, 'Tags you read most'), h('div', { class: 'tagwrap' },
    tags.map(([t, n]) => h('button', { translate: 'no', onclick: () => showTag(t) }, `${t} · ${n}`))));
  box.append(h('p', { class: 'note' }, 'Tap a ship, a fandom or a tag to see those fics in the library.'));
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
  const drawSt = () => chipRow(stBox, STATUSES.map(s => ({ id: s, name: s })), e.status, async s => { e.status = s; await upd(); drawSt(); });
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
  const setCh = async v => { e.chapter = Math.max(0, Math.min(total, v | 0)); chIn.value = e.chapter; await upd(); };
  chIn.onchange = () => setCh(+chIn.value);
  const prog = h('div', { class: 'row prog' },
    h('button', { 'aria-label': 'One chapter less', onclick: () => setCh((e.chapter || 0) - 1) }, '−'), chIn,
    h('button', { 'aria-label': 'One chapter more', onclick: () => setCh((e.chapter || 0) + 1) }, '+'),
    h('span', { class: 'note', style: 'margin:0' }, `of ${e.chaptersDone}${e.complete ? '' : e.chaptersTotal === '?' ? ' posted so far' : ` posted (${e.chaptersTotal} planned)`}`));

  // note
  const note = h('textarea', { rows: '4', placeholder: 'What you liked, what happened, why you stopped…' });
  note.value = e.note || '';
  let noteTimer; note.oninput = () => { clearTimeout(noteTimer); noteTimer = setTimeout(() => { e.note = note.value; upd(); }, 400); };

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
      !isSeries && e.series ? h('p', { class: 'note', style: 'margin:2px 0' }, `${e.series.name} · part ${e.series.index}`) : null,
      e.stub ? null : h('p', { class: 'note', style: 'margin:2px 0' }, (isSeries
        ? ['Series', `${e.works.length} fics`, e.words ? wordsTxt(e.words) : '', e.updated ? 'updated ' + e.updated : '']
        : [e.words ? wordsTxt(e.words) : '', `${e.chaptersDone}/${e.chaptersTotal} chapters`, e.complete ? 'complete' : 'WIP', e.updated ? 'updated ' + e.updated : '']).filter(Boolean).join(' · ')),
      h('div', { class: 'row', style: 'margin-top:8px' },
        isSeries ? null : ao3Btn(e.url, 'Open on AO3'),
        seriesUrl ? ao3Btn(seriesUrl, isSeries ? 'Open series on AO3' : 'Series on AO3') : null,
        !isSeries && !e.url ? h('span', { class: 'note', style: 'margin:0' }, 'No AO3 link in this file') : null)));

  // Le fanfic della serie: quelle dentro il libro-serie, oppure le altre parti già in libreria
  const partRow = (p, label) => {
    const le = lib.find(x => x.id === p.id);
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
    e.summary ? h('div', { class: 'tg' }, h('h3', {}, 'Summary'), h('p', { class: 'sum' }, e.summary)) : null,
    isSeries ? null : seriesSec,
    ...tagSecs.filter(Boolean),
    h('div', { class: 'tg' }, h('h3', {}, 'More'),
      h('div', { class: 'row' },
        isSeries ? null : h('button', { onclick: () => drawEdit(e) }, 'Edit details'),
        isSeries ? null : h('button', { onclick: () => { mergeBox.hidden = !mergeBox.hidden; } }, 'Merge with…'),
        h('button', { class: 'danger', onclick: async () => {
          if (!window.confirm(t('Remove “{title}” from your library? Your status, rating and notes for it will be deleted.', { title: e.title }))) return;
          await store.del('kv', KEY + e.id).catch(() => {});
          lib = lib.filter(x => x.id !== e.id); updateCount(); closeDetail();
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
    rating: h('select', {}, ['', 'General Audiences', 'Teen And Up Audiences', 'Mature', 'Explicit', 'Not Rated'].map(r => h('option', { value: r }, r || '—'))),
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
        if (ch[0]) { e.chaptersDone = +ch[0] || 1; e.chaptersTotal = ch[1] || String(e.chaptersDone); e.complete = e.chaptersTotal !== '?' && e.chaptersDone >= +e.chaptersTotal; }
        e.words = +String(f.words.value).replace(/\D/g, '') || 0;
        e.rating = f.rating.value;
        e.ratingShort = { 'General Audiences': 'G', 'Teen And Up Audiences': 'T', Mature: 'M', Explicit: 'E', 'Not Rated': 'NR' }[e.rating] || '';
        for (const k of ['fandoms', 'relationships', 'characters', 'freeform']) e[k] = lines(f[k]);
        e.summary = f.summary.value.trim();
        e.stub = false;
        const wid = (url.match(/works\/(\d+)/) || [])[1] || '';
        e.workId = wid || e.workId;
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
    rating: s(x.rating), ratingShort: { 'General Audiences': 'G', 'Teen And Up Audiences': 'T', Mature: 'M', Explicit: 'E', 'Not Rated': 'NR' }[s(x.rating)] || '',
    warnings: arr(x.warnings), categories: arr(x.categories), fandoms: arr(x.fandoms), relationships: arr(x.relationships),
    characters: arr(x.characters), freeform: arr(x.freeform), language: s(x.language), collections: arr(x.collections),
    series: x.series && typeof x.series === 'object' ? { name: s(x.series.name), index: +x.series.index || 1, url: absAo3(s(x.series.url)) } : null,
    words: +x.words || 0, chaptersDone: +x.chaptersDone || 1, chaptersTotal: s(String(x.chaptersTotal ?? '1')) || '1',
    complete: !!x.complete, published: s(x.published), updated: s(x.updated), summaryText: s(x.summaryText)
  });
  if (d.k === 's' && Array.isArray(d.works)) {
    const works = d.works.slice(0, 500).map(meta);
    return { id: await saveSeries({ name: s(d.name) || works[0]?.series?.name || 'Series', url: absAo3(s(d.url)) }, works), title: s(d.name), series: true };
  }
  const m = meta(d);
  return { id: await saveToLibrary(m, null), title: m.title };
}
// Solo il link: si salva subito, i dati arrivano dopo (segnalibro o file)
export async function addByLink(text) {
  const w = String(text).match(/archiveofourown\.org\/(?:collections\/[^/\s]+\/)?works\/(\d+)/);
  const se = String(text).match(/archiveofourown\.org\/series\/(\d+)/);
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
      words: 0, complete: true, chaptersDone: 0, chaptersTotal: '0', status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: Date.now(), thumb: '' });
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
  $('libImportStatus').textContent = `${how}: “${r.title}”.` + (r.why === 'login'
    ? ' ' + tr('Only the link is saved: this fic is visible only to people logged in to AO3. Download it from AO3 and open it in the app to get the details.')
    : r.why ? ' ' + tr('Only the link is saved: I couldn\'t reach AO3 (are you offline?). Share the link again later to get the details.') : '');
  ui.status = 'All'; ui.tags = []; ui.q = ''; $('libSearch').value = '';
  openDetail(r.id);
}
// Link condiviso da un'altra app ("Condividi → AO3 Covers")
export async function addFromShare(text) {
  await load();
  $('libImportStatus').textContent = tr('Reading the fic from AO3…');
  try { showAdded(await addFromText(text), 'Added from AO3'); }
  catch { $('libImportStatus').textContent = tr('That isn\'t an AO3 link (it should contain archiveofourown.org/works/… or /series/…).'); }
}
// Nell'app Android: controlla su AO3 tutta la libreria, piano piano.
// Fanfic: capitoli nuovi, dati aggiornati, eliminate o nascoste. Serie: fanfic nuove. Si può fermare.
const PACE = 4000;          // una pagina ogni 4 secondi: AO3 non si accorge nemmeno di noi
let checking = null;
// pausa che finisce prima se tocchi "Ferma"
const sleep = async ms => { for (let t0 = Date.now(); Date.now() - t0 < ms && !checking?.stop;) await new Promise(r => setTimeout(r, 300)); };
async function checkUpdates() {
  if (checking) return;
  const st = $('libImportStatus'), stop = $('libCheckStop');
  // Prima le serie: la pagina di una serie dice già come stanno tutte le sue fanfic, che così non si
  // chiedono una per una ad AO3. Poi le fanfic non complete e quelle salvate solo come link, poi le altre
  // (solo per sapere se ci sono ancora).
  const works = lib.filter(e => e.kind !== 'series' && e.workId);
  const series = lib.filter(e => e.kind === 'series' && seriesNum(e.url));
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
    const now = lib.find(x => x.id === e.id);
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
        const now = lib.find(x => x.id === e.id);
        if (now && !wasStub && (now.chaptersDone || 0) > before) res.chapters++;
        await mark(e, '');
      } else {
        const before = e.works?.length || 0;
        const chBefore = new Map(lib.filter(x => x.workId && !x.stub).map(x => [x.workId, x.chaptersDone || 0]));
        const data = await seriesData(seriesNum(e.url));
        const r = await importAo3(data);
        const now = lib.find(x => x.id === r.id);
        if (now && !e.stub && (now.works?.length || 0) > before) res.newFics++;
        await mark(now || e, '');
        for (const w of data.works) {
          if (!w.workId) continue;
          covered.add(w.workId);
          const le = lib.find(x => x.workId === w.workId && x.kind !== 'series');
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
  if (res.chapters || res.newFics) ui.status = 'WIP';
  drawList();
}
export async function addFromHash(json) {
  await load();
  const r = await importAo3(JSON.parse(json));
  showAdded(r, 'Added from AO3');
}

// Fanfic già pronte (EPUB con copertina fatti con l'app, EPUB o HTML di AO3): solo nella libreria, senza rifare nulla
async function importFiles(files) {
  const st = $('libImportStatus');
  let ok = 0, series = 0;
  const bad = [];
  for (const [i, f] of files.entries()) {
    st.textContent = `Adding ${i + 1} of ${files.length}…`;
    try {
      if (/\.epub$/i.test(f.name) || f.type === 'application/epub+zip') {
        const b = await readEpub(f);
        const info = await libraryInfo(b);
        await addBook(b, info);
        if (info.works.length > 1) series++;
      } else await addBook(await readAO3Html(f), null);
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
  $('libRandomBtn').onclick = randomPick;
  if (isNative) { $('libCheckBtn').hidden = false; $('libCheckBtn').onclick = checkUpdates; }
  $('libCheckStop').onclick = () => { if (checking) checking.stop = true; };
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
  $('libImportIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); };
  let st;
  $('libSearch').oninput = e => { clearTimeout(st); st = setTimeout(() => { ui.q = e.target.value.trim(); drawList(); }, 200); };
  $('libSort').onchange = e => { ui.sort = e.target.value; drawList(); };
  // Menu che salgono dal basso: "Aggiungi" e gli strumenti della libreria
  const openSheet = id => { closeSheets(); $('sheetBg').hidden = false; $(id).classList.add('open'); $(id).querySelector('button,label')?.focus({ preventScroll: true }); };
  $('libAddBtn').onclick = () => openSheet('sheetAdd');
  $('libToolsBtn').onclick = () => openSheet('sheetTools');
  $('sheetBg').onclick = closeSheets;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });
  for (const s of document.querySelectorAll('.sheet')) s.addEventListener('click', e => { if (e.target.closest('button,label')) setTimeout(closeSheets, 0); });
}
function closeSheets() {
  $('sheetBg').hidden = true;
  document.querySelectorAll('.sheet.open').forEach(s => s.classList.remove('open'));
}
export async function showLibrary() {
  await load();
  if (ui.open && lib.some(e => e.id === ui.open)) openDetail(ui.open); else closeDetail();
}
