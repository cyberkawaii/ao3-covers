// Prove automatiche di AO3 Covers, con dati inventati. Da lanciare prima di ogni nuova versione.
import * as E from '../app/epub.js';
import * as L from '../app/library.js';
import * as S from '../app/store.js';
import * as A from '../app/ao3read.js';
import * as P from '../app/photos.js';
import * as C from '../app/covers.js';
import * as B from '../app/bookmarklet.js';
import * as CK from '../app/ao3check.js';
import * as ST from '../app/stats.js';
import * as N from '../app/native.js';
import { setLang, tr } from '../app/i18n.js';

/* ---------- piccolo banco di prova ---------- */
const out = document.getElementById('out');
let section = null, ok = 0, ko = 0;
const group = name => { out.insertAdjacentHTML('beforeend', `<h2>${name}</h2><ul></ul>`); section = out.lastElementChild; };
const show = (cls, text, detail) => {
  const li = document.createElement('li'); li.className = cls; li.textContent = text;
  section.append(li);
  if (detail) { const pre = document.createElement('pre'); pre.textContent = detail; section.append(pre); }
};
async function test(name, fn) {
  try { await fn(); ok++; show('ok', '✓ ' + name); }
  catch (e) { ko++; show('ko', '✗ ' + name, e?.stack || String(e)); }
}
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
const same = (a, b, msg) => check(JSON.stringify(a) === JSON.stringify(b), `${msg}: atteso ${JSON.stringify(b)}, trovato ${JSON.stringify(a)}`);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- dati inventati ---------- */
const aoHtml = ({ title = 'Fake Fic', id = '999999001', series = '' } = {}) => `<html><head><title>${title} - Test</title><style>p{}</style></head><body>
<div id="preface"><div class="meta"><h1>${title}</h1><div class="byline">by <a rel="author" href="/users/x">TestAuthor</a></div>
<p class="message"><a href="https://archiveofourown.org/works/${id}">https://archiveofourown.org/works/${id}</a></p>
<dl class="tags"><dt>Rating:</dt><dd><a>Teen And Up Audiences</a></dd><dt>Fandom:</dt><dd><a>Fake Fandom</a></dd>
<dt>Relationship:</dt><dd><a>Alpha | A/Beta | B</a></dd>${series}
<dt>Stats:</dt><dd>Published: 2026-01-01 Words: 1,000 Chapters: 2/2</dd></dl>
<p>Summary</p><blockquote>A test summary.</blockquote></div></div>
<div id="chapters"><h2 class="toc-heading">One</h2><div class="userstuff"><p>First chapter text.</p><p>More.</p></div>
<h2 class="toc-heading">Two</h2><div class="userstuff"><p>Second chapter text.</p></div></div></body></html>`;
const htmlFile = (o, name = 'fake.html') => new File([aoHtml(o)], name, { type: 'text/html' });
const jpeg = color => new Promise(r => { const c = document.createElement('canvas'); c.width = 12; c.height = 18; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 12, 18); c.toBlob(r, 'image/jpeg'); });
// nomi dei file dentro uno zip (dalla directory centrale, così si vedono anche i doppioni)
async function zipNames(blob) {
  const buf = await blob.arrayBuffer(), dv = new DataView(buf);
  let e = buf.byteLength - 22; while (dv.getUint32(e, true) !== 0x06054b50) e--;
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), names = [];
  for (let k = 0; k < n; k++) { const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true); names.push(new TextDecoder().decode(new Uint8Array(buf, p + 46, nl))); p += 46 + nl + el + cl; }
  return names;
}
// com'è fatto un EPUB: ordine delle pagine, copertina (colore), doppioni
async function inspect(blob) {
  const bk = await E.readEpub(new File([blob], 'x.epub'));
  const opf = new DOMParser().parseFromString(bk.opfText, 'application/xml');
  const items = [...opf.getElementsByTagName('item')], ids = items.map(i => i.getAttribute('id'));
  const names = await zipNames(blob);
  const metaCover = [...opf.getElementsByTagName('meta')].filter(m => m.getAttribute('name') === 'cover').map(m => m.getAttribute('content'));
  const cov = items.find(i => /cover-image/.test(i.getAttribute('properties') || '')) || items.find(i => i.getAttribute('id') === metaCover[0]);
  const bmp = await createImageBitmap(new Blob([await bk.zip.bytes(bk.base + cov.getAttribute('href'))]));
  const cx = new OffscreenCanvas(1, 1).getContext('2d'); cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, 1, 1).data;
  return {
    book: bk, names, spine: [...opf.getElementsByTagName('itemref')].map(i => i.getAttribute('idref')),
    dupIds: ids.filter((x, i) => ids.indexOf(x) !== i), dupFiles: names.filter((x, i) => names.indexOf(x) !== i),
    rgb: [px[0], px[1], px[2]].map(v => v > 128 ? 1 : 0).join('')
  };
}
const workPage = ({ id, title = 'Mock Work', ch = '4/?' }) => `<html><body><div id="header"></div><div id="main"><dl class="work meta group">
<dd class="rating tags"><a class="tag">Mature</a></dd><dd class="fandom tags"><a class="tag">Fake Fandom</a></dd><dd class="relationship tags"><a class="tag">A/B</a></dd>
<dd class="language">English</dd><dd class="series"><span class="position">Part 2 of <a href="/series/999999501">Mock Series</a></span></dd>
<dl class="stats"><dd class="published">2026-01-01</dd><dd class="status">2026-12-05</dd><dd class="words">5,000</dd><dd class="chapters">${ch}</dd></dl></dl>
<h2 class="title">${title}</h2><h3 class="byline"><a rel="author" href="/users/t">TestAuthor</a></h3>
<div class="preface"><div class="summary"><blockquote>Mock summary.</blockquote></div></div></div></body></html>`;
const blurb = (id, ch, title, part) => `<li class="work blurb group"><div class="header"><h4 class="heading"><a href="/works/${id}">${title}</a> by <a rel="author" href="/users/t">TestAuthor</a></h4>
<h5 class="fandoms"><a class="tag">Fake Fandom</a></h5><ul class="required-tags"><li><span class="rating" title="Teen And Up Audiences"></span></li></ul><p class="datetime">05 Dec 2026</p></div>
<ul class="tags"><li class="relationships"><a class="tag">A/B</a></li><li class="freeforms"><a class="tag">Fluff</a></li></ul><blockquote class="summary">Sum</blockquote>
<ul class="series"><li>Part <strong>${part}</strong> of <a href="/series/999999501">Mock Series</a></li></ul>
<dl class="stats"><dd class="language">English</dd><dd class="words">1,000</dd><dd class="chapters">${ch}</dd></dl></li>`;
// una fanfic in una pagina della ricerca di AO3 (senza serie), e la pagina dei risultati
const blurb1 = (id, ch, title) => blurb(id, ch, title, 1).replace(/<ul class="series">.*?<\/ul>/s, '');
const searchPage = items => `<html><body><div id="header"></div><div id="main" class="works-search region"><h2 class="heading">Search Results</h2>
<h3 class="heading">${(items.match(/work blurb/g) || []).length} Found</h3><ol class="work index group">${items}</ol></div></body></html>`;

// questa pagina ha una sua memoria (indirizzo diverso dall'app): si parte e si finisce da vuoti
async function wipe() { await S.clear('kv'); await S.clear('photos'); await L.reloadLibrary(); }

/* ---------- prove ---------- */
await wipe();

group('EPUB');
await test('HTML di AO3 → EPUB → riletto: dati, capitoli, niente doppioni', async () => {
  const b = await E.readBook(htmlFile());
  same([b.type, b.meta.title, b.meta.workId, b.chapters.length], ['html', 'Fake Fic', '999999001', 2], 'dati letti');
  const blob = await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false });
  const r = await inspect(blob);
  same(r.names[0], 'mimetype', 'primo file');
  same(r.spine, ['cover', 'info', 'cap1', 'cap2'], 'ordine delle pagine');
  same([r.dupIds.length, r.dupFiles.length], [0, 0], 'doppioni');
  const info = await E.libraryInfo(r.book);
  same([info.works.length, info.works[0].title, info.works[0].workId, info.works[0].relationships], [1, 'Fake Fic', '999999001', ['Alpha | A/Beta | B']], 'dati nella pagina About');
});
await test('Cambio copertina a un EPUB fatto con l\'app: una sola copertina, quella nuova', async () => {
  const b = await E.readBook(htmlFile());
  let blob = await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false });
  for (const [color, rgb] of [['#00ff00', '010'], ['#0000ff', '001']]) {
    blob = await E.addCoverToEpub((await inspect(blob)).book, await jpeg(color));
    const r = await inspect(blob);
    same([r.spine.slice(0, 2), r.rgb, r.dupIds.length, r.dupFiles.length], [['cover', 'info'], rgb, 0, 0], 'dopo il cambio ' + color);
  }
});
await test('Copertina a un EPUB non fatto con l\'app, tre volte: una sola copertina, il resto intatto', async () => {
  const ext = await E.writeZip([{ name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    { name: 'OEBPS/content.opf', data: '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Ext</dc:title><dc:identifier id="id">x</dc:identifier></metadata><manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="css" href="ff.css" media-type="text/css"/></manifest><spine><itemref idref="c1"/></spine></package>' },
    { name: 'OEBPS/ff.css', data: 'p{color:red}' },
    { name: 'OEBPS/c1.xhtml', data: '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Hi</p><p>There</p></body></html>' }]);
  let bk = await E.readEpub(new File([ext], 'ext.epub'));
  for (const [color, rgb] of [['#ff0000', '100'], ['#00ff00', '010'], ['#0000ff', '001']]) {
    const blob = await E.addCoverToEpub(bk, await jpeg(color));
    const r = await inspect(blob);
    same([r.spine, r.rgb, r.dupIds.length, r.dupFiles.length], [['ff-cover', 'c1'], rgb, 0, 0], 'dopo la copertina ' + color);
    bk = r.book;
  }
  same(await bk.zip.text('OEBPS/ff.css'), 'p{color:red}', 'il foglio di stile del libro');
});
await test('Serie unita in un libro: parti in ordine, libro riaperto come serie', async () => {
  const ser = n => `<dt>Series:</dt><dd>Part ${n} of <a href="https://archiveofourown.org/series/999999501">Mock Series</a></dd>`;
  const p1 = await E.readBook(htmlFile({ title: 'Part One', id: '999999011', series: ser(1) }));
  const p2 = await E.readBook(htmlFile({ title: 'Part Two', id: '999999012', series: ser(2) }));
  const meta = { ...p1.meta, title: 'Mock Series', mergedSeries: true, workId: '', url: p1.meta.series.url, series: { name: 'Mock Series', index: 1 }, summary: '' };
  const blob = await E.buildEpubFromHtml([p1, p2], meta, await jpeg('#ff0000'), { embedImages: false });
  const r = await inspect(blob);
  same(r.spine.slice(0, 4), ['cover', 'p1-info', 'p1-cap1', 'p1-cap2'], 'pagine della parte 1');
  const info = await E.libraryInfo(r.book);
  same([info.works.map(w => w.title), info.series.name, info.series.url], [['Part One', 'Part Two'], 'Mock Series', 'https://archiveofourown.org/series/999999501'], 'serie riletta');
  const parts = await E.unpackAppEpub(r.book);
  same(parts.map(w => [w.meta.title, w.chapters.length]), [['Part One', 2], ['Part Two', 2]], 'parti riaperte');
});

await test('Cambio copertina: tutti gli altri file del libro restano identici', async () => {
  const b = await E.readBook(htmlFile());
  const orig = await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false });
  const before = await E.readEpub(new File([orig], 'a.epub'));
  const after = await E.readEpub(new File([await E.addCoverToEpub(before, await jpeg('#00ff00'))], 'b.epub'));
  const diff = [];
  for (const n of before.zip.names) {
    if (n === 'OEBPS/cover.jpg') continue;
    const x = await before.zip.bytes(n), y = await after.zip.bytes(n);
    if (!y || x.length !== y.length || x.some((v, i) => v !== y[i])) diff.push(n);
  }
  same(diff, [], 'file cambiati');
  same(after.zip.names.length, before.zip.names.length, 'numero di file');
});
await test('HTML di AO3 con un solo personaggio/tag/collezione, caratteri invisibili e titoli col punto', async () => {
  const extra = '<dt>Character:</dt><dd><a>Solo Char</a></dd><dt>Additional Tag:</dt><dd><a>One Tag</a></dd><dt>Collection:</dt><dd><a>One Coll</a></dd>';
  const raw = aoHtml({ title: '...and they\x0b were roommates', id: '999999099', series: extra }).replace('First chapter text.', 'First\x0c chapter\x0b text.');
  const b = await E.readBook(new File([raw], 'solo.html', { type: 'text/html' }));
  same([b.meta.characters, b.meta.freeform, b.meta.collections], [['Solo Char'], ['One Tag'], ['One Coll']], 'tag al singolare');
  const blob = await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false });
  const bk = await E.readEpub(new File([blob], 'x.epub'));
  const cap = new DOMParser().parseFromString(await bk.zip.text('OEBPS/cap01.xhtml'), 'application/xhtml+xml');
  check(!cap.querySelector('parsererror'), 'capitolo non valido XML dopo pulizia caratteri invisibili');
  const fn = E.fileNameFor({ title: '...and they were roommates', authors: ['TestAuthor'] });
  check(!fn.startsWith('.') && fn.endsWith('.epub'), 'nome file nascosto: ' + fn);
  same(E.fileNameFor({ title: '...', authors: [] }), 'Anonymous.epub', 'titolo di soli punti');
});

group('Libreria');
const U = id => 'https://archiveofourown.org/series/' + id, Wk = id => 'https://archiveofourown.org/works/' + id;
const work = (wid, sid, sname, author = 'TestAuthor') => ({ title: 'Fic ' + wid, authors: [author], url: Wk(wid), workId: wid, chaptersDone: 1, chaptersTotal: '1', complete: true, relationships: ['A/B'], series: { name: sname, index: 1, url: U(sid) } });
const paste = d => L.addFromText('AO3COVERS:' + JSON.stringify(d));
await test('Serie salvata solo come link: quando arrivano i dati tiene stato, stelle, note, liste, coda', async () => {
  const r = await L.addFromText(U('999999101'));
  const stub = await S.get('kv', 'lib:' + r.id);
  Object.assign(stub, { status: 'Reading', stars: 5, note: 'nota', lists: ['Preferite'], queue: 3 });
  await S.put('kv', 'lib:' + r.id, stub); await L.reloadLibrary();
  const r2 = await paste({ k: 's', name: 'Fake Series', url: U('999999101'), works: [work('999999111', '999999101', 'Fake Series')] });
  const a = await S.get('kv', 'lib:' + r2.id);
  same([r2.id, a.title, a.stub, a.status, a.stars, a.note, a.lists, a.queue, !!a.newChapters], ['s:999999101', 'Fake Series', false, 'Reading', 5, 'nota', ['Preferite'], 3, false], 'serie completata');
});
await test('Due serie diverse con lo stesso nome restano separate', async () => {
  const a = await paste({ k: 's', name: 'Drabbles', url: U('999999102'), works: [work('999999121', '999999102', 'Drabbles', 'AuthorA')] });
  const b = await paste({ k: 's', name: 'Drabbles', url: U('999999103'), works: [work('999999122', '999999103', 'Drabbles', 'AuthorB')] });
  const x = await S.get('kv', 'lib:' + a.id), y = await S.get('kv', 'lib:' + b.id);
  same([a.id, b.id, x.authors, y.authors], ['s:999999102', 's:999999103', ['AuthorA'], ['AuthorB']], 'due voci');
});
await test('Voci vecchie (serie col nome, "solo link") passano alle chiavi nuove senza perdere niente', async () => {
  const base = { kind: 'series', authors: ['Old'], works: [{ id: 'w999999141', title: 'Old fic' }], words: 10, complete: true, chaptersDone: 1, chaptersTotal: '1', stars: 0, note: '', chapter: 0, queue: null, added: 1, thumb: '', relationships: ['C/D'] };
  await S.put('kv', 'lib:s:Legacy Series', { ...base, id: 's:Legacy Series', title: 'Legacy Series', url: U('999999104'), status: 'Completed', note: 'nota vecchia' });
  await S.put('kv', 'lib:s:link:999999104', { ...base, id: 's:link:999999104', title: 'AO3 series 999999104', url: U('999999104'), stub: true, works: [], status: 'For Later', stars: 4, lists: ['Da rileggere'], relationships: [] });
  await S.put('kv', 'lib:w999999141', { id: 'w999999141', title: 'Old fic', authors: ['Old'], workId: '999999141', partOf: 's:Legacy Series', status: 'For Later', added: 1 });
  await L.reloadLibrary();
  const keys = (await S.all('kv')).map(([k]) => k).filter(k => /999999104|Legacy/.test(k));
  const c = await S.get('kv', 'lib:s:999999104');
  same([keys, c.title, c.status, c.stars, c.note, c.lists, (await S.get('kv', 'lib:w999999141')).partOf],
    [['lib:s:999999104'], 'Legacy Series', 'Completed', 4, 'nota vecchia', ['Da rileggere'], 's:999999104'], 'dopo il passaggio');
});
await test('Libro-serie senza link + la stessa serie da AO3 → una voce sola', async () => {
  await S.put('kv', 'lib:s:Book Series', { id: 's:Book Series', kind: 'series', title: 'Book Series', url: '', authors: ['Old'], works: [{ id: 'w999999151' }], status: 'Reading', note: 'dal libro', stars: 0, added: 1, thumb: '' });
  await L.reloadLibrary();
  const d = await paste({ k: 's', name: 'Book Series', url: U('999999105'), works: [work('999999151', '999999105', 'Book Series')] });
  const x = await S.get('kv', 'lib:' + d.id);
  same([d.id, !!(await S.get('kv', 'lib:s:Book Series')), x.status, x.note], ['s:999999105', false, 'Reading', 'dal libro'], 'unite');
});
await test('Fanfic salvata solo come link: i dati arrivano, le tue scelte restano', async () => {
  const r = await L.addFromText(Wk('999999161'));
  const e = await S.get('kv', 'lib:' + r.id); Object.assign(e, { status: 'On Hold', note: 'aspetto' }); await S.put('kv', 'lib:' + r.id, e); await L.reloadLibrary();
  await L.importAo3({ k: 'w', title: 'Real Title', authors: ['Someone'], url: Wk('999999161'), workId: '999999161', chaptersDone: 3, chaptersTotal: '5', relationships: ['X/Y'] });
  const x = await S.get('kv', 'lib:w999999161');
  same([x.title, x.stub, x.status, x.note, x.chaptersDone, x.complete], ['Real Title', false, 'On Hold', 'aspetto', 3, false], 'fanfic completata');
});
await test('Serie senza fanfic visibili: non va in errore e tiene le fanfic che c\'erano già', async () => {
  await paste({ k: 's', name: 'Quiet Series', url: U('999999108'), works: [work('999999181', '999999108', 'Quiet Series')] });
  await paste({ k: 's', name: 'Quiet Series', url: U('999999108'), works: [] });
  const s = await S.get('kv', 'lib:s:999999108');
  same([s.title, s.works.length], ['Quiet Series', 1], 'serie integra');
});

group('Backup');
await test('Backup costruito una foto alla volta: file valido, si ripristina tutto', async () => {
  await wipe();
  same(JSON.parse(await (await S.exportBackup()).text()).photos, [], 'senza foto');
  await S.put('kv', 'lib:w999999171', { id: 'w999999171', title: 'Backup fic', authors: ['B'], workId: '999999171', status: 'Reading', added: 1 });
  const p1 = await jpeg('#c33'), p2 = await jpeg('#3c3');
  await S.put('photos', 'test:a', p1); await S.put('photos', 'test:b', p2);
  const blob = await S.exportBackup();
  const data = JSON.parse(await blob.text());
  same([data.app, data.version, data.kv.some(([k]) => k === 'lib:w999999171'), data.photos.map(p => p[0]), data.photos.every(p => p[1].startsWith('data:image/jpeg;base64,'))],
    ['copertine', 1, true, ['test:a', 'test:b'], true], 'contenuto');
  await wipe();
  const r = await S.importBackup(new File([blob], 'backup.json'));
  same([r.foto, (await S.get('kv', 'lib:w999999171')).title, (await S.get('photos', 'test:b')).size], [2, 'Backup fic', p2.size], 'ripristinato');
  // chiavi con caratteri speciali e formato formattato a mano (con spazi/a capo)
  await S.put('photos', 'k:"a,\\b]', p1);
  const blob2 = await S.exportBackup();
  await wipe();
  const r2 = await S.importBackup(new File([blob2], 'backup2.json'));
  same([r2.foto, (await S.get('photos', 'k:"a,\\b]')).size], [3, p1.size], 'chiave speciale ripristinata a pezzi');
  const pretty = JSON.stringify(JSON.parse(await blob2.text()), null, 2);
  await wipe();
  const r3 = await S.importBackup(new File([pretty], 'pretty.json'));
  same([r3.foto, (await S.get('photos', 'k:"a,\\b]')).size], [3, p1.size], 'formato formattato ripristinato');
  await wipe();
});
await test('File grandi verso Android a pezzi da 3 MB, senza perdere un byte', async () => {
  const bytes = new Uint8Array(7 * 1024 * 1024 + 5);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) & 255;
  const calls = [], parts = [];
  const fs = {
    writeFile: async o => { calls.push('write:' + o.directory); parts.push(o.data); return { uri: 'file:///fake/b.bin' }; },
    appendFile: async o => { calls.push('append'); parts.push(o.data); }
  };
  const uri = await N.writeBlob(fs, 'AO3 Covers/b.bin', 'DOCUMENTS', new Blob([bytes]));
  const bin = parts.map(p => atob(p)).join('');
  let ok = bin.length === bytes.length;
  for (let i = 0; ok && i < bytes.length; i++) ok = bin.charCodeAt(i) === bytes[i];
  same([uri, calls, ok], ['file:///fake/b.bin', ['write:DOCUMENTS', 'append', 'append'], true], 'pezzi');
  calls.length = 0; parts.length = 0;
  await N.writeBlob(fs, 'vuoto.txt', 'CACHE', new Blob([]));
  same([calls, parts], [['write:CACHE'], ['']], 'file vuoto');
});

group('Lettura di AO3 (pagine inventate)');
await test('Pagina di una fanfic: titolo, capitoli, rating, serie', async () => {
  __ao3[Wk('999999201') + '?view_adult=true'] = { status: 200, data: workPage({ id: '999999201' }) };
  const d = await A.readAo3('guarda https://archiveofourown.org/works/999999201 bella');
  same([d.k, d.title, d.chaptersDone, d.chaptersTotal, d.complete, d.rating, d.series?.index, d.series?.name, d.summaryText],
    ['w', 'Mock Work', 4, '?', false, 'Mature', 2, 'Mock Series', 'Mock summary.'], 'dati');
});
await test('Pagina di una serie: tutte le fanfic, con la parte giusta', async () => {
  __ao3[U('999999501') + '?page=1'] = { status: 200, data: `<html><body><div id="header"></div><div id="main"><h2 class="heading">Mock Series</h2><ul class="series work index group">${blurb('999999601', '3/5', 'Mock One', 1)}${blurb('999999602', '1/1', 'Mock Two', 2)}</ul></div></body></html>` };
  const d = await A.readAo3(U('999999501'));
  same([d.k, d.name, d.works.map(w => [w.workId, w.chaptersDone, w.series.index, w.freeform])], ['s', 'Mock Series', [['999999601', 3, 1, ['Fluff']], ['999999602', 1, 2, ['Fluff']]]], 'serie');
});
await test('Fanfic eliminata (404) e fanfic solo per chi ha l\'accesso', async () => {
  __ao3[Wk('999999202') + '?view_adult=true'] = { status: 404, data: '' };
  __ao3[Wk('999999203') + '?view_adult=true'] = { status: 200, data: '<html><body><div id="header"></div><div id="main"><form id="loginform"></form><p>This work is only available to registered users of the Archive.</p></div></body></html>' };
  __ao3auth[Wk('999999203') + '?view_adult=true'] = __ao3[Wk('999999203') + '?view_adult=true'];   // anche con l'accesso AO3 non la mostra
  const err = async p => { try { await p; return 'nessun errore'; } catch (e) { return e.message; } };
  same([await err(A.workChapters('999999202')), await err(A.workChapters('999999203')), await err(A.readAo3(Wk('999999203')))], ['HTTP 404', 'login', 'login'], 'errori');
});

await test('Segnalibro (italiano e inglese): legge le stesse cose dell\'app Android', async () => {
  // esegue il codice vero del segnalibro su una pagina di AO3 inventata, e guarda cosa passerebbe all'app
  const run = (code, html, pathname) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const loc = { pathname, hostname: 'archiveofourown.org', href: '' };
    const alerts = [];
    new Function('document', 'location', 'alert', code.replace(/^javascript:/, ''))(doc, loc, m => alerts.push(m));
    check(!alerts.length, 'avviso del segnalibro: ' + alerts.join(' | '));
    doc.getElementById('ao3c-open').onclick();
    return JSON.parse(decodeURIComponent(loc.href.split('#add=')[1]));
  };
  for (const lang of ['en', 'it']) {
    const code = B.bookmarkletCode('https://example.test/app/', lang);
    check(!/[#%]/.test(code.replace(/^javascript:/, '')), 'nel codice c\'è un carattere # o %');
    const wHtml = __ao3[Wk('999999201') + '?view_adult=true'].data, sHtml = __ao3[U('999999501') + '?page=1'].data;
    same(run(code, wHtml, '/works/999999201'), await A.readAo3(Wk('999999201')), `fanfic (${lang})`);
    same(run(code, sHtml, '/series/999999501'), await A.readAo3(U('999999501')), `serie (${lang})`);
  }
});

// le pause tra una pagina e l'altra (e i "secondi" delle attese) qui sono cortissime
CK.timing.pace = 30; CK.timing.second = 10;
await test('Controllo aggiornamenti: serie prima, niente pagine doppie, capitoli nuovi ed eliminate', async () => {
  const e = (id, extra) => ({ id: 'w' + id, title: 'Mock ' + id, authors: ['TestAuthor'], url: Wk(id), workId: id, status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: 1, thumb: '', relationships: ['A/B'], words: 1000, ...extra });
  await S.put('kv', 'lib:s:999999501', { id: 's:999999501', kind: 'series', title: 'Mock Series', url: U('999999501'), authors: ['TestAuthor'], works: [{ id: 'w999999601' }, { id: 'w999999602' }], status: 'Reading', stars: 0, note: '', added: 1, thumb: '', relationships: ['A/B'], complete: false, chaptersDone: 2, chaptersTotal: '2' });
  await S.put('kv', 'lib:w999999601', e('999999601', { partOf: 's:999999501', chaptersDone: 2, chaptersTotal: '5', complete: false }));
  await S.put('kv', 'lib:w999999602', e('999999602', { partOf: 's:999999501', chaptersDone: 1, chaptersTotal: '1', complete: true }));
  await S.put('kv', 'lib:w999999603', e('999999603', { chaptersDone: 3, chaptersTotal: '?', complete: false }));
  await S.put('kv', 'lib:w999999604', e('999999604', { chaptersDone: 1, chaptersTotal: '1', complete: true }));
  // nella memoria ci sono anche le voci delle prove precedenti: per questa prova contano solo queste
  for (const [k] of await S.all('kv')) if (k.startsWith('lib:') && !/99999950|99999960/.test(k)) await S.del('kv', k);
  await L.reloadLibrary();
  // le fanfic non complete fuori dalle serie si chiedono insieme alla ricerca di AO3; la 604 è completa: non si chiede
  __ao3[A.searchUrl(['999999603'])] = { status: 200, data: searchPage(blurb1('999999603', '4/?', 'Mock Three')) };
  __reqs.length = 0;
  let res = null;
  await CK.checkUpdates({ lib: L.libraryEntries, save: L.saveEntry, importAo3: L.importAo3, seriesNum: L.seriesNum, onDone: r => { res = r; } });
  same(__reqs.filter(u => /99999950|99999960/.test(u)), [U('999999501') + '?page=1', A.searchUrl(['999999603'])], 'pagine chieste ad AO3');
  same([res.chapters, res.gone, res.fails], [2, [], 0], 'risultato');
  const g = async id => { const x = await S.get('kv', 'lib:' + id); return [x.chaptersDone, !!x.newChapters, x.gone || '']; };
  same([await g('w999999601'), await g('w999999603'), await g('w999999604')], [[3, true, ''], [4, true, ''], [1, false, '']], 'voci dopo il controllo');
});
// solo queste voci in libreria (le altre si tolgono), poi il controllo: { res, halted, reqs }
const checkOnly = async (entries, opts = {}) => {
  for (const [k] of await S.all('kv')) if (k.startsWith('lib:')) await S.del('kv', k);
  for (const x of entries) await S.put('kv', 'lib:' + x.id, x);
  await L.reloadLibrary();
  __reqs.length = 0;
  let out = null;
  await CK.checkUpdates({ lib: L.libraryEntries, save: L.saveEntry, importAo3: L.importAo3, seriesNum: L.seriesNum, onDone: (res, halted) => { out = { res, halted }; }, ...opts });
  return { ...out, reqs: [...__reqs] };
};
const wEntry = (id, extra) => ({ id: 'w' + id, title: 'Mock ' + id, authors: ['TestAuthor'], url: Wk(id), workId: id, status: 'For Later', stars: 0, note: '', chapter: 0, queue: null, added: 1, thumb: '', relationships: ['A/B'], words: 1000, chaptersTotal: '?', complete: false, ...extra });
await test('Controllo aggiornamenti: 20 fanfic per pagina, ricerca indietro, fanfic anonime, pulsante "Controlla ora"', async () => {
  const ids = Array.from({ length: 23 }, (_, i) => String(999999611 + i));
  const entries = ids.map(id => wEntry(id, { chaptersDone: 3 }));
  entries[0].authors = ['Anonymous'];
  const first = ids.slice(0, 20), rest = ids.slice(20);
  // 611: anonima, capitolo nuovo · 612: la ricerca è indietro (2 capitoli, tu ne hai già 3) · le altre uguali
  __ao3[A.searchUrl(first)] = { status: 200, data: searchPage(blurb1(ids[0], '4/?', 'Anon Fic').replace(/ by <a rel="author"[^>]*>[^<]*<\/a>/, '')
    + blurb1(ids[1], '2/?', 'Late Fic') + first.slice(2).map(id => blurb1(id, '3/?', 'Same ' + id)).join('')) };
  __ao3[A.searchUrl(rest)] = { status: 200, data: searchPage(rest.map(id => blurb1(id, '3/?', 'Same ' + id)).join('')) };
  // il tocco su un pulsante passa un "evento" al posto dell'elenco: vuol dire tutta la libreria
  const { res, halted, reqs } = await checkOnly(entries, { only: new MouseEvent('click') });
  same(reqs, [A.searchUrl(first), A.searchUrl(rest)], '23 fanfic in 2 pagine');
  same([halted, res.chapters, res.fails, res.gone], [false, 1, 0, []], 'risultato');
  const a = await S.get('kv', 'lib:w' + ids[0]), b = await S.get('kv', 'lib:w' + ids[1]), c = await S.get('kv', 'lib:w' + ids[22]);
  same([a.chaptersDone, !!a.newChapters, a.authors, a.title], [4, true, ['Anonymous'], 'Anon Fic'], 'anonima con capitolo nuovo');
  same([b.chaptersDone, !!b.newChapters, b.title], [3, false, 'Mock ' + ids[1]], 'ricerca indietro: restano i tuoi dati');
  same([c.chaptersDone, !!c.newChapters, c.title], [3, false, 'Same ' + ids[22]], 'dati aggiornati, niente capitoli nuovi');
});
await test('Controllo aggiornamenti: se la ricerca di AO3 non risponde, una per una', async () => {
  const id = '999999641';
  __ao3[A.searchUrl([id])] = { status: 200, data: '<html><body><div id="header"></div><div id="main"><p>Search is resting.</p></div></body></html>' };
  __ao3[Wk(id) + '?view_adult=true'] = { status: 200, data: workPage({ id, title: 'Alone', ch: '5/?' }) };
  const { res, halted, reqs } = await checkOnly([wEntry(id, { chaptersDone: 4 })]);
  same(reqs, [A.searchUrl([id]), Wk(id) + '?view_adult=true'], 'pagine chieste');
  same([halted, res.chapters, (await S.get('kv', 'lib:w' + id)).chaptersDone], [false, 1, 5], 'letta dalla sua pagina');
});
await test('Controllo aggiornamenti: senza rete si ferma subito (non va avanti per ore)', async () => {
  const ids = Array.from({ length: 10 }, (_, i) => String(999999651 + i));   // nessuna pagina: AO3 finto risponde 503
  const { halted, reqs } = await checkOnly(ids.map(id => wEntry(id, { chaptersDone: 1 })));
  same([halted, reqs.length], [true, 4], 'fermo dopo 4 tentativi');
  check(/AO3/.test(document.getElementById('libImportStatus').textContent), 'manca il messaggio');
});
await test('Controllo aggiornamenti: solo fanfic non complete e serie non segnate come complete dall\'autore', async () => {
  const sid = '999999561', surl = U(sid) + '?page=1';
  const sPage = done => `<html><body><div id="header"></div><div id="main"><h2 class="heading">Done Series</h2><dl class="series meta group"><dd><dl class="stats"><dt>Words:</dt><dd>1,000</dd><dt>Complete:</dt><dd>${done}</dd></dl></dd></dl><ul class="series work index group">${blurb('999999562', '1/1', 'In Series', 1).replace(/999999501/g, sid)}</ul></div></body></html>`;
  __ao3[surl] = { status: 200, data: sPage('Yes') };
  const series = { id: 's:' + sid, kind: 'series', title: 'Done Series', url: U(sid), authors: ['TestAuthor'], works: [{ id: 'w999999562' }], status: 'Reading', stars: 0, note: '', added: 1, thumb: '', complete: true, chaptersDone: 1, chaptersTotal: '1' };
  const first = await checkOnly([series, wEntry('999999562', { partOf: 's:' + sid, chaptersDone: 1, chaptersTotal: '1', complete: true }), wEntry('999999563', { chaptersDone: 1, chaptersTotal: '1', complete: true })]);
  same(first.reqs, [surl], 'prima volta: la serie (non si sa ancora se è completa), niente fanfic complete');
  same((await S.get('kv', 'lib:s:' + sid)).seriesDone, true, 'serie segnata come completa');
  __reqs.length = 0;
  await S.put('kv', 'lastCheck', 0); await L.reloadLibrary();
  await L.startCheck();
  same(__reqs, [], 'seconda volta: niente da chiedere ad AO3');
  check(/complete/i.test(document.getElementById('libImportStatus').textContent), 'manca il messaggio "tutte complete"');
  check(!L.checkIsOld(), 'la data dell\'ultimo controllo va aggiornata anche se tutte sono complete');
});
await test('Controllo aggiornamenti: AO3 chiede di rallentare → aspetta quanto dice AO3 (con il conto alla rovescia), poi continua', async () => {
  const id = '999999661', url = A.searchUrl([id]);
  const ok = { status: 200, data: searchPage(blurb1(id, '3/?', 'Patient')) };
  let n = 0;
  Object.defineProperty(__ao3, url, { configurable: true, get: () => ++n === 1 ? { status: 429, headers: { 'Retry-After': '40' }, data: '' } : ok });
  const st = document.getElementById('libImportStatus'), seen = [];
  const mo = new MutationObserver(() => seen.push(st.textContent));
  mo.observe(st, { childList: true, characterData: true, subtree: true });
  const t0 = Date.now();
  const { res, halted, reqs } = await checkOnly([wEntry(id, { chaptersDone: 2 })]);
  mo.disconnect();
  same(reqs, [url, url], 'la stessa pagina, due volte');
  same([halted, res.chapters], [false, 1], 'risultato');
  check(seen.some(s => /0:4\d/.test(s)), 'manca il conto alla rovescia: ' + seen.slice(0, 3).join(' | '));
  check(Date.now() - t0 >= 45 * CK.timing.second, 'non ha aspettato quanto chiesto da AO3');
});
await test('Controllo aggiornamenti: fermato a metà, la volta dopo riparte da dove era rimasto', async () => {
  const ids = Array.from({ length: 25 }, (_, i) => String(999999671 + i)), first = ids.slice(0, 20), rest = ids.slice(20);
  await S.del('kv', 'checkResume');
  for (const [k] of await S.all('kv')) if (k.startsWith('lib:')) await S.del('kv', k);
  for (const id of ids) await S.put('kv', 'lib:w' + id, wEntry(id, { chaptersDone: 1 }));
  await L.reloadLibrary();
  __ao3[A.searchUrl(first)] = { status: 200, data: searchPage(first.map(id => blurb1(id, '1/?', 'R ' + id)).join('')) };
  __ao3[A.searchUrl(rest)] = { status: 429, headers: { 'retry-after': '9999' }, data: '' };   // attesa troppo lunga: si ferma
  __reqs.length = 0;
  await L.startCheck();
  same(__reqs, [A.searchUrl(first), A.searchUrl(rest)], 'prima volta');
  check(await S.get('kv', 'checkResume') > 0, 'non ha segnato da dove ripartire');
  check(/riparto|go on from where/.test(document.getElementById('libImportStatus').textContent), 'non dice che la prossima volta riparte da lì');
  __ao3[A.searchUrl(rest)] = { status: 200, data: searchPage(rest.map(id => blurb1(id, '2/?', 'R ' + id)).join('')) };
  __reqs.length = 0;
  await L.startCheck();
  same(__reqs, [A.searchUrl(rest)], 'seconda volta: solo le 5 che mancavano');
  same([await S.get('kv', 'checkResume'), (await S.get('kv', 'lib:w' + rest[0])).chaptersDone], [undefined, 2], 'finito e aggiornato');
});
await test('Statistiche: numeri, grafici e tocco su una ship', async () => {
  const lib = [
    { id: 'w1', title: 'A', status: 'Completed', words: 1500, stars: 4, ratingShort: 'T', relationships: ['A/B'], fandoms: ['F'], freeform: ['Fluff'], added: Date.now() },
    { id: 'w2', title: 'B', status: 'Reading', words: 900, stars: 0, ratingShort: 'E', relationships: ['A/B', 'C/D'], fandoms: ['F'], freeform: ['Angst'], added: Date.now(), complete: false }
  ];
  const box = document.createElement('div'); let tapped = '';
  ST.drawStats(box, lib, { inBook: () => false, onTag: t => { tapped = t; } });
  check(box.querySelector('.donut svg') && box.querySelectorAll('.hbars button').length >= 2, 'grafici mancanti');
  same([...box.querySelectorAll('.nums b')].map(b => b.textContent).slice(1, 4), ['1', '4★', '2'], 'lette, stelle medie, fanfic');
  box.querySelector('.hbars button').click();
  same(tapped, 'A/B', 'ship toccata');
});

group('Da AO3: scaricare, accesso, elenchi (pagine inventate)');
const withDownload = (html, id, title) => html.replace('<dl class="work meta group">',
  `<ul class="work navigation actions"><li class="download"><a href="#">Download</a><ul class="expandable secondary"><li><a href="/downloads/${id}/${title}.epub?updated_at=1">EPUB</a></li><li><a href="/downloads/${id}/${title}.html?updated_at=1">HTML</a></li></ul></li></ul><dl class="work meta group">`);
await test('Scarica una fanfic da AO3: il file HTML giusto, da cui si fa l\'EPUB', async () => {
  const dl = 'https://archiveofourown.org/downloads/999999701/Mock_Download.html?updated_at=1';
  __ao3[Wk('999999701') + '?view_adult=true'] = { status: 200, data: withDownload(workPage({ id: '999999701', title: 'Mock Download', ch: '2/2' }), '999999701', 'Mock_Download') };
  __ao3[dl] = { status: 200, data: aoHtml({ title: 'Mock Download', id: '999999701' }) };
  const { meta, file } = await A.downloadWork('999999701');
  same([meta.title, file.name], ['Mock Download', 'Mock_Download.html'], 'file scaricato');
  const b = await E.readBook(file);
  same([b.meta.title, b.chapters.length], ['Mock Download', 2], 'letto come HTML di AO3');
});
await test('Fanfic solo per utenti registrati: si legge con l\'accesso, e solo lei', async () => {
  const url = Wk('999999702') + '?view_adult=true';
  __ao3[url] = { status: 200, data: '<html><body><div id="header"></div><div id="main"><form id="loginform"></form><p>This work is only available to registered users of the Archive.</p></div></body></html>' };
  __ao3auth[url] = { status: 200, data: workPage({ id: '999999702', title: 'Locked Work', ch: '5/9' }) };
  __authReqs.length = 0;
  const d = await A.workChapters('999999702');
  same([d.title, d.chaptersDone, __authReqs], ['Locked Work', 5, [url]], 'letta con l\'accesso');
  __authReqs.length = 0;
  await A.workChapters('999999201');
  same(__authReqs, [], 'una fanfic normale non usa l\'accesso');
});
const bookmarksPage = (items, next) => `<html><body><div id="header"></div><div id="main"><ol class="bookmark index group">${items}</ol>${next ? '<ol class="pagination"><li class="next"><a href="?page=2">Next</a></li></ol>' : ''}</div></body></html>`;
const bmWork = (id, title) => blurb(id, '1/1', title, 1).replace('class="work blurb group"', 'class="bookmark blurb group"');
const bmSeries = id => `<li class="bookmark blurb group"><div class="header"><h4 class="heading"><a href="/series/${id}">Some Series</a> by <a rel="author" href="/users/t">T</a></h4></div></li>`;
await test('Importa da AO3: i segnalibri, pagina per pagina, in una lista', async () => {
  const base = 'https://archiveofourown.org/users/TestUser/bookmarks?page=';
  __ao3auth[base + '1'] = { status: 200, data: bookmarksPage(bmWork('999999801', 'Book One') + bmSeries('999999901'), true) };
  __ao3auth[base + '2'] = { status: 200, data: bookmarksPage(bmWork('999999802', 'Book Two'), false) };
  const pages = [];
  await CK.importPages('bookmarks', async d => { pages.push(d); await L.importAo3(d); });
  same(pages.map(p => [p.works.map(w => w.title), p.links]), [[['Book One'], ['https://archiveofourown.org/series/999999901']], [['Book Two'], []]], 'pagine lette');
  const e1 = await S.get('kv', 'lib:w999999801'), s1 = await S.get('kv', 'lib:s:999999901');
  same([e1.title, e1.lists, !!s1?.stub, s1?.lists], ['Book One', ['Segnalibri AO3'], true, ['Segnalibri AO3']], 'in libreria e nella lista');
});
await test('Elenchi "da leggere" e abbonamenti', async () => {
  __ao3auth['https://archiveofourown.org/users/TestUser/readings?show=to-read&page=1'] = { status: 200, data: bookmarksPage(blurb('999999803', '2/?', 'Later One', 1).replace('class="work blurb group"', 'class="reading work blurb group"'), false) };
  __ao3auth['https://archiveofourown.org/users/TestUser/subscriptions?page=1'] = { status: 200, data: '<html><body><div id="header"></div><div id="main"><dl class="subscription index group"><dt><a href="/works/999999811">Sub Work</a> by <a href="/users/x">x</a></dt><dd>…</dd><dt><a href="/series/999999911">Sub Series</a></dt><dd>…</dd></dl></div></body></html>' };
  const later = await A.listPage('later', 1), subs = await A.listPage('subscriptions', 1);
  same([later.works.map(w => [w.title, w.complete]), later.more], [[['Later One', false]], false], 'da leggere');
  same([subs.works.length, subs.links], [0, ['https://archiveofourown.org/works/999999811', 'https://archiveofourown.org/series/999999911']], 'abbonamenti');
  // fanfic anonima negli elenchi di AO3
  const anonBlurb = blurb1('999999819', '1/1', 'Secret').replace(/<a rel="author"[^>]*>[^<]*<\/a>/, 'Anonymous');
  __ao3[A.searchUrl(['999999819'])] = { status: 200, data: searchPage(anonBlurb) };
  const found = await A.worksByIds(['999999819']);
  same(found[0]?.authors, ['Anonymous'], 'autore anonimo negli elenchi');
});
await test('Segnalibro su una pagina di elenco: prende tutte le fanfic della pagina', async () => {
  const code = B.bookmarkletCode('https://example.test/app/', 'it');
  const doc = new DOMParser().parseFromString(bookmarksPage(bmWork('999999801', 'Book One') + bmSeries('999999901'), true), 'text/html');
  const loc = { pathname: '/users/TestUser/bookmarks', search: '', hostname: 'archiveofourown.org', href: '' };
  new Function('document', 'location', 'alert', code.replace(/^javascript:/, ''))(doc, loc, m => { throw new Error('avviso: ' + m); });
  same(doc.getElementById('ao3c-t').textContent, '2 fanfic in questa pagina', 'riquadro');
  doc.getElementById('ao3c-open').onclick();
  const d = JSON.parse(decodeURIComponent(loc.href.split('#add=')[1]));
  same([d.k, d.from, d.works.map(w => w.title), d.links], ['l', 'bookmarks', ['Book One'], ['https://archiveofourown.org/series/999999901']], 'dati per l\'app');
});

group('Libreria: filtri, scelta a caso, statistiche nel tempo');
await test('Filtri: lunghezza, solo complete, rating, in coda non iniziate', async () => {
  const f = { len: 'short', complete: true, ratings: ['T'], notStarted: false };
  check(L.passesFilters({ words: 5000, complete: true, ratingShort: 'T' }, f), 'corta, completa, T');
  check(!L.passesFilters({ words: 20000, complete: true, ratingShort: 'T' }, f), 'troppo lunga');
  check(!L.passesFilters({ words: 5000, complete: false, ratingShort: 'T' }, f), 'non completa');
  check(!L.passesFilters({ words: 0, complete: true, stub: true, ratingShort: '' }, { len: '', complete: true, ratings: [], notStarted: false }), 'solo link non conta come completa');
  check(!L.passesFilters({ words: 5000, complete: true, ratingShort: 'E' }, f), 'rating diverso');
  const ns = { len: '', complete: false, ratings: [], notStarted: true };
  check(L.passesFilters({ queue: 1, chapter: 0, status: 'For Later' }, ns) && !L.passesFilters({ queue: 1, chapter: 3, status: 'Reading' }, ns), 'in coda non iniziate');
});
await test('Scelta a caso con le preferenze: tempo, solo complete, ship', async () => {
  const r = { time: 'evening', complete: true, ship: 'A/B' };
  check(L.fitsRandom({ words: 30000, complete: true, relationships: ['A/B'] }, r), 'va bene');
  check(!L.fitsRandom({ words: 50000, complete: true, relationships: ['A/B'] }, r), 'troppo lunga per una serata');
  check(!L.fitsRandom({ words: 30000, complete: false, relationships: ['A/B'] }, r), 'non completa');
  check(!L.fitsRandom({ words: 30000, complete: true, relationships: ['C/D'] }, r), 'altra ship');
});
await test('Statistiche nel tempo: giorni di fila e giorni per finire', async () => {
  const day = n => new Date(Date.now() - n * 86400000).toLocaleDateString('sv');
  const lib = [{ id: 'w1', title: 'A', status: 'Completed', words: 12000, authors: ['Writer'], startedAt: Date.now() - 3 * 86400000, finishedAt: Date.now(), added: Date.now() }];
  const box = document.createElement('div');
  ST.drawStats(box, lib, { inBook: () => false, onTag: () => {}, readDays: [day(2), day(1), day(0)] });
  check([...box.querySelectorAll('h3')].some(x => x.textContent === 'Reading over time'), 'sezione mancante');
  const nums = [...[...box.querySelectorAll('.nums')].pop().querySelectorAll('b')].map(b => b.textContent);
  same([nums[0], nums[2]], ['3', '3'], 'giorni di fila, giorni per finire');
});

group('Copertine');
const photo = async () => {
  const c = document.createElement('canvas'); c.width = 600; c.height = 900;
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 600, 900); g.addColorStop(0, '#d47'); g.addColorStop(1, '#37c'); x.fillStyle = g; x.fillRect(0, 0, 600, 900);
  const img = new Image(); img.src = c.toDataURL('image/png'); await img.decode();
  return { imgs: [img], adj: [{ zoom: 1, fx: 0.5, fy: 0.28, flip: false }] };
};
await test('Miniature dei modelli: uguali alla copertina vera, solo più piccole', async () => {
  await C.fontsReady();
  const ph = await photo(), meta = { title: 'A Fairly Long Fake Title For Testing', authors: ['TestAuthor'], ratingShort: 'T', complete: false, words: 12000, series: { name: 'Mock Series', index: 2 } };
  const opts = { badgeRating: true, badgeWip: true, badgeWords: true }, bad = [];
  for (const t of C.TEMPLATES) {
    const big = C.render(document.createElement('canvas'), t, meta, ph, opts, {});
    const small = C.render(document.createElement('canvas'), t, meta, ph, opts, {}, 0.3);
    if (small.width !== 360 || small.height !== 540) { bad.push(`${t.id}: misura ${small.width}×${small.height}`); continue; }
    // si confrontano le due versioni ridotte a 24×36
    const px = cv => { const o = new OffscreenCanvas(24, 36).getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(cv, 0, 0, 24, 36); return o.getImageData(0, 0, 24, 36).data; };
    const a = px(big), b = px(small);
    let diff = 0; for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
    diff /= a.length;
    if (diff > 6) bad.push(`${t.id}: differenza media ${diff.toFixed(1)}`);
  }
  check(!bad.length, 'modelli diversi in miniatura: ' + bad.join('; '));
});
await test('Anteprima e-ink: solo 4 toni di grigio', async () => {
  const ph = await photo(), big = C.render(document.createElement('canvas'), C.TEMPLATES[0], { title: 'T', authors: ['A'] }, ph, {}, {});
  const dst = document.createElement('canvas'); C.einkPreview(big, dst);
  const d = dst.getContext('2d').getImageData(0, 0, dst.width, dst.height).data, tones = new Set();
  for (let i = 0; i < d.length; i += 4) tones.add(d[i]);
  check([...tones].every(v => [0, 85, 170, 255].includes(v)), 'toni trovati: ' + [...tones].slice(0, 10).join(', '));
});

await test('Nome della ship sulla copertina (se l\'opzione è attiva)', async () => {
  const ph = await photo(), meta = { title: 'Title', authors: ['A'], shipName: 'Minsung', ratingShort: 'T', complete: true };
  for (const t of C.TEMPLATES) C.render(document.createElement('canvas'), t, meta, ph, { badgeShip: true, badgeRating: true }, {});
  const on = C.render(document.createElement('canvas'), C.TEMPLATES[0], meta, ph, { badgeShip: true }, {}).toDataURL();
  const off = C.render(document.createElement('canvas'), C.TEMPLATES[0], meta, ph, { badgeShip: false }, {}).toDataURL();
  check(on !== off, 'la scritta non compare');
  // tutte le etichette insieme (larghe) e titolo lungo senza spazi: si disegna senza errori
  const bigMeta = { title: 'SupercalifragilisticexpialidociousTitleWithoutSpaces', authors: ['TestAuthor'], shipName: 'VeryLongShipNameHere', ratingShort: 'E', complete: false, words: 125000, series: { name: 'Mock Series', index: 3 } };
  for (const t of C.TEMPLATES) C.render(document.createElement('canvas'), t, bigMeta, ph, { badgeShip: true, badgeRating: true, badgeWip: true, badgeWords: true }, {});
});
await test('Indice dell\'EPUB: segno al primo capitolo non letto, testo invariato', async () => {
  const b = await E.readBook(htmlFile());
  const blob = await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false, readUpTo: 1 });
  const bk = await E.readEpub(new File([blob], 'x.epub'));
  const nav = await bk.zip.text('OEBPS/nav.xhtml');
  check(nav.includes('» Continue here: Two') && !nav.includes('Continue here: One'), 'indice: ' + nav.slice(0, 400));
  check(!(await bk.zip.text('OEBPS/cap02.xhtml')).includes('Continue here'), 'il testo del capitolo è cambiato');
  const plain = await E.readEpub(new File([await E.buildEpubFromHtml([b], { ...b.meta, summary: '' }, await jpeg('#ff0000'), { embedImages: false })], 'y.epub'));
  check(!(await plain.zip.text('OEBPS/nav.xhtml')).includes('Continue here'), 'segno anche senza capitolo letto');
});

group('Foto');
await test('Miniature leggere delle foto (wiki K-pop e Wikimedia)', async () => {
  same(P.thumbUrl('https://static.wikia.nocookie.net/kpop/images/a/ab/X.jpg/revision/latest/scale-to-width-down/1000?cb=1'), 'https://static.wikia.nocookie.net/kpop/images/a/ab/X.jpg/revision/latest/scale-to-width-down/400?cb=1', 'wiki K-pop');
  same(P.thumbUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1000px-X.jpg'), 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/400px-X.jpg', 'Wikimedia');
});
await test('Ship e gruppo letti dai tag', async () => {
  const s = P.parseShip({ relationships: ['Han Jisung | Han/Lee Minho | Lee Know'] });
  same([s.romantic, s.members.map(m => m.stage), P.groupName({ fandoms: ['Stray Kids (Band)'] }), P.shipKey(s, 'Stray Kids')],
    [true, ['Han', 'Lee Know'], 'Stray Kids', 'stray kids:han jisung+lee minho'], 'ship');
});

group('Traduzioni');
setLang('it');
await test('Ogni scritta della pagina (fuori dalla guida) ha la traduzione italiana', async () => {
  const doc = new DOMParser().parseFromString(await (await fetch('../app/index.html', { cache: 'no-store' })).text(), 'text/html');
  const skip = el => el.closest('script,style,textarea,#guide,[translate="no"],svg');
  const missing = new Set();
  for (const el of doc.body.querySelectorAll('[data-i18n]')) if (!skip(el)) { const k = el.innerHTML.replace(/\s+/g, ' ').trim(); if (tr(k) === k) missing.add('[blocco] ' + k.slice(0, 90)); }
  const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const s = n.data.replace(/\s+/g, ' ').trim();
    if (!s || !/[A-Za-z]{3,}/.test(s) || skip(n.parentElement) || n.parentElement.closest('[data-i18n]')) continue;
    if (tr(s) === s) missing.add(s);
  }
  for (const el of doc.body.querySelectorAll('[placeholder],[title],[aria-label]')) {
    if (skip(el)) continue;
    for (const a of ['placeholder', 'title', 'aria-label']) { const v = el.getAttribute(a); if (v && /[A-Za-z]{3,}/.test(v) && tr(v) === v) missing.add(`${a}="${v}"`); }
  }
  // nomi propri e parole uguali nelle due lingue
  const SAME = new Set(['AO3 Covers', 'AO3', 'EPUB', 'Readest', 'Xteink', 'Pinterest', 'WIP', 'English', 'Italiano', 'Polaroid', 'Vintage', 'Backup', '2 · Design', 'Zoom', 'fanfic']);
  const real = [...missing].filter(s => !SAME.has(s));
  check(!real.length, 'senza traduzione:\n' + real.join('\n'));
});
await test('Scritte viste nell\'app aprendo le schede (pagina vera, con ?checkit)', async () => {
  const fr = document.getElementById('frame');
  await new Promise(r => { fr.onload = r; fr.src = '../app/index.html?checkit'; });
  const w = fr.contentWindow, d = fr.contentDocument;
  await wait(1200);
  for (const id of ['tabLib', 'tabStats', 'tabGuide', 'tabCovers', 'libToolsBtn', 'libAddBtn']) { d.getElementById(id)?.click(); await wait(400); }
  const SAME = /^(AO3 Covers|AO3|EPUB|Readest|Xteink|Pinterest|X|WIP|English|Italiano|G|T|M|E|NR|Backup|Zoom|fanfic|2 · Design)$/;
  const real = [...(w.__missingIT || [])].filter(s => !SAME.test(s));
  check(w.__missingIT, 'la raccolta delle scritte non è partita');
  check(!real.length, 'senza traduzione:\n' + real.join('\n'));
});
await test('Guida: si carica, nella lingua giusta, con i pulsanti che funzionano', async () => {
  const d = document.getElementById('frame').contentDocument;
  d.getElementById('tabGuide').click();
  for (let i = 0; i < 20 && !d.querySelector('#guide [data-lang]'); i++) await wait(150);
  const it = d.querySelector('#guide > .card > [data-lang="it"]'), en = d.querySelector('#guide > .card > [data-lang="en"]');
  check(it && en, 'la guida non si è caricata in tutte e due le lingue');
  same([it.hidden, en.hidden], [false, true], 'in italiano si vede solo la guida italiana');
  d.querySelector('#guideLang button[data-l="en"]').click(); await wait(200);
  same([it.hidden, en.hidden], [true, false], 'dopo "English"');
  d.querySelector('#guideLang button[data-l="it"]').click(); await wait(200);
  const bm = it.querySelector('[data-copy-bookmark]'); bm.click(); await wait(500);
  const ta = it.querySelector('textarea.bm-code'), status = it.querySelector('.bm-status').textContent;
  check(status && (ta.hidden || ta.value.startsWith('javascript:')), 'il pulsante del segnalibro non ha risposto');
  it.querySelector('[data-guide-go="lib"]').click(); await wait(300);
  check(!d.getElementById('library').hidden, '"Apri la libreria" non porta alla libreria');
});

await wipe();
document.getElementById('sum').textContent = ko ? `${ko} prove NON riuscite, ${ok} riuscite.` : `Tutte le ${ok} prove sono riuscite ✓`;
document.getElementById('sum').className = ko ? 'ko' : 'ok';
window.__testsDone = { ok, ko };
