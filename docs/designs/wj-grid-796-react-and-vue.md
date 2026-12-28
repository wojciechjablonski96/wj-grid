# wj-grid #796: the grid for React and Vue

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-28
- **Issue:** [#796](https://github.com/wojciechjablonski96/wj-grid/issues/796)
- **Builds on:** the layers and ports of the library ([#402](wj-grid-402-internal-architecture.md)), the model, logic, texts and export without Angular ([#797](https://github.com/wojciechjablonski96/wj-grid/issues/797)), the public API of `0.1.0` ([#788](wj-grid-788-public-api-review.md))
- **Trial:** [`docs/analysis/spikes/wj-grid-796-react/`](../analysis/spikes/wj-grid-796-react/README.md)

Paths are in `projects/wj-grid/src/` unless they start with `docs/` or `projects/`. Words used here:

- A _port_ is the interface through which a class of the grid gets what it needs from outside (#402).
- The _shared part_ is the source that all the versions use.
- The _engine_ is the code that builds the classes of the shared part and connects them. Today it is inside the component `WjGrid`.
- The _view_ is what the engine gives a component to draw: rows, columns, the active cell and so on.

## Overview

The grid is for Angular. It is to come to React and Vue too, after `1.0.0`, with the same behaviour, keyboard, accessibility and names, and without three grids to maintain.

The state and the gestures of the grid are already in plain classes that take what they need in the constructor (#402). What ties most of them to Angular is only its signals. The trial put small signals of its own in their place. React then ran the classes for columns, rows, sorting, focus and keys as they are: 64 files, 10,035 lines. Only some types needed a cast, because they name Angular's column or texts.

So the versions share everything but the drawing (D1), on signals that the build picks (D2), and each framework draws with its own templates (D3). One thing cannot wait for the versions: the name of the Angular package, which changes before `1.0.0` (D6).

The trial covers sorting and the keyboard in React. Vue was not tried.

## Goals

- What is shared, how it keeps its state and who draws are decided, with a trial behind them.
- What would break Angular apps later is done before `1.0.0`. That is only the name of the package.
- A bug in the behaviour is fixed once, for all the versions.
- The Angular grid keeps its speed, its size and its API, but for the name of the package.

## Non-Goals

- Building the React and Vue versions. Each gets its own design and issues after `1.0.0`.
- Other frameworks. Nothing here excludes them.
- Rendering on a server. The first React version is drawn in the browser only, and its design says how an app that renders on a server loads it.
- The documentation site for three frameworks. It is designed with the React version.

## Decisions

### The shared part

- **D1. Rules, state and gestures are shared; drawing is not.** Shared is everything in `core/`, `features/` and `grid/` but the components, directives and pipes, and the files of `core/angular/`. Counted on 2026-12-28, without specs:

  | What a file takes from Angular                                         | Files |  Lines | Shared        |
  | :--------------------------------------------------------------------- | ----: | -----: | :------------ |
  | Nothing                                                                |   175 | 15,021 | yes           |
  | Only signals                                                           |    83 | 11,077 | yes           |
  | Something else: `isDevMode`, render hooks, injection, their types      |    27 |  6,688 | yes, after D2 |
  | It is in `core/angular/`, the types and texts that name Angular (#797) |     9 |    410 | no            |
  | It is a component, a directive or a pipe                               |    23 |  5,717 | no            |

  Two kinds of behaviour are still in the last row, and move to plain classes before another framework draws them:
  - the engine, much of the 3,223 lines of `grid/wj-grid.ts`;
  - keys, closing and placement in the smaller components, such as the menu, the filter dialog, the filter cell and the paginator.

  Sharing only the rules would leave focus, selection, editing and dragging to be written three times. Those are the parts that took the most care, and where the versions would drift apart.

- **D2. Shared code takes its signals from one file, and the build picks which.** `core/signals.ts`, new, exports `signal`, `computed`, `linkedSignal`, `untracked`, `isSignal`, `isDevMode` and the types of signals. In the Angular package it only passes on those of `@angular/core`, so the templates track them as today, and the build has no new setting. The builds for React and Vue put a file of ours in its place, about 170 lines in the trial.
  - **The type files switch too.** Otherwise the types of the React package would import Angular. The trial replaced the whole package `@angular/core`, not one file. So before about 110 files get the new import, one small package is built this way, and neither its `.js` nor its `.d.ts` files may name `@angular/`.
  - **Our file needs two things more:** a way to subscribe, which the trial has, and a _batch_, which it has not. A batch lets writes that belong together, such as new rows and a new sort, notify once, so that nothing reads the state between them. Each grid notifies only its own component.
  - **Lint keeps it so.** `^@angular/` is forbidden in all shared files, not only in the four folders of the core that #797 covers.
  - Choosing the signals while the page runs was rejected: a page may have an Angular grid and a React grid together, and one choice cannot serve both.
  - The signals of `@angular/core` in every version were rejected: a React app would have to install Angular. A signals library was rejected too: the grid depends on nothing but Angular and `tslib` (`CLAUDE.md`), and the file is small.

- **D3. What else shared code takes from Angular comes from outside it.**

  | From Angular                                                 | Instead                                                            |
  | :----------------------------------------------------------- | :----------------------------------------------------------------- |
  | `effect`, `afterRenderEffect`, `afterNextRender`, `Injector` | a function of the port for each kind of moment, below              |
  | `DestroyRef`                                                 | `onDestroy(run)` on the port                                       |
  | `ElementRef`                                                 | the `HTMLElement`, or a function that returns it                   |
  | `ErrorHandler`                                               | a function on the port that reports an error                       |
  | `TemplateRef`                                                | a type parameter, as in `WjGridColumnBase`                         |
  | `inject()` in `wjGridRemoteRows()` and in two classes        | a plain class, and a thin Angular function around it               |
  | `WjGridColumn` and `WjGridIntl` as types                     | `WjGridColumnBase`, and an interface with the texts and the locale |
  | `RowExchanges`, one for all the grids of an app              | one object of the module; each package has its own                 |
  | the token by which a grid finds the grid around it           | context in React, `provide` in Vue; the engine is given the result |

  **Effects keep their moment, what they track, their clean-up and their order**, which some code depends on (`CODING_STANDARDS.md`). There are three kinds:
  1. On a change, before the draw: the layout switch records the row in view while the old rows are still drawn.
  2. On a change, after the draw: the focus and the rows of a server.
  3. Once, after the next draw, with its phases for writing and reading: the scroll position.

  The trial has only the second kind, for the focus. The first is the hardest in React, so the React version begins by trying it with the layout switch.

  **Building the shared part changes nothing outside it.** What does, such as listeners and connections, is in `attach()`, which returns its clean-up and can run again. React needs it: in `StrictMode` it builds a component twice, and stops and starts its effects.

- **D4. Each framework draws with its own templates.** The component of each framework reads the view from the engine, draws it, and passes the events on. In the trial that is 191 lines, for a few features; the Angular templates are 1,900 lines, and each framework gets its own form of them.
  - One renderer of ours for all was rejected. It would replace templates that work, and the cells the app draws would go in through portals, one for each cell.
  - The price is that roles and ARIA attributes are written three times. The contract tests (D8) keep them equal.
  - The styles are to be shared. Angular scopes the `.scss` files to each component when it builds, so they need another build for React and Vue. This was not tried.
  - **The Angular grid inside a custom element was rejected.** It would be the quick way. Size is not the problem: Angular is 31 kB of the 190 kB (gzipped) such an element takes. The problems are that cells, editors and row details would need a bridge that mounts a piece of the app in each cell, and that rows and columns would be properties of an element, without the types of the app's rows. Its users would also have to move when the real versions come.

### Packages

- **D5. One repository, one package for each framework, and the shared part in each of them.** The source of the shared part stays in `projects/wj-grid/src/`; `projects/wj-grid-react/` and `projects/wj-grid-vue/` take it from there when they are built. There is no package on npm for the shared part: its classes are not a public API, and every change of a port would need a release of all the packages together.
  - The cost: a page with grids of two frameworks loads the shared part twice, and those grids cannot exchange rows.
  - One package with `/react` and `/vue` entries was rejected. Angular, React and Vue would all have to be optional peer dependencies, so npm would no longer say when the one an app needs is missing.
  - Version numbers are decided with the React version. The preference is `0.x` for a new version until it is stable, not the number of the Angular package. Two limits are known: release-please counts only commits that touch the folder of a package, so a fix of the shared part has to reach the other changelogs too; and tags need the name of the package in them once there are two.

- **D6. The Angular package becomes `@wojciechjablonski/grid-angular`, before `1.0.0`.** Beside it come `@wojciechjablonski/grid-react` and `@wojciechjablonski/grid-vue`. The plain name would tell a React developer to install the Angular grid. The package has been on npm for days and its only known user is an app of the author, so the change costs least now.
  - `@wojciechjablonski/grid` stays on npm, with a deprecation message that gives the new name. It is not used again for something else.
  - An app changes its dependency, its imports and the path of the theme file. `<wj-grid>`, `WjGrid` and `--wj-grid-*` stay. In this repository, the folder and the Angular project `wj-grid`, `dist/wj-grid`, the tags, the old designs and the changelog stay too.
  - npm lets a workflow publish only a package that exists, so the order matters:
    1. The rename is merged as `feat!`. release-please opens the release pull request, and nobody merges it yet.
    2. The owner publishes the current version by hand under the new name, and gives the workflow the right to publish it (`docs/releasing.md`).
    3. The owner merges the release pull request within two days, before that right expires.
    4. The owner deprecates the old name.
  - The old name is in about 170 files. Two places go wrong without an error: the lint rule against importing the package itself in `projects/wj-grid/eslint.config.js`, and the import line that `scripts/api-pages.mjs` writes on every reference page. In `ci.yml`, the pattern `wojciechjablonski-grid-*.tgz` would later match three packages.

### The public API

- **D7. One idea has the same name in every framework, in the form that framework uses.** This is the direction; the design of each version settles the details.

  | In Angular                                | In React                                          | In Vue                                       |
  | :---------------------------------------- | :------------------------------------------------ | :------------------------------------------- |
  | input `rows`                              | prop `rows`                                       | prop `rows`                                  |
  | `[(sort)]`                                | props `sort` and `onSortChange`                   | `v-model:sort`                               |
  | output `cellsChange`                      | prop `onCellsChange`                              | event `cells-change`                         |
  | `cell`, a `TemplateRef`                   | `cell`, a function that returns a node            | `cell`, a function; slots are open           |
  | a component inside `<wj-grid>`            | the same component as a child                     | the same component in the default slot       |
  | `apiReady`, `WjGridApi`                   | a `ref`                                           | a template `ref`                             |
  | a signal the app reads, such as `canUndo` | a hook that draws again when it changes           | a `Ref`                                      |
  | `WjGridIntl`                              | a provider component                              | `provide` and `inject`                       |
  | `wjGridRemoteRows()`, `wjGridDraft()`     | hooks `useWjGridRemoteRows()`, `useWjGridDraft()` | composables with the same names as the hooks |
  - **Shared public types** are those of `core/model/`, `core/i18n/` and `core/export/`, with the functions beside them, and `wjGridChangeRows` with its type. Each package exports them under the same name.
  - **Not shared** are the types with a template or a signal in them: those of `core/angular/`, `WjGridDraft` and its options, and the three template contexts of `core/model/` that have `$implicit`, a convention of Angular. `WjGridColumn` is a type of each package, made from the shared `WjGridColumnBase`. In the trial that was one line.
  - Two things are in the wrong file for this: those three contexts belong in `core/angular/`, and `WjGridDensity` in `core/model/`. They can move at any time, because the package exports them under the same names. So nothing in the types has to change before `1.0.0`.
  - **Functions of the app that read state** are the open point. Today the grid follows the signals read in `params` and in some functions of a column. State in React is not a signal, and a `ref` of Vue is not one of ours. In React, such a function is asked again after the app renders; in Vue, it needs a link to Vue's reactivity. The comments on the shared types then say what holds in every framework.
  - **A prop such as `sort` belongs to the app when it is given**, and to the grid when it is not. The trial checked the first, also with an app that refuses the change. After each render of the component the state is what the props say, so an answer that comes late is only a later render.
  - The trial found a fault in this. The grid announces a new sort when it writes it, so a refused sort is still announced to users of a screen reader. In a version with such props the announcement has to wait for the render, and say what is drawn.

### Tests and order

- **D8. Two sets of tests hold the versions together.**
  - **The specs of the shared part run on both kinds of signals.** In the trial 104 of the 200 spec files, 1,541 tests, passed on our own signals. Most of those test pure logic: at most 28 files test code that uses signals. The other 96 were not run, because they need more of Angular, and the specs of columns, rows and sorting are among them. So those are freed from `TestBed` first, and take their signals from `core/signals.ts` too.
  - **Contract tests run in the browser against each version.** They see only the DOM, and check roles, focus, keys and results, so the tests are the same for all. The page they open is written once for each framework. The checks of the trial are the first of them. A feature of a version is done when its contract tests pass.

- **D9. React first, then Vue.** React is the harder one: it has no signals, may draw before the engine has the newest rows, and runs effects twice in `StrictMode`. We expect that an engine that serves React and Angular needs little more for Vue; a small trial says so when Vue starts. The other order would find the problems late.
  - The trial found one such problem. React drew once with the old rows, and the grid moved the focus before the new ones were there. The rule: the engine touches the focus only after a render of its current state.

## What comes next

| Step                                                                                                                                 | When                                | Done when                                                                                                  |
| :----------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| 1. Rename the Angular package (D6)                                                                                                   | before `1.0.0`, when the owner says | the new name is on npm and the old one points to it                                                        |
| 2. `core/signals.ts`, the ports of D3, lint, and the specs of columns, rows and sorting without `TestBed`                            | after `1.0.0`                       | lint finds no Angular in shared files; our own signals are in the repository and CI runs the specs on both |
| 3. The engine leaves `grid/wj-grid.ts`, with a design of its own: its interface, what stays in the component, the first part to move | after step 2                        | the engine is built and tested without `TestBed`                                                           |
| 4. The React version, with a design of its own: the layout switch and the styles are tried first                                     | after step 3                        | its contract tests pass                                                                                    |
| 5. The Vue version, after a small trial                                                                                              | after React                         | its contract tests pass                                                                                    |

Steps 2 and 3 change nothing for Angular apps: the report of the public API stays the same, and the benchmark stays in its budgets ([#271](https://github.com/wojciechjablonski96/wj-grid/issues/271)).

## Risks

| Risk                                                                                                                                            | What we do                                                                                                                                                    |
| :---------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Our signals behave differently from Angular's in a case no spec covers                                                                          | The specs run on both (D8). A difference found later gets a spec first                                                                                        |
| Our signals are slow with many rows or many grids on a page. After a write, the next read of a computed value checks every signal it depends on | Not measured at scale. Step 4 runs the benchmark's data early; the file can be replaced without touching the rest                                             |
| The first kind of effect (D3) has no good place in React                                                                                        | It is tried before anything else is built on it                                                                                                               |
| The styles do not work outside Angular as they are: `:host` and `ng-deep` appear in 19 files                                                    | Tried at the start of step 4                                                                                                                                  |
| React can interrupt a render (`startTransition`) or suspend it (`Suspense`); neither was tried                                                  | What the engine writes reaches React through `useSyncExternalStore`, which is made for this. New props inside a transition are the case to test               |
| Moving the engine out of `WjGrid` breaks something in Angular                                                                                   | Small changes, with the existing specs and benchmark                                                                                                          |
| Three versions are too much work for one maintainer                                                                                             | Vue starts only when React has the features of `1.0.0`. Steps 2 and 3 are useful even if only Angular exists, because they make the largest component smaller |

## Alternatives considered

- **Rewrite the shared part as plain functions without signals.** Each framework would keep the state itself. It would mean rewriting the 18,000 lines that use signals today and work, and each version would need its own code to decide when to work out each value again.
- **A separate repository for each framework.** Every change of the shared part would need a release and three pull requests.
- **Vue on its own reactivity, through `core/signals.ts`.** Possible, since the file can be replaced. It is decided with the trial at the start of step 5.
