// Il "segnalibro" da usare su AO3: legge i dati dalla pagina della fanfic (o della serie) che hai aperta
// e li passa all'app, senza server. Il codice è scritto su più righe per leggerlo meglio, ma diventa
// una riga sola: per questo ogni istruzione finisce con il punto e virgola e non ci sono commenti dentro.
// Niente caratteri "#" o "%" nel codice (alcuni browser li interpretano male nei segnalibri).
import { ao3Parse } from './ao3parse.js';

// La lettura della pagina (P) è la stessa dell'app Android: ao3parse.js, copiato qui dentro (__PARSE__).
const SRC = String.raw`
(function(){
var D=document,L=location;
var P=(__PARSE__)(D);
var d=null;
var w=L.pathname.match(/\/works\/(\d+)/);
var se=L.pathname.match(/\/series\/(\d+)/);
if(/archiveofourown/.test(L.hostname)&&w&&!P.has('dl.work.meta')&&P.has('li.work.blurb')){
  d=P.blurb(P.blurbs()[0]);
  if(d)d.k='w';
}
if(d){}else if(/archiveofourown/.test(L.hostname)&&w){
  d=P.work(w[1]);
  if(!d){alert('AO3 Covers: I can\'t see the fic\'s details. If AO3 shows a warning, tap "Proceed" first, then try again.');return;}
}else if(/archiveofourown/.test(L.hostname)&&se){
  var name=P.seriesName();
  var works=P.blurbs().map(function(li,i){return P.blurb(li,name,'https://archiveofourown.org/series/'+se[1],i+1);}).filter(Boolean);
  if(!works.length){alert('AO3 Covers: I can\'t see the fics in this series.');return;}
  d={k:'s',name:name,url:'https://archiveofourown.org/series/'+se[1],works:works,done:P.seriesDone()};
}else if(/archiveofourown/.test(L.hostname)){
  var lp=P.listPage();
  var from=/\/bookmarks/.test(L.pathname)?'bookmarks':/\/readings/.test(L.pathname)?(/to-read/.test(L.search)?'later':'history'):/\/subscriptions/.test(L.pathname)?'subscriptions':'';
  if(lp.works.length||lp.links.length){d={k:'l',from:from,works:lp.works,links:lp.links};}
}
if(!d){alert('AO3 Covers: open a fic, a series or a list of fics on archiveofourown.org first, then tap this bookmark.');return;}
var txt='AO3COVERS:'+JSON.stringify(d);
var go=APP+'\x23add='+encodeURIComponent(JSON.stringify(d));
var old=D.getElementById('ao3c-panel');if(old)old.remove();
var P=D.createElement('div');P.id='ao3c-panel';
P.setAttribute('style','position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;background:\x23201a27;color:\x23f0eaf5;border-radius:18px;padding:16px;font:16px/1.4 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5);max-width:520px;margin:0 auto');
var bs='display:block;width:100\x25;margin-top:10px;min-height:46px;border-radius:999px;border:0;font:700 16px system-ui,sans-serif;';
P.innerHTML='<b style="display:block;margin-bottom:4px">AO3 Covers</b><div id="ao3c-t"></div><div id="ao3c-msg" style="margin-top:6px;color:\x23cbbfe0;font-size:14px"></div>'
  +'<button id="ao3c-copy" style="'+bs+'background:\x23bba6e6;color:\x231e1726">Copy for the app</button>'
  +'<button id="ao3c-open" style="'+bs+'background:\x23342c3d;color:\x23f0eaf5">Open AO3 Covers in this browser</button>'
  +'<button id="ao3c-x" style="'+bs+'background:none;color:\x23cbbfe0;min-height:36px">Close</button>';
D.body.appendChild(P);
D.getElementById('ao3c-t').textContent=d.k==='w'?d.title:d.k==='s'?'Series: '+d.name+' ('+d.works.length+' fics)':(d.works.length+d.links.length)+' fics on this page';
var msg=D.getElementById('ao3c-msg');
var copied=function(){msg.textContent='Copied! Now open AO3 Covers and tap "Paste from AO3" in the Library.';};
var copy=function(){
  var ok=false;
  var ta=D.createElement('textarea');ta.value=txt;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.top='0';ta.style.opacity='0';
  D.body.appendChild(ta);ta.focus();ta.select();ta.setSelectionRange(0,txt.length);
  try{ok=D.execCommand('copy');}catch(e){}
  ta.remove();
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(copied,function(){if(ok)copied();else msg.textContent='Copy didn\'t work: tap the button again.';});}
  else if(ok){copied();}
};
D.getElementById('ao3c-copy').onclick=copy;
D.getElementById('ao3c-open').onclick=function(){L.href=go;};
D.getElementById('ao3c-x').onclick=function(){P.remove();};
})();
`;

// Codice del segnalibro, con l'indirizzo dell'app in cui aprire le fanfic
// Testi del riquadro in italiano (senza apostrofi dritti, che chiuderebbero le stringhe del codice)
const IT = [
  ["I can\\'t see the fic\\'s details. If AO3 shows a warning, tap \"Proceed\" first, then try again.", 'non vedo i dati della fanfic. Se AO3 mostra un avviso, tocca prima “Proceed” e riprova.'],
  ["I can\\'t see the fics in this series.", 'non vedo le fanfic di questa serie.'],
  ['open a fic, a series or a list of fics on archiveofourown.org first, then tap this bookmark.', 'apri prima una fanfic, una serie o un elenco di fanfic su archiveofourown.org, poi tocca questo segnalibro.'],
  ["' fics on this page'", "' fanfic in questa pagina'"],
  ['>Copy for the app<', '>Copia per l’app<'],
  ['>Open AO3 Covers in this browser<', '>Apri AO3 Covers in questo browser<'],
  ['>Close<', '>Chiudi<'],
  ["'Series: '", "'Serie: '"],
  ["' fics)'", "' fanfic)'"],
  ['Copied! Now open AO3 Covers and tap "Paste from AO3" in the Library.', 'Copiato! Ora apri AO3 Covers e tocca “Incolla da AO3” nella Libreria.'],
  ["Copy didn\\'t work: tap the button again.", 'La copia non è riuscita: tocca di nuovo il pulsante.']
];
// Codice su più righe → una riga sola (per questo ogni istruzione finisce con il punto e virgola)
export const oneLine = src => src.split('\n').map(l => l.trim()).filter(Boolean).join('');
export function bookmarkletCode(appUrl, lang = 'en') {
  let one = oneLine(SRC);
  if (lang === 'it') for (const [a, b] of IT) one = one.split(a).join(b);
  return 'javascript:' + one.replace('APP+', JSON.stringify(appUrl) + '+').replace('__PARSE__', () => oneLine(ao3Parse.toString()));
}
