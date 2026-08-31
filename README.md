# Lexio — English Vocabulary Trainer

A **spaced-repetition** vocabulary web app (like Memrise/Quizlet) built with plain
**HTML, CSS and vanilla JavaScript** — no framework, no build step, no server.
It runs directly on **GitHub Pages** and uses a **CSV file as its database**.

It ships with **900+ words** — the Upper-intermediate core plus a large **Advanced (C1–C2)**
set — based on **_English Vocabulary in Use_** (McCarthy & O'Dell, Cambridge) and the
Academic Word List, organised into topic sets.

---

## Features

- **Spaced repetition (SM-2 + learning steps).** Rate each card *Again / Hard / Good / Easy*;
  the app schedules the next review and resurfaces new/lapsed cards within the same session.
- **Local "login" (profiles).** Multiple named profiles per browser, each with its own progress.
- **Progress is remembered** in the browser (`localStorage`) — streaks, XP/levels, per-topic mastery.
- **Flashcards** (flip, pronunciation, keyboard shortcuts) and **multiple-choice Quiz** mode.
- **Browse** all words with search and status filters.
- **Progress dashboard** — daily goal ring, streaks, 30-day activity, mastery breakdown.
- **Text-to-speech pronunciation** (uses the browser's built-in speech engine).
- **Light / dark theme**, fully responsive (works on phones).
- **Excel-friendly data** — edit `data/vocabulary.csv` and import it in the app.

---

## Run it locally

**Option A — just open the file.** Double-click `index.html`.
The app falls back to the built-in dataset in `data/vocab-data.js` (the CSV can't be
`fetch`ed from `file://`, but everything else works).

**Option B — serve over HTTP** (recommended; matches GitHub Pages and loads the CSV):

```powershell
node tools/serve.mjs 8123
# then open http://localhost:8123
```

Any static server works (e.g. the VS Code **Live Server** extension).

---

## Deploy to GitHub Pages

1. Create a GitHub repository and put the **contents of this folder** in it
   (so `index.html` is at the repo root). Commit and push.
2. On GitHub: **Settings → Pages → Build and deployment → Source: _Deploy from a branch_**,
   pick your branch (e.g. `main`) and folder `/ (root)`, then **Save**.
3. Wait a minute, then open `https://<your-username>.github.io/<your-repo>/`.

All paths are relative, so it also works if the site lives in a sub-path (project pages).
The included `.nojekyll` file tells GitHub Pages to serve the files as-is.

---

## Edit the vocabulary in Excel

`data/vocabulary.csv` is the database. Open it in Excel (it's UTF-8 so phonetics display
correctly), edit or add rows, then **Save As → CSV UTF-8**.

Columns:

| Column       | Meaning                              | Example                                   |
| ------------ | ------------------------------------ | ----------------------------------------- |
| `id`         | unique id (any text)                 | `u36-drought`                             |
| `word`       | the headword / phrase (**required**) | `drought`                                 |
| `pos`        | part of speech                       | `noun`                                    |
| `ipa`        | phonetic spelling (British IPA)      | `/draʊt/`                                 |
| `definition` | learner-friendly meaning (**required**) | `a long period with little or no rain` |
| `example`    | example sentence                     | `The region is suffering a drought.`      |
| `unit`       | book unit number (optional)          | `36`                                      |
| `topic`      | topic / set name                     | `The weather`                             |
| `category`   | high-level group                     | `Topics`                                  |

Then in the app: **Settings → Import vocabulary (CSV)** and choose your file.
On the hosted site, replacing `data/vocabulary.csv` in the repo updates the default set for everyone.

> **Where the words come from:** the built-in set includes 900+ words — the Upper-intermediate
> core plus an Advanced C1–C2 set (grounded in the book's themes and the Academic Word List).
> Every entry has **British IPA** (generated with espeak-ng and lightly normalised), and the
> Advanced words are split into **frequency-ranked levels** (`Advanced 1` = most common/useful …
> `Advanced 8`), plus dedicated `Advanced Phrasal Verbs` and `Advanced Idioms` sets. To add more,
> just append rows to the CSV in the same nine columns and re-import.

### Keeping the data files in sync

`data/vocab-data.js` (core) and `data/vocab-advanced.js` (advanced) are the offline fallback and
the source of truth for the built-in set; `data/vocabulary.csv` is generated from them:

```powershell
node tools/build-csv.mjs        # rebuild vocabulary.csv from the JS data files
py tools/enrich_advanced.py     # (re)generate British IPA + Advanced levels, then run build-csv
```

The app always prefers the CSV when served over HTTP, and falls back to the JS files on `file://`.

---

## Privacy

There is no server and no account. Your profile and progress live **only in your browser**.
Use **Settings → Export my progress** to save a backup (JSON) or move to another device,
and **Import progress** to restore it.

---

## Project structure

```
index.html            App shell + script/style includes
css/styles.css        All styling (theme tokens, layout, components)
js/
  data.js             CSV loader/parser + dataset index
  storage.js          Profiles, settings and progress (localStorage)
  srs.js              Spaced-repetition scheduler (SM-2 + learning steps)
  app.js              Routing, views, study/quiz sessions, events
data/
  vocabulary.csv      The database (900+ words; edit in Excel)
  vocab-data.js       Built-in core dataset (offline fallback)
  vocab-advanced.js   Built-in advanced C1-C2 dataset (offline fallback)
tools/
  serve.mjs           Tiny local static server for testing
  build-csv.mjs       Regenerate vocabulary.csv from the JS data files
  enrich_advanced.py  Generate British IPA (espeak-ng) + frequency levels
  extract_advanced.py Extract text from the Advanced PDF (optional, needs pypdf)
  selftest.mjs        Logic smoke-test (node tools/selftest.mjs)
.nojekyll             Serve files as-is on GitHub Pages
```

## Keyboard shortcuts (during study)

- **Space / Enter** — show answer
- **1 / 2 / 3 / 4** — Again / Hard / Good / Easy (or pick a quiz option)
- **P** — play pronunciation
