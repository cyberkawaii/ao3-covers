// Il "segnalibro" da usare su AO3: legge i dati dalla pagina della fanfic (o della serie) che hai aperta
// e li passa all'app, senza server. Il codice è scritto su più righe per leggerlo meglio, ma diventa
// una riga sola: per questo ogni istruzione finisce con il punto e virgola e non ci sono commenti dentro.
// Niente caratteri "#" o "%" nel codice (alcuni browser li interpretano male nei segnalibri).

const SRC = String.raw`
(function(){
var D=document,L=location;
var Q=function(s,r){return Array.prototype.slice.call((r||D).querySelectorAll(s));};
var T=function(e){return e?e.textContent.replace(/\s+/g,' ').trim():'';};
var A=function(s,r){return Q(s,r).map(T).filter(Boolean);};
var O=function(s,r){return (r||D).querySelector(s);};
var AB=function(h){return new URL(h,'https://archiveofourown.org').href;};
var MON={Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
var DT=function(s){var m=String(s).match(/(\d{1,2})\s+(\w{3})\w*\s+(\d{4})/);if(!m)return String(s).trim();var p=function(n){return (n<10?'0':'')+n;};return m[3]+'-'+p(MON[m[2]]||1)+'-'+p(+m[1]);};
var NUM=function(s){return +String(s||'0').replace(/\D/g,'')||0;};
var CX=function(x){x.complete=x.chaptersTotal!=='?'&&x.chaptersDone>=+x.chaptersTotal;return x;};
var B=function(li,sname,surl,idx){
  var a=O('h4.heading a[href*="/works/"]',li);if(!a)return null;
  var id=(a.getAttribute('href').match(/works\/(\d+)/)||[])[1]||'';
  var ser=null;
  Q('ul.series li',li).forEach(function(x){var sa=O('a',x);if(!sa)return;if(!sname||T(sa)===sname){if(!ser)ser={name:T(sa),index:+T(O('strong',x))||idx||1,url:AB(sa.getAttribute('href'))};}});
  if(sname&&!ser)ser={name:sname,index:idx||1,url:surl};
  var ch=T(O('dd.chapters',li)).split('/');
  var r=O('span.rating',li);
  var cat=O('span.category',li);
  return CX({title:T(a),authors:A('a[rel=author]',li),url:'https://archiveofourown.org/works/'+id,workId:id,
    rating:r?(r.getAttribute('title')||T(r)):'',warnings:A('li.warnings a.tag',li),categories:cat?(cat.getAttribute('title')||'').split(/,\s*/).filter(function(c){return c&&c!=='No category';}):[],fandoms:A('h5.fandoms a.tag',li),
    relationships:A('li.relationships a.tag',li),characters:A('li.characters a.tag',li),freeform:A('li.freeforms a.tag',li),
    language:T(O('dd.language',li)),collections:[],series:ser,
    words:NUM(T(O('dd.words',li))),chaptersDone:+ch[0]||1,chaptersTotal:(ch[1]||'1').trim(),
    updated:DT(T(O('p.datetime',li))),published:'',summaryText:T(O('blockquote.summary',li))});
};
var d=null;
var w=L.pathname.match(/\/works\/(\d+)/);
var se=L.pathname.match(/\/series\/(\d+)/);
if(/archiveofourown/.test(L.hostname)&&w&&!O('dl.work.meta')&&O('li.work.blurb')){
  d=B(O('li.work.blurb'));
  if(d)d.k='w';
}
if(d){}else if(/archiveofourown/.test(L.hostname)&&w){
  var meta=O('dl.work.meta');
  if(!meta){alert('AO3 Covers: I can\'t see the fic\'s details. If AO3 shows a warning, tap "Proceed" first, then try again.');return;}
  var st=function(c){return T(O('dl.stats dd.'+c));};
  var ch=st('chapters').split('/');
  var pos=O('dd.series span.position');
  var pa=pos?O('a',pos):null;
  d={k:'w',title:T(O('h2.title')),authors:A('h3.byline a[rel=author]'),url:'https://archiveofourown.org/works/'+w[1],workId:w[1],
    rating:A('dd.rating a.tag')[0]||'',warnings:A('dd.warning a.tag'),categories:A('dd.category a.tag'),fandoms:A('dd.fandom a.tag'),
    relationships:A('dd.relationship a.tag'),characters:A('dd.character a.tag'),freeform:A('dd.freeform a.tag'),
    language:T(O('dd.language')),collections:A('dd.collections a'),
    series:pa?{name:T(pa),index:+((T(pos).match(/Part\s+(\d+)/)||[])[1])||1,url:AB(pa.getAttribute('href'))}:null,
    words:NUM(st('words')),chaptersDone:+ch[0]||1,chaptersTotal:(ch[1]||'1').trim(),
    published:st('published'),updated:st('status')||st('published'),
    summaryText:T(O('.preface .summary blockquote')||O('.summary blockquote'))};
  if(!d.authors.length){d.authors=[T(O('h3.byline'))].filter(Boolean);}
  CX(d);
}else if(/archiveofourown/.test(L.hostname)&&se){
  var name=T(O('h2.heading'));
  var works=Q('li.work.blurb').map(function(li,i){return B(li,name,'https://archiveofourown.org/series/'+se[1],i+1);}).filter(Boolean);
  if(!works.length){alert('AO3 Covers: I can\'t see the fics in this series.');return;}
  d={k:'s',name:name,url:'https://archiveofourown.org/series/'+se[1],works:works};
}else{alert('AO3 Covers: open a fic or a series on archiveofourown.org first, then tap this bookmark.');return;}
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
D.getElementById('ao3c-t').textContent=d.k==='w'?d.title:'Series: '+d.name+' ('+d.works.length+' fics)';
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
  ['open a fic or a series on archiveofourown.org first, then tap this bookmark.', 'apri prima una fanfic o una serie su archiveofourown.org, poi tocca questo segnalibro.'],
  ['>Copy for the app<', '>Copia per l’app<'],
  ['>Open AO3 Covers in this browser<', '>Apri AO3 Covers in questo browser<'],
  ['>Close<', '>Chiudi<'],
  ["'Series: '", "'Serie: '"],
  ["' fics)'", "' fanfic)'"],
  ['Copied! Now open AO3 Covers and tap "Paste from AO3" in the Library.', 'Copiato! Ora apri AO3 Covers e tocca “Incolla da AO3” nella Libreria.'],
  ["Copy didn\\'t work: tap the button again.", 'La copia non è riuscita: tocca di nuovo il pulsante.']
];
export function bookmarkletCode(appUrl, lang = 'en') {
  let one = SRC.split('\n').map(l => l.trim()).filter(Boolean).join('');
  if (lang === 'it') for (const [a, b] of IT) one = one.split(a).join(b);
  return 'javascript:' + one.replace('APP+', JSON.stringify(appUrl) + '+');
}
