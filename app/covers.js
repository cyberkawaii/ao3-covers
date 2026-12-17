// Disegno delle copertine (1200×1800, formato 2:3) e simulazione dello schermo e-ink.

export const W = 1200, H = 1800;
export const FONTS = [
  '700 40px "Playfair Display"', 'italic 500 40px "Cormorant Garamond"', '400 40px "Bebas Neue"',
  '400 40px "DM Serif Display"', '500 40px "Inter"', '700 40px "Inter"', '600 40px "Caveat"', '400 40px "Special Elite"', '400 40px "Abril Fatface"'
];
export async function fontsReady() {
  try { await Promise.all(FONTS.map(f => document.fonts.load(f, 'Aa'))); } catch { /* si usano i caratteri di sistema */ }
}

// Scelte di stile offerte all'utente
export const COLORS = [
  { id: 'auto', name: 'From photo' }, { id: '#111015', name: 'Black' }, { id: '#f4f2ee', name: 'White' },
  { id: '#e7a6bd', name: 'Pink' }, { id: '#b9a6dc', name: 'Lilac' }, { id: '#9cc1e6', name: 'Sky blue' },
  { id: '#1f2a4d', name: 'Midnight' }, { id: '#5e1f33', name: 'Burgundy' }, { id: '#a9bfa0', name: 'Sage' },
  { id: '#e9c46a', name: 'Gold' }, { id: '#efe6d2', name: 'Cream' }, { id: '#f2b8a0', name: 'Peach' },
  { id: '#e8796b', name: 'Coral' }, { id: '#c9566f', name: 'Rose' }, { id: '#4a2a4f', name: 'Plum' },
  { id: '#a8dcc8', name: 'Mint' }, { id: '#2f6f73', name: 'Teal' }, { id: '#2e4a3a', name: 'Forest' },
  { id: '#6b4f43', name: 'Mocha' }, { id: '#8a8a92', name: 'Grey' }
];
export const TITLE_FONTS = [
  { id: 'auto', name: 'Design default' },
  { id: 'playfair', name: 'Elegant', f: '700 {s}px "Playfair Display", serif' },
  { id: 'dmserif', name: 'Classic', f: '400 {s}px "DM Serif Display", serif' },
  { id: 'cormorant', name: 'Romantic', f: 'italic 500 {s}px "Cormorant Garamond", serif', grow: 1.15 },
  { id: 'inter', name: 'Modern', f: '700 {s}px "Inter", sans-serif', grow: 0.9 },
  { id: 'bebas', name: 'Poster', f: '400 {s}px "Bebas Neue", sans-serif', grow: 1.3, upper: true },
  { id: 'caveat', name: 'Handwritten', f: '600 {s}px "Caveat", cursive', grow: 1.1 },
  { id: 'typewriter', name: 'Typewriter', f: '400 {s}px "Special Elite", monospace', grow: 0.85 },
  { id: 'abril', name: 'Bold', f: '400 {s}px "Abril Fatface", serif', grow: 0.95 }
];
// Effetti sulla foto, dimensione e lettere del titolo
export const PHOTO_FX = [
  { id: 'none', name: 'Original' }, { id: 'bw', name: 'Black & white' }, { id: 'soft', name: 'Soft' }, { id: 'warm', name: 'Warm' },
  { id: 'cool', name: 'Cool' }, { id: 'vivid', name: 'Vivid' }, { id: 'vintage', name: 'Vintage' }, { id: 'contrast', name: 'High contrast' }
];
export const TITLE_SIZES = [{ id: 'S', name: 'Small' }, { id: 'M', name: 'Medium' }, { id: 'L', name: 'Large' }];
export const TITLE_CASES = [{ id: 'auto', name: 'Design default' }, { id: 'upper', name: 'UPPERCASE' }, { id: 'lower', name: 'lowercase' }];

/* ---------- foto ---------- */

// Effetto sulla foto: si calcola una volta per foto ed effetto, poi si riusa
let FX = 'none';
const fxCache = new WeakMap();
function fxImage(img, fx) {
  if (!fx || fx === 'none') return img;
  let m = fxCache.get(img);
  if (!m) { m = new Map(); fxCache.set(img, m); }
  if (m.has(fx)) return m.get(fx);
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.min(1, 1600 / Math.max(iw, ih));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(iw * s)); c.height = Math.max(1, Math.round(ih * s));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, c.width, c.height);
  let data;
  try { data = x.getImageData(0, 0, c.width, c.height); } catch { m.set(fx, img); return img; }
  const d = data.data, cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  // contrasto, luminosità, saturazione e tinta per ogni effetto
  const P = {
    bw: { sat: 0, con: 1.12 }, soft: { sat: 0.85, con: 0.84, bri: 16 }, warm: { tint: [14, 4, -14], sat: 1.05 },
    cool: { tint: [-12, 0, 14], sat: 0.95 }, vivid: { sat: 1.38, con: 1.08 }, vintage: { sat: 0.6, con: 0.86, bri: 10, tint: [22, 10, -12], grain: 14 },
    contrast: { sat: 1.05, con: 1.32 }
  }[fx] || {};
  const sat = P.sat ?? 1, con = P.con ?? 1, bri = P.bri || 0, t = P.tint || [0, 0, 0], grain = P.grain || 0;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    r = (r - 128) * con + 128 + bri + t[0]; g = (g - 128) * con + 128 + bri + t[1]; b = (b - 128) * con + 128 + bri + t[2];
    if (grain) { seed = (seed * 16807) % 2147483647; const n = (seed / 2147483647 - 0.5) * 2 * grain; r += n; g += n; b += n; }
    d[i] = cl(r); d[i + 1] = cl(g); d[i + 2] = cl(b);
  }
  x.putImageData(data, 0, 0);
  m.set(fx, c);
  return c;
}

// a = regolazioni: zoom (1–4), fx/fy (0–1, punto da inquadrare), flip
function coverFit(ctx, img, x, y, w, h, a = {}) {
  img = fxImage(img, FX);
  const z = a.zoom || 1, fx = a.fx ?? 0.5, fy = a.fy ?? 0.28;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.max(w / iw, h / ih) * z;
  const sw = w / s, sh = h / s;
  const sx = (iw - sw) * fx, sy = (ih - sh) * fy;
  if (a.flip) {
    ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();
  } else ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// Foto singola, oppure più foto divise in diagonale
export function drawPhoto(ctx, photo, x, y, w, h, line = '#fff') {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const imgs = photo?.imgs || [], adj = photo?.adj || [];
  const n1 = photo?.parts?.[0];
  if (n1 && imgs.length > n1) {
    // Due foto (due ship): ognuna nella sua metà, affiancate o una sopra l'altra
    const A = { imgs: imgs.slice(0, n1), adj: adj.slice(0, n1) }, B = { imgs: imgs.slice(n1), adj: adj.slice(n1) };
    if (photo.split === 'stack') {
      const sl = h * 0.035, ym = y + h / 2;
      ctx.save(); ctx.beginPath();
      ctx.moveTo(x - 2, y - 2); ctx.lineTo(x + w + 2, y - 2); ctx.lineTo(x + w + 2, ym - sl); ctx.lineTo(x - 2, ym + sl);
      ctx.closePath(); ctx.clip();
      drawPhoto(ctx, A, x, y, w, h / 2 + sl, line); ctx.restore();
      ctx.save(); ctx.beginPath();
      ctx.moveTo(x - 2, ym + sl); ctx.lineTo(x + w + 2, ym - sl); ctx.lineTo(x + w + 2, y + h + 2); ctx.lineTo(x - 2, y + h + 2);
      ctx.closePath(); ctx.clip();
      drawPhoto(ctx, B, x, ym - sl, w, h / 2 + sl, line); ctx.restore();
      ctx.strokeStyle = line; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x - 2, ym + sl); ctx.lineTo(x + w + 2, ym - sl); ctx.stroke();
    } else {
      const sl = w * 0.09, xm = x + w / 2;
      ctx.save(); ctx.beginPath();
      ctx.moveTo(x - 2, y - 2); ctx.lineTo(xm + sl, y - 2); ctx.lineTo(xm - sl, y + h + 2); ctx.lineTo(x - 2, y + h + 2);
      ctx.closePath(); ctx.clip();
      drawPhoto(ctx, A, x, y, w / 2 + sl, h, line); ctx.restore();
      ctx.save(); ctx.beginPath();
      ctx.moveTo(xm + sl, y - 2); ctx.lineTo(x + w + 2, y - 2); ctx.lineTo(x + w + 2, y + h + 2); ctx.lineTo(xm - sl, y + h + 2);
      ctx.closePath(); ctx.clip();
      drawPhoto(ctx, B, xm - sl, y, w / 2 + sl, h, line); ctx.restore();
      ctx.strokeStyle = line; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(xm + sl, y); ctx.lineTo(xm - sl, y + h); ctx.stroke();
    }
  } else if (!imgs.length) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#6b5b7b'); g.addColorStop(1, '#2a2233');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  } else if (imgs.length === 1) {
    coverFit(ctx, imgs[0], x, y, w, h, adj[0]);
  } else {
    const n = imgs.length, slant = w * 0.09;
    for (let i = 0; i < n; i++) {
      const x0 = x + (w * i) / n, x1 = x + (w * (i + 1)) / n;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(i === 0 ? x - 2 : x0 + slant, y);
      ctx.lineTo(i === n - 1 ? x + w + 2 : x1 + slant, y);
      ctx.lineTo(i === n - 1 ? x + w + 2 : x1 - slant, y + h);
      ctx.lineTo(i === 0 ? x - 2 : x0 - slant, y + h);
      ctx.closePath(); ctx.clip();
      const pad = i === 0 || i === n - 1 ? slant : slant * 2;
      coverFit(ctx, imgs[i], (i === 0 ? x : x0 - slant), y, (x1 - x0) + pad, h, adj[i]);
      ctx.restore();
    }
    ctx.strokeStyle = line; ctx.lineWidth = 8;
    for (let i = 1; i < n; i++) {
      const xm = x + (w * i) / n;
      ctx.beginPath(); ctx.moveTo(xm + slant, y); ctx.lineTo(xm - slant, y + h); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---------- colori ---------- */

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbStr = c => `rgb(${c.map(v => Math.round(v)).join(',')})`;
const mixRgb = (c, t, k) => c.map((v, i) => v + (t[i] - v) * k);
const lum = c => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

function photoAverage(photo) {
  const c = document.createElement('canvas'); c.width = c.height = 12;
  const x = c.getContext('2d', { willReadFrequently: true });
  drawPhoto(x, photo, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data;
  const s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
  return s.map(v => v / (d.length / 4));
}
// Lo stesso colore, ma più acceso (per il modello Tint)
function vivid(c) {
  const mx = Math.max(...c), mn = Math.min(...c);
  if (mx - mn < 8) return rgbStr(c);
  const k = Math.min(3, 80 / (mx - mn)), mid = (mx + mn) / 2;
  return rgbStr(c.map(v => Math.max(0, Math.min(255, 128 + (v - mid) * k))));
}
// dark/light: fondi scuri e chiari; ink*: testo leggibile sopra
function palette(photo, style) {
  const K = [0, 0, 0], Wt = [255, 255, 255];
  let dark, light, deep, accent;
  if (!style.color || style.color === 'auto') {
    const a = photoAverage(photo);
    dark = mixRgb(a, [12, 12, 12], 0.72); light = mixRgb(a, Wt, 0.86); deep = mixRgb(a, K, 0.55); accent = mixRgb(a, Wt, 0.35);
  } else {
    const c = hexRgb(style.color);
    dark = c; light = c; deep = mixRgb(c, lum(c) > 0.5 ? K : Wt, 0.25); accent = mixRgb(c, lum(c) > 0.5 ? K : Wt, 0.45);
  }
  const ink = c => lum(c) > 0.55 ? '#17121c' : '#ffffff';
  const soft = c => lum(c) > 0.55 ? 'rgba(23,18,28,.72)' : 'rgba(255,255,255,.78)';
  return {
    dark: rgbStr(dark), light: rgbStr(light), deep: rgbStr(deep), accent: rgbStr(accent),
    inkDark: ink(dark), softDark: soft(dark), inkLight: ink(light), softLight: soft(light), inkDeep: ink(deep)
  };
}

/* ---------- testo ---------- */

function breakWord(ctx, word, maxW) {
  const out = []; let cur = '';
  for (const ch of [...word]) {
    if (cur && ctx.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function wrap(ctx, text, maxW, hardBreak = false) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = []; let cur = '';
  for (const w of words) {
    if (hardBreak && ctx.measureText(w).width > maxW) {
      if (cur) { lines.push(cur); cur = ''; }
      const parts = breakWord(ctx, w, maxW);
      lines.push(...parts.slice(0, -1)); cur = parts[parts.length - 1] || '';
      continue;
    }
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
// La dimensione più grande che fa stare il testo in maxLines righe
function fit(ctx, text, font, maxW, maxLines, max, min) {
  for (let s = max; s >= min; s -= 4) {
    ctx.font = font.replace('{s}', s);
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return { s, lines, font: ctx.font };
  }
  ctx.font = font.replace('{s}', min);
  let lines = wrap(ctx, text, maxW, true);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += '…'; }
  return { s: min, lines, font: ctx.font };
}
function drawLines(ctx, f, x, y, lh = 1, align = 'center') {
  ctx.font = f.font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  f.lines.forEach((l, i) => ctx.fillText(l, x, y + i * f.s * lh));
  return y + (f.lines.length - 1) * f.s * lh;
}
// Titolo con il carattere scelto (o quello del modello)
function titleFit(ctx, m, style, def, maxW, maxLines, max, min, upperDef = false) {
  const tf = TITLE_FONTS.find(t => t.id === style.font && t.f);
  const font = tf ? tf.f : def;
  const g = tf?.grow || 1;
  const upper = style.case === 'upper' || (style.case !== 'lower' && (tf ? !!tf.upper : upperDef));
  const text = upper ? m.title.toUpperCase() : style.case === 'lower' ? m.title.toLowerCase() : m.title;
  const k = g * ({ S: 0.82, L: 1.15 }[style.size] || 1);
  return fit(ctx, text, font, maxW, maxLines, Math.round(max * k), Math.round(min * k));
}
const seriesText = m => m.series ? `${m.series.name} · ${m.mergedSeries ? 'complete series' : 'part ' + m.series.index}` : '';
const authorText = m => m.authors.join(', ') || 'Anonymous';
const wordsShort = n => n >= 1000 ? (n / 1000).toLocaleString('en-US', { maximumFractionDigits: n >= 100000 ? 0 : 1 }) + 'k words' : n + ' words';

// Piccoli segni: rating, WIP, parole
function badgeList(m, o) {
  return [o.badgeShip && m.shipName, o.badgeRating && m.ratingShort, o.badgeWip && !m.complete && 'WIP', o.badgeWords && m.words && wordsShort(m.words)].filter(Boolean);
}
function badges(ctx, m, o, right, top, dark = true) {
  let y = top;
  ctx.font = '700 38px "Inter", sans-serif';
  for (const t of badgeList(m, o)) {
    const w = Math.max(76, ctx.measureText(t).width + 40), h = 68;
    ctx.fillStyle = dark ? 'rgba(15,10,20,.78)' : 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.roundRect(right - w, y, w, h, 34); ctx.fill();
    ctx.fillStyle = dark ? '#fff' : '#17121c';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, right - w / 2, y + h / 2 + 2);
    y += h + 14;
  }
}
// Gli stessi segni, a contorno, in una riga fuori dalla foto
const ROW_H = 54, ROW_GAP = 16;
function badgeWidths(ctx, m, o) {
  ctx.font = '700 30px "Inter", sans-serif';
  return badgeList(m, o).map(t => Math.max(64, ctx.measureText(t).width + 36));
}
function badgeRowWidth(ctx, m, o) {
  const ws = badgeWidths(ctx, m, o);
  return ws.length ? ws.reduce((a, b) => a + b, 0) + ROW_GAP * (ws.length - 1) : 0;
}
function pill(ctx, t, x, cy, w, ink) {
  ctx.beginPath(); ctx.roundRect(x + 1.5, cy - ROW_H / 2, w - 3, ROW_H, ROW_H / 2); ctx.stroke();
  ctx.fillText(t, x + w / 2, cy + 2);
}
function pillStyle(ctx, ink) {
  ctx.font = '700 30px "Inter", sans-serif';
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 3;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
}
function badgeRow(ctx, m, o, x, cy, ink, align = 'center') {
  const list = badgeList(m, o), ws = badgeWidths(ctx, m, o), total = badgeRowWidth(ctx, m, o);
  if (!total) return 0;
  const maxW = W - 120, k = total > maxW ? maxW / total : 1;
  ctx.save();
  if (k < 1) { ctx.translate(x, cy); ctx.scale(k, k); ctx.translate(-x, -cy); }
  let left = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  pillStyle(ctx, ink);
  list.forEach((t, i) => { pill(ctx, t, left, cy, ws[i], ink); left += ws[i] + ROW_GAP; });
  ctx.restore();
  return total * k;
}
function badgeCol(ctx, m, o, cx, top, ink) {
  const list = badgeList(m, o), ws = badgeWidths(ctx, m, o);
  ctx.save(); pillStyle(ctx, ink);
  list.forEach((t, i) => pill(ctx, t, cx - ws[i] / 2, top + ROW_H / 2 + i * (ROW_H + 14), ws[i], ink));
  ctx.restore();
}

/* ---------- modelli ---------- */

export const TEMPLATES = [
  {
    id: 'classico', name: 'Classic',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
      drawPhoto(ctx, photo, 0, 0, W, 1130, p.dark);
      const bw = badgeRow(ctx, m, o, W / 2, 1190, p.inkDark);
      ctx.fillStyle = p.softDark;
      const sideW = W / 2 - bw / 2 - 160;
      if (bw) { if (sideW > 12) { ctx.fillRect(130, 1189, sideW, 3); ctx.fillRect(W / 2 + bw / 2 + 30, 1189, sideW, 3); } }
      else ctx.fillRect(130, 1190, W - 260, 3);
      let y = 1270;
      if (m.series) { ctx.fillStyle = p.softDark; drawLines(ctx, fit(ctx, seriesText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 220, 1, 46, 30), W / 2, y); y += 50; }
      ctx.fillStyle = p.inkDark;
      const ft = titleFit(ctx, m, st, '700 {s}px "Playfair Display", serif', W - 200, 3, 110, 56);
      y = drawLines(ctx, ft, W / 2, y + ft.s * 0.9, 1.12);
      ctx.fillStyle = p.softDark;
      drawLines(ctx, fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 260, 1, 64, 36), W / 2, Math.min(H - 70, y + 110));
    }
  },
  {
    id: 'poster', name: 'Poster',
    draw(ctx, m, photo, o, st) {
      drawPhoto(ctx, photo, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, 'rgba(8,5,12,0)'); g.addColorStop(0.55, 'rgba(8,5,12,.78)'); g.addColorStop(1, 'rgba(8,5,12,.95)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const ft = titleFit(ctx, m, st, '400 {s}px "Bebas Neue", sans-serif', W - 140, 3, 200, 90, true);
      const y = H - 120 - ft.lines.length * ft.s * 0.95;
      if (m.series) { ctx.fillStyle = 'rgba(255,255,255,.75)'; drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', W - 160, 1, 40, 26), 80, y - 20, 1, 'left'); }
      ctx.fillStyle = st.color && st.color !== 'auto' ? st.color : '#fff';
      drawLines(ctx, ft, 76, y + ft.s * 0.85, 0.95, 'left');
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      drawLines(ctx, fit(ctx, authorText(m), '500 {s}px "Inter", sans-serif', W - 160, 1, 60, 34), 80, H - 64, 1, 'left');
      badges(ctx, m, o, W - 48, 48);
    }
  },
  {
    id: 'rivista', name: 'Magazine',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      drawPhoto(ctx, photo, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.42);
      g.addColorStop(0, 'rgba(8,5,12,.82)'); g.addColorStop(1, 'rgba(8,5,12,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.42);
      if (m.series) {
        ctx.fillStyle = p.deep; ctx.fillRect(0, 0, W, 86);
        ctx.fillStyle = p.inkDeep;
        drawLines(ctx, fit(ctx, seriesText(m).toUpperCase(), '700 {s}px "Inter", sans-serif', W - 120, 1, 34, 22), W / 2, 56);
      }
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24 * SK;
      const ft = titleFit(ctx, m, st, '700 {s}px "Playfair Display", serif', W - 140, 3, 140, 64);
      drawLines(ctx, ft, W / 2, (m.series ? 120 : 60) + ft.s * 0.95, 1.05);
      ctx.shadowBlur = 0;
      const fa = fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 300, 1, 60, 36);
      ctx.font = fa.font;
      const aw = ctx.measureText(fa.lines[0] || '').width;
      ctx.fillStyle = 'rgba(8,5,12,.72)';
      ctx.beginPath(); ctx.roundRect(W - aw - 130, H - 150, aw + 80, 92, 46); ctx.fill();
      ctx.fillStyle = '#fff';
      drawLines(ctx, fa, W - 90, H - 88, 1, 'right');
      badges(ctx, m, o, W - 48, H - 180 - badgeList(m, o).length * 82);
    }
  },
  {
    id: 'polaroid', name: 'Polaroid',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.light; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,.035)';
      for (let i = 0; i < 2200; i++) ctx.fillRect((i * 7919) % W, (i * 104729) % H, 3, 3);
      ctx.save();
      ctx.translate(W / 2, 760); ctx.rotate(-0.045);
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 40 * SK; ctx.shadowOffsetY = 16 * SK;
      ctx.fillStyle = '#fbfaf7'; ctx.fillRect(-450, -560, 900, 1120);
      ctx.shadowColor = 'transparent';
      drawPhoto(ctx, photo, -400, -510, 800, 840, '#fbfaf7');
      ctx.fillStyle = '#26202c';
      const ft = titleFit(ctx, m, st, '600 {s}px "Caveat", cursive', 780, 2, 104, 56);
      drawLines(ctx, ft, 0, 330 + ft.s * 0.95, 1.0);
      ctx.restore();
      ctx.fillStyle = p.inkLight;
      drawLines(ctx, fit(ctx, '— ' + authorText(m), '600 {s}px "Caveat", cursive', W - 240, 1, 76, 44), W / 2, 1530);
      if (m.series) { ctx.fillStyle = p.softLight; drawLines(ctx, fit(ctx, seriesText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 240, 1, 46, 30), W / 2, 1630); }
      badgeRow(ctx, m, o, W / 2, 92, p.inkLight);
    }
  },
  {
    id: 'cinema', name: 'Cinema',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      const bg = st.color && st.color !== 'auto' ? p.dark : '#0c0a0f', ink = st.color && st.color !== 'auto' ? p.inkDark : '#fff';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      drawPhoto(ctx, photo, 0, 330, W, 1000, bg);
      ctx.fillStyle = ink;
      const ft = titleFit(ctx, m, st, '400 {s}px "Bebas Neue", sans-serif', W - 160, 2, 150, 70, true);
      const ty = 1330 + (470 - ft.lines.length * ft.s * 0.95) / 2 + ft.s * 0.8;
      drawLines(ctx, ft, W / 2, ty, 0.95);
      const hasB = badgeList(m, o).length > 0;
      ctx.globalAlpha = 0.75;
      drawLines(ctx, fit(ctx, authorText(m).toUpperCase(), '500 {s}px "Inter", sans-serif', W - 200, 1, 40, 26), W / 2, hasB ? (m.series ? 110 : 130) : 150);
      if (m.series) drawLines(ctx, fit(ctx, seriesText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 200, 1, 48, 30), W / 2, hasB ? 185 : 230);
      ctx.globalAlpha = 1;
      badgeRow(ctx, m, o, W / 2, m.series ? 258 : 222, ink);
    }
  },
  {
    id: 'cornice', name: 'Frame',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
      const pad = 70;
      const hasB = badgeList(m, o).length > 0, ph = hasB ? 1180 : 1240;
      drawPhoto(ctx, photo, pad, pad, W - pad * 2, ph, p.dark);
      ctx.strokeStyle = p.softDark; ctx.lineWidth = 3;
      ctx.strokeRect(pad + 24, pad + 24, W - pad * 2 - 48, ph - 48);
      ctx.fillStyle = p.inkDark;
      const ft = titleFit(ctx, m, st, '400 {s}px "DM Serif Display", serif', W - 2 * pad - 40, 2, 104, 54);
      const y = drawLines(ctx, ft, W / 2, pad + ph + 60 + ft.s * 0.8, 1.08);
      ctx.fillStyle = p.softDark;
      const line = [authorText(m), m.series ? seriesText(m) : ''].filter(Boolean).join('   ·   ');
      drawLines(ctx, fit(ctx, line, '500 {s}px "Inter", sans-serif', W - 2 * pad - 40, 1, 40, 24), W / 2, Math.min(hasB ? H - 165 : H - 60, y + 90));
      badgeRow(ctx, m, o, W / 2, H - 92, p.inkDark);
    }
  },
  {
    id: 'lato', name: 'Band',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      const bw = 300;
      drawPhoto(ctx, photo, 0, 0, W, H);
      ctx.fillStyle = p.dark; ctx.globalAlpha = 0.92; ctx.fillRect(W - bw, 0, bw, H); ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(W - bw / 2, H / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = p.inkDark;
      const ft = titleFit(ctx, m, st, '700 {s}px "Playfair Display", serif', H - 760, 2, 104, 48);
      const n = ft.lines.length;
      drawLines(ctx, ft, 0, -(n - 1) * ft.s * 0.55 + ft.s * 0.3, 1.1);
      ctx.restore();
      ctx.fillStyle = p.softDark;
      drawLines(ctx, fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', bw - 50, 2, 50, 28), W - bw / 2, H - 120);
      if (m.series) drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', bw - 50, 2, 28, 20), W - bw / 2, 100);
      badgeCol(ctx, m, o, W - bw / 2, m.series ? 170 : 70, p.inkDark);
    }
  },
  {
    id: 'fanzine', name: 'Fanzine',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.light; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(W / 2, 730); ctx.rotate(0.03);
      ctx.fillStyle = '#000'; ctx.fillRect(-500, -560, 1000, 1120);
      drawPhoto(ctx, photo, -490, -550, 980, 1100, '#fff');
      // nastro adesivo
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.save(); ctx.translate(-430, -560); ctx.rotate(-0.6); ctx.fillRect(-90, -28, 180, 56); ctx.restore();
      ctx.save(); ctx.translate(430, -560); ctx.rotate(0.6); ctx.fillRect(-90, -28, 180, 56); ctx.restore();
      ctx.restore();
      // blocco del titolo
      const ft = titleFit(ctx, m, st, '400 {s}px "Bebas Neue", sans-serif', W - 260, 2, 150, 70, true);
      const bh = ft.lines.length * ft.s * 0.95 + 70;
      ctx.save(); ctx.translate(W / 2, 1390); ctx.rotate(-0.035);
      ctx.fillStyle = p.deep; ctx.fillRect(-(W - 160) / 2, -bh / 2, W - 160, bh);
      ctx.fillStyle = p.inkDeep;
      drawLines(ctx, ft, 0, -bh / 2 + 35 + ft.s * 0.8, 0.95);
      ctx.restore();
      ctx.fillStyle = p.inkLight;
      drawLines(ctx, fit(ctx, authorText(m), '600 {s}px "Caveat", cursive', W - 240, 1, 72, 42), W / 2, 1390 + bh / 2 + 120);
      if (m.series) { ctx.fillStyle = p.softLight; drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', W - 240, 1, 34, 22), W / 2, H - 50); }
      badgeRow(ctx, m, o, W / 2, 62, p.inkLight);
    }
  },
  {
    id: 'arco', name: 'Arch',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.light; ctx.fillRect(0, 0, W, H);
      const x = 190, y = 140, w = W - 380, h = 1060, r = w / 2;
      const arch = d => {
        ctx.beginPath(); ctx.moveTo(x - d, y + h + d); ctx.lineTo(x - d, y + r);
        ctx.arc(x + r, y + r, r + d, Math.PI, 0); ctx.lineTo(x + w + d, y + h + d); ctx.closePath();
      };
      ctx.save(); arch(0); ctx.clip(); drawPhoto(ctx, photo, x, y, w, h, p.light); ctx.restore();
      ctx.strokeStyle = p.inkLight; ctx.lineWidth = 3; arch(26); ctx.stroke();
      let ty = 1320;
      if (m.series) { ctx.fillStyle = p.softLight; drawLines(ctx, fit(ctx, seriesText(m).toUpperCase(), '600 {s}px "Inter", sans-serif', W - 240, 1, 30, 22), W / 2, ty); ty += 30; }
      ctx.fillStyle = p.inkLight;
      const ft = titleFit(ctx, m, st, '400 {s}px "DM Serif Display", serif', W - 220, 2, 104, 54);
      const yb = drawLines(ctx, ft, W / 2, ty + ft.s * 0.95, 1.08);
      ctx.fillStyle = p.softLight;
      drawLines(ctx, fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 260, 1, 58, 34), W / 2, Math.min(H - 150, yb + 85));
      badgeRow(ctx, m, o, W / 2, H - 80, p.inkLight);
    }
  },
  {
    id: 'cerchio', name: 'Circle',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = p.inkDark;
      const ft = titleFit(ctx, m, st, '700 {s}px "Playfair Display", serif', W - 180, 2, 100, 52);
      drawLines(ctx, ft, W / 2, 250 - (ft.lines.length - 1) * ft.s * 0.54 + ft.s * 0.35, 1.08);
      const cx = W / 2, cy = 900, r = 440;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      drawPhoto(ctx, photo, cx - r, cy - r, 2 * r, 2 * r, p.dark); ctx.restore();
      ctx.strokeStyle = p.accent; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, r + 24, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = p.softDark;
      drawLines(ctx, fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 220, 1, 64, 36), W / 2, 1480);
      badgeRow(ctx, m, o, W / 2, 1585, p.inkDark);
      if (m.series) { ctx.fillStyle = p.softDark; drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', W - 220, 1, 34, 22), W / 2, H - 80); }
    }
  },
  {
    id: 'diagonale', name: 'Slant',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      drawPhoto(ctx, photo, 0, 0, W, 1240, p.dark);
      ctx.fillStyle = p.accent;
      ctx.beginPath(); ctx.moveTo(0, 1160); ctx.lineTo(W, 1000); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.moveTo(0, 1180); ctx.lineTo(W, 1020); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      badgeRow(ctx, m, o, W - 80, 1130, p.inkDark, 'right');
      let y = 1290;
      if (m.series) { ctx.fillStyle = p.softDark; drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', W - 180, 1, 36, 24), 90, y, 1, 'left'); y += 20; }
      ctx.fillStyle = p.inkDark;
      const ft = titleFit(ctx, m, st, '400 {s}px "Bebas Neue", sans-serif', W - 180, 2, 170, 80, true);
      const yb = drawLines(ctx, ft, 86, y + ft.s * 0.9, 0.95, 'left');
      ctx.fillStyle = p.softDark;
      drawLines(ctx, fit(ctx, authorText(m), '500 {s}px "Inter", sans-serif', W - 180, 1, 48, 30), 90, Math.min(H - 70, yb + 95), 1, 'left');
    }
  },
  {
    id: 'tascabile', name: 'Pocket',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      const band = 300, mid = 760, paper = '#f6f1e7', ink = '#17121c';
      ctx.fillStyle = p.dark; ctx.fillRect(0, 0, W, band);
      ctx.fillStyle = paper; ctx.fillRect(0, band, W, mid - band);
      drawPhoto(ctx, photo, 0, mid, W, H - mid, paper);
      const hasB = badgeList(m, o).length > 0;
      ctx.fillStyle = p.inkDark;
      drawLines(ctx, fit(ctx, authorText(m).toUpperCase(), '600 {s}px "Inter", sans-serif', W - 200, 1, 46, 28), W / 2, hasB ? 135 : 170);
      badgeRow(ctx, m, o, W / 2, 215, p.inkDark);
      ctx.fillStyle = ink;
      ctx.fillRect(100, band + 40, W - 200, 3); ctx.fillRect(100, mid - 43, W - 200, 3);
      if (m.series) { ctx.fillStyle = 'rgba(23,18,28,.7)'; drawLines(ctx, fit(ctx, seriesText(m), 'italic 500 {s}px "Cormorant Garamond", serif', W - 240, 1, 44, 30), W / 2, band + 100); }
      const top = band + (m.series ? 120 : 60), bot = mid - 60;
      ctx.fillStyle = ink;
      const ft = titleFit(ctx, m, st, '700 {s}px "Playfair Display", serif', W - 220, 3, 90, 46);
      const bh = (ft.lines.length - 1) * ft.s * 1.08 + ft.s * 0.75;
      drawLines(ctx, ft, W / 2, top + (bot - top - bh) / 2 + ft.s * 0.75, 1.08);
    }
  },
  {
    id: 'titolone', name: 'Headline',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      ctx.fillStyle = p.light; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = p.inkLight;
      const ft = titleFit(ctx, m, st, '400 {s}px "Bebas Neue", sans-serif', W - 140, 3, 170, 90, true);
      const yb = drawLines(ctx, ft, 70, 70 + ft.s * 0.82, 0.9, 'left');
      ctx.fillRect(76, yb + 35, 120, 10);
      const bw = badgeRowWidth(ctx, m, o), stackB = bw > W - 540, room = stackB ? W - 160 : W - 160 - (bw ? bw + 40 : 0);
      const ay = yb + 115;
      drawLines(ctx, fit(ctx, authorText(m), '600 {s}px "Inter", sans-serif', room, 1, 44, 26), 76, ay, 1, 'left');
      if (m.series) { ctx.fillStyle = p.softLight; drawLines(ctx, fit(ctx, seriesText(m), '500 {s}px "Inter", sans-serif', room, 1, 34, 22), 76, ay + 58, 1, 'left'); }
      let top = ay + (m.series ? 120 : 70);
      if (stackB) { badgeRow(ctx, m, o, 76, top - 10, p.inkLight, 'left'); top += 64; }
      else badgeRow(ctx, m, o, W - 70, ay - 15, p.inkLight, 'right');
      drawPhoto(ctx, photo, 0, top, W, H - top, p.light);
    }
  },
  {
    id: 'tinta', name: 'Tint',
    draw(ctx, m, photo, o, st) {
      const p = palette(photo, st);
      drawPhoto(ctx, photo, 0, 0, W, H);
      ctx.save(); ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = st.color && st.color !== 'auto' ? st.color : vivid(photoAverage(photo)); ctx.fillRect(0, 0, W, H);
      ctx.restore();
      // etichetta con titolo, autore e segni
      const lx = 100, lw = W - 200;
      const ft = titleFit(ctx, m, st, '400 {s}px "DM Serif Display", serif', lw - 100, 3, 96, 50);
      const hasB = badgeList(m, o).length > 0;
      const th = (ft.lines.length - 1) * ft.s * 1.08 + ft.s;
      const lh = 60 + (m.series ? 56 : 0) + th + 80 + (hasB ? 90 : 0) + 50;
      const ly = H - 100 - lh;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 40 * SK; ctx.shadowOffsetY = 12 * SK;
      ctx.fillStyle = '#fbf8f3'; ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, 18); ctx.fill(); ctx.restore();
      let y = ly + 60;
      if (m.series) { ctx.fillStyle = 'rgba(23,18,28,.65)'; drawLines(ctx, fit(ctx, seriesText(m).toUpperCase(), '600 {s}px "Inter", sans-serif', lw - 100, 1, 28, 20), W / 2, y + 22); y += 56; }
      ctx.fillStyle = '#17121c';
      const yb = drawLines(ctx, ft, W / 2, y + ft.s * 0.8, 1.08);
      ctx.fillStyle = 'rgba(23,18,28,.75)';
      drawLines(ctx, fit(ctx, authorText(m), 'italic 500 {s}px "Cormorant Garamond", serif', lw - 100, 1, 54, 34), W / 2, yb + 85);
      if (hasB) badgeRow(ctx, m, o, W / 2, yb + 160, '#17121c');
    }
  }
];

// scale < 1: la stessa copertina in piccolo (per le miniature dei modelli: molto meno lavoro sul telefono)
let SK = 1;   // le ombre non seguono la scala del disegno: i modelli le moltiplicano per SK
export function render(canvas, tpl, meta, photo, opts, style = {}, scale = 1) {
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  FX = style.fx || 'none'; SK = scale;
  try { tpl.draw(ctx, meta, photo, opts, style); } finally { FX = 'none'; SK = 1; }
  return canvas;
}

// Anteprima "solo foto" per la galleria
export function renderPhotoThumb(canvas, photo) {
  canvas.width = 400; canvas.height = 600;
  drawPhoto(canvas.getContext('2d'), photo, 0, 0, 400, 600);
}

// Simulazione approssimativa dello schermo Xteink (480 px di larghezza, 4 toni di grigio)
export function einkPreview(src, dst) {
  const w = 480, h = 720;
  dst.width = w; dst.height = h;
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  // 4 toni (0, 85, 170, 255): il più vicino si trova con un conto, senza provarli tutti
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = g[i];
    const n = o <= 0 ? 0 : o >= 255 ? 255 : Math.round(o / 85) * 85;
    const e = o - n; g[i] = n;
    if (x + 1 < w) g[i + 1] += e * 7 / 16;
    if (y + 1 < h) { if (x) g[i + w - 1] += e * 3 / 16; g[i + w] += e * 5 / 16; if (x + 1 < w) g[i + w + 1] += e / 16; }
  }
  for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; }
  ctx.putImageData(img, 0, 0);
}

// 960×1440: abbastanza nitida per Readest, più leggera da convertire per lo Xteink
export function toJpeg(canvas, w = 960, h = 1440) {
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, w, h);
  return new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('encode')), 'image/jpeg', 0.9));
}
