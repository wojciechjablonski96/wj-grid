# wj-grid #297: a documentation site

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#297](https://github.com/wojciechjablonski96/wj-grid/issues/297)
- **Builds on:** the API report (`projects/wj-grid/etc/wj-grid.api.md`), the demos on `/dev/patterns`, the Material 3 theme (#257)

Paths are relative to `client/`, unless they start with `docs/` or `.github/`. The site is `projects/wj-grid-docs/`, the examples are `projects/wj-grid-examples/`.

## Overview

All that explains `wj-grid` is a README of 826 lines and a page of demos inside a private app that only its developers can open. Somebody who meets the library cannot search it, see a feature work next to its code, or look up an input.

The site gives each feature a page: a short text, an example that runs, its code. Next to the guides is a reference of the API, made from the comments in the code. The pages are Markdown in this repository, and CI builds them with the grid.

## Goals

- A developer who knows Angular has a grid with their own data on the screen five minutes after opening the site.
- Each public feature has its place in a guide, with a live example. The code on the page is the code that runs.
- Each public export has a reference page that nobody writes by hand.
- A change that breaks an example, a link or the reference fails CI in the same PR.
- Changing a page needs an edit to one Markdown file (`.mdx`, as it holds the example).
- The site works at 360 px, with the keyboard, in light and dark, at 200 % text.

## Non-Goals

- Putting the site online. That goes with the open-source release (#298), which is paused. The site is built and read locally until then.
- Documentation of old versions (D6).
- Languages other than English. Only the example about language switches the grid to Italian.
- Release notes: the roadmap starts them with the first release (#298).
- An editor in the page to change an example.
- Comparisons with other grids, or text taken from them.
- Tests with screen readers (#638).

## Decisions

- **D1. Astro with Starlight makes the pages.** Starlight brings the sidebar, a search that runs in the browser with no service behind it, light and dark, and a layout for phones. What is left to write is content, colours and the first page.
  - It lives in `projects/wj-grid-docs/`, with its own `package.json` and lock file. The grid does not install it, and an update of Astro cannot touch them.
  - Tried on 2026-12-26 with Astro 7.5.3 and Starlight 0.43.4: a trial site builds in 9 s, search index included.
  - Astro 7 needs Node 22.23.4 or later. CI has Node 24. The README of the site says so.
- **D2. The examples are an Angular application of their own.** It is one more application of the workspace, built, linted and tested like the others. Each example is a standalone component behind a lazy route, with hash routing: `#/sort`.
  - An example is a folder with the files the client conventions ask for: `sort.ts`, `sort.html`, a `.scss` and a spec if it needs them. It shows one feature, in at most 80 lines without the spec, with invented people and shifts.
  - It uses plain HTML and Angular, as the grid itself does: no Material, no translation library, nothing of another app. The look is the neutral one of the grid; the page about the theme says how to load the Material 3 file.
  - A page shows an example in an `<iframe>` of the same origin, `loading="lazy"`. The styles of the site do not reach the grid, nor the other way round, and the site knows nothing about Angular.
  - The `Example` component of the site takes `name`, `title` and `height` in `rem`. The title names the frame. The height is given, so the page does not jump as frames load. It has a tab for the example, one for each of its files and one for the data they import (`data/people.ts`), so what a reader copies compiles, and a link that opens the example alone.
  - The component sets `data-theme` on the document in the frame, when it loads and when the reader changes theme. The stylesheet of the examples turns it into `color-scheme`, which the grid follows. An example opened alone follows the system.
- **D3. The code on a page is the file that runs.** The tabs import the files of the example as text at build time. There is no second copy.
- **D4. The reference is generated.** API Extractor makes the API report by hand today, with `npm run api:grid`. With a second configuration, `api-model.json`, it also writes its model, in the ignored `projects/wj-grid/temp/`. `scripts/api-pages.mjs` turns the model into one page per export, grouped by kind, in an ignored folder of the site.
  - The page of a component or directive starts with its selector and lists inputs, outputs and methods apart. Selector, public name and whether an input is required are read from the `ɵcmp` and `ɵdir` declarations: the property `rows` of `WjGridCard` is the input `wjGridCard`.
  - Protected members and those starting with `ɵ` get no entry: of 700 members, 511 are for readers.
  - The model does not hold default values. `scripts/api-model.mjs` reads them from the source, where they are the first argument of `input(…)` or `model(…)`, so nobody writes them twice. A constant is shown as its value.
  - The script fails on a public export or member without a comment, and on a `{@link}` of a published comment that leads nowhere. Today 34 comments are missing, and at least one link is broken. PR 3 writes them.
  - A type that is used but not exported is written as text, without a link.
- **D5. One place for each text.** A section of the README of the grid moves to its guide and leaves the README. What stays there is what the library is, the start in five minutes, its invariants and how to work on it, with a link to the guides.
  - Until the site is online, the README links to the sources of the pages in the repository.
  - The demos of `dev/patterns` use Material, translations and code of the app, and most show several features. They are written again as small examples, not moved. A demo leaves once its examples cover what its spec checks. `/dev/patterns` keeps one grid, to show it in the theme and the languages of the app.
  - This departs from the "Done when" of #297 and from the roadmap, which ask for demos on `/dev/patterns`. PR 1 changes the roadmap, ADR-0007 and the READMEs that name them.
- **D6. No versions yet.** The library is at 0.0.1 and nobody uses an older one. The site documents what is on the branch.
  - Versions start with the first release after 1.0 that breaks something. The site of the last 1.x tag is then built once and kept as static files under `/v1/`, with a link in the header. It needs no plugin, and nothing in the pages has to be ready for it now.
- **D7. One command joins the builds, here and in CI.**
  - `npm run build:docs` runs API Extractor on the built grid and writes the reference (from PR 3), builds the examples and the site, then checks the pages. The examples are built with a relative `base href` straight into `public/examples/` of the site, which git ignores, so the frame opens `examples/index.html#/<name>` on the origin of the site.
  - `npm run start:docs` does the same with the examples in watch mode and the server of Astro, on the one origin.
  - In CI the `frontend` job adds `npm ci` in the folder of the site, with its lock file in the key of the cache, and `build:docs` after `build:grid`. API Extractor runs there without `--local`, so an API report that was not updated fails too.
  - `scripts/check-docs.mjs` reads the built pages. It fails on a link or an anchor that leads nowhere, and on an example whose name has no folder. `scripts/examples.test.mjs` compares the routes with the folders, and counts the lines.
  - Both scripts live in `scripts/`, where formatting and `test:scripts` reach them. The ignored folders of the site go in `.gitignore`, `.prettierignore` and `.dockerignore`; the examples go in the sources of Sonar, the lock file in Dependabot.
  - One spec opens every example: it shows rows, logs no error, and axe finds nothing. An example that does something itself has a spec too. The pages of the site are looked at by hand, as listed under Checks.
- **D8. Nothing leaves the reader's browser.** No analytics, no fonts or scripts of other hosts, no cookies. Starlight keeps the theme in local storage.

## Structure

| Section | Pages | From the README of the grid |
| :-- | :-- | :-- |
| Start | what it is, install and first grid, theme, language | Usage |
| Columns | define, size, pin, move, group, choose | Usage |
| Rows | sort, filter and search, select, group, tree, details, full-width, pin, move, between grids, density and height, cards on a phone | Filters, Search, Select rows, Rows in groups, Rows in a tree, More under a row, A row that is one cell, Rows the user moves, Card layout |
| Cells | templates, wrap, a value once, spans, select, copy and paste, marks, menus, tooltips | A value once, A cell over several columns, Marking cells, A menu on cells and headers |
| Editing | edit, an editor of your own, check, undo, save together | Editing cells, Saying what is wrong, Undo, Saving changes together |
| Data | loading, empty and error, pages, rows and values that change, rows of a server, 100,000 rows, the grid from code (`WjGridApi`) | Rows that change, Values that change, Rows of a server |
| Beside the grid | search field, sort control, paginator, status bar, side panel | A status bar, A side panel |
| Out of the grid | CSV and Excel files, print, state to keep | Saving what is shown, Printing |
| Accessibility | keyboard, right to left, what is checked and what is not | Right to left |
| Reference | one page per export | |

A guide has the same parts in the same order: what it is for in a sentence or two, the example, how to turn it on, the options that matter, keyboard, limits, links to the reference.

"Install" says that the package is not published yet, and how to use the one built here, until #298.

The first page says what the grid is, shows one grid that does several things, and leads to "Start".

## Alternatives

- **ng-doc.** Made for Angular, supports version 22, and examples need no frame. It is a smaller project tied to the major version of Angular, so an update of Angular would wait for it. It is the second choice.
- **Angular components in Astro, by `@analogjs/astro-angular`.** No frames. It joins the two builds, needs settings of its own beside Starlight, and its work without zone.js was not verified.
- **Docusaurus.** Solid, with versions built in, but it brings React for whatever is not Markdown.
- **Storybook.** A catalogue of the states of components, weaker at guides to read.
- **A site written in Angular.** Sidebar, search, highlighting and phone layout would all be ours to keep.
- **`api-documenter` for the reference.** It writes one page per member, some 500, and does not know inputs from properties.

## Risks

| Risk | Mitigation |
| :-- | :-- |
| Starlight is below 1.0 and an update can break the site | own lock file; the pages stay Markdown, with one component of ours |
| Many frames on a page are slow | one or two examples per page, loaded when they come into view, one build that they share |
| A frame holds the keyboard or the scroll of the page | the grid has one Tab stop and lets Tab out; checked on the page, at 360 px too |
| CI takes longer on the one runner | the site took 9 s; the time of the examples is measured in PR 1 |
| The guides fall behind the code | the code on the page is what runs, the reference is generated; the review of a change to the API asks for its page |

## Pull requests

1. **PR 1:** the examples application, with its first three examples (first grid, sort, filter), their specs, Sonar and CI; the roadmap, ADR-0007 and the READMEs.
2. **PR 2:** the site: theme, first page, "Start", the `Example` component, `build:docs`, `start:docs`, the check of links, CI, Dependabot.
3. **PR 3:** the reference, with the comments, defaults and links that are missing.
4. **PR 4 to 7:** the guides, by section, with their examples; the demos and the parts of the README they replace go.
5. **PR 8:** accessibility, and the README as it stays. #297 closes with it.

## Checks

- Specs of the scripts: an input with another public name, a required one, an output, a member left out, a missing comment, a missing default, a broken link, an example without a folder.
- By hand, the site in Chromium at 360, 840 and 1280 px, light and dark, 200 % text, keyboard, axe on the pages.
- The start in five minutes, followed to the letter in an empty Angular application with the built package.
