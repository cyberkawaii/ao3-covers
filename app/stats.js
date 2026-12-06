// Statistiche della libreria: numeri, grafico degli stati, classifiche di ship, fandom e tag.
// Disegna soltanto: i dati arrivano dalla libreria (library.js), e toccando una ship o un tag si torna lì (onTag).
import { getLang } from './i18n.js';
import { h } from './dom.js';
import { RATINGS, ratingShort } from './epub.js';

// I valori più frequenti (per esempio le ship più lette): [[valore, quante], …]
export function top(arrs, n) {
  const m = new Map();
  for (const a of arrs) for (const t of new Set(a)) m.set(t, (m.get(t) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
}
const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
export function drawStats(box, lib, { inBook, onTag, readDays = [] }) {
  box.innerHTML = '';
  // le fanfic dentro un libro-serie contano una volta sola (come voce della serie)
  const all = lib.filter(e => !inBook(e));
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
      h('button', { onclick: () => onTag(t), title: t, translate: 'no' }, h('em', {}, t), h('s', { style: `width:${n / max * 100}%` }), h('span', {}, String(n))))));
  };
  bars('Ships you read most', top(all.map(e => e.relationships || []), 6));
  bars('Fandoms', top(all.map(e => e.fandoms || []), 5));

  // colonne: rating e fanfic aggiunte negli ultimi 12 mesi
  const columns = (title, data, fmt = String) => {
    const max = Math.max(1, ...data.map(d => d[1]));
    box.append(h('h3', {}, title),
      h('div', { class: 'cols' }, data.map(([, n]) => h('div', {}, h('b', {}, n ? fmt(n) : ''), h('i', { style: `height:${n / max * 100}%` })))),
      h('div', { class: 'colLab' }, data.map(([l]) => h('span', {}, l))));
  };
  const ratings = RATINGS.map(ratingShort).map(r => [r, all.filter(e => e.ratingShort === r).length]);
  if (ratings.some(r => r[1])) columns('Ratings', ratings);
  const now = new Date(), months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const n = all.filter(e => { const a = new Date(e.added || 0); return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth(); }).length;
    months.push([d.toLocaleString(loc, { month: 'narrow' }), n]);
  }
  columns('Added in the last 12 months', months);

  // la lettura nel tempo: si conta da quando c'è questa funzione (date di inizio e fine, giorni di lettura)
  const finished = lib.filter(e => e.kind !== 'series' && e.finishedAt);
  const days = [...new Set(readDays)].sort();
  if (finished.length || days.length) {
    const wordsByMonth = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const n = finished.filter(e => { const a = new Date(e.finishedAt); return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth(); })
        .reduce((s, e) => s + (e.words || 0), 0);
      wordsByMonth.push([d.toLocaleString(loc, { month: 'narrow' }), n]);
    }
    const iso = d => d.toLocaleDateString('sv');
    let streak = 0;
    for (let d = new Date(); ; d.setDate(d.getDate() - 1)) {
      if (days.includes(iso(d))) streak++;
      else if (streak || iso(d) !== iso(new Date())) break;   // oggi può ancora mancare
    }
    const monthKey = iso(now).slice(0, 7);
    const spans = lib.filter(e => e.startedAt && e.finishedAt && e.finishedAt >= e.startedAt).map(e => (e.finishedAt - e.startedAt) / 86400000).sort((a, b) => a - b);
    const median = spans.length ? spans[Math.floor(spans.length / 2)] : null;
    box.append(h('h3', {}, 'Reading over time'),
      h('div', { class: 'nums' }, [
        ['Days in a row', String(streak)],
        ['Reading days this month', String(days.filter(d => d.startsWith(monthKey)).length)],
        ['Days to finish a fic (typical)', median == null ? '–' : median < 1 ? '<1' : String(Math.round(median))]
      ].map(([k, v]) => h('div', {}, h('b', {}, v), h('small', {}, k)))));
    if (finished.length) columns('Words read, month by month', wordsByMonth, compact);
    const authors = top(finished.map(e => e.authors || []), 5);
    if (authors.length) box.append(h('h3', {}, 'Authors you finished most'), h('div', { class: 'tagwrap', translate: 'no' }, authors.map(([a, n]) => h('span', { class: 'tag soft' }, `${a} · ${n}`))));
    box.append(h('p', { class: 'note' }, 'These count from when this was added to the app: when you mark a fic Reading or Completed, or move the chapter you read up to.'));
  }

  const tags = top(all.map(e => e.freeform || []), 14);
  if (tags.length) box.append(h('h3', {}, 'Tags you read most'), h('div', { class: 'tagwrap' },
    tags.map(([t, n]) => h('button', { translate: 'no', onclick: () => onTag(t) }, `${t} · ${n}`))));
  box.append(h('p', { class: 'note' }, 'Tap a ship, a fandom or a tag to see those fics in the library.'));
}
