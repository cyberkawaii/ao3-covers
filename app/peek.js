// Anteprima della fanfic mentre scegli la foto: riassunto, tag e un po' di testo dei capitoli
// (solo testo: niente immagini o codice del file).
import { getLang } from './i18n.js';

const $ = id => document.getElementById(id);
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
export function setupPeek(job) {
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
