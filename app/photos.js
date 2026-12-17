// Ricerca automatica delle foto: wiki K-pop di Fandom, Wikipedia e Wikimedia Commons.
// Al server arrivano solo i nomi cercati, mai il file della fanfic.

const FANDOM = 'https://kpop.fandom.com/api.php?format=json&origin=*&action=query&';
const WIKI = 'https://en.wikipedia.org/w/api.php?format=json&origin=*&action=query&';
const COMMONS = 'https://commons.wikimedia.org/w/api.php?format=json&origin=*&action=query&';
const BAD = /wordmark|logo|signature|\.svg$|\.gif$|icon|banner|lightstick|emblem|autograph|symbol/i;

// Le risposte si ricordano finché l'app è aperta: la seconda foto (o la fanfic dopo, con la stessa
// ship) non rifà le stesse ricerche
const answers = new Map();
export const clearPhotoAnswers = () => answers.clear();
function fetchTimed(url, ms = 20000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  return fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(t));
}
function getJson(url) {
  if (!answers.has(url)) {
    if (answers.size > 400) answers.clear();
    answers.set(url, fetchTimed(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(e => { answers.delete(url); throw e; }));
  }
  return answers.get(url);
}
const q = s => encodeURIComponent(s);
const norm = s => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const wordRe = s => new RegExp(`(^|[^a-z0-9])${norm(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');

// "Hirota Riki | Maki" → { real: "Hirota Riki", stage: "Maki" }
export function parseMember(tag) {
  const s = tag.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const parts = s.split('|').map(x => x.trim()).filter(Boolean);
  return { tag, real: parts[0] || s, stage: parts[parts.length - 1] || s };
}
export function groupName(meta) {
  const f = meta.fandoms?.[0] || '';
  const s = f.replace(/\s*\((Band|Group|Musician|K-pop)\)\s*/gi, '').trim();
  const parts = s.split('|').map(x => x.trim()).filter(Boolean);
  return parts[parts.length - 1] || s;
}
export function parseShip(meta) {
  const rel = meta.relationships?.[0];
  if (!rel) {
    const ch = (meta.characters || []).filter(c => !/ensemble|original/i.test(c)).slice(0, 1);
    return { members: ch.map(parseMember), romantic: false, label: ch[0] || '' };
  }
  const romantic = rel.includes('/');
  const names = romantic ? rel.split('/') : rel.split(/\s+&\s+/);
  const members = names.map(parseMember).filter(m => !/everyone|ensemble|reader|original/i.test(m.stage));
  return { members, romantic, label: rel };
}
export function shipKey(ship, group) {
  return norm(group) + ':' + ship.members.map(m => norm(m.real)).sort().join('+');
}

// Nomi confrontati senza spazi e segni: "Sung Hanbin" = "Sung Han Bin"
const key = s => norm(s).replace(/[^a-z0-9]/g, '');
const baseTitle = t => t.replace(/\s*\([^)]*\)\s*$/, '');
const paren = t => (t.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
const labelOf = title => title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '').replace(/_/g, ' ');
// Le immagini del wiki K-pop si possono chiedere già ridotte (più leggere da scaricare)
const scaled = (url, w = 1000) => /static\.wikia\.nocookie\.net/.test(url) ? url.replace(/\/revision\/latest(?=[?/]|$)/, `/revision/latest/scale-to-width-down/${w}`) : url;

function imgFromInfo(p, source) {
  const ii = p.imageinfo?.[0];
  if (!ii) return null;
  if ((ii.width || 999) < 280 || (ii.height || 999) < 280) return null;
  return { url: ii.thumburl || ii.url, label: labelOf(p.title), source, page: ii.descriptionurl || '' };
}

// La pagina dell'idol sul wiki K-pop (es. "Han (Stray Kids)", "Sung Han Bin")
async function fandomPage(member, group) {
  const names = [...new Set([member.stage, member.real].filter(Boolean))];
  // "Hwang Hyunjin" senza nome d'arte: sul wiki è "Hyunjin"
  const parts = (member.real || '').split(/\s+/);
  if (member.stage === member.real && parts.length >= 2) names.push(parts.slice(1).join(' '));
  const titles = [];
  for (const name of names) {
    const r = await getJson(FANDOM + `list=search&srlimit=10&srsearch=${q(name + ' ' + group)}`);
    for (const s of r.query?.search || []) if (!titles.includes(s.title)) titles.push(s.title);
  }
  const list = titles.filter(t => !t.includes('/') && key(t) !== key(group));
  const named = t => names.some(n => key(baseTitle(t)) === key(n));
  return list.find(t => named(t) && key(paren(t)) === key(group))
    || list.find(named)
    || list.find(t => names.some(n => wordRe(n).test(norm(t)))) || null;
}

// "Stray Kids Han Dazed Korea November 2026 (3)" → "dazed korea november 2026": serve ad abbinare foto dello stesso servizio
const STOP = new Set(['promo', 'photo', 'photos', 'profile', 'concept', 'teaser', 'image', 'images', 'official', 'the', 'and', 'ver', 'version', 'pic', 'picture']);
function cleanWords(s) { return ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function shootKey(label, names, group) {
  let s = cleanWords(label);
  for (const n of [group, ...names]) { const k = cleanWords(n).trim(); if (k) s = s.split(' ' + k + ' ').join(' '); }
  return s.split(' ').filter(w => w && !STOP.has(w) && !/^\d{1,2}$/.test(w)).join(' ');
}
const newest = list => list.reduce((m, x) => (x.ts || '') > m ? x.ts : m, '');
function shootName(label, names, group) {
  let s = label.replace(/\(\d+\)\s*$/, '').replace(/\s\d{1,2}\s*$/, '');
  for (const n of [group, ...names]) if (n) s = s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// Tutta la galleria di una pagina, dalle foto più nuove; prima quelle verticali (stanno meglio in copertina)
async function fandomGallery(title, names, group) {
  const out = [];
  let cont = '';
  for (let i = 0; i < 4; i++) {
    const r = await getJson(FANDOM + `generator=images&gimlimit=max&titles=${q(title + '/Gallery')}&prop=imageinfo&iiprop=url|size|timestamp${cont}`);
    for (const p of Object.values(r.query?.pages || {})) {
      const ii = p.imageinfo?.[0];
      if (!ii || BAD.test(p.title) || ii.width < 500 || ii.height < 500) continue;
      const label = labelOf(p.title);
      out.push({ url: scaled(ii.url), label, source: 'Wiki K-pop', w: ii.width, h: ii.height, ts: ii.timestamp || '',
        shoot: shootKey(label, names, group), shootName: shootName(label, names, group) });
    }
    if (!r.continue) break;
    cont = '&' + new URLSearchParams(r.continue).toString();
  }
  const tall = x => x.h >= x.w * 0.95;
  out.sort((a, b) => (tall(b) - tall(a)) || b.ts.localeCompare(a.ts));
  return out;
}

async function wikiImage(member, group) {
  const r = await getJson(WIKI + `list=search&srlimit=5&srsearch=${q(member.real + ' ' + group)}`);
  const names = [member.real, member.stage, member.alias].filter(Boolean);
  const title = (r.query?.search || []).map(s => s.title).find(t => names.some(n => key(baseTitle(t)) === key(n)));
  if (!title) return null;
  const p = Object.values((await getJson(WIKI + `prop=pageimages&piprop=thumbnail&pithumbsize=1000&titles=${q(title)}`)).query?.pages || {})[0];
  return p?.thumbnail ? { url: p.thumbnail.source, label: title, source: 'Wikipedia', ts: '' } : null;
}

const matches = (label, m) => [m.stage, m.real, m.alias].some(n => n && wordRe(n).test(norm(label)));

// Foto in cui ci sono tutti i membri della ship (file con tutti i nomi)
// I nomi si cercano in più modi (ordine diverso, nomi veri, "ver.", "unit"): così escono anche
// servizi di sotto-unità, copertine "duo" e foto con altri membri in cui ci sono tutti e due.
async function pairImages(members, group) {
  const st = members.map(m => m.alias || m.stage), real = members.map(m => m.real);
  const queries = [...new Set([st.join(' '), [...st].reverse().join(' '), `${group} ${st.join(' ')}`, `${st.join(' ')} ver`, `${st.join(' ')} unit`, real.join(' ')])];
  const out = [], seen = new Set();
  const take = (res, src) => {
    for (const p of Object.values(res?.query?.pages || {})) {
      if (BAD.test(p.title) || seen.has(p.title)) continue;
      const img = imgFromInfo(p, src);
      if (img && members.every(m => matches(img.label, m))) { seen.add(p.title); out.push({ ...img, url: scaled(img.url), shootName: img.label }); }
    }
  };
  await Promise.all([
    ...queries.map(s => getJson(FANDOM + `generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=${q(s)}&prop=imageinfo&iiprop=url|size`).then(r => take(r, 'Wiki K-pop')).catch(() => null)),
    getJson(COMMONS + `generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${q(real.join(' ') + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|size&iiurlwidth=1000`).then(r => take(r, 'Wikimedia Commons')).catch(() => null)
  ]);
  // prima le foto dove ci sono solo loro, poi quelle con altri membri
  const others = img => (img.label.match(/,|&| and /g) || []).length;
  return out.sort((a, b) => others(a) - others(b));
}

async function groupPage(group, alt = '') {
  const r = await getJson(FANDOM + `list=search&srlimit=8&srsearch=${q(alt || group)}`);
  const ok = t => [group, alt].some(g => g && (key(t) === key(g) || key(baseTitle(t)) === key(g)));
  return (r.query?.search || []).map(s => s.title).find(ok) || null;
}

// Proposte divise in gruppi: insieme, stesso servizio, affiancate, ogni membro, gruppo.
// Ogni proposta: { kind, imgs, tag, note, group }. In res.filters i gruppi trovati, nell'ordine giusto.
export async function findPhotos(ship, group, onProgress) {
  const members = ship.members.slice(0, 4).map(m => ({ ...m }));
  const res = { candidates: [], filters: [], errors: 0 };
  const safe = p => p.catch(() => { res.errors++; return null; });
  onProgress?.('Looking for photos of each member…');
  const lists = await Promise.all(members.map(async m => {
    const page = await safe(fandomPage(m, group));
    if (page) { m.alias = baseTitle(page); m.groupAlt = paren(page); }
    const names = [m.stage, m.real, m.alias].filter(Boolean);
    const [gal, wiki] = await Promise.all([page ? safe(fandomGallery(page, names, group)) : null, safe(wikiImage(m, group))]);
    const seen = new Set();
    return [...(gal || []), wiki].filter(x => x && !seen.has(x.url) && seen.add(x.url));
  }));
  const add = (grp, name, cands) => {
    if (!cands.length) return;
    res.filters.push({ id: grp, name, count: cands.length });
    cands.forEach(c => res.candidates.push({ ...c, group: grp, search: true }));
  };
  if (members.length > 1) {
    onProgress?.('Looking for photos of the ship together…');
    const pairs = (await safe(pairImages(members, group))) || [];
    const galt = members.find(m => m.groupAlt)?.groupAlt || '';
    const gp = group ? await safe(groupPage(group, galt)) : null;
    const gal = gp ? (await safe(fandomGallery(gp, [group], group))) || [] : [];
    const together = [...pairs, ...gal.filter(x => members.every(m => matches(x.label, m)))];
    const seen = new Set();
    add('together', 'Together', together.filter(x => !seen.has(x.url) && seen.add(x.url)).map(img => ({ kind: 'single', imgs: [img], tag: 'Together', note: shootName(img.label, [galt], group) })));
    if (lists.every(l => l.length)) {
      // stesso servizio fotografico per tutti: luce, vestiti e stile uguali
      const maps = lists.map(l => {
        const mp = new Map();
        for (const img of l) if (img.shoot) { if (!mp.has(img.shoot)) mp.set(img.shoot, []); mp.get(img.shoot).push(img); }
        return mp;
      });
      const common = [...maps[0].keys()].filter(k => maps.every(mp => mp.has(k)))
        .sort((a, b) => newest(maps[0].get(b)).localeCompare(newest(maps[0].get(a))));
      const shoot = [];
      for (const k of common) {
        const n = Math.min(3, ...maps.map(mp => mp.get(k).length));
        for (let i = 0; i < n; i++) shoot.push({ kind: 'multi', imgs: maps.map(mp => mp.get(k)[i]), tag: 'Same shoot', note: maps[0].get(k)[0].shootName });
      }
      add('shoot', 'Same shoot', shoot);
      // foto diverse affiancate, dalle più nuove
      const mixed = [], n = Math.min(24, Math.max(...lists.map(l => l.length)));
      for (let i = 0; i < n; i++) mixed.push({ kind: 'multi', imgs: lists.map(l => l[i % l.length]), tag: 'Side by side' });
      add('mixed', 'Side by side', mixed);
    }
    members.forEach((m, i) => add('m' + i, m.alias || m.stage, lists[i].map(img => ({ kind: 'single', imgs: [img], tag: m.alias || m.stage, note: img.shootName }))));
    add('group', 'Group', gal.filter(x => [group, galt].some(g => g && wordRe(g).test(norm(x.label))) && !members.some(m => matches(x.label, m))).slice(0, 30)
      .map(img => ({ kind: 'single', imgs: [img], tag: 'Group', note: img.shootName })));
  } else if (members.length === 1) {
    const nm = members[0].alias || members[0].stage;
    add('m0', nm, lists[0].map(img => ({ kind: 'single', imgs: [img], tag: nm, note: img.shootName })));
  }
  return res;
}

// Nome della ship (es. "Minsung") dalla scheda di Fanlore
const FANLORE = 'https://fanlore.org/w/api.php?format=json&origin=*&';
export async function findShipName(ship) {
  if (ship.members.length < 2) return '';
  try {
    const terms = ship.members.map(m => m.real).join(' ');
    const r = await getJson(FANLORE + `action=query&list=search&srlimit=6&srsearch=${q(terms)}`);
    const titles = (r.query?.search || []).map(s => s.title).filter(t => t.includes('/') || t.includes('&'));
    for (const t of titles.slice(0, 3)) {
      const p = await getJson(FANLORE + `action=parse&prop=wikitext&section=0&page=${q(t)}`);
      const wt = p.parse?.wikitext?.['*'] || '';
      const pairing = (wt.match(/\|\s*pairing\s*=([^\n]*)/i) || [])[1] || t;
      const plain = norm(pairing.replace(/\[\[|\]\]/g, '').replace(/\s+/g, ''));
      const ok = ship.members.every(m => [m.real, m.stage].some(n => plain.includes(norm(n).replace(/\s+/g, ''))));
      if (!ok) continue;
      const alt = (wt.match(/\|\s*alternative name\(s\)\s*=([^\n]*)/i) || [])[1] || '';
      const names = [...alt.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map(x => x[1].trim())
        .concat(alt.replace(/\[\[[^\]]*\]\]/g, '').split(',').map(s => s.trim()))
        .filter(n => n && /^[\p{Script=Latin}\d\s'’-]+$/u.test(n));
      if (names[0]) return names[0];
      const bold = (wt.match(/'''([^']+)'''\s+is\s+a\s+\[\[pairing/i) || [])[1];
      if (bold) return bold.trim();
    }
  } catch { /* Fanlore non raggiungibile */ }
  return '';
}

export function searchLinks(ship, group, shipName = '') {
  const terms = (shipName ? [shipName, group] : [...ship.members.map(m => m.stage), group]).filter(Boolean).join(' ');
  return {
    pinterest: `https://www.pinterest.com/search/pins/?q=${q(terms)}`,
    x: `https://x.com/search?q=${q(terms)}&f=media`
  };
}

/* Caricamento immagini senza "sporcare" il canvas */
// Miniatura leggera per le schede delle foto (la foto grande si scarica solo quando la scegli)
export function thumbUrl(url) {
  return String(url)
    .replace(/(static\.wikia\.nocookie\.net\/.*\/scale-to-width-down\/)\d+/, '$1400')
    .replace(/(upload\.wikimedia\.org\/.*\/)\d+px-/, '$1400px-');
}
// Al massimo 4 scaricamenti insieme, e un nuovo tentativo se uno non riesce (sul telefono la rete è più lenta)
let active = 0;
const waiting = [];
const takeSlot = () => new Promise(r => { if (active < 4) { active++; r(); } else waiting.push(r); });
const freeSlot = () => { const next = waiting.shift(); if (next) next(); else active--; };
async function fetchBlob(src) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await takeSlot();
    try {
      const r = await fetchTimed(src, 20000);
      if (r.ok) return await r.blob();
      if (r.status === 404) throw Object.assign(new Error('Image not available'), { final: true });
    } catch (e) {
      if (e.final || attempt === 2) throw e;
    } finally { freeSlot(); }
    await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
  }
  throw new Error('Image not available');
}
const cache = new Map();
const madeUrls = new Set();
// Passando alla fanfic dopo, le foto di quella prima si lasciano andare (altrimenti con tante fanfic
// di fila la memoria del telefono si riempie e Android può chiudere l'app)
export function forgetImages() {
  cache.clear();
  for (const u of madeUrls) URL.revokeObjectURL(u);
  madeUrls.clear();
}
export function loadBlobImage(blob) {
  const url = URL.createObjectURL(blob);
  madeUrls.add(url);
  return loadImage(url);
}
export function loadImage(src) {
  if (!cache.has(src)) {
    cache.set(src, (async () => {
      let url = src;
      if (!src.startsWith('blob:') && !src.startsWith('data:')) { url = URL.createObjectURL(await fetchBlob(src)); madeUrls.add(url); }
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    })().catch(e => { cache.delete(src); throw e; }));
  }
  return cache.get(src);
}
