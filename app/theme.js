// Tema dell'app (automatico come il telefono, giorno o notte) e spazio per il riquadro di Netlify.
const $ = id => document.getElementById(id);
// Tema: automatico (come il telefono), giorno o notte
const THEMES = ['auto', 'light', 'dark'];
const THEME_INFO = { auto: ['i-auto', 'Theme: automatic'], light: ['i-sun', 'Theme: day'], dark: ['i-moon', 'Theme: night'] };
function applyTheme() {
  let th = 'auto';
  try { th = localStorage.getItem('theme') || 'auto'; } catch { /* niente memoria */ }
  if (th === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#990000';
  const [icon, label] = THEME_INFO[th] || THEME_INFO.auto;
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
