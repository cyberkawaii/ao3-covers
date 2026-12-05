import { readBook, buildEpubFromHtml, addCoverToEpub, fileNameFor, libraryInfo, absAo3, unpackAppEpub, RATING_SHORT, MOST_EXPLICIT_FIRST } from './epub.js';
import { parseShip, groupName, shipKey, findPhotos, findShipName, searchLinks, loadImage, thumbUrl, forgetImages } from './photos.js';
import { W, H, TEMPLATES, COLORS, TITLE_FONTS, PHOTO_FX, TITLE_SIZES, TITLE_CASES, render, renderPhotoThumb, einkPreview, toJpeg, fontsReady } from './covers.js';
import * as store from './store.js';
import { initLibrary, showLibrary, showStats, addBook, saveSeries, setThumb, libId, addFromHash, addFromShare } from './library.js';
import { isNative, saveOrDownload, readClipboard, onShared } from './native.js';
import { ao3Link } from './ao3read.js';
import { bookmarkletCode } from './bookmarklet.js';
import { initI18n, setLang, getLang, onLangChange, tr } from './i18n.js';
initI18n();

const $ = id => document.getElementById(id);
const OPT_DEFAULTS = { badgeRating: true, badgeWip: true, badgeWords: false, notesAtEnd: false, embedImages: false, autoUpdate: true, mergeSeries: false };
let made = [];    // EPUB creati in questa sessione, per il riepilogo
let batchDesign = null;   // { tpl, style }: stesso design per le fanfic successive
let opts = { ...OPT_DEFAULTS };
let books = [];   // file letti
let jobs = [];    // copertine da fare
let cur = null;   // lavoro in corso
let ji = 0;
let lastOut = null;

/* ---------- opzioni ---------- */
async function loadOpts() {
  try { opts = { ...OPT_DEFAULTS, ...(await store.get('kv', 'opts')) }; } catch { /* memoria non disponibile */ }
  for (const k of Object.keys(OPT_DEFAULTS)) {
    const el = $('o-' + k);
    el.checked = !!opts[k];
    el.onchange = () => { opts[k] = el.checked; store.put('kv', 'opts', opts).catch(() => {}); };
  }
}

/* ---------- caricamento file ---------- */
async function addFiles(fileList) {
  for (const f of fileList) {
    const li = document.createElement('li');
    li.textContent = `Reading ${f.name}…`;
    $('queue').append(li);
    try {
      const b = await readBook(f);
      books.push(b);
      if (b.type === 'epub') {
        // Un EPUB fatto con l'app ha i dati della fanfic nella pagina iniziale: si usano quelli
        const info = await libraryInfo(b).catch(() => null);
        if (info?.works.length === 1 && info.works[0] !== b.meta) b.meta = { ...b.meta, ...info.works[0] };
        await addBook(b, info);
        // Le parti dentro un EPUB fatto con l'app, per poterle unire a una parte nuova della serie.
        // Si aprono tutti i capitoli solo se c'è una serie; altrimenti solo se apri l'anteprima.
        if (info?.works.some(w => w.series)) b.appWorks = await unpackAppEpub(b).catch(() => null);
        else b.appUnpack = () => unpackAppEpub(b).catch(() => null);
      } else await addBook(b, null);
      const m = b.meta;
      li.textContent = b.appWorks?.length > 1
        ? `${b.appWorks[0].meta.series?.name || m.title} — series book with ${b.appWorks.length} parts · EPUB`
        : `${m.title} — ${m.authors.join(', ')}${m.series ? ` · ${m.series.name} #${m.series.index}` : ''}${b.type === 'epub' ? ' · EPUB' : ''}`;
    } catch (e) {
      li.className = 'err';
      li.textContent = `${f.name}: ${e.message}`;
    }
  }
  $('queueActions').hidden = !books.length;
}

function makeJobs() {
  const list = [];
  let rest = [...books];
  {
    // Parti di una serie: file HTML di AO3, e parti dentro EPUB già fatti con l'app
    // (così a un libro-serie già unito basta aggiungere l'HTML della parte nuova)
    const bySeries = new Map();
    const addPart = (w, src) => {
      const k = w.meta.series.name;
      bySeries.set(k, [...(bySeries.get(k) || []), { w, src }]);
    };
    for (const b of rest) {
      if (b.type === 'html' && b.meta.series) addPart(b, b);
      else if (b.type === 'epub' && b.appWorks) for (const w of b.appWorks) if (w.meta.series) addPart(w, b);
    }
    for (const [name, items] of bySeries) {
      const fromSeriesBook = items.some(i => i.src.appWorks?.length > 1);
      if (!opts.mergeSeries && !fromSeriesBook) continue;
      // Una sola copia per parte: l'HTML appena scaricato vince sulla copia dentro l'EPUB
      const byIdx = new Map();
      for (const i of items) {
        const k = i.w.meta.series.index, prev = byIdx.get(k);
        if (!prev || (prev.w.fromEpub && !i.w.fromEpub)) byIdx.set(k, i);
      }
      const parts = [...byIdx.values()].map(i => i.w);
      if (parts.length < 2) continue;
      const used = new Set(items.map(i => i.src));
      parts.sort((a, b) => a.meta.series.index - b.meta.series.index);
      const f = parts[0].meta;
      const meta = {
        ...f, title: name, mergedSeries: true, workId: '', url: parts[0].meta.series.url || '',
        authors: [...new Set(parts.flatMap(p => p.meta.authors))],
        series: { name, index: 1 }, summary: `Complete series: ${parts.map(p => p.meta.title).join(' · ')}`,
        words: parts.reduce((s, p) => s + p.meta.words, 0), complete: parts.every(p => p.meta.complete),
        ratingShort: MOST_EXPLICIT_FIRST.map(r => RATING_SHORT[r]).find(r => parts.some(p => p.meta.ratingShort === r)) || ''
      };
      list.push({ kind: 'merged', works: parts, meta, memKey: 'series:' + name });
      rest = rest.filter(b => !used.has(b));
    }
  }
  for (const b of rest) {
    const meta = { ...b.meta, summary: b.meta.summaryText };
    list.push({ kind: b.type, book: b, works: b.type === 'html' ? [b] : null, meta, memKey: b.meta.workId ? 'work:' + b.meta.workId : 'file:' + b.fileName });
  }
  return list;
}

/* ---------- passaggi ---------- */
function showStep(step) {
  for (const s of ['photo', 'tpl', 'prev', 'done', 'summary']) $('step-' + s).hidden = s !== step;
  document.querySelector('.steps').hidden = step === 'summary';
  document.querySelectorAll('.steps button').forEach(b => {
    if (b.dataset.step === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    b.disabled = (b.dataset.step === 'tpl' && !cur?.photo) || (b.dataset.step === 'prev' && !(cur?.photo && cur?.tpl));
  });
  if (step === 'tpl') drawTemplates();
  if (step === 'prev') drawPreview();
  $('step-' + step).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function resolvePhoto(c) {
  if (c.kind === 'two') {
    const [a, b] = await Promise.all([resolvePhoto(c.a), resolvePhoto(c.b)]);
    return joinPhotos(a, b, c.split);
  }
  let imgs;
  if (c.kind === 'user') {
    const blob = await store.get('photos', c.id);
    if (!blob) throw new Error('Photo not found');
    imgs = [await loadImage(URL.createObjectURL(blob))];
  } else imgs = await Promise.all(c.imgs.map(i => loadImage(i.url)));
  const adj = imgs.map((_, i) => ({ zoom: 1, fx: 0.5, fy: 0.28, flip: false, ...(c.adj?.[i] || {}) }));
  return { imgs, adj };
}
const sameCand = (a, b) => a && b && JSON.stringify(a.kind === 'user' ? a.id : a.imgs.map(i => i.url)) === JSON.stringify(b.kind === 'user' ? b.id : b.imgs.map(i => i.url));
const joinPhotos = (a, b, split) => ({ imgs: [...a.imgs, ...b.imgs], adj: [...a.adj, ...b.adj], parts: [a.imgs.length], split: split || 'side' });
const RAIL = ['photoRail', 'photoRail2'], STATUS = ['photoStatus', 'photoStatus2'];

// Una o due foto: cur.pick[0] è la ship principale, cur.pick[1] la seconda
function combine() {
  const [a, b] = cur.pick;
  if (cur.two && a && b) {
    cur.photo = { kind: 'two', a: a.c, b: b.c, split: cur.split };
    cur.photoImgs = joinPhotos(a.imgs, b.imgs, cur.split);
  } else if (a) { cur.photo = a.c; cur.photoImgs = a.imgs; }
  else { cur.photo = null; cur.photoImgs = null; }
  $('photoNext').disabled = !(a && b);
}
// Dopo la foto: il design (o subito l'anteprima, se si usa lo stesso design per tutte le fanfic)
function afterPhoto() {
  if (batchDesign && !cur.tpl) {
    cur.tpl = TEMPLATES.find(t => t.id === batchDesign.tpl) || TEMPLATES[0];
    cur.style = { ...batchDesign.style };
  }
  showStep(batchDesign && cur.tpl ? 'prev' : 'tpl');
}
function pick(slot, c, imgs) {
  cur.pick[slot] = { c, imgs };
  combine();
  if (!cur.two) return afterPhoto();
  if (cur.pick[0] && cur.pick[1]) return afterPhoto();
  if (slot === 0) $('second').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function addPhotoCard(c, { first = false, select = false, slot = 0 } = {}) {
  const sl = cur.slots[slot];
  if (!sl || sl.cands.some(x => sameCand(x, c))) return;
  sl.cands.push(c);
  const rail = $(RAIL[slot]);
  const b = document.createElement('button');
  b.setAttribute('aria-pressed', 'false');
  const cv = document.createElement('canvas');
  const cap = document.createElement('div');
  cap.className = 'cap';
  const src = c.kind === 'user' ? 'your photo' : c.note || [...new Set(c.imgs.map(i => i.source))].join(' + ');
  cap.innerHTML = '<b></b> · <span translate="no"></span>';
  cap.querySelector('b').textContent = c.tag;
  cap.querySelector('span').textContent = src;
  if (c.search) b.dataset.search = '1';
  b.title = c.imgs ? c.imgs.map(i => i.label).join(' + ') : '';
  b.append(cv, cap);
  const span = cap.querySelector('span');
  // miniatura leggera; se non arriva, la scheda resta e si può riprovare
  const loadThumb = () => {
    b.classList.remove('failed'); span.textContent = src;
    return resolveThumb(c).then(p => {
      renderPhotoThumb(cv, p);
      if (select) b.setAttribute('aria-pressed', 'true');
    }).catch(() => { b.classList.add('failed'); span.textContent = tr('couldn\'t load: tap to retry'); });
  };
  b.onclick = async () => {
    if (b.classList.contains('failed')) { loadThumb(); return; }
    const was = span.textContent; span.textContent = tr('loading…');
    let imgs;
    try { imgs = await resolvePhoto(c); } catch { b.classList.add('failed'); span.textContent = tr('couldn\'t load: tap to retry'); return; }
    span.textContent = was;
    rail.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    pick(slot, c, imgs);
  };
  if (first) rail.prepend(b); else rail.append(b);
  loadThumb();
}
// Per le schede: foto piccole (si scaricano in fretta anche sul telefono)
async function resolveThumb(c) {
  if (c.kind === 'two' || c.kind === 'user') return resolvePhoto(c);
  const imgs = await Promise.all(c.imgs.map(i => loadImage(thumbUrl(i.url)).catch(() => loadImage(i.url))));
  return { imgs, adj: imgs.map((_, i) => ({ zoom: 1, fx: 0.5, fy: 0.28, flip: false, ...(c.adj?.[i] || {}) })) };
}

/* ---------- seconda foto (es. la ship che diventa principale nei volumi dopo) ---------- */
function shipOptions(job, mainKey) {
  const works = job.works || [job.book];
  const seen = new Map();
  const add = (w, rel) => {
    const ship = parseShip({ relationships: [rel], characters: [] });
    if (!ship.members.length) return;
    const group = groupName(w.meta), key = shipKey(ship, group);
    if (key === mainKey || seen.has(key)) return;
    const part = job.kind === 'merged' ? w.meta.series?.index : null;
    seen.set(key, { ship, group, key, name: ship.members.map(m => m.stage).join(' × ') + (part ? ` · from part ${part}` : '') });
  };
  for (const w of works) if (w.meta.relationships?.[0]) add(w, w.meta.relationships[0]);
  for (const w of works) for (const r of w.meta.relationships || []) add(w, r);
  return [...seen.values()];
}
function drawSplitChips() {
  chips($('splitChips'), [{ id: 'side', name: 'Side by side' }, { id: 'stack', name: 'One above the other' }], cur.split, id => {
    cur.split = id; drawSplitChips(); combine();
  });
}
async function openSecond(prefKey) {
  cur.two = true;
  $('second').hidden = false; $('addSecondRow').hidden = true;
  const sel = $('ship2Sel');
  sel.innerHTML = '';
  for (const [i, o] of cur.ship2Opts.entries()) sel.add(new Option(o.name, String(i)));
  sel.add(new Option('Another ship (my own photo only)', 'none'));
  const pi = cur.ship2Opts.findIndex(o => o.key === prefKey);
  sel.value = pi >= 0 ? String(pi) : cur.ship2Opts.length ? '0' : 'none';
  drawSplitChips();
  await chooseShip2();
  combine();
}
async function chooseShip2() {
  const mine = cur;
  const o = cur.ship2Opts[+$('ship2Sel').value];
  const ship = o ? o.ship : { members: [], romantic: false, label: '' };
  const group = o ? o.group : cur.group;
  const sl = { ship, group, key: o ? o.key : '', cands: [], shipName: '' };
  cur.slots[1] = sl;
  if (cur.pick[1] && !cur.keepPick1) cur.pick[1] = null;
  cur.keepPick1 = false;
  $('photoRail2').innerHTML = ''; clearSearch(1);
  setLinks(1);
  if (cur.pick[1]) addPhotoCard({ ...cur.pick[1].c, tag: 'Chosen last time' }, { select: true, slot: 1 });
  if (sl.key) {
    try {
      sl.shipName = (await store.get('kv', 'shipName:' + sl.key)) || '';
      const mem = await store.get('kv', 'ship:' + sl.key);
      if (mem && cur.slots[1] === sl) addPhotoCard({ ...mem, tag: 'Chosen last time' }, { slot: 1 });
      for (const id of (await store.get('kv', 'shipUser:' + sl.key)) || []) if (cur.slots[1] === sl) addPhotoCard({ kind: 'user', id, tag: 'Your photo' }, { slot: 1 });
    } catch { /* nessuna memoria */ }
  }
  // nel frattempo sei passata a un'altra fanfic (o hai cambiato seconda ship): non si tocca niente
  if (cur !== mine || cur.slots[1] !== sl) return;
  combine();
  searchPhotos(1);
}
function closeSecond() {
  cur.two = false; cur.pick[1] = null; cur.slots[1] = null;
  $('second').hidden = true; $('addSecondRow').hidden = !cur.canTwo;
  $('photoRail2').innerHTML = ''; clearSearch(1);
  combine();
}
$('addSecondBtn').onclick = () => openSecond();
$('removeSecondBtn').onclick = closeSecond;
$('ship2Sel').onchange = chooseShip2;
$('photoNext').onclick = () => afterPhoto();

/* ---------- anteprima della fanfic (solo testo: niente immagini o codice del file) ---------- */
let peek = null;
function peekBlocks(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,.landmark,h2.toc-heading').forEach(x => x.remove());
  const clean = s => s.replace(/\s+/g, ' ').trim();
  const out = [];
  for (const el of d.body.querySelectorAll('p,h1,h2,h3,h4,h5,li,pre')) {
    if (el.querySelector('p,li')) continue;
    const t = clean(el.textContent);
    if (t) out.push({ h: /^H/.test(el.tagName), t });
  }
  if (!out.length) {
    d.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    for (const t of (d.body.textContent || '').split(/\n+/).map(clean)) if (t) out.push({ h: false, t });
  }
  return out;
}
function peekChapters(job) {
  const works = job.works || job.book?.appWorks;
  if (works?.length) {
    const many = works.length > 1, part = getLang() === 'it' ? 'Parte' : 'Part';
    return works.flatMap(w => w.chapters.map(c => ({
      name: (many ? (w.meta.series?.index ? `${part} ${w.meta.series.index}` : w.meta.title) + ' · ' : '') + c.title,
      load: async () => c.html
    })));
  }
  const b = job.book;
  if (b?.type !== 'epub') return [];
  // EPUB non fatto con l'app: le pagine nell'ordine del libro
  const opf = new DOMParser().parseFromString(b.opfText, 'application/xml');
  const items = new Map([...opf.getElementsByTagName('item')].map(x => [x.getAttribute('id'), x]));
  return [...opf.getElementsByTagName('itemref')].map(r => items.get(r.getAttribute('idref')))
    .filter(x => x && /html/.test(x.getAttribute('media-type') || '') && !/\bnav\b/.test(x.getAttribute('properties') || ''))
    .map(x => ({ name: '', scan: true, load: async () => (await b.zip.text(b.base + decodeURI(x.getAttribute('href')))) || '' }));
}
function setupPeek(job) {
  peek = { job, list: null, blocks: [], shown: 0 };
  $('peekText').innerHTML = ''; $('peekMore').hidden = true; $('peekPick').hidden = true;
  const m = job.meta, info = $('peekInfo');
  info.innerHTML = '';
  const line = (label, text) => {
    if (!text) return;
    const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = label; s.setAttribute('translate', 'no'); s.textContent = text;
    p.append(b, ' ', s); info.append(p);
  };
  line('Summary:', m.summary || m.summaryText);
  line('Relationships:', (m.relationships || []).join(', '));
  line('Characters:', (m.characters || []).join(', '));
  const ff = m.freeform || [];
  line('Tags:', ff.slice(0, 25).join(', ') + (ff.length > 25 ? '…' : ''));
  const open = localStorage.getItem('peekOpen') === '1';
  if ($('peek').open !== open) $('peek').open = open; else if (open) loadPeek();
}
$('peek').ontoggle = () => {
  localStorage.setItem('peekOpen', $('peek').open ? '1' : '0');
  if ($('peek').open) loadPeek();
};
async function loadPeek() {
  const p = peek;
  if (!p || p.list) return;
  p.list = [];
  const bk = p.job.book;
  if (bk?.appUnpack && bk.appWorks === undefined) bk.appWorks = await bk.appUnpack();
  let list = peekChapters(p.job);
  if (list[0]?.scan) {
    const kept = [];
    for (const c of list) {
      const html = await c.load().catch(() => '');
      if (/id="(preface|afterword)"/.test(html)) continue;
      const blocks = peekBlocks(html);
      if (blocks.length < 2) continue;   // copertina, frontespizio…
      kept.push({ name: (blocks.find(x => x.h)?.t || '').slice(0, 60) || `${getLang() === 'it' ? 'Sezione' : 'Section'} ${kept.length + 1}`, blocks, load: async () => '' });
    }
    list = kept;
  }
  if (peek !== p) return;
  p.list = list;
  if (!list.length) {
    const n = document.createElement('p'); n.textContent = 'No text to preview in this file.'; $('peekInfo').append(n);
    return;
  }
  const sel = $('peekSel');
  sel.innerHTML = '';
  list.forEach((c, i) => sel.add(new Option(c.name, String(i))));
  $('peekPick').hidden = list.length < 2;
  sel.onchange = () => showPeek(+sel.value);
  showPeek(0);
}
async function showPeek(i) {
  const p = peek, c = p.list[i];
  const blocks = c.blocks || peekBlocks(await c.load());
  if (peek !== p) return;
  p.blocks = blocks; p.shown = 0;
  $('peekText').innerHTML = ''; $('peekText').scrollTop = 0;
  morePeek(15);
}
function morePeek(n = 30) {
  const p = peek, box = $('peekText');
  for (const b of p.blocks.slice(p.shown, p.shown + n)) {
    const e = document.createElement(b.h ? 'h3' : 'p');
    e.textContent = b.t; box.append(e);
  }
  p.shown = Math.min(p.blocks.length, p.shown + n);
  $('peekMore').hidden = p.shown >= p.blocks.length;
}
$('peekMore').onclick = () => morePeek();

async function startJob(i, { manual = false } = {}) {
  ji = i; const job = jobs[i];
  forgetImages();
  const group = groupName(job.meta);
  const ship = parseShip(job.meta);
  const key = shipKey(ship, group);
  cur = {
    job, group, ship, key, photo: null, photoImgs: null, tpl: null, style: { ...STYLE_DEFAULT }, shipName: '',
    slots: [{ ship, group, key, cands: [], shipName: '' }, null], pick: [null, null], two: false, split: 'side', redo: manual
  };
  cur.ship2Opts = shipOptions(job, key);
  cur.canTwo = job.kind === 'merged' || cur.ship2Opts.length > 0;
  $('second').hidden = true; $('addSecondRow').hidden = !cur.canTwo;
  $('photoRail2').innerHTML = ''; $('photoNext').disabled = true;
  $('addSecondBtn').textContent = cur.ship2Opts.length ? `+ Add a second photo (${cur.ship2Opts[0].name.split(' · ')[0]}…)` : '+ Add a second photo';
  inWork = true; showTab('covers');
  $('ficTitle').textContent = job.meta.title;
  $('ficSub').textContent = [job.meta.authors.join(', '), ship.label || group].filter(Boolean).join(' · ');
  $('ficCount').textContent = jobs.length > 1 ? `${i + 1} of ${jobs.length}` : '';
  setupPeek(job);
  $('photoRail').innerHTML = ''; clearSearch(0); clearSearch(1);
  $('prevNotice').hidden = true;
  closeAdjust();
  $('shipNameIn').value = '';
  $('shipNameIn').closest('.shipname').hidden = ship.members.length < 2;
  try { cur.shipName = (await store.get('kv', 'shipName:' + cur.key)) || ''; } catch { /* nessuna memoria */ }
  setShipName(cur.shipName);

  // Scelte ricordate: prima la fanfic, poi la ship
  let workMem = null, shipMem = null, userIds = [];
  try {
    workMem = await store.get('kv', job.memKey);
    shipMem = await store.get('kv', 'ship:' + cur.key);
    userIds = (await store.get('kv', 'shipUser:' + cur.key)) || [];
  } catch { /* nessuna memoria */ }
  if (shipMem) addPhotoCard({ ...shipMem, tag: 'Chosen last time' }, { select: true });
  userIds.forEach(id => addPhotoCard({ kind: 'user', id, tag: 'Your photo' }));

  if (workMem?.photo) {
    try {
      const wp = workMem.photo;
      if (wp.kind === 'two') {
        const [a, b] = await Promise.all([resolvePhoto(wp.a), resolvePhoto(wp.b)]);
        cur.pick = [{ c: wp.a, imgs: a }, { c: wp.b, imgs: b }];
        cur.split = wp.split || 'side';
        cur.keepPick1 = true;
        openSecond(wp.ship2);
        addPhotoCard({ ...wp.a, tag: 'Chosen last time' }, { select: true });
      } else {
        cur.pick[0] = { c: wp, imgs: await resolvePhoto(wp) };
      }
      combine();
      cur.tpl = TEMPLATES.find(t => t.id === workMem.tpl) || TEMPLATES[0];
      cur.style = { ...STYLE_DEFAULT, ...(workMem.style || {}) };
      $('prevNotice').textContent = 'I recognized this fic: using the same cover as last time, updated with the new details.';
      $('prevNotice').hidden = false;
      showStep('prev');
      // Fic già nota (es. WIP con capitoli nuovi): crea subito l'EPUB con la stessa copertina
      if (opts.autoUpdate && !manual) return confirm({ auto: true });
    } catch { cur.pick = [null, null]; combine(); showStep('photo'); }
  } else showStep('photo');

  searchPhotos(0);
}

function setShipName(name) {
  cur.shipName = name; cur.slots[0].shipName = name;
  $('shipNameIn').value = name;
  setLinks(0);
}
function setLinks(slot) {
  const sl = cur.slots[slot];
  const links = searchLinks(sl.ship, sl.group, sl.shipName);
  $(slot ? 'pinLink2' : 'pinLink').href = links.pinterest; $(slot ? 'xLink2' : 'xLink').href = links.x;
}

// Ricerca automatica
async function searchPhotos(slot = 0) {
  if (!cur?.slots[slot]) return;
  const mine = cur, sl = cur.slots[slot], st = $(STATUS[slot]);
  const alive = () => cur === mine && cur.slots[slot] === sl;
  const { ship, group } = sl;
  if (!ship.members.length) { st.textContent = slot ? 'Use your own photo or the search buttons.' : 'No ship listed: use your own photo or the search buttons.'; return; }
  if (!sl.shipName && ship.members.length > 1) {
    st.textContent = 'Looking up the ship name…';
    const n = await findShipName(ship);
    if (!alive()) return;
    if (n) {
      if (slot) { sl.shipName = n; setLinks(1); } else setShipName(n);
      store.put('kv', 'shipName:' + sl.key, n).catch(() => {});
    }
  }
  st.textContent = 'Searching for photos…';
  const res = await findPhotos(ship, group, msg => { if (alive()) st.textContent = msg; });
  if (!alive()) return;
  sl.results = res.candidates; sl.filters = res.filters;
  // si parte da "insieme" o "stesso servizio": le copertine più armoniose
  sl.filter = (['together', 'shoot', 'mixed', 'm0'].find(id => res.filters.some(f => f.id === id))) || res.filters[0]?.id || '';
  drawSearch(slot);
  const total = res.candidates.length;
  st.textContent = total
    ? 'Newest photos first. Use the buttons above to switch between photos from the same shoot, each member and the group. Scroll and tap the one you like.'
    : res.errors ? 'I can\'t search for photos (are you offline?). You can use your own photo.' : 'No photos found for this ship. Use your own photo or search Pinterest or X.';
}
// Le proposte del gruppo scelto (insieme, stesso servizio, un membro…), 12 alla volta
const FILTER = ['photoFilter', 'photoFilter2'], MORE = ['photoMoreRow', 'photoMoreRow2'], PAGE = 12;
function clearSearch(slot) {
  $(FILTER[slot]).innerHTML = ''; $(MORE[slot]).hidden = true;
}
function drawSearch(slot, more = false) {
  const sl = cur.slots[slot];
  if (!sl?.results) return clearSearch(slot);
  const rail = $(RAIL[slot]);
  const list = sl.results.filter(c => c.group === sl.filter);
  if (!more) {
    rail.querySelectorAll('[data-search]').forEach(b => b.remove());
    sl.cands = sl.cands.filter(c => !c.search);
    sl.shown = 0;
    chips($(FILTER[slot]), sl.filters.length > 1 ? sl.filters.map(f => ({ id: f.id, name: `${f.name} · ${f.count}` })) : [], sl.filter, id => {
      sl.filter = id; drawSearch(slot); rail.scrollLeft = 0;
    });
  }
  list.slice(sl.shown, sl.shown + PAGE).forEach(c => addPhotoCard(c, { slot }));
  sl.shown = Math.min(list.length, sl.shown + PAGE);
  $(MORE[slot]).hidden = sl.shown >= list.length;
}
$('photoMore').onclick = () => drawSearch(0, true);
$('photoMore2').onclick = () => drawSearch(1, true);

/* ---------- grafica e anteprima ---------- */
function chips(box, items, current, onPick, swatch = false) {
  box.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(it.id === current));
    if (swatch) {
      const s = document.createElement('span'); s.className = 'sw';
      s.style.background = it.id === 'auto' ? 'conic-gradient(#e7a6bd,#9cc1e6,#a9bfa0,#e9c46a,#e7a6bd)' : it.id;
      b.append(s);
    }
    b.append(it.name);
    b.onclick = () => onPick(it.id);
    box.append(b);
  }
}
const STYLE_DEFAULT = { color: 'auto', font: 'auto', fx: 'none', size: 'M', case: 'auto' };
const TPL_THUMB = 0.3;   // le miniature dei modelli: 360×540 invece di 1200×1800
function drawTemplates() {
  chips($('colorChips'), COLORS, cur.style.color, id => { cur.style.color = id; drawTemplates(); }, true);
  chips($('fontChips'), TITLE_FONTS, cur.style.font, id => { cur.style.font = id; drawTemplates(); });
  chips($('fxChips'), PHOTO_FX, cur.style.fx || 'none', id => { cur.style.fx = id; drawTemplates(); });
  chips($('sizeChips'), TITLE_SIZES, cur.style.size || 'M', id => { cur.style.size = id; drawTemplates(); });
  chips($('caseChips'), TITLE_CASES, cur.style.case || 'auto', id => { cur.style.case = id; drawTemplates(); });
  const rail = $('tplRail');
  const keep = rail.scrollLeft;
  rail.innerHTML = '';
  for (const t of TEMPLATES) {
    const b = document.createElement('button');
    b.setAttribute('aria-pressed', String(cur.tpl === t));
    const cv = document.createElement('canvas');
    const cap = document.createElement('div');
    cap.className = 'cap'; cap.innerHTML = '<b></b>'; cap.firstChild.textContent = t.name;
    b.append(cv, cap);
    rail.append(b);
    // miniatura: la stessa copertina disegnata in piccolo (a grandezza piena sarebbero 10 volte più lente)
    requestAnimationFrame(() => render(cv, t, cur.job.meta, cur.photoImgs, opts, cur.style, TPL_THUMB));
    b.onclick = () => { cur.tpl = t; showStep('prev'); };
  }
  rail.scrollLeft = keep;
}
// Design a caso: modello, colore, carattere ed effetto (a volte quelli "automatici", che vanno sempre bene)
function randomDesign() {
  if (!cur?.photo) return;
  const any = a => a[Math.floor(Math.random() * a.length)];
  const others = TEMPLATES.filter(t => t !== cur.tpl);
  cur.tpl = any(others.length ? others : TEMPLATES);
  cur.style = {
    color: Math.random() < 0.35 ? 'auto' : any(COLORS).id,
    font: Math.random() < 0.4 ? 'auto' : any(TITLE_FONTS).id,
    fx: Math.random() < 0.45 ? 'none' : any(PHOTO_FX).id,
    size: Math.random() < 0.7 ? 'M' : any(TITLE_SIZES).id,
    case: Math.random() < 0.75 ? 'auto' : any(TITLE_CASES).id
  };
  showStep('prev');
}
$('randomBtn').onclick = randomDesign;
$('randomAgainBtn').onclick = randomDesign;
function drawPreview(eink = true) {
  render($('bigCanvas'), cur.tpl, cur.job.meta, cur.photoImgs, opts, cur.style);
  if (eink) einkPreview($('bigCanvas'), $('einkCanvas'));
  const more = jobs.length - ji - 1;
  $('batchRow').hidden = cur.redo || more < 1;
  $('batchText').textContent = more === 1 ? 'Use this design for the next fic too' : `Use this design for the next ${more} fics too`;
  $('batchIn').checked = !!batchDesign;
  if (batchDesign) batchDesign = { tpl: cur.tpl.id, style: { ...cur.style } };
}
$('batchIn').onchange = e => { batchDesign = e.target.checked && cur?.tpl ? { tpl: cur.tpl.id, style: { ...cur.style } } : null; };

/* ---------- regolazione della foto ---------- */
let adjI = 0;
function adjNames() {
  const P = cur.photoImgs, n1 = P.parts?.[0];
  return P.imgs.map((_, i) => {
    if (!n1) return { id: i, name: `Photo ${i + 1}` };
    const first = i < n1, k = first ? n1 : P.imgs.length - n1, j = first ? i : i - n1;
    return { id: i, name: `${first ? '1st' : '2nd'} ship${k > 1 ? ` · ${j + 1}` : ''}` };
  });
}
function openAdjust() {
  adjI = 0;
  $('step-prev').classList.add('adjusting');
  $('adjustPanel').hidden = false; $('prevActions').hidden = true;
  $('adjWhich').hidden = cur.photoImgs.imgs.length < 2;
  pickAdj(0);
}
function pickAdj(i) {
  adjI = i;
  chips($('adjWhich'), adjNames(), adjI, pickAdj);
  syncAdj();
}
const zoomOf = v => 1 + 2 * v * v, sliderOf = z => Math.min(1, Math.sqrt(Math.max(0, z - 1) / 2));
function syncAdj() { $('adjZoom').value = sliderOf(cur.photoImgs.adj[adjI].zoom); }
function closeAdjust() {
  $('step-prev').classList.remove('adjusting');
  $('adjustPanel').hidden = true; $('prevActions').hidden = false;
}
let redrawPending = false;
function redrawSoon() {
  if (redrawPending) return;
  redrawPending = true;
  requestAnimationFrame(() => { redrawPending = false; drawPreview(false); });
}
$('adjustBtn').onclick = openAdjust;
$('adjDone').onclick = () => { closeAdjust(); drawPreview(); };
$('adjZoom').oninput = e => { cur.photoImgs.adj[adjI].zoom = zoomOf(+e.target.value); redrawSoon(); };
$('adjFlip').onclick = () => { const a = cur.photoImgs.adj[adjI]; a.flip = !a.flip; redrawSoon(); };
$('adjReset').onclick = () => { Object.assign(cur.photoImgs.adj[adjI], { zoom: 1, fx: 0.5, fy: 0.28, flip: false }); syncAdj(); redrawSoon(); };
{
  const cv = $('bigCanvas');
  let drag = null;
  cv.addEventListener('pointerdown', e => {
    if ($('adjustPanel').hidden) return;
    drag = { x: e.clientX, y: e.clientY };
    cv.setPointerCapture(e.pointerId); cv.classList.add('dragging');
  });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const k = W / cv.clientWidth;
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    drag = { x: e.clientX, y: e.clientY };
    const a = cur.photoImgs.adj[adjI], img = cur.photoImgs.imgs[adjI];
    const P = cur.photoImgs, n = P.imgs.length, n1 = P.parts?.[0];
    let aw = W / n, ah = H;
    if (n1) {   // due ship: ogni foto sta nella sua metà
      const k = adjI < n1 ? n1 : n - n1;
      if (P.split === 'stack') { aw = W / k; ah = H / 2; } else { aw = W / 2 / k; }
    }
    const s = Math.max(aw / img.naturalWidth, ah / img.naturalHeight) * a.zoom;
    const sw = aw / s, sh = ah / s;
    const spanX = Math.max(1, img.naturalWidth - sw), spanY = Math.max(1, img.naturalHeight - sh);
    const clamp = v => Math.min(1, Math.max(0, v));
    a.fx = clamp(a.fx - (a.flip ? -dx : dx) / s / spanX);
    a.fy = clamp(a.fy - dy / s / spanY);
    redrawSoon();
  });
  const end = () => { drag = null; cv.classList.remove('dragging'); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}

async function confirm({ auto = false } = {}) {
  const btn = $('confirmBtn');
  btn.disabled = true; btn.textContent = 'Making the EPUB…';
  try {
    const { job } = cur;
    const cover = await toJpeg($('bigCanvas'));
    if (job.kind === 'merged') await saveSeries({ name: job.meta.title, url: absAo3(job.meta.url) }, job.works.map(w => w.meta), $('bigCanvas')).catch(() => {});
    else await setThumb((job.works || [job.book]).map(w => libId(w.meta, w.fileName)), $('bigCanvas')).catch(() => {});
    const imageReport = { onProgress: msg => { btn.textContent = msg; } };
    const blob = job.kind === 'epub'
      ? await addCoverToEpub(job.book, cover)
      : await buildEpubFromHtml(job.works, job.meta, cover, { ...opts, imageReport });
    const name = fileNameFor(job.meta);
    lastOut = new File([blob], name, { type: 'application/epub+zip' });
    const imgNote = opts.embedImages && imageReport.found
      ? (imageReport.added === imageReport.found ? `Images added: ${imageReport.added}.` : `Images added: ${imageReport.added} of ${imageReport.found} (the others couldn't be downloaded, so they stay as links).`)
      : '';
    made = made.filter(x => x.ji !== ji);
    const madeItem = { ji, title: job.meta.title, name, file: lastOut, auto, imgNote, saveNote: '' };
    made.push(madeItem);
    const adj = cur.photoImgs.adj.map(a => ({ ...a }));
    const descOf = (c, adj) => c.kind === 'user' ? { kind: 'user', id: c.id, adj } : { kind: c.kind, imgs: c.imgs, adj };
    let photoDesc, mainDesc;
    if (cur.photo.kind === 'two') {
      const n = cur.photoImgs.parts[0];
      mainDesc = descOf(cur.photo.a, adj.slice(0, n));
      const second = descOf(cur.photo.b, adj.slice(n));
      photoDesc = { kind: 'two', a: mainDesc, b: second, split: cur.split, ship2: cur.slots[1]?.key || '' };
      if (cur.slots[1]?.key) await store.put('kv', 'ship:' + cur.slots[1].key, second).catch(() => {});
    } else photoDesc = mainDesc = descOf(cur.photo, adj);
    await store.put('kv', job.memKey, { photo: photoDesc, tpl: cur.tpl.id, style: { ...cur.style }, date: Date.now() }).catch(() => {});
    if (cur.ship.members.length) await store.put('kv', 'ship:' + cur.key, mainDesc).catch(() => {});
    const saved = await download(lastOut, { share: !auto });
    madeItem.saveNote = saveProblem(saved, auto);
    if (auto) return nextJob();
    $('doneName').textContent = name;
    $('doneImages').textContent = imgNote; $('doneImages').hidden = !imgNote;
    $('shareBtn').hidden = isNative || !(navigator.canShare && navigator.canShare({ files: [lastOut] }));
    $('doneWeb').hidden = isNative; $('doneNative').hidden = !isNative || !!madeItem.saveNote;
    $('doneSave').textContent = madeItem.saveNote; $('doneSave').hidden = !madeItem.saveNote;
    $('nextBtn').textContent = cur.redo || ji + 1 >= jobs.length ? 'Finish' : 'Next fic';
    showStep('done');
  } catch (e) {
    alertBox('Something went wrong: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Confirm';
  }
}
// Nel browser: scaricamento. Nell'app Android: salvato in Documenti › AO3 Covers, poi si apre "Condividi" (per Readest).
// Nell'app restituisce { inDocs } (false = solo nella memoria interna dell'app) oppure { failed: true }.
async function download(file, { share = true } = {}) {
  // il menu "Condividi" non si aspetta: la schermata finale compare appena il file è scritto
  try { return await saveOrDownload(file, file.name, { share }); } catch { return isNative ? { failed: true } : null; }
}
// Nell'app: cosa dire se il file non è finito in Documenti › AO3 Covers ('' = tutto a posto)
function saveProblem(saved, auto = false) {
  if (!saved) return '';
  if (saved.failed) return auto ? tr('Couldn\'t save the file: tap “Download” to try again.') : tr('Couldn\'t save the file: try “Download again”. If it keeps failing, restart the app.');
  if (saved.inDocs) return '';
  return auto ? tr('Couldn\'t save in Documents: the file is only inside the app. Tap “Download” to send it where you want it (Files, Drive, Readest…).')
    : tr('Couldn\'t save in Documents: the file is only inside the app. In the menu that opened, send it where you want it (Files, Drive, Readest…).');
}
function alertBox(msg) {
  $('prevNotice').textContent = msg; $('prevNotice').hidden = false;
}

/* ---------- foto personale ---------- */
const userPhoto = slot => async e => {
  const f = e.target.files[0]; e.target.value = '';
  await useUserPhoto(slot, f);
};
// Foto copiata (per esempio su Pinterest o nel browser: tieni premuta l'immagine → Copia immagine)
const pastePhoto = slot => async () => {
  const st = $(STATUS[slot]);
  try {
    if (isNative) {
      const r = await readClipboard();
      if (r.image) { await useUserPhoto(slot, r.image); st.textContent = 'Photo pasted ✓'; }
      else st.textContent = 'There\'s no photo to paste: long-press a photo, tap “Copy image”, then try again.';
      return;
    }
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find(t => t.startsWith('image/'));
      if (type) { await useUserPhoto(slot, await item.getType(type)); st.textContent = 'Photo pasted ✓'; return; }
    }
    st.textContent = 'There\'s no photo to paste: long-press a photo, tap “Copy image”, then try again.';
  } catch { st.textContent = 'This browser doesn\'t let me read copied photos: save the photo and use “Use my own photo”.'; }
};
if (isNative || navigator.clipboard?.read) {
  $('pastePhoto').hidden = false; $('pastePhoto2').hidden = false;
  $('pastePhoto').onclick = pastePhoto(0); $('pastePhoto2').onclick = pastePhoto(1);
}
async function useUserPhoto(slot, f) {
  const sl = cur?.slots[slot];
  if (!f || !sl) return;
  const id = 'u' + Date.now();
  try {
    await store.put('photos', id, f);
    if (sl.key) {
      const list = (await store.get('kv', 'shipUser:' + sl.key)) || [];
      await store.put('kv', 'shipUser:' + sl.key, [id, ...list]);
    }
  } catch { /* se la memoria non c'è, la foto vale solo per ora */ }
  const c = { kind: 'user', id, tag: 'Your photo' };
  addPhotoCard(c, { first: true, select: true, slot });
  $(RAIL[slot]).querySelectorAll('button').forEach((x, i) => x.setAttribute('aria-pressed', String(i === 0)));
  try {
    pick(slot, c, { imgs: [await loadImage(URL.createObjectURL(f))], adj: [{ zoom: 1, fx: 0.5, fy: 0.28, flip: false }] });
  } catch { /* immagine non leggibile */ }
}
$('userPhotoIn').onchange = userPhoto(0);
$('userPhotoIn2').onchange = userPhoto(1);

/* ---------- nome della ship ---------- */
$('shipNameIn').onchange = e => {
  const n = e.target.value.trim();
  setShipName(n);
  store.put('kv', 'shipName:' + cur.key, n).catch(() => {});
};
$('shipSearchBtn').onclick = () => { $('shipNameIn').onchange({ target: $('shipNameIn') }); searchPhotos(); };

/* ---------- eventi ---------- */
$('fileIn').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
const drop = $('drop');
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); };
$('clearBtn').onclick = () => { books = []; $('queue').innerHTML = ''; $('queueActions').hidden = true; };
$('startBtn').onclick = async () => { await fontsReady(); jobs = makeJobs(); if (jobs.length) startJob(0); };
document.querySelectorAll('.steps button').forEach(b => b.onclick = () => showStep(b.dataset.step));
document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => showStep(b.dataset.goto));
$('confirmBtn').onclick = confirm;
$('againBtn').onclick = () => lastOut && download(lastOut);
$('shareBtn').onclick = () => navigator.share({ files: [lastOut] }).catch(() => {});
function goHome() {
  cur = null; books = []; jobs = []; made = []; batchDesign = null;
  $('queue').innerHTML = ''; $('queueActions').hidden = true;
  inWork = false; showTab('covers');
}
function nextJob() {
  if (!cur?.redo && ji + 1 < jobs.length) return startJob(ji + 1);
  // Riepilogo solo se c'è più di un libro o qualcosa è stato fatto in automatico
  if (made.length > 1 || made.some(x => x.auto)) return showSummary();
  goHome();
}
function showSummary() {
  cur = null;
  $('ficTitle').textContent = 'Summary'; $('ficSub').textContent = ''; $('ficCount').textContent = '';
  const auto = made.filter(x => x.auto).length;
  $('summaryLead').textContent = `${made.length} EPUB${made.length === 1 ? '' : 's'} made` +
    (auto ? `, ${auto} updated straight away with the cover you chose last time.` : '.');
  const ul = $('summaryList');
  ul.innerHTML = '';
  for (const m of [...made].sort((a, b) => a.ji - b.ji)) {
    const li = document.createElement('li');
    const txt = document.createElement('div');
    const b = document.createElement('b');
    const bt = document.createElement('span'); bt.textContent = m.title; bt.translate = false; bt.setAttribute('translate', 'no'); b.append(bt);
    if (m.auto) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = 'updated'; b.append(t); }
    const s = document.createElement('small');
    const sn = document.createElement('span'); sn.setAttribute('translate', 'no'); sn.textContent = m.name;
    if (m.imgNote) s.append(sn, ' · ', m.imgNote); else s.append(sn);
    txt.append(b, s);
    if (m.saveNote) { const w = document.createElement('small'); w.className = 'warn'; w.textContent = m.saveNote; txt.append(w); }
    const btns = document.createElement('div'); btns.className = 'row';
    if (m.auto) {
      const ch = document.createElement('button'); ch.textContent = 'Change cover';
      ch.onclick = () => startJob(m.ji, { manual: true });
      btns.append(ch);
    }
    const dl = document.createElement('button'); dl.textContent = 'Download';
    dl.onclick = () => download(m.file);
    btns.append(dl);
    li.append(txt, btns);
    ul.append(li);
  }
  showStep('summary');
}
$('nextBtn').onclick = nextJob;
$('summaryHome').onclick = goHome;
$('exportBtn').onclick = async () => {
  try {
    const r = await download(new File([await store.exportBackup()], `ao3-covers-backup-${new Date().toLocaleDateString('sv')}.json`));
    if (r?.failed) throw new Error(tr('try again in a moment.'));
    $('backupStatus').textContent = !isNative ? 'Backup saved to your downloads.' : r.inDocs ? 'Backup saved in Documents › AO3 Covers.'
      : tr('Couldn\'t save in Documents: the file is only inside the app. In the menu that opened, send it where you want it (Files, Drive, Readest…).');
  } catch (e) { $('backupStatus').textContent = 'Couldn\'t save the backup: ' + e.message; }
};
$('importIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const r = await store.importBackup(f); $('backupStatus').textContent = `Restored ${r.scelte} choices and ${r.foto} photos.`; }
  catch (err) { $('backupStatus').textContent = err.message; }
};

/* ---------- schede: copertine / libreria / guida ---------- */
let inWork = false;   // nella scheda Copertine: true = si sta facendo una copertina, false = pagina iniziale
const TABS = { covers: 'tabCovers', lib: 'tabLib', stats: 'tabStats', guide: 'tabGuide' };
function showTab(name) {
  if (name !== 'covers' && $('library').hidden && $('guide').hidden && $('stats').hidden) inWork = !$('work').hidden;
  for (const [k, id] of Object.entries(TABS)) {
    if (k === name) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
  }
  $('library').hidden = name !== 'lib';
  $('stats').hidden = name !== 'stats';
  $('guide').hidden = name !== 'guide';
  $('home').hidden = name !== 'covers' || inWork;
  $('work').hidden = name !== 'covers' || !inWork;
  if (name === 'lib') showLibrary();
  if (name === 'stats') showStats();
  scrollTo(0, 0);
}
$('updateBtn').onclick = () => location.reload();
$('updateLater').onclick = () => { $('updateBar').hidden = true; };
$('tabCovers').onclick = () => showTab('covers');
$('tabLib').onclick = () => showTab('lib');
$('tabStats').onclick = () => showTab('stats');
$('tabGuide').onclick = () => showTab('guide');
// dalle statistiche: tocchi una ship o un tag e vedi quelle fanfic in libreria
document.addEventListener('ao3c-show-lib', () => showTab('lib'));

// Tema: automatico (come il telefono), giorno o notte
const THEMES = ['auto', 'light', 'dark'];
const THEME_INFO = { auto: ['i-auto', 'Theme: automatic'], light: ['i-sun', 'Theme: day'], dark: ['i-moon', 'Theme: night'] };
function applyTheme() {
  let th = 'auto';
  try { th = localStorage.getItem('theme') || 'auto'; } catch { /* niente memoria */ }
  if (th === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#990000';
  const [icon, label] = THEME_INFO[th];
  $('themeBtn').querySelector('use').setAttribute('href', '#' + icon);
  $('themeBtn').title = label; $('themeBtn').setAttribute('aria-label', label);
}
$('themeBtn').onclick = () => {
  let th = 'auto';
  try { th = localStorage.getItem('theme') || 'auto'; } catch { /* niente memoria */ }
  const next = THEMES[(THEMES.indexOf(th) + 1) % THEMES.length];
  try { if (next === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', next); } catch { /* niente memoria */ }
  applyTheme();
};
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
applyTheme();
// Netlify (account gratuito) aggiunge il suo riquadro in basso a destra: la barra in basso gli fa spazio
const markNetlifyBadge = () => document.documentElement.classList.toggle('nl-badge', !!document.getElementById('nl-badge-frame'));
new MutationObserver(markNetlifyBadge).observe(document.body, { childList: true });
markNetlifyBadge();

// Lingua del sito (la guida segue la stessa lingua)
function langChanged(l) {
  document.querySelectorAll('#guide [data-lang]').forEach(el => { el.hidden = el.dataset.lang !== l; });
  document.querySelectorAll('#guideLang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === l)));
  $('guide').lang = l;
  $('langBtn').textContent = l === 'it' ? 'English' : 'Italiano';
  $('langBtn').lang = l === 'it' ? 'en' : 'it';
}
onLangChange(langChanged);
langChanged(getLang());
$('langBtn').onclick = () => setLang(getLang() === 'it' ? 'en' : 'it');
document.querySelectorAll('#guideLang button').forEach(b => b.onclick = () => setLang(b.dataset.l));
document.querySelectorAll('[data-guide-go]').forEach(b => b.onclick = () => showTab(b.dataset.guideGo));
// Codice del segnalibro di AO3, da copiare
document.querySelectorAll('[data-copy-bookmark]').forEach(b => b.onclick = async () => {
  // nell'app Android l'indirizzo della pagina non si apre da un browser: si usa quello del sito
  const appUrl = isNative ? 'https://cyberkawaii.github.io/ao3-covers/' : location.origin + location.pathname.replace(/index\.html$/, '');
  const code = bookmarkletCode(appUrl, getLang());
  const out = b.parentElement.querySelector('.bm-status');
  const it = getLang() === 'it';
  try { await navigator.clipboard.writeText(code); out.textContent = it ? 'Codice copiato ✓' : 'Code copied ✓'; }
  catch {
    const ta = b.parentElement.parentElement.querySelector('textarea.bm-code');
    ta.hidden = false; ta.value = code; ta.select();
    out.textContent = it ? 'Seleziona tutto il testo qui sotto e copialo.' : 'Select all the text below and copy it.';
  }
});

/* ---------- avvio ---------- */
(async () => {
  await loadOpts();
  await initLibrary();
  // App Android: link di AO3, file e foto arrivati da "Condividi" o da "Apri con"
  if (isNative) onShared(async ({ text, files }) => {
    if (text && ao3Link(text) && !files.length) { showTab('lib'); await addFromShare(text); return; }
    const imgs = files.filter(f => f.type.startsWith('image/')), docs = files.filter(f => !f.type.startsWith('image/'));
    if (imgs.length) {
      if (cur && inWork) { showTab('covers'); showStep('photo'); await useUserPhoto(0, imgs[0]); }
      else { showTab('covers'); const li = document.createElement('li'); li.textContent = tr('To use a shared photo, first open a fic and start making its cover, then share the photo again.'); $('queue').append(li); }
      return;
    }
    if (docs.length) {
      showTab('covers');
      await addFiles(docs);
      if (books.length) { await fontsReady(); jobs = makeJobs(); startJob(0); }
    } else if (text) { showTab('lib'); await addFromShare(text); }
  });
  // File arrivati dal menu "Condividi" di Android
  if (location.search.includes('inbox')) {
    try {
      const items = await store.all('inbox');
      await store.clear('inbox');
      history.replaceState(null, '', location.pathname);
      await addFiles(items.map(([, f]) => f));
      if (books.length) { await fontsReady(); jobs = makeJobs(); startJob(0); }
    } catch { /* niente da leggere */ }
  } else if (location.hash.startsWith('#add=')) {
    // Aperta dal segnalibro di AO3: la fanfic (o serie) va in libreria
    const json = decodeURIComponent(location.hash.slice(5));
    history.replaceState(null, '', location.pathname);
    try { localStorage.setItem('guideSeen', '1'); } catch { /* niente memoria */ }
    showTab('lib');
    try { await addFromHash(json); } catch { $('libImportStatus').textContent = 'Couldn\'t read the fic from AO3. Try the bookmark again.'; }
  } else {
    // Prima volta: si parte dalla guida
    let seen = true;
    try { seen = !!localStorage.getItem('guideSeen'); localStorage.setItem('guideSeen', '1'); } catch { /* niente memoria */ }
    if (!seen) showTab('guide');
  }
  // Chiede al browser di non cancellare la libreria quando il telefono ha poco spazio
  if (navigator.storage?.persist) {
    try {
      const has = (await store.all('kv')).some(([k]) => typeof k === 'string' && k.startsWith('lib:'));
      if (has && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch { /* non disponibile */ }
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative) {
    // Avviso quando su Netlify c'è una versione nuova
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) $('updateBar').hidden = false; });
    navigator.serviceWorker.register('sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
