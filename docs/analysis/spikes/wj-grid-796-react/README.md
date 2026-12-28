# Spike: the grid in React (#796)

The trial behind [the design for React and Vue](../../../designs/wj-grid-796-react-and-vue.md): a
React grid of 10,000 rows with sorting and the keyboard, on the classes the Angular grid uses, which
are not changed or copied. It is a trial, not the start of the React version: it has no editing, no
gestures of the pointer, no pinned columns and not the styles of the grid.

| File              | What it is                                                                                      |
| :---------------- | :---------------------------------------------------------------------------------------------- |
| `signals.ts`      | small signals: `signal`, `computed`, `linkedSignal`, `untracked`, and `onWrite` for a framework |
| `angular-core.ts` | what the classes import from `@angular/core`; the build puts it in its place                    |
| `grid-engine.ts`  | builds the classes and connects them, as `grid/wj-grid.ts` does; knows nothing of React         |
| `wj-grid.tsx`     | the React component: draws, passes the events on                                                |
| `page.tsx`        | an app with the grid in `StrictMode`                                                            |
| `trial.mjs`       | builds it, tries it in Chromium, measures                                                       |
| `specs.mjs`       | runs the library's specs that need no Angular on `signals.ts` (with `vitest.config.mts`)        |

## Run

From the root of the repository, after `npm ci`. React goes in a folder outside it:

```sh
npm install --prefix <folder> react@19 react-dom@19
node docs/analysis/spikes/wj-grid-796-react/trial.mjs <folder>/node_modules
node docs/analysis/spikes/wj-grid-796-react/specs.mjs
```

## Result (Playwright's Chromium, React 19.3, Windows 11, 2026-12-28)

**Behaviour.** 20 checks, each in the development build (where `StrictMode` runs effects twice) and
in the production one, all pass: one Tab stop; arrows, Home, End, Page keys, Ctrl+Home and Ctrl+End; Enter
and Shift+Enter sort, and the sort is announced; Enter, Tab and Escape in a cell with buttons;
focus stays on a row scrolled out of view, follows its row when the rows change, and stays at its place when the row
goes; an app that refuses a sort keeps its own.

**Specs of the library.** 104 of the 200 spec files need nothing else of Angular. All pass on
`signals.ts`: 1,541 tests, those of `GridFocus` among them.

**Measures.**

|                                                                |                             |
| :------------------------------------------------------------- | --------------------------: |
| Files of the library in use, unchanged                         |           64 (10,035 lines) |
| Written for the trial: signals and stand-in, engine, component | 173 + 17, 329 and 191 lines |
| Size without React, minified and gzipped                       |                     31.8 kB |
| Rows React draws when the focus moves by one row               |                           2 |
| Time per frame, scrolling 50 px a frame: median, 95 %, worst   |         16.6, 17.8, 18.6 ms |

**The Angular grid in a custom element, for comparison.** Built with `ng build` in production mode
from a temporary entry file that calls `createApplication()` and `createComponent()`, gzipped with
`gzip -9`: 190 kB with the whole grid, 31 kB with an empty component in its place. The grid of the trial has a
few features only, so its 31.8 kB cannot be compared with the 190 kB.

## What it found

1. **A render can show an older state than the one the grid has.** When the app gives new rows, React draws once
   with the old view, then the rows go in and it draws again. `GridFocus.sync()` after the first
   draw looked for a row that was not there yet, and the focus went to the header. It has to
   run only when what is drawn is the current view (`GridEngine.rendered`).
2. **The sort is written, then offered.** `GridSorting` reads the sort right after writing it, to
   announce it. With a `sort` prop the grid writes its own copy, calls `onSortChange`, and takes the
   prop again after the next render. A refusal is undone, but the announcement was already made.
3. **Seven imports are in the way of the types**, in five files: `TemplateRef` in the
   columns, the groups and the editors of `core/angular/`, `Injectable`, `LOCALE_ID` and `inject` in
   `core/angular/wj-grid-intl.ts`, `Injector` in `core/contracts/focus-port.ts`. `ColumnModel`,
   `RowModel` and `GridSorting` name the column and the texts of Angular where they only need what is in
   `core/model/`. The code runs all the same.

## Not tried

Vue. `startTransition` and `Suspense` around the grid. Rendering on a server. The styles, which Angular scopes to each
component today. Signals with a value for each cell of a large grid, where their cost would show.
