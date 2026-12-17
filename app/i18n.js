// Lingua del sito: inglese (com'è scritto il codice) o italiano.
// In italiano ogni testo che compare sullo schermo viene tradotto qui, anche quelli creati dopo (messaggi, liste…).
// I testi delle fanfic (titoli, tag, autori, note) non si toccano: sono segnati con translate="no".

const IT = {
  // intestazione e schede
  'covers for your fanfiction, all on your phone': 'copertine per le tue fanfiction, tutto sul telefono',
  'Covers': 'Copertine', 'Library': 'Libreria', 'Guide': 'Guida', 'Sections': 'Sezioni', 'Steps': 'Passaggi',
  // pagina iniziale
  'Choose one or more fics': 'Scegli una o più fanfic',
  'An HTML file downloaded from AO3, or an EPUB that needs a cover': 'Un file HTML scaricato da AO3, o un EPUB a cui serve una copertina',
  'Open files': 'Apri file', 'Start': 'Inizia', 'Clear': 'Svuota', 'Options': 'Opzioni',
  'Rating on the cover': 'Rating sulla copertina', 'A letter in the corner: G, T, M, E': "Una lettera nell'angolo: G, T, M, E",
  '“WIP” mark when the fic is still in progress': 'Segno “WIP” quando la fanfic è ancora in corso',
  'Word count on the cover': 'Numero di parole sulla copertina',
  "Move the author's opening notes to the end of the book": "Sposta le note iniziali dell'autore alla fine del libro",
  'Otherwise they stay on the info page at the start': "Altrimenti restano nella pagina informativa all'inizio",
  "Put the fic's images inside the book": 'Metti le immagini della fanfic dentro il libro',
  "Images in AO3 HTML are links to other sites, so they don't show on the Xteink without internet. This downloads them into the EPUB. Only the sites hosting the images are contacted; your fic never leaves the phone.":
    "Nell'HTML di AO3 le immagini sono link ad altri siti, quindi sullo Xteink senza internet non si vedono. Così vengono scaricate dentro l'EPUB. Vengono contattati solo i siti che ospitano le immagini; la fanfic non esce mai dal telefono.",
  'Update recognized fics straight away': 'Aggiorna subito le fanfic riconosciute',
  'When a fic already has a cover (for example a WIP with new chapters), the new EPUB is made with the same cover, without asking':
    'Quando una fanfic ha già una copertina (per esempio una WIP con capitoli nuovi), il nuovo EPUB viene fatto con la stessa copertina, senza chiedere',
  'Merge the parts of a series into one book': 'Unisci le parti di una serie in un unico libro',
  "When you pick several parts of the same series together. To add a new part to a series book you already made, pick that EPUB together with the new part's HTML: this always works, even with this option off.":
    "Quando scegli insieme più parti della stessa serie. Per aggiungere una parte nuova a un libro-serie che hai già fatto, scegli quell'EPUB insieme all'HTML della parte nuova: funziona sempre, anche con questa opzione spenta.",
  'Backup': 'Backup',
  'Your library, the photos chosen for each ship and your own photos are saved only on this phone. Save a backup now and then, so you get them back if the browser data is cleared.':
    'La libreria, le foto scelte per ogni ship e le tue foto sono salvate solo su questo telefono. Ogni tanto salva un backup, così le recuperi se i dati del browser vengono cancellati.',
  'Save backup': 'Salva backup', 'Restore backup': 'Ripristina backup',
  "Privacy: your fic files never leave your phone. To find photos, the app only sends the idols' names to Wikipedia, Wikimedia Commons, the Fandom K-pop wiki and Fanlore. If you turn on the images option, it also downloads the fic's images from the sites hosting them.":
    "Privacy: i file delle fanfic non escono mai dal telefono. Per trovare le foto l'app manda solo i nomi degli idol a Wikipedia, Wikimedia Commons, la wiki K-pop di Fandom e Fanlore. Se attivi l'opzione delle immagini, scarica anche le immagini della fanfic dai siti che le ospitano.",
  'Backup saved to your downloads.': 'Backup salvato nei download.',
  'This file is not an AO3 Covers backup.': 'Questo file non è un backup di AO3 Covers.',
  // passaggi della copertina
  '1 · Photo': '1 · Foto', '2 · Design': '2 · Design', '3 · Preview': '3 · Anteprima',
  'Choose the photo': 'Scegli la foto', 'Ship name': 'Nome della ship', 'Search again': 'Cerca di nuovo', 'Refresh photos': 'Aggiorna foto', 'e.g. Minsung': 'es. Minsung',
  "I look it up on Fanlore, and you can correct it. It's used for the Pinterest and X searches.": 'Lo cerco su Fanlore e puoi correggerlo. Serve per le ricerche su Pinterest e X.',
  "I look it up on Fanlore, and you can correct it. It's used for the Pinterest and X searches, and for the ship label on the cover.": 'Lo cerco su Fanlore e puoi correggerlo. Serve per le ricerche su Pinterest e X, e per l’etichetta della ship sulla copertina.',
  'Remove this photo': 'Togli questa foto', 'Remove this saved photo?': 'Togliere questa foto salvata?',
  'Use my own photo': 'Usa una mia foto', 'Search Pinterest': 'Cerca su Pinterest', 'Search X': 'Cerca su X',
  'On Pinterest or X, long-press a photo and save it, then come back here and tap “Use my own photo”. It will be remembered for this ship.':
    'Su Pinterest o X tieni premuta una foto e salvala, poi torna qui e tocca “Usa una mia foto”. Verrà ricordata per questa ship.',
  '+ Add a second photo': '+ Aggiungi una seconda foto', 'Second photo': 'Seconda foto', 'Ship for the second photo': 'Ship della seconda foto',
  'Another ship (my own photo only)': 'Un’altra ship (solo una mia foto)',
  'How to place them on the cover': 'Come metterle sulla copertina', 'Side by side': 'Affiancate', 'One above the other': "Una sopra l'altra",
  'Next': 'Avanti', 'Remove the second photo': 'Togli la seconda foto',
  'Together': 'Insieme', 'Group': 'Gruppo', 'Chosen last time': "Scelta l'ultima volta", 'Your photo': 'Tua foto', 'your photo': 'tua foto',
  'Use your own photo or the search buttons.': 'Usa una tua foto o i pulsanti di ricerca.',
  'No ship listed: use your own photo or the search buttons.': 'Nessuna ship indicata: usa una tua foto o i pulsanti di ricerca.',
  'Looking up the ship name…': 'Cerco il nome della ship…', 'Searching for photos…': 'Cerco le foto…',
  'Looking for photos of the ship together…': 'Cerco foto della ship insieme…', 'Looking for photos of each member…': 'Cerco foto di ogni membro…',
  'Looking for group photos…': 'Cerco foto del gruppo…',
  'Found photos of them together too. Scroll and tap the one you like.': 'Ho trovato anche foto di loro insieme. Scorri e tocca quella che ti piace.',
  'No photos of them together: here they are side by side. Scroll and tap the one you like.': 'Nessuna foto di loro insieme: eccoli affiancati. Scorri e tocca quella che ti piace.',
  "I can't search for photos (are you offline?). You can use your own photo.": 'Non riesco a cercare le foto (sei offline?). Puoi usare una tua foto.',
  'No photos found for this ship. Use your own photo or search Pinterest or X.': 'Nessuna foto trovata per questa ship. Usa una tua foto o cerca su Pinterest o X.',
  'I recognized this fic: using the same cover as last time, updated with the new details.': "Ho riconosciuto questa fanfic: uso la stessa copertina dell'ultima volta, aggiornata con i dati nuovi.",
  'Choose the design': 'Scegli il design', 'Color': 'Colore', 'Title font': 'Carattere del titolo', 'Preview': 'Anteprima',
  'As it looks in Readest': 'Come si vede su Readest', 'Xteink simulation (grayscale, approximate)': 'Simulazione Xteink (scala di grigi, approssimativa)',
  'Drag the cover on the left to move the photo. Use the zoom to enlarge it and crop the edges.': 'Trascina la copertina a sinistra per spostare la foto. Usa lo zoom per ingrandirla e tagliare i bordi.',
  'Zoom': 'Zoom', 'Mirror': 'Specchia', 'Reset': 'Ripristina', 'Done': 'Fatto', '1st ship': '1ª ship', '2nd ship': '2ª ship',
  'Use this design for the next fic too': 'Usa questo design anche per la prossima fanfic',
  'For each one you only choose the photo, then it goes straight to the preview': "Per ognuna scegli solo la foto, poi si va dritti all'anteprima",
  'Change photo': 'Cambia foto', 'Change design': 'Cambia design', 'Adjust photo': 'Regola foto', 'Confirm': 'Conferma',
  'Making the EPUB…': "Creo l'EPUB…", 'EPUB ready': 'EPUB pronto', 'Download again': 'Scarica di nuovo', 'Share': 'Condividi',
  'Finish': 'Fine', 'Next fic': 'Prossima fanfic', 'All done': 'Tutto fatto', 'Summary': 'Riepilogo', 'Make more covers': 'Fai altre copertine',
  'updated': 'aggiornata', 'Change cover': 'Cambia copertina', 'Download': 'Scarica',
  'A new version of AO3 Covers is ready.': 'È pronta una nuova versione di AO3 Covers.', 'Update': 'Aggiorna', 'Later': 'Più tardi',
  "This HTML doesn't look like an AO3 download.": 'Questo HTML non sembra scaricato da AO3.',
  "This file doesn't look like a valid EPUB.": 'Questo file non sembra un EPUB valido.',
  'EPUB without an index (content.opf).': 'EPUB senza indice (content.opf).',
  'Photo not found': 'Foto non trovata', 'Image not available': 'Immagine non disponibile',
  'it may have been deleted or hidden': 'potrebbe essere stata eliminata o nascosta',
  "AO3 didn't show a download link": 'AO3 non ha mostrato il link per scaricarla',
  "AO3 didn't answer normally": 'AO3 non ha risposto come al solito',
  'the connection timed out': 'la connessione è scaduta',
  'AO3 asked to slow down': 'AO3 ha chiesto di rallentare',
  'AO3 is asking to slow down: try again in a few minutes.': 'AO3 chiede di rallentare: riprova tra qualche minuto.',
  'Show more fics ({n} left)': 'Mostra altre fanfic (ne restano {n})',
  "Couldn't read the fic from AO3. Try the bookmark again.": 'Non riesco a leggere la fanfic da AO3. Riprova con il segnalibro.',
  // modelli, colori, caratteri
  'Classic': 'Classico', 'Poster': 'Poster', 'Magazine': 'Rivista', 'Polaroid': 'Polaroid', 'Cinema': 'Cinema', 'Frame': 'Cornice',
  'Band': 'Banda', 'Fanzine': 'Fanzine', 'Arch': 'Arco', 'Circle': 'Cerchio', 'Slant': 'Diagonale', 'Pocket': 'Tascabile',
  'Headline': 'Titolone', 'Tint': 'Tinta',
  'From photo': 'Dalla foto', 'Black': 'Nero', 'White': 'Bianco', 'Pink': 'Rosa', 'Lilac': 'Lilla', 'Sky blue': 'Azzurro',
  'Midnight': 'Blu notte', 'Burgundy': 'Bordeaux', 'Sage': 'Salvia', 'Gold': 'Oro', 'Cream': 'Crema', 'Peach': 'Pesca',
  'Coral': 'Corallo', 'Rose': 'Rosa antico', 'Plum': 'Prugna', 'Mint': 'Menta', 'Teal': 'Verde acqua', 'Forest': 'Verde bosco',
  'Mocha': 'Moka', 'Grey': 'Grigio',
  'Design default': 'Del design', 'Elegant': 'Elegante', 'Romantic': 'Romantico', 'Modern': 'Moderno', 'Handwritten': 'A mano',
  // libreria
  'Add EPUBs you already have': 'Aggiungi EPUB che hai già', 'Paste from AO3': 'Incolla da AO3', 'Add by link': 'Aggiungi con link',
  "Paste a fic's AO3 link (or what the bookmark copied)": 'Incolla il link AO3 di una fanfic (o quello che ha copiato il segnalibro)',
  'Add': 'Aggiungi', 'Search title, author, ship, any tag, your notes…': 'Cerca titolo, autore, ship, tag, note…',
  'Search the library': 'Cerca nella libreria', 'Sort by': 'Ordina per',
  'Recently added': 'Aggiunte di recente', 'Recently updated on AO3': 'Aggiornate di recente su AO3', 'Title': 'Titolo',
  'Author': 'Autore', 'Longest first': 'Prima le più lunghe', 'Your rating': 'Il tuo voto', 'Stats': 'Statistiche',
  'What should I read next?': 'Cosa leggo adesso?', 'Share this list': 'Condividi questa lista', 'Hide tags': 'Nascondi tag',
  'Export spreadsheet': 'Esporta foglio di calcolo',
  "Fics with these tags won't show in your lists or in the random pick. Tap a tag to show them again.":
    'Le fanfic con questi tag non compaiono nelle liste né nella scelta a caso. Tocca un tag per farle ricomparire.',
  'Type a tag, e.g. Angst': 'Scrivi un tag, es. Angst', 'Hide': 'Nascondi', 'Show these again': 'Mostrale di nuovo',
  'Tap a tag inside a fic to see all your fics with that tag. The library is saved only on this phone and is included in the backup.':
    'Tocca un tag dentro una fanfic per vedere tutte le fanfic con quel tag. La libreria è salvata solo su questo telefono ed è inclusa nel backup.',
  'All': 'Tutte', 'Not complete': 'Non complete', 'Queue': 'Coda', '+ New list': '+ Nuova lista',
  'For Later': 'Da leggere', 'Reading': 'In lettura', 'Completed': 'Finita', 'Re-reading': 'Rilettura', 'On Hold': 'In pausa',
  'DNF': 'Abbandonata', 'Lost': 'Persa',
  'Your library is empty. Every fic you open in the Covers tab is saved here, with all its AO3 tags.':
    'La libreria è vuota. Ogni fanfic che apri nella scheda Copertine viene salvata qui, con tutti i suoi tag di AO3.',
  'The queue is empty. Open a fic and tap “Add to queue”.': 'La coda è vuota. Apri una fanfic e tocca “Aggiungi alla coda”.',
  'All your fics and series are complete.': 'Tutte le tue fanfic e serie sono complete.',
  'No fics match (some are hidden by your hidden tags).': 'Nessuna fanfic corrisponde (alcune sono nascoste dai tag nascosti).',
  'No fics match.': 'Nessuna fanfic corrisponde.',
  'WIP': 'WIP', 'has WIPs': 'con WIP', 'series': 'serie', 'new chapters': 'capitoli nuovi', 'new fics': 'fanfic nuove',
  'series book': 'libro-serie', 'complete': 'completa', 'Series': 'Serie',
  'today': 'oggi', 'yesterday': 'ieri',
  'Only the link so far: open it on AO3 and tap the bookmark to add the details': 'Per ora solo il link: aprila su AO3 e tocca il segnalibro per aggiungere i dati',
  'Move up': 'Sposta su', 'Move down': 'Sposta giù', 'Open on AO3': 'Apri su AO3', 'Series on AO3': 'Serie su AO3',
  'Open series on AO3': 'Apri la serie su AO3', 'No AO3 link in this file': 'Nessun link AO3 in questo file',
  'Fics': 'Fanfic', 'Read': 'Lette', 'Words read': 'Parole lette', 'Average stars': 'Media stelle',
  'Top ships': 'Ship più lette', 'Top fandoms': 'Fandom più letti', 'Top tags': 'Tag più frequenti',
  '← Library': '← Libreria', 'Status': 'Stato', 'Read up to chapter': 'Letta fino al capitolo', 'Private notes': 'Note private',
  'What you liked, what happened, why you stopped…': 'Cosa ti è piaciuto, cosa succede, perché l’hai lasciata a metà…',
  'Chapter': 'Capitolo', 'One chapter less': 'Un capitolo in meno', 'One chapter more': 'Un capitolo in più',
  'Add to queue': 'Aggiungi alla coda', 'Remove from queue': 'Togli dalla coda',
  'Rating': 'Rating', 'Archive Warnings': 'Avvertenze', 'Categories': 'Categorie', 'Fandoms': 'Fandom',
  'Relationships': 'Relazioni', 'Characters': 'Personaggi', 'Additional Tags': 'Altri tag', 'Language': 'Lingua', 'Collections': 'Collezioni',
  'This was added with just its link, so title and tags are missing. Open it on AO3, tap the “Add to AO3 Covers” bookmark, then “Copy for the app” and “Paste from AO3” here: the details are filled in and your status, stars and notes stay. (Opening its downloaded file in the app works too.)':
    'È stata aggiunta solo con il link, quindi mancano titolo e tag. Aprila su AO3, tocca il segnalibro “Add to AO3 Covers”, poi “Copia per l’app” e qui “Incolla da AO3”: i dati vengono completati e stato, stelle e note restano. (Funziona anche aprire nell’app il suo file scaricato.)',
  'Pick another': "Scegline un'altra", 'For Later and your queue': 'Da leggere e la tua coda', 'All my fics': 'Tutte le mie fanfic', 'My queue': 'La mia coda',
  'Merge them': 'Uniscile', 'More': 'Altro', 'Edit details': 'Modifica dettagli', 'Merge with…': 'Unisci con…',
  'Remove from library': 'Togli dalla libreria', 'Choose the other copy…': "Scegli l'altra copia…", 'Merge': 'Unisci',
  'Fic to merge with': 'Fanfic da unire', '← Back': '← Indietro', 'Authors (separated by commas)': 'Autori (separati da virgole)',
  'AO3 link': 'Link AO3', 'Words': 'Parole', 'Chapters': 'Capitoli', 'Additional tags': 'Altri tag',
  'Save': 'Salva', 'Cancel': 'Annulla', 'Author, other author': 'Autore, altro autore', 'One per line': 'Uno per riga',
  '7/12, or 7/? if the total is unknown': '7/12, oppure 7/? se il totale non si sa',
  'Nothing to pick from: add some fics to For Later or to the queue (or change the filters).': 'Niente da scegliere: aggiungi qualche fanfic a Da leggere o alla coda (o cambia i filtri).',
  'This list is empty.': 'Questa lista è vuota.', "Couldn't share or copy the list in this browser.": 'In questo browser non riesco a condividere o copiare la lista.',
  'Paste here (long-press → Paste), then tap Add.': 'Incolla qui (tieni premuto → Incolla), poi tocca Aggiungi.',
  "Nothing from AO3 to paste. On a fic's AO3 page tap the bookmark, then “Copy for the app”. Or paste a fic's link here.":
    'Niente da incollare da AO3. Sulla pagina AO3 di una fanfic tocca il segnalibro, poi “Copia per l’app”. Oppure incolla qui il link di una fanfic.',
  "That isn't an AO3 link (it should contain archiveofourown.org/works/… or /series/…).": 'Non è un link di AO3 (deve contenere archiveofourown.org/works/… o /series/…).',
  'Fics and series that aren\'t complete yet. Tap <b>AO3</b> to check for new chapters. When there are some, download the fic again from AO3 and open it in the app: the library updates it and marks it “new chapters”.':
    'Fanfic e serie non ancora complete. Tocca <b>AO3</b> per vedere se ci sono capitoli nuovi. Se ci sono, riscarica la fanfic da AO3 e aprila nell’app: la libreria la aggiorna e la segna con “capitoli nuovi”.',
  'In the download notification tap <b>Open</b> and choose <b>Readest</b>. Readest then syncs it to the Xteink as usual.':
    'Nella notifica del download tocca <b>Apri</b> e scegli <b>Readest</b>. Readest poi lo sincronizza con lo Xteink come sempre.',
  "They're in your downloads. Open each one from the notification or from the Files app, and choose <b>Readest</b>.":
    'Sono nei download. Aprili dalla notifica o dall’app File e scegli <b>Readest</b>.',
  // foglio di calcolo e lista condivisa
  'Type': 'Tipo', 'Fic': 'Fanfic', 'Stars': 'Stelle', 'Complete': 'Completa', 'Yes': 'Sì', 'No': 'No', 'Warnings': 'Avvertenze',
  'Part': 'Parte', 'Fics in series': 'Fanfic della serie', 'Published': 'Pubblicata', 'Updated on AO3': 'Aggiornata su AO3',
  'Added': 'Aggiunta', 'In queue': 'In coda', 'Notes': 'Note', 'Authors': 'Autori',
  // liste tue
  'Read a preview of the fic': 'Leggi un’anteprima della fanfic', 'Show more': 'Mostra altro',
  'Summary:': 'Trama:', 'Relationships:': 'Relazioni:', 'Characters:': 'Personaggi:', 'Tags:': 'Tag:',
  'No text to preview in this file.': 'In questo file non c’è testo da mostrare.',
  // controllo su AO3 e schede delle foto
  'New chapters, new fics in series, fics deleted or hidden. Slowly, so AO3 isn\'t bothered': 'Capitoli nuovi, fanfic nuove nelle serie, fanfic eliminate o nascoste. Piano piano, per non disturbare AO3',
  'couldn\'t load: tap to retry': 'non si carica: tocca per riprovare', 'loading…': 'carico…', 'Stop the check': 'Ferma il controllo',
  'There\'s nothing from AO3 to check in your library.': 'In libreria non c’è niente di AO3 da controllare.',
  'Checking AO3… {n} of {total} (about {min} min left). Keep the app open.': 'Controllo AO3… {n} di {total} (mancano circa {min} min). Tieni l’app aperta.',
  'AO3 asked to slow down: I stopped. Try again later.': 'AO3 ha chiesto di rallentare: controllo interrotto. Riprova più tardi.',
  'AO3 asked to slow down: I\'ll go on in {time}. Keep the app open.': 'AO3 ha chiesto di rallentare: riprendo tra {time}. Tieni l’app aperta.',
  'Next time I\'ll go on from where I stopped.': 'La prossima volta riparto da dove ero rimasta.',
  'AO3 isn\'t answering normally right now: I stopped. Try again later.': 'In questo momento AO3 non risponde come al solito: controllo interrotto. Riprova più tardi.',
  '{n} series have new fics.': 'Ci sono fanfic nuove in {n} serie.',
  '{n} are no longer on AO3 (deleted or hidden): {list}.': '{n} non sono più su AO3 (eliminate o nascoste): {list}.',
  '{n} are visible only to people logged in to AO3.': '{n} su AO3 sono visibili solo a chi ha fatto l’accesso.',
  '{n} couldn\'t be checked: try again later.': '{n} non si sono potute controllare: riprova più tardi.',
  'Check stopped.': 'Controllo fermato.', 'login only': 'solo con accesso', 'no longer on AO3': 'non più su AO3',
  'On AO3 this is now visible only to people logged in, so the app can\'t check it. Your details here stay as they are.':
    'Su AO3 ora è visibile solo a chi ha fatto l’accesso, quindi l’app non può controllarla. I tuoi dati qui restano come sono.',
  'This is no longer on AO3: it was deleted or hidden by its author. Keep your EPUB copy safe, and your details here stay as they are. If it comes back, the next check removes this notice.':
    'Non è più su AO3: è stata eliminata o nascosta. Tieni da conto la tua copia EPUB; i tuoi dati qui restano come sono. Se torna, al prossimo controllo questo avviso sparisce.',
  // app Android
  'It\'s saved in <b>Documents › AO3 Covers</b>. In the menu that opens choose <b>Readest</b> (or tap <b>Download again</b> to open the menu again).':
    'È salvato in <b>Documenti › AO3 Covers</b>. Nel menu che si apre scegli <b>Readest</b> (oppure tocca <b>Scarica di nuovo</b> per riaprire il menu).',
  'Check AO3 for updates': 'Controlla aggiornamenti su AO3', 'New chapters of the fics that aren\'t complete': 'Capitoli nuovi delle fanfic non complete',
  'Only the link is saved: this fic is visible only to people logged in to AO3. Download it from AO3 and open it in the app to get the details.':
    'Per ora c’è solo il link: questa fanfic su AO3 è visibile solo a chi ha fatto l’accesso. Scaricala da AO3 e aprila nell’app per avere tutti i dati.',
  'Only the link is saved: I couldn\'t reach AO3 (are you offline?). Share the link again later to get the details.':
    'Per ora c’è solo il link: non riesco a raggiungere AO3 (sei offline?). Condividi di nuovo il link più tardi per avere tutti i dati.',
  'Reading the fic from AO3…': 'Leggo la fanfic da AO3…', 'All your fics are complete: nothing to check.': 'Le tue fanfic sono tutte complete: niente da controllare.',
  'Checking AO3… {n} of {total}': 'Controllo AO3… {n} di {total}',
  '{n} fics have new chapters: they are marked “new chapters”.': 'Ci sono capitoli nuovi in {n} fanfic: le trovi segnate “capitoli nuovi”.',
  'No new chapters.': 'Nessun capitolo nuovo.',
  '{n} couldn\'t be checked (deleted, hidden or only for logged-in users).': '{n} non si sono potute controllare (eliminate, nascoste o solo per chi ha fatto l’accesso).',
  'To use a shared photo, first open a fic and start making its cover, then share the photo again.':
    'Per usare una foto condivisa, apri prima una fanfic e inizia a farne la copertina, poi condividi di nuovo la foto.',
  'Backup saved in Documents › AO3 Covers.': 'Backup salvato in Documenti › AO3 Covers.', 'Couldn\'t save the file.': 'Impossibile salvare il file.',
  'Couldn\'t save the spreadsheet.': 'Impossibile salvare il foglio di calcolo.',
  // salvataggi che non riescono
  'Couldn\'t save in the app\'s memory (is the phone full?). Your last change may be lost: free some space, then try again.':
    'Impossibile salvare nella memoria dell’app (il telefono è pieno?). L’ultima modifica potrebbe andare persa: libera un po’ di spazio e riprova.',
  'Couldn\'t save in Documents: the file is only inside the app. In the menu that opened, send it where you want it (Files, Drive, Readest…).':
    'Impossibile salvare in Documenti: il file è solo dentro l’app. Nel menu che si è aperto, mandalo dove vuoi (File, Drive, Readest…).',
  'Couldn\'t save in Documents: the file is only inside the app. Tap “Download” to send it where you want it (Files, Drive, Readest…).':
    'Impossibile salvare in Documenti: il file è solo dentro l’app. Tocca “Scarica” per mandarlo dove vuoi (File, Drive, Readest…).',
  'Couldn\'t save the file: try “Download again”. If it keeps failing, restart the app.':
    'Impossibile salvare il file: prova “Scarica di nuovo”. Se continua a non riuscire, riavvia l’app.',
  'Couldn\'t save the file: tap “Download” to try again.': 'Impossibile salvare il file: tocca “Scarica” per riprovare.',
  'try again in a moment.': 'riprova tra poco.',
  'Not saved: the phone\'s memory may be full.': 'Non salvato: la memoria del telefono potrebbe essere piena.',
  // da AO3 all'EPUB, Readest, accesso ad AO3, importazione
  'Downloading the fic from AO3…': 'Scarico la fanfic da AO3…',
  'AO3 fic {id}: only people logged in to AO3 can download it. Log in from the Library tools (the three dots), then try again.':
    'Fanfic AO3 {id}: la può scaricare solo chi ha fatto l’accesso ad AO3. Accedi dagli strumenti della Libreria (i tre puntini) e riprova.',
  'AO3 fic {id}: I couldn\'t download it ({why}). Try again later.': 'Fanfic AO3 {id}: non sono riuscita a scaricarla ({why}). Riprova più tardi.',
  'Sent to Readest.': 'Mandati a Readest.',
  'Send them all to Readest': 'Mandali tutti a Readest', 'Share them all': 'Condividili tutti',
  'They\'re saved in <b>Documents › AO3 Covers</b>. Send them all to Readest with the button below, or one at a time with <b>Download</b>.':
    'Sono salvati in <b>Documenti › AO3 Covers</b>. Mandali tutti a Readest con il pulsante qui sotto, oppure uno alla volta con <b>Scarica</b>.',
  'It\'s saved in <b>Documents › AO3 Covers</b> and sent to <b>Readest</b>. To send it somewhere else, tap <b>Download again</b>.':
    'È salvato in <b>Documenti › AO3 Covers</b> e mandato a <b>Readest</b>. Per mandarlo da un’altra parte, tocca <b>Scarica di nuovo</b>.',
  'Fics and series that aren\'t complete yet. In the Android app, <b>Check AO3 for updates</b> (three dots) finds new chapters and <b>Update them</b> remakes their EPUBs. On the website, download the fic again from AO3 and open it in the app.':
    'Fanfic e serie non ancora complete. Nell’app Android, <b>Controlla aggiornamenti su AO3</b> (tre puntini) trova i capitoli nuovi e <b>Aggiornali</b> rifà i loro EPUB. Sul sito, scarica di nuovo la fanfic da AO3 e aprila nell’app.',
  'Update the EPUB from AO3': 'Aggiorna l’EPUB da AO3', 'Make the EPUB from AO3': 'Fai l’EPUB da AO3',
  '{n} EPUBs to update with the new chapters.': '{n} EPUB da aggiornare con i capitoli nuovi.', 'Update them': 'Aggiornali',
  'Last AO3 check: {when}.': 'Ultimo controllo su AO3: {when}.', 'You haven\'t checked AO3 for updates yet.': 'Non hai ancora controllato gli aggiornamenti su AO3.',
  'Check now': 'Controlla ora',
  'Log in to AO3': 'Accedi ad AO3', 'Logged in to AO3': 'Accesso ad AO3 fatto',
  'AO3 logged you out: tap to log in again.': 'AO3 ti ha fatto uscire: tocca per accedere di nuovo.',
  'Tap to log out. Your password was never saved in the app.': 'Tocca per uscire. La tua password non è mai stata salvata nell’app.',
  'For fics only for registered users, and to import your AO3 lists. You type your password on AO3\'s own page: the app never sees it.':
    'Per le fanfic solo per utenti registrati e per importare le tue liste di AO3. La password la scrivi sulla pagina di AO3: l’app non la vede mai.',
  'Log out of AO3 in this app? Fics only for registered users won\'t update until you log in again.':
    'Uscire da AO3 in questa app? Le fanfic solo per utenti registrati non si aggiorneranno finché non accedi di nuovo.',
  'Logged out of AO3.': 'Sei uscita da AO3.', 'Logged in to AO3.': 'Accesso ad AO3 fatto.', 'Logged in to AO3 as {name}.': 'Accesso ad AO3 fatto come {name}.',
  'Not logged in to AO3.': 'Accesso ad AO3 non fatto.',
  'Import from AO3': 'Importa da AO3', 'Your bookmarks, Marked for Later, history or subscriptions': 'I tuoi segnalibri, “Marked for Later”, la cronologia o gli abbonamenti',
  'One page every few seconds, so AO3 isn\'t bothered. The fics also go in a list with the same name. Keep the app open.':
    'Una pagina ogni qualche secondo, per non disturbare AO3. Le fanfic finiscono anche in una lista con lo stesso nome. Tieni l’app aperta.',
  'Your bookmarks': 'I tuoi segnalibri', 'Marked for Later': 'Marked for Later (da leggere)', 'Subscriptions': 'Abbonamenti',
  'Fics and series you subscribed to (as links: “Check AO3 for updates” fills in the details)': 'Fanfic e serie a cui sei abbonata (come link: “Controlla aggiornamenti su AO3” aggiunge i dati)',
  'History': 'Cronologia', 'Every fic you opened on AO3: it can be long': 'Tutte le fanfic che hai aperto su AO3: può essere lunga',
  'Stop the import': 'Ferma l’importazione', 'Importing from AO3… page {n}. Keep the app open.': 'Importo da AO3… pagina {n}. Tieni l’app aperta.',
  'AO3 logged you out: log in again from the Library tools (the three dots).': 'AO3 ti ha fatto uscire: accedi di nuovo dagli strumenti della Libreria (i tre puntini).',
  'Import stopped.': 'Importazione fermata.', '{n} pages read from AO3.': '{n} pagine lette da AO3.',
  'Added {n} fics from AO3.': 'Aggiunte {n} fanfic da AO3.', 'They are in the list “{name}”.': 'Sono nella lista “{name}”.',
  // filtri e scelta a caso
  'Filters': 'Filtri', 'Length': 'Lunghezza', 'Any': 'Qualsiasi', 'Short (under 10k words)': 'Corte (meno di 10k parole)',
  'Medium (10k–50k)': 'Medie (10k–50k)', 'Long (50k–100k)': 'Lunghe (50k–100k)', 'Very long (over 100k)': 'Lunghissime (più di 100k)',
  'Show only': 'Mostra solo', 'Complete fics': 'Fanfic complete', 'In the queue, not started yet': 'In coda, non ancora iniziate',
  'Clear filters': 'Togli i filtri', 'No fics match the filters.': 'Nessuna fanfic corrisponde ai filtri.',
  'What should I read now?': 'Cosa leggo adesso?', 'How much time do you have?': 'Quanto tempo hai?',
  'A little (up to 10k words)': 'Poco (fino a 10k parole)', 'An evening (up to 40k)': 'Una serata (fino a 40k)', 'Lots': 'Tanto',
  'Only': 'Solo', 'Ship': 'Ship', 'Pick one': 'Scegline una', 'Pick one ({n} to choose from)': 'Scegline una (tra {n})',
  'Nothing matches these choices: try others.': 'Niente corrisponde a queste scelte: provane altre.',
  // opzioni nuove
  'Ship name on the cover': 'Nome della ship sulla copertina',
  'The name in the “Ship name” box when you choose the photo (for example Minsung), as a small label like the rating':
    'Il nome nella casella “Nome della ship” quando scegli la foto (per esempio Minsung), come piccola etichetta, come il rating',
  'Send EPUBs straight to Readest': 'Manda gli EPUB direttamente a Readest',
  'Without the Share menu. If Readest isn\'t installed, the Share menu opens as before': 'Senza il menu Condividi. Se Readest non è installato, si apre il menu Condividi come prima',
  'Weekly automatic backup': 'Copia di sicurezza automatica ogni settimana',
  'A copy of your library in Documents › AO3 Covers › Backup, keeping the last 3': 'Una copia della libreria in Documenti › AO3 Covers › Backup, tenendo le ultime 3',
  'Check AO3 by itself when I open the app': 'Controlla AO3 da sola quando apro l’app',
  'If the last check was more than 3 days ago. Keep the app open while it checks': 'Se l’ultimo controllo è di più di 3 giorni fa. Tieni l’app aperta mentre controlla',
  'Tell me about new chapters even when the app is closed': 'Avvisami dei capitoli nuovi anche ad app chiusa',
  'Once a day Android looks at your unfinished fics on AO3 (slowly, without your account) and sends a notification':
    'Una volta al giorno Android guarda su AO3 le tue fanfic non complete (piano, senza il tuo account) e ti manda una notifica',
  'Notifications are off for AO3 Covers in Android settings, so I can\'t tell you about new chapters.':
    'Le notifiche di AO3 Covers sono spente nelle impostazioni di Android, quindi non posso avvisarti dei capitoli nuovi.',
  'Same design as the other parts of this series. To change it, tap “Change design”.': 'Stesso design delle altre parti di questa serie. Per cambiarlo, tocca “Cambia design”.',
  // foto da un link
  'Paste a photo or link': 'Incolla una foto o un link',
  'There\'s no photo or photo link to paste: long-press a photo and tap “Copy image” (or copy its link), then try again.':
    'Non c’è una foto o un link da incollare: tieni premuta una foto e tocca “Copia immagine” (o copia il suo link), poi riprova.',
  'Downloading the photo from the link…': 'Scarico la foto dal link…',
  'I couldn\'t find a photo at that link: open the photo itself and copy its link, or save it and use “Use my own photo”.':
    'Non trovo una foto a quel link: apri la foto da sola e copia il suo link, oppure salvala e usa “Usa una mia foto”.',
  'I couldn\'t download that photo (are you offline?).': 'Non sono riuscita a scaricare quella foto (sei offline?).',
  'This website doesn\'t let the browser download its photos: save the photo and use “Use my own photo” (the Android app can download it).':
    'Questo sito non lascia scaricare le sue foto dal browser: salva la foto e usa “Usa una mia foto” (l’app Android invece ci riesce).',
  // statistiche nel tempo
  'Reading over time': 'La lettura nel tempo', 'Days in a row': 'Giorni di fila', 'Reading days this month': 'Giorni di lettura questo mese',
  'Days to finish a fic (typical)': 'Giorni per finire una fanfic (di solito)', 'Words read, month by month': 'Parole lette, mese per mese',
  'Authors you finished most': 'Autori che hai finito di più',
  'These count from when this was added to the app: when you mark a fic Reading or Completed, or move the chapter you read up to.':
    'Si contano da quando c’è questa funzione nell’app: quando segni una fanfic “In lettura” o “Finita”, o sposti il capitolo a cui sei arrivata.',
  // ricerca foto e personalizzazioni della copertina
  'Same shoot': 'Stesso servizio', 'Show more photos': 'Mostra altre foto', 'Paste a photo': 'Incolla una foto',
  'Newest photos first. Use the buttons above to switch between photos from the same shoot, each member and the group. Scroll and tap the one you like.':
    'Prima le foto più recenti. Con i pulsanti qui sopra passi alle foto dello stesso servizio, di ogni membro e del gruppo. Scorri e tocca quella che ti piace.',
  'Photo pasted ✓': 'Foto incollata ✓',
  'There\'s no photo to paste: long-press a photo, tap “Copy image”, then try again.': 'Non c’è una foto da incollare: tieni premuta una foto, tocca “Copia immagine” e riprova.',
  'This browser doesn\'t let me read copied photos: save the photo and use “Use my own photo”.': 'Questo browser non mi lascia leggere le foto copiate: salva la foto e usa “Usa una mia foto”.',
  'Surprise me': 'Sorprendimi', 'Another random one': 'Un’altra a caso', 'Photo effect': 'Effetto foto',
  'Title size': 'Dimensione del titolo', 'Title letters': 'Lettere del titolo', 'Tap a design to see it big.': 'Tocca un modello per vederlo in grande.',
  'Original': 'Originale', 'Black & white': 'Bianco e nero', 'Soft': 'Morbido', 'Warm': 'Caldo', 'Cool': 'Freddo',
  'Vivid': 'Vivace', 'Vintage': 'Vintage', 'High contrast': 'Contrasto alto',
  'Small': 'Piccolo', 'Medium': 'Medio', 'Large': 'Grande', 'UPPERCASE': 'MAIUSCOLO', 'lowercase': 'minuscolo',
  'Typewriter': 'Macchina da scrivere', 'Bold': 'Deciso',
  // aspetto: tema, menu, statistiche
  'Theme: automatic': 'Tema: automatico', 'Theme: day': 'Tema: giorno', 'Theme: night': 'Tema: notte',
  'Library tools': 'Strumenti della libreria', 'Add to the library': 'Aggiungi alla libreria',
  "What the AO3 bookmark copied, or a fic's link": 'Quello che ha copiato il segnalibro di AO3, o il link di una fanfic',
  'Type or paste the AO3 address of a fic or series': 'Scrivi o incolla l’indirizzo AO3 di una fanfic o di una serie',
  'Or AO3 HTML files: they go in the library without making a cover': 'Anche file HTML di AO3: entrano in libreria senza fare la copertina',
  'Change status, lists or queue of many fics at once': 'Cambia stato, liste o coda di tante fanfic insieme',
  'The fics you see now, as text for a chat': 'Le fanfic che vedi ora, come testo per una chat',
  "Fics with these tags won't show": 'Le fanfic con questi tag non si vedranno',
  'The whole library, for Excel or Google Sheets': 'Tutta la libreria, per Excel o Fogli Google',
  'Random pick': 'A caso', 'Statuses': 'Stati', 'Ships you read most': 'Ship che leggi di più', 'Ratings': 'Rating',
  'Added in the last 12 months': 'Aggiunte negli ultimi 12 mesi', 'Tags you read most': 'Tag che leggi di più',
  'Tap a ship, a fandom or a tag to see those fics in the library.': 'Tocca una ship, un fandom o un tag per vedere quelle fanfic in libreria.',
  'Your library is empty: the stats appear when you add some fics.': 'La libreria è vuota: le statistiche compaiono quando aggiungi qualche fanfic.',
  'Select several': 'Seleziona più fanfic', 'Select all': 'Seleziona tutte', 'Select none': 'Deseleziona tutte',
  'Tap the fics you want to change.': 'Tocca le fanfic che vuoi modificare.',
  'Remove {n} fics from your library? Their status, rating and notes will be deleted.':
    'Togliere {n} fanfic dalla libreria? Stato, voto e note verranno cancellati.',
  'Your lists': 'Le tue liste', 'Lists': 'Liste', 'Rename list': 'Rinomina lista', 'Delete list': 'Elimina lista',
  'Make lists like “Favourites” or “To recommend”: a fic or a series can be in as many lists as you like.':
    'Crea liste come “Preferite” o “Da consigliare”: una fanfic o una serie può stare in quante liste vuoi.',
  'New name for the list “{name}”:': 'Nuovo nome per la lista “{name}”:',
  'Delete the list “{name}”? The fics in it stay in your library.': 'Eliminare la lista “{name}”? Le fanfic che contiene restano nella libreria.',
  // finestre di conferma
  'Name of the new list (for example “Favourites”):': 'Nome della nuova lista (per esempio “Preferite”):',
  'Merge the two into one? The more complete details are kept, with your status, stars and notes from both.':
    'Unire le due in una? Restano i dati più completi, con stato, stelle e note di entrambe.',
  'Remove “{title}” from your library? Your status, rating and notes for it will be deleted.':
    'Togliere “{title}” dalla libreria? Stato, voto e note di questa fanfic verranno cancellati.',
  'Merge “{a}” and “{b}” into one? The more complete details are kept, with your status, stars and notes from both.':
    'Unire “{a}” e “{b}” in una? Restano i dati più completi, con stato, stelle e note di entrambe.'
};

// Testi con numeri o nomi dentro
const PAT = [
  [/^Library \((\d+)\)$/, 'Libreria ($1)'],
  [/^Spreadsheet saved in Documents › AO3 Covers \((\d+) rows\)\.$/, 'Foglio di calcolo salvato in Documenti › AO3 Covers ($1 righe).'],
  [/^(\d+) selected$/, m => m[1] === '1' ? '1 selezionata' : `${m[1]} selezionate`],
  [/^Done: (\d+) updated\.$/, m => m[1] === '1' ? 'Fatto: 1 aggiornata.' : `Fatto: ${m[1]} aggiornate.`],
  [/^Removed (\d+)\.$/, m => m[1] === '1' ? 'Tolta 1.' : `Tolte ${m[1]}.`],
  [/^Reading (.+)…$/, 'Lettura di $1…'],
  [/^(.+) — series book with (\d+) parts$/, '$1 — libro-serie con $2 parti'],
  [/^from part (\d+)$/, 'dalla parte $1'],
  [/^\+ Add a second photo \((.+)\)$/, '+ Aggiungi una seconda foto ($1)'],
  [/^(\d+) of (\d+)$/, '$1 di $2'],
  [/^Photo (\d+)$/, 'Foto $1'],
  [/^Downloading images… (\d+)\/(\d+)$/, 'Scarico le immagini… $1/$2'],
  [/^Images added: (\d+)\.$/, 'Immagini aggiunte: $1.'],
  [/^Images added: (\d+) of (\d+) \(the others couldn't be downloaded, so they stay as links\)\.$/, 'Immagini aggiunte: $1 di $2 (le altre non si potevano scaricare, quindi restano come link).'],
  [/^Something went wrong: (.*)$/, m => 'Qualcosa è andato storto: ' + tr(m[1])],
  [/^(\d+) EPUBs? made\.$/, m => `${m[1]} EPUB ${m[1] === '1' ? 'creato' : 'creati'}.`],
  [/^(\d+) EPUBs? made, (\d+) updated straight away with the cover you chose last time\.$/, m => `${m[1]} EPUB ${m[1] === '1' ? 'creato' : 'creati'}, ${m[2]} ${m[2] === '1' ? 'aggiornato' : 'aggiornati'} subito con la copertina scelta l'ultima volta.`],
  [/^Couldn't save the backup: (.*)$/, 'Impossibile salvare il backup: $1'],
  [/^Restored (\d+) choices and (\d+) photos\.$/, 'Ripristinate $1 scelte e $2 foto.'],
  [/^Use this design for the next (\d+) fics too$/, 'Usa questo design anche per le prossime $1 fanfic'],
  [/^(.+): (This HTML doesn't look like an AO3 download\.|This file doesn't look like a valid EPUB\.|EPUB without an index \(content\.opf\)\.)$/, m => m[1] + ': ' + tr(m[2])],
  [/^([\d.,]+k) words$/, '$1 parole'], [/^(\d+) words$/, '$1 parole'],
  [/^(\d+)\/(\S+) ch\.$/, '$1/$2 cap.'],
  [/^read up to ch\. (\d+)$/, 'letta fino al cap. $1'],
  [/^(\d+) fics$/, '$1 fanfic'],
  [/^last update (\S+) \((.+)\)$/, m => `ultimo aggiornamento ${m[1]} (${tr(m[2])})`],
  [/^(\d+) days ago$/, '$1 giorni fa'], [/^(\d+) months ago$/, '$1 mesi fa'], [/^(\d+) years ago$/, '$1 anni fa'],
  [/^in the series book “(.+)”$/, 'nel libro-serie “$1”'],
  [/^Added in (\d+)$/, 'Aggiunte nel $1'],
  [/^by (.+)$/, 'di $1'],
  [/^part (\d+)$/, 'parte $1'],
  [/^(\d+)\/(\S+) chapters$/, '$1/$2 capitoli'],
  [/^updated (\S+)$/, 'aggiornata $1'],
  [/^of (\d+)$/, 'di $1'], [/^of (\d+) posted so far$/, 'di $1 pubblicati finora'], [/^of (\d+) posted \((\d+) planned\)$/, 'di $1 pubblicati ($2 previsti)'],
  [/^(\d) stars?$/, m => m[1] === '1' ? '1 stella' : `${m[1]} stelle`],
  [/^Fics in this series \((\d+)\)$/, 'Fanfic di questa serie ($1)'],
  [/^Series: (.+)$/, 'Serie: $1'],
  [/^(\d+) fics in one book$/, '$1 fanfic in un libro'],
  [/^Random pick from (.+)\.$/, m => `Scelta a caso da ${tr(m[1])}.`],
  [/^This might be the same fic as another one in your library: “(.+)”( by (.+))?\.$/, m => `Potrebbe essere la stessa fanfic di un'altra nella tua libreria: “${m[1]}”${m[3] ? ' di ' + m[3] : ''}.`],
  [/^Hiding fics tagged: (.+?)( \((\d+) hidden here\))?\.$/, m => `Nascondo le fanfic con: ${m[1]}${m[3] ? ` (${m[3]} nascoste qui)` : ''}.`],
  [/^List copied \((\d+) fics\): paste it in a chat\.$/, 'Lista copiata ($1 fanfic): incollala in una chat.'],
  [/^Spreadsheet saved to your downloads \((\d+) rows\)\. It opens in Excel, Google Sheets or Numbers\.$/, 'Foglio di calcolo salvato nei download ($1 righe). Si apre con Excel, Google Fogli o Numbers.'],
  [/^Adding (\d+) of (\d+)…$/, 'Aggiungo $1 di $2…'],
  [/^Added (\d+) books?( \((\d+) series\))?\.( Couldn't read: (.+)\.)?$/, m => `${m[1] === '1' ? 'Aggiunto 1 libro' : `Aggiunti ${m[1]} libri`}${m[3] ? ` (${m[3]} serie)` : ''}.${m[5] ? ` Impossibile leggere: ${m[5]}.` : ''}`],
  [/^(Added|Saved the link|Added from AO3): “(.+)”\.$/, m => `${{ Added: 'Aggiunta', 'Saved the link': 'Link salvato', 'Added from AO3': 'Aggiunta da AO3' }[m[1]]}: “${m[2]}”.`],
  [/^(.+) \(series, (\d+) fics\)$/, '$1 (serie, $2 fanfic)'],
  [/^Filters · (\d+)$/, 'Filtri · $1'],
  [/^Downloading from AO3… (\d+) of (\d+)$/, 'Scarico da AO3… $1 di $2']
];

let lang = 'en';
export const getLang = () => lang;

// Le traduzioni già fatte si ricordano: ridisegnando la libreria le stesse scritte tornano mille volte
const memo = new Map();
function trOne(s) {
  if (memo.has(s)) return memo.get(s);
  let r = null;
  if (Object.prototype.hasOwnProperty.call(IT, s)) r = IT[s];
  else for (const [re, rep] of PAT) {
    const m = s.match(re);
    if (m) { r = typeof rep === 'function' ? rep(m) : s.replace(re, rep); break; }
  }
  if (memo.size > 5000) memo.clear();
  memo.set(s, r);
  return r;
}
// Traduce un testo (in inglese resta com'è). I testi con " · " si traducono pezzo per pezzo.
export function tr(s) {
  if (lang !== 'it' || s == null) return s;
  s = String(s);
  const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
  const core = s.trim().replace(/\s+/g, ' ');
  if (!core) return s;
  let r = trOne(core);
  if (r == null && core.includes(' · ')) {
    const parts = core.split(' · ');
    const out = parts.map(p => trOne(p) ?? p);
    if (out.some((p, i) => p !== parts[i])) r = out.join(' · ');
  }
  return r == null ? s : lead + r + trail;
}
// Per i testi che non finiscono sullo schermo (finestre di conferma, foglio di calcolo…)
export const t = (s, vars) => {
  let out = tr(s);
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(v);
  return out;
};

/* ---------- traduzione della pagina ---------- */
const ATTRS = ['placeholder', 'title', 'aria-label'];
const SKIP = 'script,style,textarea,#guide,[translate="no"],[data-i18n]';
const skipped = el => !el || !!el.closest(SKIP);

// Solo per le prove (indirizzo con ?checkit): raccoglie le scritte rimaste senza traduzione italiana
const MISSING = /[?&]checkit\b/.test(location.search) ? (window.__missingIT = new Set()) : null;
const noteMissing = s => { if (MISSING && /[A-Za-z]{3,}/.test(s) && !Object.values(IT).includes(s.trim())) MISSING.add(s.trim()); };
function doText(n) {
  if (skipped(n.parentElement)) return;
  if (n.__tr !== undefined && n.data !== n.__tr) n.__en = undefined;   // l'app ha cambiato il testo
  const src = n.__en ?? n.data;
  const out = tr(src);
  if (out !== src) { n.__en = src; n.__tr = out; if (n.data !== out) n.data = out; }
  else if (MISSING) noteMissing(src);
}
function doEl(el) {
  // blocchi con grassetti dentro: si traduce tutto il blocco
  if (el.hasAttribute('data-i18n') && !el.closest('#guide,[translate="no"]')) {
    const key = el.__enHtml ?? el.innerHTML.replace(/\s+/g, ' ').trim();
    const out = lang === 'it' ? (IT[key] ?? key) : key;
    if (MISSING && lang === 'it' && !(key in IT)) MISSING.add('[block] ' + key.slice(0, 120));
    el.__enHtml = key;
    if (el.innerHTML !== out) el.innerHTML = out;
  }
  if (el.closest('script,style,#guide,[translate="no"]')) return;   // i campi di testo hanno segnaposti da tradurre
  el.__trA ??= {}; el.__enA ??= {};
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    if (el.__trA[a] !== undefined && v !== el.__trA[a]) el.__enA[a] = undefined;
    const src = el.__enA[a] ?? v, out = tr(src);
    if (out !== src) { el.__enA[a] = src; el.__trA[a] = out; if (v !== out) el.setAttribute(a, out); }
    else if (MISSING) noteMissing(src);
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
}
// Ritorno all'inglese: si rimettono i testi originali
function restore(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (n.__en !== undefined && n.data === n.__tr) n.data = n.__en; n.__en = n.__tr = undefined; continue; }
    if (n.__enHtml !== undefined) n.innerHTML = n.__enHtml;
    for (const a of ATTRS) if (n.__enA?.[a] !== undefined && n.getAttribute(a) === n.__trA[a]) n.setAttribute(a, n.__enA[a]);
    n.__enA = n.__trA = undefined;
  }
}

let observer = null;
const listeners = [];
export const onLangChange = fn => listeners.push(fn);
export function setLang(l) {
  lang = l === 'it' ? 'it' : 'en';
  try { localStorage.setItem('lang', lang); } catch { /* niente memoria */ }
  document.documentElement.lang = lang;
  if (lang === 'it') walk(document.body); else restore(document.body);
  for (const fn of listeners) fn(lang);
}
export function initI18n() {
  let l = null;
  try { l = localStorage.getItem('lang') || localStorage.getItem('guideLang'); } catch { /* niente memoria */ }
  l = l || ((navigator.language || '').toLowerCase().startsWith('it') ? 'it' : 'en');
  observer = new MutationObserver(muts => {
    if (lang !== 'it') return;
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doEl(m.target);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  setLang(l);
}
