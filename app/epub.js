// Lettura e scrittura di file ZIP/EPUB, lettura dei dati di AO3, creazione dell'EPUB.
// Tutto avviene nel telefono: nessun file viene inviato a nessun server.
import { isNative, fetchLink } from './native.js';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

/* ---------- ZIP ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function pipe(u8, stream) {
  const s = new Blob([u8]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const inflate = u8 => pipe(u8, new DecompressionStream('deflate-raw'));
const deflate = u8 => pipe(u8, new CompressionStream('deflate-raw'));

export async function readZip(buf) {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('This file doesn\'t look like a valid EPUB.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let k = 0; k < count; k++) {
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    const ln = dv.getUint16(lho + 26, true), le = dv.getUint16(lho + 28, true);
    const data = new Uint8Array(buf, lho + 30 + ln + le, csize);
    if (!name.endsWith('/')) files.set(name, { method, data, crc, usize });
    p += 46 + nlen + elen + clen;
  }
  return {
    names: [...files.keys()],
    has: n => files.has(n),
    // il file così com'è nello zip (già compresso): si può ricopiare in un altro zip senza rifare il lavoro
    raw(n) { const f = files.get(n); return f && (f.method === 0 || f.method === 8) ? f : null; },
    async bytes(n) {
      const f = files.get(n);
      if (!f) return null;
      return f.method === 0 ? f.data : inflate(f.data);
    },
    async text(n) { const b = await this.bytes(n); return b ? dec.decode(b) : null; }
  };
}

// entries: [{name, data: string|Uint8Array, store?: true}] oppure [{name, raw}] con raw = zip.raw(nome)
// (un file preso da un altro zip così com'è, senza scompattarlo e ricomprimerlo)
export async function writeZip(entries) {
  const parts = [], central = [];
  let offset = 0;
  for (const e of entries) {
    let crc, body, size, method;
    if (e.raw) ({ crc, data: body, usize: size, method } = e.raw);
    else {
      const raw = typeof e.data === 'string' ? enc.encode(e.data) : e.data;
      const store = e.store || /\.(jpe?g|png|webp|gif)$/i.test(e.name);
      crc = crc32(raw); body = store ? raw : await deflate(raw); size = raw.length; method = store ? 0 : 8;
    }
    const name = enc.encode(e.name);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint16(8, method, true); h.setUint16(10, 0, true); h.setUint16(12, 0x5a21, true);
    h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, size, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, method, true); c.setUint16(12, 0, true); c.setUint16(14, 0x5a21, true);
    c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, size, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const csize = central.reduce((s, u) => s + u.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, csize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/epub+zip' });
}

/* ---------- Dati AO3 ---------- */

// Caratteri di controllo vietati in XML 1.0 (a volte arrivano da Word/Docs e bloccano alcuni e-reader)
const stripXmlCtrl = s => String(s ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
export const esc = s => stripXmlCtrl(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = s => (s || '').replace(/\s+/g, ' ').trim();

// I rating di AO3, dal più leggero, e la loro lettera (G, T, M, E, NR)
export const RATINGS = ['General Audiences', 'Teen And Up Audiences', 'Mature', 'Explicit', 'Not Rated'];
export const RATING_SHORT = {
  'General Audiences': 'G', 'Teen And Up Audiences': 'T', 'Mature': 'M', 'Explicit': 'E', 'Not Rated': 'NR'
};
export const ratingShort = r => RATING_SHORT[r] || '';
// per un libro con più fanfic vale il rating più alto
export const MOST_EXPLICIT_FIRST = ['Explicit', 'Mature', 'Teen And Up Audiences', 'General Audiences', 'Not Rated'];
export const isEpubFile = f => /\.epub$/i.test(f.name) || f.type === 'application/epub+zip';
// Un file scelto: EPUB o HTML scaricato da AO3
export const readBook = f => isEpubFile(f) ? readEpub(f) : readAO3Html(f);
const LANGS = {
  english: 'en', italiano: 'it', español: 'es', français: 'fr', deutsch: 'de', português: 'pt',
  '한국어': 'ko', '日本語': 'ja', '中文-普通话 國語': 'zh', русский: 'ru', 'bahasa indonesia': 'id', 'tiếng việt': 'vi'
};

// Legge i dati dalla prefazione di AO3 (presente sia negli HTML sia negli EPUB scaricati da AO3)
export function parseAO3Meta(doc) {
  const pre = doc.getElementById('preface') || doc.body;
  const tags = {}, raw = {};
  for (const dt of pre.querySelectorAll('dl.tags dt')) {
    // AO3 usa il plurale o il singolare a seconda che ci siano più valori o uno solo
    const PLURAL = {
      Relationships: 'Relationship', Fandoms: 'Fandom', Categories: 'Category', 'Archive Warnings': 'Archive Warning',
      Ratings: 'Rating', Character: 'Characters', 'Additional Tag': 'Additional Tags', Collection: 'Collections'
    };
    let key = clean(dt.textContent).replace(/:$/, '');
    key = PLURAL[key] || key;
    const dd = dt.nextElementSibling;
    if (!dd) continue;
    const links = [...dd.querySelectorAll('a')].map(a => clean(a.textContent));
    tags[key] = links.length ? links : [clean(dd.textContent)];
    raw[key] = dd;
  }
  const m = {};
  m.title = clean(pre.querySelector('.meta h1')?.textContent || pre.querySelector('p.message b')?.textContent || doc.title.split(' - ')[0]);
  const authors = [...pre.querySelectorAll('.byline a[rel=author]')].map(a => clean(a.textContent));
  m.authors = authors.length ? authors : [clean(pre.querySelector('.byline')?.textContent).replace(/^by\s+/i, '')].filter(Boolean);
  const link = pre.querySelector('p.message a[href*="/works/"]');
  m.url = link ? link.getAttribute('href').replace(/^http:/, 'https:') : '';
  m.workId = (m.url.match(/works\/(\d+)/) || [])[1] || '';
  m.rating = tags['Rating']?.[0] || '';
  m.ratingShort = RATING_SHORT[m.rating] || '';
  m.warnings = tags['Archive Warning'] || [];
  m.categories = tags['Category'] || [];
  m.fandoms = tags['Fandom'] || [];
  m.relationships = tags['Relationship'] || [];
  m.characters = tags['Characters'] || [];
  m.freeform = tags['Additional Tags'] || [];
  m.language = tags['Language']?.[0] || 'English';
  m.lang = LANGS[m.language.toLowerCase()] || 'en';
  m.collections = tags['Collections'] || [];
  // Serie: "Part 2 of Nome serie" (può essercene più d'una: si usa la prima)
  m.series = null;
  if (raw['Series']) {
    const dd = raw['Series'];
    const a = dd.querySelector('a');
    const num = (dd.textContent.match(/Part\s+(\d+)\s+of/i) || [])[1];
    if (a && num) m.series = { name: clean(a.textContent), index: +num, url: absAo3(a.getAttribute('href') || '') };
  }
  const stats = clean(raw['Stats']?.textContent || '');
  m.published = (stats.match(/Published:\s*([\d-]+)/) || [])[1] || '';
  m.updated = (stats.match(/(?:Updated|Completed):\s*([\d-]+)/) || [])[1] || '';
  m.words = +((stats.match(/Words:\s*([\d,.]+)/) || [])[1] || '0').replace(/[,.]/g, '');
  const ch = stats.match(/Chapters:\s*(\d+)\s*\/\s*(\d+|\?)/);
  m.chaptersDone = ch ? +ch[1] : 1;
  m.chaptersTotal = ch ? ch[2] : '1';
  m.complete = ch ? ch[2] !== '?' && +ch[1] >= +ch[2] : true;
  // Riassunto e note iniziali
  const block = label => {
    const p = [...pre.querySelectorAll('.meta > p, .meta p')].find(x => clean(x.textContent) === label);
    let n = p?.nextElementSibling;
    return n && n.tagName.toLowerCase() === 'blockquote' ? n : null;
  };
  m.summaryEl = block('Summary');
  m.notesEl = block('Notes');
  m.summaryText = clean(m.summaryEl?.textContent || '');
  return m;
}

/* ---------- Lettura dei file ---------- */

function xhtmlOf(node) {
  // Converte nodi HTML in XHTML valido per gli EPUB
  return stripXmlCtrl(new XMLSerializer().serializeToString(node))
    .replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
}
function innerXhtml(el) { return [...el.childNodes].map(xhtmlOf).join(''); }

export async function readAO3Html(file) {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'text/html');
  if (!doc.getElementById('preface') || !doc.getElementById('chapters')) {
    throw new Error('This HTML doesn\'t look like an AO3 download.');
  }
  const meta = parseAO3Meta(doc);
  const css = [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n');
  // Capitoli: ogni capitolo inizia con un titolo nascosto (h2.toc-heading) o con un blocco "meta group"
  const box = doc.getElementById('chapters');
  const kids = [...box.children];
  let starts = kids.map((k, i) => k.matches('h2.toc-heading') ? i : -1).filter(i => i >= 0);
  if (starts.length < 2) {
    const g = kids.map((k, i) => k.matches('div.meta.group, div.chapter') ? i : -1).filter(i => i >= 0);
    if (g.length > 1) starts = g;
  }
  if (!starts.length || starts[0] !== 0) starts = [0, ...starts.filter(i => i !== 0)];
  const chapters = starts.map((s, n) => {
    const nodes = kids.slice(s, starts[n + 1] ?? kids.length);
    const wrap = doc.createElement('div');
    nodes.forEach(x => wrap.appendChild(x.cloneNode(true)));
    let title = clean(wrap.querySelector('h2.heading, .meta h2')?.textContent || wrap.querySelector('h2.toc-heading')?.textContent || '');
    if (!title || (starts.length > 1 && title === meta.title)) title = starts.length > 1 ? `Chapter ${n + 1}` : meta.title;
    return { title, html: innerXhtml(wrap) };
  });
  const after = doc.getElementById('afterword');
  const endnotes = after?.querySelector('#endnotes blockquote') ? innerXhtml(after.querySelector('#endnotes blockquote')) : '';
  return {
    type: 'html', fileName: file.name, meta, css, chapters, endnotes,
    summaryHtml: meta.summaryEl ? innerXhtml(meta.summaryEl) : '',
    notesHtml: meta.notesEl ? innerXhtml(meta.notesEl) : ''
  };
}

export async function readEpub(file) {
  const zip = await readZip(await file.arrayBuffer());
  const container = await zip.text('META-INF/container.xml');
  const opfPath = (container?.match(/full-path="([^"]+)"/) || [])[1];
  if (!opfPath) throw new Error('EPUB without an index (content.opf).');
  const opfText = await zip.text(opfPath);
  const opf = new DOMParser().parseFromString(opfText, 'application/xml');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  // Cerca la prefazione di AO3 tra i file del libro. Un EPUB fatto con l'app non ce l'ha (i suoi dati sono
  // nella pagina "About this fic", letta da libraryInfo): non serve aprire tutti i capitoli per cercarla.
  let meta = null;
  const infoName = zip.names.find(n => /(^|\/)(p1-)?info\.xhtml$/.test(n));
  const madeByApp = !!infoName && /class="ff-info"/.test((await zip.text(infoName)) || '');
  for (const n of madeByApp ? [] : zip.names.filter(n => /\.x?html?$/i.test(n)).sort()) {
    const t = await zip.text(n);
    if (t.includes('id="preface"') && /<dl[^>]*class="tags"/.test(t)) {
      meta = parseAO3Meta(new DOMParser().parseFromString(t, 'text/html'));
      break;
    }
  }
  const dc = tag => clean(opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', tag)[0]?.textContent || '');
  const metaName = n => opf.querySelector(`meta[name="${n}"]`)?.getAttribute('content') || '';
  if (!meta) {
    meta = {
      title: dc('title') || file.name.replace(/\.epub$/i, ''), authors: [dc('creator')].filter(Boolean),
      url: '', workId: '', rating: '', ratingShort: '', warnings: [], categories: [], fandoms: [], relationships: [],
      characters: [], freeform: [], language: '', lang: dc('language') || 'en', series: null, words: 0,
      complete: true, chaptersDone: 1, chaptersTotal: '1', summaryText: ''
    };
    const subj = [...opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'subject')].map(s => clean(s.textContent));
    meta.relationships = subj.filter(s => s.includes('/') && !/^(M|F)\/(M|F)$/.test(s));
  }
  if (!meta.series && metaName('calibre:series')) {
    meta.series = { name: metaName('calibre:series'), index: +metaName('calibre:series_index') || 1 };
  }
  if (!meta.workId) {
    const m = (opfText.match(/archiveofourown\.org\/works\/(\d+)/) || file.name.match(/^(\d{5,})\s/) || [])[1];
    if (m) { meta.workId = m; meta.url = meta.url || `https://archiveofourown.org/works/${m}`; }
  }
  return { type: 'epub', fileName: file.name, meta, zip, opfPath, opfText, base };
}

/* ---------- Creazione EPUB ---------- */

const pad = n => String(n).padStart(2, '0');
function nowIso() { return new Date().toISOString().replace(/\.\d+Z$/, 'Z'); }
const xhtmlHead = (title, lang, css) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lang)}" xml:lang="${esc(lang)}">
<head><meta charset="utf-8"/><title>${esc(title)}</title>${css.map(c => `<link rel="stylesheet" type="text/css" href="${c}"/>`).join('')}</head>
<body>`;

const INFO_CSS = `
.ff-info{font-family:serif;line-height:1.45;padding:0 .4em}
.ff-info h1{font-size:1.5em;text-align:center;margin:.6em 0 .1em}
.ff-info .by{text-align:center;font-style:italic;margin:0 0 .3em}
.ff-info .ser{text-align:center;margin:0 0 1em;font-size:.95em}
.ff-info dl{margin:0 0 1em;padding:.6em .8em;border:1px solid #888}
.ff-info dt{font-weight:bold;margin-top:.45em}
.ff-info dd{margin:0 0 0 1em}
.ff-info h2{font-size:1.15em;margin:1.2em 0 .3em}
.ff-info .src{font-size:.85em;text-align:center;margin-top:1.4em}
.ff-cover{margin:0;padding:0;text-align:center}
.ff-cover svg{height:100%;width:100%}
`;

function coverXhtml(lang) {
  return `${xhtmlHead('Cover', lang, ['ff.css'])}
<div class="ff-cover"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" viewBox="0 0 1200 1800" preserveAspectRatio="xMidYMid meet"><image width="1200" height="1800" xlink:href="cover.jpg"/></svg></div>
</body></html>`;
}

export function statusLabel(m) {
  return m.complete ? 'Complete' : `In progress (${m.chaptersDone}/${m.chaptersTotal})`;
}

function infoXhtml(w, opts, partLabel) {
  const m = w.meta;
  const row = (k, v) => v && (Array.isArray(v) ? v.length : true)
    ? `<dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>` : '';
  // I dati della fanfic restano anche dentro il libro (invisibili), così la libreria può rileggerli
  const head = xhtmlHead(partLabel || 'About this fic', m.lang, ['ff.css'])
    .replace('</head>', `<meta name="ao3covers" content="${esc(libMetaJson(m))}"/></head>`);
  return `${head}
<div class="ff-info">
<h1>${esc(m.title)}</h1>
<p class="by">by ${esc(m.authors.join(', '))}</p>
${m.series ? `<p class="ser">Part ${m.series.index} of the series “${esc(m.series.name)}”</p>` : ''}
<dl>
${row('Rating', m.rating)}${row('Warnings', m.warnings)}${row('Category', m.categories)}${row('Fandom', m.fandoms)}
${row('Relationships', m.relationships)}${row('Characters', m.characters)}${row('Tags', m.freeform)}
${row('Language', m.language)}${row('Words', m.words ? m.words.toLocaleString('en-US') : '')}
${row('Chapters', `${m.chaptersDone}/${m.chaptersTotal}`)}${row('Status', statusLabel(m))}
${row('Published', m.published)}${row('Updated', m.updated)}
</dl>
${w.summaryHtml ? `<h2>Summary</h2><blockquote class="userstuff">${w.summaryHtml}</blockquote>` : ''}
${w.notesHtml && !opts.notesAtEnd ? `<h2>Author's notes</h2><blockquote class="userstuff">${w.notesHtml}</blockquote>` : ''}
${m.url ? `<p class="src">Original on AO3: <a href="${esc(m.url)}">${esc(m.url)}</a></p>` : ''}
</div>
</body></html>`;
}

/* ---------- Rilettura degli EPUB per la libreria ---------- */

const LIB_FIELDS = ['title', 'authors', 'url', 'workId', 'rating', 'ratingShort', 'warnings', 'categories', 'fandoms',
  'relationships', 'characters', 'freeform', 'language', 'collections', 'series', 'words', 'chaptersDone',
  'chaptersTotal', 'complete', 'published', 'updated', 'summaryText'];
function libMetaJson(m) {
  const o = {};
  for (const k of LIB_FIELDS) if (m[k] != null && m[k] !== '') o[k] = m[k];
  return JSON.stringify(o);
}
export const absAo3 = u => !u ? '' : u.startsWith('/') ? 'https://archiveofourown.org' + u
  : /^(www\.)?archiveofourown\.org\//i.test(u) ? 'https://' + u.replace(/^www\./i, '') : u.replace(/^http:/, 'https:');

// Pagina "About this fic" creata dall'app: i dati esatti (libri nuovi) o, per i libri più vecchi, la tabella visibile
function parseInfoPage(doc) {
  const j = doc.querySelector('meta[name="ao3covers"]')?.getAttribute('content');
  if (j) { try { return JSON.parse(j); } catch { /* si legge la tabella */ } }
  const box = doc.querySelector('.ff-info');
  const rows = {};
  for (const dt of box.querySelectorAll('dl dt')) rows[clean(dt.textContent)] = clean(dt.nextElementSibling?.textContent);
  const list = k => rows[k] ? rows[k].split(', ').filter(Boolean) : [];
  const ser = clean(box.querySelector('p.ser')?.textContent).match(/Part\s+(\d+)\s+of the series\s+[“"](.+)[”"]/);
  const ch = (rows['Chapters'] || '1/1').split('/');
  const sumH = [...box.querySelectorAll('h2')].find(x => clean(x.textContent) === 'Summary');
  const m = {
    title: clean(box.querySelector('h1')?.textContent),
    authors: clean(box.querySelector('p.by')?.textContent).replace(/^by\s+/i, '').split(', ').filter(Boolean),
    url: box.querySelector('p.src a')?.getAttribute('href') || '',
    rating: rows['Rating'] || '', warnings: list('Warnings'), categories: list('Category'), fandoms: list('Fandom'),
    relationships: list('Relationships'), characters: list('Characters'), freeform: list('Tags'),
    language: rows['Language'] || '', words: +(rows['Words'] || '0').replace(/[,.]/g, ''),
    chaptersDone: +ch[0] || 1, chaptersTotal: ch[1] || '1', complete: (rows['Status'] || 'Complete') === 'Complete',
    published: rows['Published'] || '', updated: rows['Updated'] || '',
    series: ser ? { name: ser[2], index: +ser[1] } : null,
    summaryText: clean(sumH?.nextElementSibling?.textContent || '')
  };
  m.ratingShort = RATING_SHORT[m.rating] || '';
  return m;
}

// Da un EPUB già letto: le fanfic che contiene (una, o più se è una serie unita), la serie e la copertina
export async function libraryInfo(book) {
  const { zip, opfText, base } = book;
  const num = n => +((n.match(/p(\d+)-info/) || [])[1] || 0);
  const infos = zip.names.filter(n => /(^|\/)(p\d+-)?info\.xhtml$/.test(n)).sort((a, b) => num(a) - num(b));
  let works = [];
  for (const n of infos) {
    const doc = new DOMParser().parseFromString(await zip.text(n), 'text/html');
    if (doc.querySelector('.ff-info')) works.push(parseInfoPage(doc));
  }
  if (!works.length) works = [book.meta];
  for (const w of works) {
    w.url = absAo3(w.url);
    if (w.series) w.series = { ...w.series, url: absAo3(w.series.url) };
    if (!w.workId) w.workId = (w.url.match(/works\/(\d+)/) || [])[1] || '';
  }
  const opf = new DOMParser().parseFromString(opfText, 'application/xml');
  const dc = tag => clean(opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', tag)[0]?.textContent || '');
  let series = null;
  if (works.length > 1) series = { name: works[0].series?.name || dc('title'), url: absAo3(dc('source')) || works[0].series?.url || '' };
  // Copertina
  let coverBlob = null;
  const items = [...opf.getElementsByTagNameNS('http://www.idpf.org/2007/opf', 'item')];
  const coverId = opf.querySelector('meta[name="cover"]')?.getAttribute('content');
  const it = items.find(i => (i.getAttribute('properties') || '').split(/\s+/).includes('cover-image')) || items.find(i => i.getAttribute('id') === coverId);
  if (it && /^image\//.test(it.getAttribute('media-type') || '')) {
    try {
      const bytes = await zip.bytes(base + decodeURI(it.getAttribute('href')));
      if (bytes) coverBlob = new Blob([bytes], { type: it.getAttribute('media-type') });
    } catch { /* copertina non leggibile */ }
  }
  return { works, series, coverBlob };
}

// Riapre un EPUB fatto con l'app e ne ricava le fanfic come se fossero HTML di AO3
// (per unire a una serie già fatta una parte nuova). null se l'EPUB non è stato fatto con l'app.
const IMG_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
export async function unpackAppEpub(book) {
  const { zip, base, opfText } = book;
  const num = n => +((n.match(/p(\d+)-info/) || [])[1] || 0);
  const infoNames = zip.names.filter(n => n.startsWith(base) && /(^|\/)(p\d+-)?info\.xhtml$/.test(n.slice(base.length)))
    .sort((a, b) => num(a) - num(b));
  if (!infoNames.length) return null;
  const parse = t => {
    let d = new DOMParser().parseFromString(t, 'application/xhtml+xml');
    if (d.querySelector('parsererror')) d = new DOMParser().parseFromString(t, 'text/html');
    return d;
  };
  const opf = new DOMParser().parseFromString(opfText, 'application/xml');
  const lang = clean(opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'language')[0]?.textContent || '') || 'en';
  let css = (await zip.text(base + 'ao3.css')) || '';
  css = css.split('\n/* AO3 Covers: margini lasciati al lettore */')[0];
  const blockAfter = (root, label) => {
    const h = [...root.querySelectorAll('h2')].find(x => clean(x.textContent) === label);
    const b = h?.nextElementSibling;
    return b && b.localName === 'blockquote' ? innerXhtml(b) : '';
  };
  const works = [], token = Math.random().toString(36).slice(2, 10);
  for (const infoName of infoNames) {
    const pre = (infoName.slice(base.length).match(/^(p\d+-)?/) || [''])[0] || '';
    const infoDoc = parse(await zip.text(infoName));
    const box = infoDoc.querySelector('.ff-info');
    if (!box) return null;
    const meta = { lang, collections: [], ...parseInfoPage(infoDoc) };
    meta.url = absAo3(meta.url);
    if (!meta.workId) meta.workId = (meta.url.match(/works\/(\d+)/) || [])[1] || '';
    if (!meta.summaryText) meta.summaryText = '';
    const images = new Map();   // segnaposto → immagine già dentro il libro
    const chapNames = zip.names.filter(n => n.startsWith(base) && new RegExp('^' + pre + 'cap(\\d+)\\.xhtml$').test(n.slice(base.length)))
      .sort((a, b) => +a.match(/cap(\d+)\.xhtml$/)[1] - +b.match(/cap(\d+)\.xhtml$/)[1]);
    const chapters = [];
    for (const n of chapNames) {
      const d = parse(await zip.text(n));
      const div = d.getElementById('chapters') || d.body;
      let html = innerXhtml(div);
      // Immagini già dentro il libro: restano, con un segnaposto che il nuovo libro sostituisce
      for (const m of [...html.matchAll(/(<img\b[^>]*?\bsrc=")(images\/[^"]+)(")/gi)]) {
        const src = m[2];
        const key = `ao3c-keep:${token}/${pre}${src}`;
        if (!images.has(key)) {
          const data = await zip.bytes(base + decodeURI(src));
          if (!data) continue;
          const ext = (src.match(/\.(\w+)$/) || [])[1]?.toLowerCase() || 'jpg';
          images.set(key, { data, ext, type: IMG_TYPES[ext] || 'image/jpeg' });
        }
        html = html.split(`src="${src}"`).join(`src="${key}"`);
      }
      chapters.push({ title: clean(d.querySelector('title')?.textContent || '') || `Chapter ${chapters.length + 1}`, html });
    }
    if (!chapters.length) return null;
    const noteName = base + pre + 'note.xhtml';
    const noteDoc = zip.has(noteName) ? parse(await zip.text(noteName)) : null;
    works.push({
      type: 'html', fromEpub: true, fileName: book.fileName, meta, css, chapters,
      summaryHtml: blockAfter(box, 'Summary'),
      notesHtml: blockAfter(box, "Author's notes") || (noteDoc ? blockAfter(noteDoc, "Author's opening notes") : ''),
      endnotes: noteDoc ? blockAfter(noteDoc, 'End notes') : '',
      keptImages: images
    });
  }
  return works;
}

/* ---------- Immagini dentro la fic ---------- */

// Nell'HTML di AO3 le immagini sono link esterni: le scarica e le mette nel libro,
// convertite in JPEG semplice (quello che lo Xteink legge meglio). Se un sito non le concede, resta il link.
const IMG_RE = /(<img\b[^>]*?\bsrc=")(https?:[^"]+)(")/gi;
const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function toBaselineJpeg(blob, maxW = 1200, maxH = 1600) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, maxW / bmp.width, maxH / bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.85));
}

async function embedImages(files, report = {}) {
  const urls = [...new Set(files.flatMap(f => [...f.body.matchAll(IMG_RE)].map(m => m[2])))];
  report.found = urls.length; report.added = 0;
  const map = new Map(), out = [];
  let n = 0;
  for (const raw of urls) {
    report.onProgress?.(`Downloading images… ${++n}/${urls.length}`);
    try {
      let blob;
      if (isNative) {
        const r = await fetchLink(unesc(raw));
        if (!r.type.startsWith('image/')) throw new Error('not image');
        blob = r.blob;
      } else {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 15000);
        try {
          const r = await fetch(unesc(raw), { signal: ctl.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          blob = await r.blob();
        } finally { clearTimeout(t); }
      }
      const jpg = await toBaselineJpeg(blob);
      const href = `images/img${String(out.length + 1).padStart(3, '0')}.jpg`;
      out.push({ id: `img${out.length + 1}`, href, data: new Uint8Array(await jpg.arrayBuffer()) });
      map.set(raw, href);
    } catch { /* immagine non scaricabile: resta il link originale */ }
  }
  report.added = out.length;
  if (out.length) for (const f of files) f.body = f.body.replace(IMG_RE, (m, a, url, b) => map.has(url) ? a + map.get(url) + b : m);
  return out;
}

// works: uno (libro singolo) o più (serie unita). bookMeta: titolo/autori/serie del libro finale.
export async function buildEpubFromHtml(works, bookMeta, coverBlob, opts) {
  const lang = works[0].meta.lang;
  const files = [], toc = [];
  // Lo stile di AO3 resta, ma senza i bordi interni (1em + 1em per lato) pensati per il browser:
  // sui lettori, come lo Xteink, i margini di pagina li mette già il lettore e il testo diventava strettissimo.
  const css = works.map(w => w.css).filter((c, i, a) => a.indexOf(c) === i).join('\n')
    + '\n/* AO3 Covers: margini lasciati al lettore */\nbody { margin: 0; padding: 0; }\n#chapters { padding: 0; }\n.userstuff { padding: 0; }\n';
  works.forEach((w, wi) => {
    const pre = works.length > 1 ? `p${wi + 1}-` : '';
    const partName = works.length > 1 ? `Part ${w.meta.series?.index ?? wi + 1}: ${w.meta.title}` : '';
    files.push({ id: `${pre}info`, href: `${pre}info.xhtml`, body: infoXhtml(w, opts, partName || 'About this fic') });
    toc.push({ href: `${pre}info.xhtml`, title: partName || 'About this fic', level: 0 });
    // nell'indice, un segno al primo capitolo che non hai ancora letto (solo le scritte dell'indice, non il testo)
    const next = works.length === 1 && opts.readUpTo > 0 && opts.readUpTo < w.chapters.length ? opts.readUpTo : -1;
    w.chapters.forEach((c, ci) => {
      const href = `${pre}cap${pad(ci + 1)}.xhtml`;
      files.push({ id: `${pre}cap${ci + 1}`, href, body: `${xhtmlHead(c.title, lang, ['ao3.css'])}<div id="chapters">${c.html}</div></body></html>` });
      toc.push({ href, title: ci === next ? `» Continue here: ${c.title}` : c.title, level: works.length > 1 ? 1 : 0 });
    });
    const notes = [opts.notesAtEnd && w.notesHtml ? `<h2>Author's opening notes</h2><blockquote class="userstuff">${w.notesHtml}</blockquote>` : '',
      w.endnotes ? `<h2>End notes</h2><blockquote class="userstuff">${w.endnotes}</blockquote>` : ''].join('');
    if (notes.trim()) {
      const href = `${pre}note.xhtml`;
      files.push({ id: `${pre}note`, href, body: `${xhtmlHead('Notes', lang, ['ao3.css', 'ff.css'])}<div class="ff-info">${notes}</div></body></html>` });
      toc.push({ href, title: 'Notes', level: works.length > 1 ? 1 : 0 });
    }
  });

  const images = opts.embedImages ? await embedImages(files, opts.imageReport) : [];
  // Immagini delle parti riprese da un EPUB già fatto: restano nel nuovo libro
  let kept = 0;
  for (const w of works) for (const [key, img] of w.keptImages || []) {
    const href = `images/kept${String(++kept).padStart(3, '0')}.${img.ext}`;
    images.push({ id: `kept${kept}`, href, data: img.data, type: img.type });
    for (const f of files) f.body = f.body.split(`src="${key}"`).join(`src="${href}"`);
  }

  const m = bookMeta;
  const id = m.workId ? `urn:ao3:${m.workId}` : `urn:uuid:${crypto.randomUUID()}`;
  const subjects = [...new Set(works.flatMap(w => [w.meta.rating, ...w.meta.fandoms, ...w.meta.relationships, ...w.meta.characters, ...w.meta.freeform]).filter(Boolean))];
  const seriesMeta = m.series ? `
    <meta property="belongs-to-collection" id="serie">${esc(m.series.name)}</meta>
    <meta refines="#serie" property="collection-type">series</meta>
    <meta refines="#serie" property="group-position">${m.series.index}</meta>
    <meta name="calibre:series" content="${esc(m.series.name)}"/>
    <meta name="calibre:series_index" content="${m.series.index}"/>` : '';
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${esc(lang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:identifier id="bookid">${esc(id)}</dc:identifier>
    <dc:title>${esc(m.title)}</dc:title>
    ${m.authors.map((a, i) => `<dc:creator id="aut${i}">${esc(a)}</dc:creator><meta refines="#aut${i}" property="role" scheme="marc:relators">aut</meta>`).join('\n    ')}
    <dc:language>${esc(lang)}</dc:language>
    <dc:publisher>Archive of Our Own</dc:publisher>
    ${m.url ? `<dc:source>${esc(m.url)}</dc:source>` : ''}
    ${m.summary ? `<dc:description>${esc(m.summary)}</dc:description>` : ''}
    ${m.published ? `<dc:date>${esc(m.published)}</dc:date>` : ''}
    ${subjects.map(s => `<dc:subject>${esc(s)}</dc:subject>`).join('\n    ')}
    <meta property="dcterms:modified">${nowIso()}</meta>
    <meta name="cover" content="cover-image"/>${seriesMeta}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml" properties="svg"/>
    <item id="ao3css" href="ao3.css" media-type="text/css"/>
    <item id="ffcss" href="ff.css" media-type="text/css"/>
    ${files.map(f => `<item id="${f.id}" href="${f.href}" media-type="application/xhtml+xml"/>`).join('\n    ')}
    ${images.map(i => `<item id="${i.id}" href="${i.href}" media-type="${i.type || 'image/jpeg'}"/>`).join('\n    ')}
  </manifest>
  <spine toc="ncx">
    <itemref idref="cover"/>
    ${files.map(f => `<itemref idref="${f.id}"/>`).join('\n    ')}
  </spine>
  <guide><reference type="cover" title="Cover" href="cover.xhtml"/></guide>
</package>`;

  // Indice (EPUB3 + EPUB2 per i lettori più vecchi)
  let navList = '', open = false;
  toc.forEach((t, i) => {
    const next = toc[i + 1];
    if (t.level === 0) {
      if (open) { navList += '</ol></li>'; open = false; }
      navList += `<li><a href="${t.href}">${esc(t.title)}</a>`;
      if (next && next.level === 1) { navList += '<ol>'; open = true; } else navList += '</li>';
    } else navList += `<li><a href="${t.href}">${esc(t.title)}</a></li>`;
  });
  if (open) navList += '</ol></li>';
  const nav = `${xhtmlHead('Contents', lang, [])}<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${navList}</ol></nav></body></html>`;
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(id)}"/></head>
<docTitle><text>${esc(m.title)}</text></docTitle><navMap>
${toc.map((t, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${esc(t.title)}</text></navLabel><content src="${t.href}"/></navPoint>`).join('\n')}
</navMap></ncx>`;

  const entries = [
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    { name: 'OEBPS/content.opf', data: opf },
    { name: 'OEBPS/nav.xhtml', data: nav },
    { name: 'OEBPS/toc.ncx', data: ncx },
    { name: 'OEBPS/cover.jpg', data: new Uint8Array(await coverBlob.arrayBuffer()), store: true },
    { name: 'OEBPS/cover.xhtml', data: coverXhtml(lang) },
    { name: 'OEBPS/ao3.css', data: css },
    { name: 'OEBPS/ff.css', data: INFO_CSS },
    ...files.map(f => ({ name: `OEBPS/${f.href}`, data: f.body })),
    ...images.map(i => ({ name: `OEBPS/${i.href}`, data: i.data, store: true }))
  ];
  return writeZip(entries);
}

// Aggiunge (o sostituisce) la copertina in un EPUB già esistente, lasciando intatto tutto il resto
export async function addCoverToEpub(book, coverBlob) {
  const { zip, opfPath, base } = book;
  const opf = new DOMParser().parseFromString(book.opfText, 'application/xml');
  const OPF = 'http://www.idpf.org/2007/opf';
  const metadata = opf.getElementsByTagNameNS(OPF, 'metadata')[0];
  const manifest = opf.getElementsByTagNameNS(OPF, 'manifest')[0];
  const spine = opf.getElementsByTagNameNS(OPF, 'spine')[0];
  const coverBytes = new Uint8Array(await coverBlob.arrayBuffer());
  const items = [...manifest.getElementsByTagNameNS(OPF, 'item')];
  const byId = id => items.find(x => x.getAttribute('id') === id);
  // i file che non cambiano si ricopiano così come sono (senza scompattarli e ricomprimerli: molto più veloce)
  const keep = async n => { const r = zip.raw(n); return r ? { name: n, raw: r } : { name: n, data: await zip.bytes(n) }; };

  // EPUB fatto con l'app: basta cambiare l'immagine della copertina (niente seconda copertina)
  const own = byId('cover-image'), ownPage = byId('cover');
  if (own?.getAttribute('href') === 'cover.jpg' && ownPage?.getAttribute('href') === 'cover.xhtml' && zip.has(base + 'cover.jpg') && zip.has(base + 'cover.xhtml')) {
    const out = [{ name: 'mimetype', data: 'application/epub+zip', store: true }];
    for (const n of zip.names) {
      if (n === 'mimetype') continue;
      out.push(n === base + 'cover.jpg' ? { name: n, data: coverBytes, store: true } : await keep(n));
    }
    return writeZip(out);
  }

  // Copertina messa dall'app in una volta precedente (anche più volte, con le versioni vecchie): si toglie,
  // poi se ne mette una nuova
  const ours = ['ff-cover-image', 'ff-cover', 'ff-css'].filter(byId);
  const oursItems = items.filter(x => ours.includes(x.getAttribute('id')));
  const skip = new Set(oursItems.map(x => base + x.getAttribute('href')));
  for (const x of oursItems) x.remove();
  [...spine.getElementsByTagNameNS(OPF, 'itemref')].filter(x => ours.includes(x.getAttribute('idref'))).forEach(x => x.remove());
  // un file del libro che si chiama già come i nostri (non dovrebbe succedere): i nostri cambiano nome
  const taken = n => zip.has(base + n) && !skip.has(base + n);
  const cssName = taken('ff.css') ? 'ff-cover.css' : 'ff.css';
  const mk = (tag, attrs, text) => {
    const e = opf.createElementNS(OPF, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (text != null) e.textContent = text;
    return e;
  };
  [...metadata.getElementsByTagNameNS(OPF, 'meta')].filter(x => x.getAttribute('name') === 'cover').forEach(x => x.remove());
  [...manifest.getElementsByTagNameNS(OPF, 'item')].forEach(x => {
    const p = (x.getAttribute('properties') || '').split(/\s+/).filter(v => v !== 'cover-image');
    if (p.length) x.setAttribute('properties', p.join(' ')); else x.removeAttribute('properties');
  });
  metadata.appendChild(mk('meta', { name: 'cover', content: 'ff-cover-image' }));
  const m = book.meta;
  const hasSeries = [...metadata.getElementsByTagNameNS(OPF, 'meta')].some(x => x.getAttribute('name') === 'calibre:series');
  if (m.series && !hasSeries) {
    metadata.appendChild(mk('meta', { name: 'calibre:series', content: m.series.name }));
    metadata.appendChild(mk('meta', { name: 'calibre:series_index', content: String(m.series.index) }));
    if (opf.documentElement.getAttribute('version')?.startsWith('3')) {
      metadata.appendChild(mk('meta', { property: 'belongs-to-collection', id: 'ff-serie' }, m.series.name));
      metadata.appendChild(mk('meta', { refines: '#ff-serie', property: 'group-position' }, String(m.series.index)));
    }
  }
  const isV3 = opf.documentElement.getAttribute('version')?.startsWith('3');
  manifest.appendChild(mk('item', Object.assign({ id: 'ff-cover-image', href: 'ff-cover.jpg', 'media-type': 'image/jpeg' }, isV3 ? { properties: 'cover-image' } : {})));
  manifest.appendChild(mk('item', Object.assign({ id: 'ff-cover', href: 'ff-cover.xhtml', 'media-type': 'application/xhtml+xml' }, isV3 ? { properties: 'svg' } : {})));
  manifest.appendChild(mk('item', { id: 'ff-css', href: cssName, 'media-type': 'text/css' }));
  spine.insertBefore(mk('itemref', { idref: 'ff-cover' }), spine.firstElementChild);
  const coverPage = coverXhtml(m.lang || 'en').replace('cover.jpg', 'ff-cover.jpg').replace('href="ff.css"', `href="${cssName}"`);
  const out = [{ name: 'mimetype', data: 'application/epub+zip', store: true }];
  const mine = new Set([base + 'ff-cover.jpg', base + 'ff-cover.xhtml', base + cssName]);
  for (const n of zip.names) {
    if (n === 'mimetype' || n === opfPath || skip.has(n) || mine.has(n)) continue;
    out.push(await keep(n));
  }
  out.push({ name: opfPath, data: new XMLSerializer().serializeToString(opf) });
  out.push({ name: base + 'ff-cover.jpg', data: coverBytes, store: true });
  out.push({ name: base + 'ff-cover.xhtml', data: coverPage });
  out.push({ name: base + cssName, data: INFO_CSS });
  return writeZip(out);
}

export function fileNameFor(m) {
  const safe = s => String(s).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().replace(/^[.\- ]+|[. ]+$/g, '').trim();
  const author = m.authors.join(', ') || 'Anonymous';
  const name = m.series && !m.mergedSeries
    ? `${m.series.name} ${pad(m.series.index)} - ${m.title} - ${author}`
    : `${m.title} - ${author}`;
  return (safe(name).slice(0, 150).replace(/[. ]+$/, '') || 'AO3 fic') + '.epub';
}
