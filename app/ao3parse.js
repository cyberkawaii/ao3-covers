// Lettura dei dati da una pagina di AO3 (una fanfic, o l'elenco di una serie). È l'UNICO posto dove
// si sceglie cosa leggere dalle pagine di AO3: lo usa l'app Android (ao3read.js) e lo stesso codice
// viene copiato dentro il segnalibro (bookmarklet.js). Se AO3 cambia le sue pagine, si corregge qui.
//
// Regole, perché il codice finisce anche nel segnalibro (diventa una riga sola):
// dentro la funzione niente commenti con //, ogni istruzione finisce con ;, niente caratteri cancelletto
// o percentuale, e niente "a capo" subito dopo parole come return o var.
export function ao3Parse(D) {
  var AO3 = 'https://archiveofourown.org';
  var Q = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var T = function (e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  var A = function (s, r) { return Q(s, r).map(T).filter(Boolean); };
  var O = function (s, r) { return (r || D).querySelector(s); };
  var AB = function (h) { return new URL(h, AO3).href; };
  var MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  var DT = function (s) {
    var m = String(s).match(/(\d{1,2})\s+(\w{3})\w*\s+(\d{4})/);
    if (!m) { return String(s).trim(); }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return m[3] + '-' + p(MON[m[2]] || 1) + '-' + p(+m[1]);
  };
  var NUM = function (s) { return +String(s || '0').replace(/\D/g, '') || 0; };
  var CX = function (x) { x.complete = x.chaptersTotal !== '?' && x.chaptersDone >= +x.chaptersTotal; return x; };
  /* una fanfic negli elenchi di AO3 (serie, ricerche) */
  var blurb = function (li, sname, surl, idx) {
    var a = O('h4.heading a[href*="/works/"]', li);
    if (!a) { return null; }
    var id = (a.getAttribute('href').match(/works\/(\d+)/) || [])[1] || '';
    var ser = null;
    Q(':scope ul.series li', li).forEach(function (x) {
      var sa = O('a', x);
      if (sa && (!sname || T(sa) === sname) && !ser) { ser = { name: T(sa), index: +T(O('strong', x)) || idx || 1, url: AB(sa.getAttribute('href')) }; }
    });
    if (sname && !ser) { ser = { name: sname, index: idx || 1, url: surl }; }
    var ch = T(O('dd.chapters', li)).split('/');
    var r = O('span.rating', li), cat = O('span.category', li);
    var au = A('a[rel=author]', li);
    if (!au.length && /\bby\s+Anonymous\b/i.test(T(O('h4.heading', li)))) { au = ['Anonymous']; }
    return CX({
      title: T(a), authors: au, url: AO3 + '/works/' + id, workId: id,
      rating: r ? (r.getAttribute('title') || T(r)) : '', warnings: A('li.warnings a.tag', li),
      categories: cat ? (cat.getAttribute('title') || '').split(/,\s*/).filter(function (c) { return c && c !== 'No category'; }) : [],
      fandoms: A('h5.fandoms a.tag', li), relationships: A('li.relationships a.tag', li), characters: A('li.characters a.tag', li),
      freeform: A('li.freeforms a.tag', li), language: T(O('dd.language', li)), collections: [], series: ser,
      words: NUM(T(O('dd.words', li))), chaptersDone: +ch[0] || 1, chaptersTotal: (ch[1] || '1').trim(),
      updated: DT(T(O('p.datetime', li))), published: '', summaryText: T(O('blockquote.summary', li))
    });
  };
  /* la pagina di una fanfic (null se la pagina non ha i dati) */
  var work = function (id) {
    if (!O('dl.work.meta')) { return null; }
    var st = function (c) { return T(O('dl.stats dd.' + c)); };
    var ch = st('chapters').split('/');
    var pos = O('dd.series span.position'), pa = pos ? O('a', pos) : null;
    var d = {
      k: 'w', title: T(O('h2.title')), authors: A('h3.byline a[rel=author]'), url: AO3 + '/works/' + id, workId: id,
      rating: A('dd.rating a.tag')[0] || '', warnings: A('dd.warning a.tag'), categories: A('dd.category a.tag'),
      fandoms: A('dd.fandom a.tag'), relationships: A('dd.relationship a.tag'), characters: A('dd.character a.tag'),
      freeform: A('dd.freeform a.tag'), language: T(O('dd.language')), collections: A('dd.collections a'),
      series: pa ? { name: T(pa), index: +((T(pos).match(/Part\s+(\d+)/) || [])[1]) || 1, url: AB(pa.getAttribute('href')) } : null,
      words: NUM(st('words')), chaptersDone: +ch[0] || 1, chaptersTotal: (ch[1] || '1').trim(),
      published: st('published'), updated: st('status') || st('published'),
      summaryText: T(O('.preface .summary blockquote') || O('.summary blockquote'))
    };
    if (!d.authors.length) { d.authors = [T(O('h3.byline'))].filter(Boolean); }
    return CX(d);
  };
  /* il link per scaricare la fanfic in HTML (dalla pagina della fanfic) */
  var downloadUrl = function () {
    var a = Q('li.download a[href*="/downloads/"]').filter(function (x) { return /\.html(\?|$)/.test(x.getAttribute('href')); })[0];
    return a ? AB(a.getAttribute('href')) : '';
  };
  /* una pagina con un elenco di fanfic (segnalibri, da leggere, cronologia, abbonamenti, ricerche):
     le fanfic con i loro dati, e i link di quelle (o delle serie) che compaiono senza dati */
  var listPage = function () {
    var works = [], links = [], seen = {};
    Q('li.work.blurb, li.bookmark.blurb').forEach(function (li) {
      var b = blurb(li);
      if (b && !seen[b.workId]) { seen[b.workId] = 1; works.push(b); return; }
      var s = O('h4.heading a[href*="/series/"]', li);
      if (s) { links.push(AB(s.getAttribute('href'))); }
    });
    Q('dl.subscription dt').forEach(function (dt) {
      var a = O('a[href*="/works/"], a[href*="/series/"]', dt);
      if (a) { links.push(AB(a.getAttribute('href'))); }
    });
    return { works: works, links: links };
  };
  return {
    blurb: blurb, work: work, downloadUrl: downloadUrl, listPage: listPage,
    has: function (s) { return !!O(s); },
    text: function (s) { return T(O(s)); },
    blurbs: function () { return Q('li.work.blurb'); },
    seriesName: function () { return T(O('h2.heading')); },
    seriesDone: function () {
      var dt = Q('dl.series dt').filter(function (x) { return /^Complete/.test(T(x)); })[0];
      return dt && dt.nextElementSibling ? /^Yes/i.test(T(dt.nextElementSibling)) : null;
    },
    seriesWorksCount: function () {
      var dt = Q('dl.series dt').filter(function (x) { return /^Works/.test(T(x)); })[0];
      return dt && dt.nextElementSibling ? NUM(T(dt.nextElementSibling)) : 0;
    },
    hasNextPage: function () { return !!O('ol.pagination li.next a[href]'); }
  };
}
