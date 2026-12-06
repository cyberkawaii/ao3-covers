# AO3 Covers

**Covers and a reading library for your AO3 fanfiction, all on your phone.**

AO3 Covers turns fics downloaded from [Archive of Our Own](https://archiveofourown.org) into EPUBs with a cover, ready for [Readest](https://readest.com) and e-readers like the Xteink. It also keeps a library of everything you read, with all the AO3 tags.

- **Website (works on any phone, iPhone too):** https://cyberkawaii.github.io/ao3-covers/
- **Android app:** download the latest `AO3-Covers-….apk` from [Releases](https://github.com/cyberkawaii/ao3-covers/releases/latest)

The app is in English and Italian. The full guide is inside the app, in the **Guide** tab.

## What it does

**Covers**
- Open an AO3 HTML download (or an EPUB that needs a cover) and pick a photo.
- Photos of the ship's idols are found automatically on the K-pop wiki, newest first, including photos from the same shoot side by side. You can also use your own photo or paste one.
- 14 designs, colors, title fonts, photo effects, title size and case, or **Surprise me** for a random design.
- Preview of how it looks in Readest and on a grayscale e-ink screen.
- Merges the parts of a series into one book, and adds new parts to a series book you already made.

**Library**
- Every fic you open is saved with all its AO3 tags: status, your own lists, stars, chapter, private notes, queue.
- Search, tags, "Not complete" list, random pick, hide tags, select several, share a list, export a spreadsheet.
- Stats with charts: words read, statuses, ships, fandoms and tags you read most.

**Android app**
- Everything above, offline.
- **Share → AO3 Covers** from any AO3 page adds the fic or series with all its details.
- **Check AO3 for updates** finds new chapters of the fics that aren't complete.

## Privacy

Everything stays on your phone. Fic files and the library are never uploaded anywhere, and there is no account or server. The app only contacts:
- Wikipedia, Wikimedia Commons, the Fandom K-pop wiki and Fanlore, with the idols' names, to find photos;
- the sites hosting a fic's images, if you turn that option on;
- AO3, in the Android app only, to read the fics you share with it.

## For developers

- `app/`: the app itself, a PWA in plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server.
  - `app.js` (cover making), `library.js` (library), `stats.js`, `ao3check.js` (update check), `peek.js` (fic preview), `covers.js` (cover designs), `epub.js` (EPUB reading and writing), `photos.js` (photo search), `i18n.js` (Italian), `guide.html` (the guide, IT and EN).
  - `ao3parse.js` is the only place that reads AO3 pages: the Android app uses it and the bookmarklet embeds the same code.
- `android/`: the Android project, made with [Capacitor](https://capacitorjs.com). `app/native.js` connects the app to it.
- `.github/workflows/`: publishes `app/` to GitHub Pages and builds a signed APK on every push to `main`.
  - Release notes come from `.github/release-notes.md` (IT and EN): rewrite it with what's new before pushing a change to `main`. If it wasn't changed since the last release, the notes list the commit titles instead.
  - Before publishing, the APK is opened on an Android emulator (`.github/emulator/run.sh`): if it closes by itself, nothing is published.
  - Pushing to a `prova/...` branch runs a longer emulator test (`android-test.yml`): it fills the app with a big made-up library (`seed.mjs`) and checks the automatic backup.
- `tests/`: automatic checks with made-up data (EPUB building, covers, library, AO3 parsing with fake pages, missing Italian translations). Run `python tests/serve.py` and open http://localhost:8766/tests/. Not part of the website or the APK.

## Disclaimer

AO3 Covers is a fan-made tool. It is not affiliated with or endorsed by Archive of Our Own or the Organization for Transformative Works. Idol photos belong to their owners and are only shown and used on your own device.
