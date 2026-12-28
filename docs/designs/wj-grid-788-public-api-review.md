# wj-grid #788: review of the public API before 1.0

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-28
- **Issue:** [#788](https://github.com/wojciechjablonski96/wj-grid/issues/788)
- **Builds on:** the API report (`projects/wj-grid/etc/wj-grid.api.md`), the reference made from it (#297, D4), column presets (#307)

Paths are in `projects/wj-grid/` unless they start with `docs/`, `scripts/` or `projects/`. `(#297, D4)` is decision D4 of the design of issue #297. A _companion_ is a component placed beside the grid, such as the paginator.

## Overview

After 1.0 a change that breaks an app needs a new major version. So this is the time to look at everything an app can hold on to, and to change what we would regret.

The review of the 89 exports finds a sound surface with two faults:

- **It shows too much.** The published types have 167 `protected` members that only the templates of the grid use. They bring 32 internal classes with them, and are 45 of the 67 entries without documentation in the API report. They leave the published types (D2).
- **Some names do not follow the others.** Seventeen change now, together, in `0.1.0` (D4).

Every export stays, two of them with another name. What is a promise and what is not, also for CSS, texts and saved state, is written on a page of the docs (D7, D8).

## Goals

- Each export has a decision: keep, rename or make internal.
- The published types and the API report have only what an app may use, and what Angular needs. All that is for apps is documented, and CI keeps it so.
- One idea has one name.
- All the breaking changes are in one version, `0.1.0`, and its changelog says what to write instead.
- An app developer can read what may change in a minor version and what cannot.

## Non-Goals

- New features. Those before 1.0 have their own issues (#785, #786, #787).
- Which versions of Angular are supported (#298) and which browsers (#789). What it means to drop one is in D7.
- Releasing `0.1.0` or `1.0.0`. Each release waits for the owner's word (`CLAUDE.md`).
- Changes in the apps that use the package. They go in their repositories when they take `0.1.0`.

## Decisions

### What is public

- **D1. All 89 exports stay public.** Each is something an app calls or places, or a type that one of those takes or gives. An app must be able to name such a type, to write a method or a field with it. `withRowChanges` and `WjGridOption` get another name (D4); the other 87 keep theirs.

  | Exports                                                                                                                                                                                                                                                                                  | Count | Decision                                                                                                                       |
  | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----: | :----------------------------------------------------------------------------------------------------------------------------- |
  | **Components:** `WjGrid`, `WjGridPaginator`, `WjGridQuickFilter`, `WjGridSidePanel`, `WjGridSortControl`, `WjGridStatusBar`                                                                                                                                                              |     6 | keep; `protected` members internal (D2), five inputs of `WjGrid` renamed (D4)                                                  |
  | **Template directives:** `WjGridCard`, `WjGridRowDetail`, `WjGridFullWidthRow`, `WjGridRowGroupLabel`                                                                                                                                                                                    |     4 | keep; `template` internal (D2)                                                                                                 |
  | **Contexts of the templates:** `WjGridCardContext`, `WjGridRowDetailContext`, `WjGridFullWidthRowContext`, `WjGridRowGroupLabelContext`, `WjGridCellContext`, `WjGridColumnGroupLabelContext`, `WjGridEditorContext`                                                                     |     7 | keep; `WjGridColumnGroupLabelContext.open` renamed (D4)                                                                        |
  | **Columns and groups of columns:** `WjGridColumn`, `WjGridColumnType`, `WjGridColumnGroup`, `WjGridShowWhen`, `WjGridAlign`, `WjGridPin`, `WjGridAggregate`, `WjGridClass`, `WjGridFilterValue`, `WjGridEditor`                                                                          |    10 | keep; `WjGridColumnGroup.initiallyOpen` and a value of `WjGridEditor` renamed (D4), `WjGridClass` takes a `readonly` list (D5) |
  | **An option of an editor:** `WjGridOption`                                                                                                                                                                                                                                               |     1 | **rename** to `WjGridEditorOption` (D4)                                                                                        |
  | **Values of inputs and signals:** `WjGridDensity`, `WjGridLayout`, `WjGridRowSelection`, `WjGridSelectAllRows`, `WjGridTreeSelection`, `WjGridLazyChildren`, `WjGridRowExchange`, `WjGridCellMenu`, `WjGridCellMenuContext`, `WjGridHeaderMenu`, `WjGridMenuItem`, `WjGridPaginatorMode` |    12 | keep; `WjGridLazyChildren.toLoad` and a value of `WjGridPaginatorMode` renamed (D4)                                            |
  | **Sort and filters:** `WjGridSortKey`, `WjGridSortDirection`, `WjGridFilters`, `WjGridColumnFilter`, `WjGridConditionFilter`, `WjGridValueFilter`, `WjGridFilterCondition`, `WjGridFilterOperator`, `WjGridOrderOperator`, `WjGridTextOperator`                                          |    10 | keep                                                                                                                           |
  | **Commands and saved state:** `WjGridApi`, `WjGridState`                                                                                                                                                                                                                                 |     2 | keep                                                                                                                           |
  | **What the outputs give:** `WjGridCellRange`, `WjGridCellChange`, `WjGridCellsChange`, `WjGridRowEditEnd`, `WjGridRowsMove`, `WjGridRowsReceive`                                                                                                                                         |     6 | keep                                                                                                                           |
  | **Rows of the app:** `wjGridMoveRows`, `wjGridDraft`, `WjGridDraft`, `WjGridDraftOptions`, `WjGridRowChanges`                                                                                                                                                                            |     5 | keep                                                                                                                           |
  | **Rows added, updated and removed:** `withRowChanges`                                                                                                                                                                                                                                    |     1 | **rename** to `wjGridChangeRows` (D4)                                                                                          |
  | **Rows of a server:** `wjGridRemoteRows`, `WjGridRemoteRows`, `WjGridRemoteOptions`, `WjGridRemoteStatus`, `WjGridRowsRequest`, `WjGridRowsPage`, `WjGridSubscribable`                                                                                                                   |     7 | keep; three fields renamed (D4)                                                                                                |
  | **Files and print:** `wjGridCsv`, `wjGridXlsx`, `wjGridPrint`, `wjGridDownload`, `WjGridCsvOptions`, `WjGridXlsxOptions`, `WjGridPrintOptions`, `WjGridTable`, `WjGridTableOptions`, `WjGridTableColumn`, `WjGridTableRow`, `WjGridTableCell`                                            |    12 | keep; `WjGridPrintOptions.isLandscape` and `WjGridTableOptions.columns` renamed (D4)                                           |
  | **Texts:** `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT`, `WjGridTexts`, `WjGridTextSet`, `WjGridSortedKey`                                                                                                                                                                                   |     6 | keep                                                                                                                           |

- **D2. `protected` is for the templates of the grid, not for apps.** Every `protected` member of an exported class gets `@internal` in its comment, and `stripInternal` in `tsconfig.lib.json` leaves it out of the published types. The code that runs is the same.
  - The four template directives also lose `template`, the reference the grid reads. `ngTemplateContextGuard` stays: the compiler of the app needs it.
  - `ngOnInit`, `ngOnChanges` and `ngOnDestroy` stay in the types, as `implements OnInit` does not compile without them. They are for Angular to call.
  - TypeScript writes only the names of `private` members, without their types. They stay, and the reference already leaves them out (#297, D4).
  - Tried on 2026-12-28, on the whole package:

    |                                    |  Before |                                       After |
    | :--------------------------------- | ------: | ------------------------------------------: |
    | Published types, bytes             | 389 169 |                                     149 437 |
    | Published types, lines             |    8001 |                                        2988 |
    | Classes in them                    |      43 |                       11, the exported ones |
    | `(undocumented)` in the API report |      67 | 22, all made by Angular (`ɵcmp`, `ɵfac`, …) |

    The examples, with strict templates, build against the result, also without `template` in the directives.

  - An app that uses one of these members stops compiling. A subclass of the app that declares a member with the same name replaces the one of the grid, and no error says so. Extending the components is not supported (D7).

- **D3. CI fails when something internal shows again, and compiles an app against the package.** Nobody will notice a missing `@internal` in a review. And a wrong one, on a method that apps call, would pass today: `tsconfig.json` points the examples at the source, where `@internal` members are still there.
  - The rule `ae-forgotten-export` of API Extractor goes from off to error, with `addToApiReportFile: false`: a public member with a type that is not exported fails `npm run api:check`. In the trial there is none.
  - `scripts/api-report.test.mjs`, new, reads the committed report. It fails on a `protected` member, and on an `(undocumented)` entry whose name does not start with `ɵ`. It also fails when a class has no member for one of its inputs or outputs: when `@internal` hides an input, Angular still binds it, but no longer checks its type in the templates of apps, and no build fails (seen while implementing it, #793). `api:check` already fails when the committed report is not that of the code. `scripts/api-pages.mjs` already stops at a member without a comment, but leaves out the `protected` ones; that filter is no longer needed.
  - `projects/wj-grid-examples/tsconfig.package.json`, new, points `@wojciechjablonski/grid` at `dist/wj-grid`, and the `production` build of the examples uses it. `build:docs` already needs `build:grid` before it, in CI and in `docs/development.md`; `build:examples` by itself now needs it too. Development and the specs of the examples keep the source.

### Names

- **D4. Seventeen names change, in `0.1.0`, without the old ones beside them.** The package has been on npm for days, and its only known user is an app of the author, which reads three of these names: `page`, `size` and `'load-more'`. Old names kept for a while would cost more than they save.

  | Now                                    | From 0.1.0               | Why                                                                                     |
  | :------------------------------------- | :----------------------- | :-------------------------------------------------------------------------------------- |
  | `withRowChanges`                       | `wjGridChangeRows`       | the only function without the prefix; it is the pair of `wjGridMoveRows`                |
  | `WjGridOption`                         | `WjGridEditorOption`     | it reads as an option of the grid, and is an option of an editor                        |
  | `WjGridRowsRequest.page`               | `pageIndex`              | the paginator says `pageIndex`; the name also says that it starts from 0                |
  | `WjGridRowsRequest.size`               | `pageSize`               | the paginator and `WjGridRemoteOptions` say `pageSize`                                  |
  | `WjGridRemoteRows.failure`             | `error`                  | it is there while `status` is `'error'`, and the `resource` of Angular says `error` too |
  | input `rowGroupsOpen`                  | `rowGroupsOpenByDefault` | next to the model `openRowGroups` only the order of the words differs                   |
  | input `rowsOpen`                       | `rowsOpenByDefault`      | the same, next to `openRows`                                                            |
  | `WjGridColumnGroup.initiallyOpen`      | `openByDefault`          | one word for one idea, with the two above                                               |
  | input `filterRow`                      | `showFilterRow`          | next to `rowFilter` only the order of the words differs                                 |
  | input `cellChanged`                    | `isCellChanged`          | next to the output `cellsChange` it reads as an event, and is a question                |
  | input `fullWidthRow`                   | `isFullWidthRow`         | a question, as `hasRowDetail` is                                                        |
  | `WjGridLazyChildren.toLoad`            | `hasMore`                | a question; next to `load` it reads as a command                                        |
  | `WjGridTableOptions.columns`           | `columnIds`              | it holds ids, as `WjGridCellRange.columnIds` does; `WjGridTable.columns` holds columns  |
  | `WjGridColumnGroupLabelContext.open`   | `isOpen`                 | the rule for booleans, below                                                            |
  | `WjGridPrintOptions.isLandscape`       | `landscape`              | the rule for booleans, below                                                            |
  | `'load-more'` of `WjGridPaginatorMode` | `'loadMore'`             | the other values are written so: `'notEquals'`, `'atLeast'`                             |
  | `'large-text'` of `WjGridEditor`       | `'largeText'`            | the same                                                                                |
  - **Why "by default" and not "initially".** The three values are read while the grid runs. They hold for every group and row that has no entry in the model, also for one that comes later. `initialState` is read once, and keeps its name.
  - **The rule for booleans** goes in `CODING_STANDARDS.md`, which today asks for a question everywhere: "Inside the library a boolean reads as a question: `is…`, `has…`, `can…`, `should…`. In the public API:
    - what the app sets has no `is`: `sortable`, `disabled`, `landscape`. This holds also when it takes `true` or a function, as `editable` does;
    - what the grid tells reads as a question: `isOpen`, `isRtl`, `canUndo`;
    - what is only a function that answers yes or no reads as a question: `hasRowDetail`, `isCellChanged`. `rowFilter` has the usual word for such a function."
  - Values made of two words are in camel case. This goes in `CODING_STANDARDS.md` too.
  - `page` and `size` came from the server of the first app that used the grid (#283, D1). They fit that server, not the rest of this package.
  - **The compiler does not find every use in an app.** The changelog and the page of D9 name these:
    - A request sent whole to a server, as in `http.post(url, request)`: the server gets the new field names.
    - `let-open="open"` in the template of a label: write `let-open="isOpen"`. The old one gives `undefined`.
    - `rowsOpen`, `rowGroupsOpen` and `filterRow` written as attributes, without brackets: Angular ignores an attribute it does not know.

- **D5. `WjGridClass` takes `readonly string[]`.** Everything else the grid receives is `readonly`; here an app with a constant list had to copy it. Two things stop compiling: adding to a list of that type, and passing one to code that asks for a `string[]`.

- **D6. These were weighed, and stay as they are.**
  - `selectedKeys` is `readonly unknown[]`, though a `rowId` is a string or a number: without `rowId` the key is the row object.
  - `for` of the companions is an `object`. A feature cannot name `WjGrid` (#269, D2), and the companion warns in dev mode when it gets something else.
  - `wjGridCsv` gives a `Blob` and `wjGridXlsx` a promise of one, since compression is asynchronous in the browser. `await` works on both.
  - `WjGridHeaderMenu` gets a column id and `WjGridCellMenu` an object. A second argument can come later without breaking anything.
  - The input `selectAllRows` says which rows "select all" means, and `selectAll()` of the API does it.
  - Texts say Left and Right (`menuPinLeft`), the API says `start` and `end`. The words are for people, who see a side; the grid picks them by direction.
  - Texts that begin with `group` are about groups of columns, those with `rowGroup` about groups of rows; `groupBy` is the one exception. Only who writes a language reads these keys. Where their TSDoc says just "a group", PR 2 makes it say which.
  - `WjGridColumnGroup.parent` holds the id of a group, as `group` of a column does. `WjGridRowsMove.parent` is a row, as rows are what that object is about.
  - `undo` turns the history on, and `undo()` of the API takes a change back: an input and a method are never met in the same place. `cellSelection` is a boolean while `rowSelection` is a word; it can take words later and still take `true`.
  - `WjGridSortedKey` has the header and the direction in words, for an announcement; `WjGridSortKey` has a column id.
  - **No default changes**, and all are part of the promise. Two look odd together and are kept: groups of rows start open, so that grouping hides no row the user was looking at, while rows of a tree start closed, as a tree may be deep.
  - **No `columnDefaults`.** The author's app has three real uses, and neither of the cases that would bring it back (#307, Future Improvements) shows in them: the grid itself does not need to know which values are defaults, and mapping the columns has not been awkward. It would be a new optional input, so it can come after 1.0.

### The promise

- **D7. What an app can rely on.** From 1.0, a change to what is promised that can break correct code is made only in a major version. The exceptions are the three additions below.

  | Promise                                                                                                                                   | Not a promise                                                                                                    |
  | :---------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
  | The exports in the reference: names, types, defaults and what they are documented to do                                                   | Anything whose name starts with `ɵ`, `private` members, `ngOnInit` and the like, imports from inside the package |
  | Selectors, inputs, outputs, and the slots `wjGridError`, `wjGridLoading` and `wjGridEmpty`                                                | Extending the classes, or making one with `new`                                                                  |
  | The names of the CSS properties on the page about the theme and what each is for, `theme/material`, and the cascade layer `wj-grid`       | The colours and sizes they have by default, to the pixel; CSS properties that end in `-internal`                 |
  | The classes `top-unstuck` and `bottom-unstuck` on the grid; `aria-sort`, `aria-expanded` and `data-pin` on headers, to style their states | The other class names, `data-` attributes and elements in the grid                                               |
  | The saved state, as below                                                                                                                 | That an older version reads the state of a newer one                                                             |
  | The keys of `WjGridTexts`                                                                                                                 | The words in `WJ_GRID_EN` and `WJ_GRID_IT`, and those of errors and warnings                                     |
  | What the keys on the page about the keyboard do                                                                                           | The keys inside menus and dialogs, which follow the ARIA patterns                                                |
  | The versions of Angular in `peerDependencies`, with the TypeScript they take, and the browsers on the page about them (#789)              |                                                                                                                  |
  - **A minor version may add**: an export, an optional input or field, a method, a CSS property, a text key, a key of the keyboard, a version of Angular, a browser. To drop a version or a browser takes a major version. Three additions can touch code that compiles:
    - _A value in a list of words that the grid gives_, such as `source` of `WjGridCellsChange`, `kind` of `WjGridTableRow` or a filter operator that a server receives. Write a `default` in your `switch`.
    - _A field in an object that only the grid gives_, such as `WjGridRowsRequest` (#785). A test that builds one by hand has to add it.
    - _A text key._ An app with its own language gets a compile error that names it. To take English until it is translated, begin the set with `...WJ_GRID_EN.texts`.
  - **A new field in an object that the app gives is optional.** An object that something public takes counts as given by the app, also when the grid gives it too: `WjGridState` (#787), `WjGridFilters`, `WjGridTable`, `WjGridCellsChange`, `WjGridRowsMove`, `WjGridRowsReceive`. The texts are the one exception.
  - **The saved state.** What `getState()` gave is read by every later version of the same major, and by the next major.
    - The ten fields keep their meaning, and so do the texts in them that the grid makes: the path of a group of rows, the values of a filter, a day as `YYYY-MM-DD`.
    - A field that the state does not have, because the version that saved it did not know it, is empty after `setState`, and is left alone by `initialState`. This is what they do today.
    - Entries about columns that the app no longer has are kept, and have no effect.
    - This holds for values that are text, numbers, booleans or days. A value that is an object needs a `valueKey` on its column: without one the grid saves the text it shows, which changes with the language.
  - **Class names of the grid.** They are not a promise, but they are on the same elements as those of `cellClass`, `rowClass`, `headerCellClass` and the like, so a new one could meet one of the app. From 0.1.0 a class that the grid adds to these elements begins with `wj-grid-`. Those of today keep their names, and the page about the theme lists them all, for cells, rows and headers. The lists in the TSDoc of `headerCellClass` get the two they miss, `handle` and `selector`; `cellClass` and `rowClass` get theirs.
  - `--wj-grid-row-height` is the only property used in the styles that is neither documented nor `-internal`. The grid writes it, so an app that sets it on the grid has no effect: it becomes `--wj-grid-row-height-internal`.
  - A bug fix may change what an app sees, when the grid did not do what its documentation says. So may a fix for security or accessibility, and the changelog says so.

- **D8. How a name goes away.** From 1.0 the old name works in every later version of the same major, and is removed in the next major, never before. At least one minor version has both. There is no minimum in months.

  | What                                          | How it is deprecated                                                                |
  | :-------------------------------------------- | :---------------------------------------------------------------------------------- |
  | A name in TypeScript                          | `@deprecated`, with what to use instead. If an app sets both, the new one counts    |
  | A CSS property                                | the grid reads `var(--new, var(--old))`                                             |
  | A text key                                    | the old one becomes optional, and is used by the grid when an app still gives it    |
  | A slot                                        | both work                                                                           |
  | A default, or what a key of the keyboard does | it changes only in a major version; the page of D9 says it one minor version before |
  - The commit that deprecates is a `feat`, so the changelog has it.
  - While the package is `0.x`, a minor version may break; the changelog says what to write instead.
  - The roadmap said "deprecations last one minor release before removal", which would allow a break in a minor version. This replaces it.
  - `docs/releasing.md` says how to write a commit that breaks. The title of the pull request has `!`. Its text ends with a `BREAKING CHANGE:` footer: one paragraph of plain text, with "old → new" pairs and no table, after the line that closes the issue. The repository puts the text of the pull request in the squashed commit, from which release-please takes the changelog.
  - `CHANGELOG.md` is not edited by hand. To correct an entry before the release, add the right message to the text of the merged pull request, between `BEGIN_COMMIT_OVERRIDE` and `END_COMMIT_OVERRIDE`: release-please reads it the next time it runs.

- **D9. The page `start/stability` of the docs says D7 and D8** in the words of an app developer, after "Language" in the navigation. It ends with "What to change", by version. For `0.1.0` it has the table of D4 and what the compiler does not find, the members of D2, `WjGridClass` (D5) and `--wj-grid-row-height` (D7). The README of the package has a short form of it, as the site is not online yet (#790).
  - The README also has a mistake to correct: `use({ ...WJ_GRID_EN, ...overrides })` changes no text. It is `use(WJ_GRID_EN, overrides)`.

## Pull requests

Each is green on its own. PR 1 comes first because it makes the report short enough to read the others in it.

1. **`feat!: the published types have only what is public`** (D2, D3). `@internal` on the 167 members and on the 4 `template`, `stripInternal`, the three checks, the report, and the part of `docs/releasing.md` about commits that break (D8). Its footer:

   > BREAKING CHANGE: the `protected` members of the components, and `template` of the template directives, are no longer in the published types. They were for the templates of the grid. Use the inputs, the outputs and `WjGridApi`.

2. **`feat!: names that follow one rule`** (D4, D5, `--wj-grid-row-height`). Library, specs, examples, benchmark, docs, report, READMEs and TSDoc that name them, `CODING_STANDARDS.md`. The internal code takes the new names where it speaks of the same thing. The TSDoc of the texts about groups says which groups (D6). `docs/designs/README.md` gets the new names, as designs are not rewritten. Its footer has the seventeen pairs of D4, the three uses that the compiler does not find, `WjGridClass` and the CSS property.
3. **`docs: what is stable, and how names go away`** (D7, D8, D9). The page and its entry in `projects/wj-grid-docs/astro.config.mjs`, the list of class names on the page about the theme and in the TSDoc, the README of the package, the spec of the saved state, the roadmap, and the status of this design in `docs/designs/README.md`. Closes the issue.

Release-please opens the pull request of `0.1.0` after the first of them. Look at its changelog then, and again after the second. It is not merged before PR 3, so that the README on npm has the promise.

## Tests

- **D2:** the library builds, then the examples build against the package (D3). All specs pass unchanged, as they read the source.
- **D3:** the check has its own test: a report with a `protected` member and one with an undocumented export both fail, as does one with an input that has no member, and entries that start with `ɵ` pass. By hand, once: `@internal` on a method of `WjGridApi` makes the build of the examples fail.
- **D4:** the specs that use the names change first. The compiler finds most uses in TypeScript and in strict templates. What it does not see is found by a search of the repository for each old name: Markdown, code in comments, attributes without brackets, `let-` variables. `page`, `size`, `open`, `columns` and `failure` are too common for that, so the pages and comments about requests, groups of columns and tables are read. The changelog and the designs keep the old names.
- **D7:** a spec already loads a state with malformed entries. One more loads a state with all ten fields, written out as `0.0.3` saves it: two conditions joined, a range, a set of values with a blank one, a day, and a group inside a group. A later change of a format cannot go unnoticed.
- **D9:** the build of the site checks the links.

## Alternatives considered

- **Make the members `private` instead of `@internal`.** Angular templates cannot read `private` members.
- **Names that start with `ɵ` or `_` for internal members.** They would still be in the types with all the classes behind them, and 167 names would be harder to read in the templates.
- **`wj-grid-` before every class name of today.** No app class could ever meet one, but it rewrites most of the styles and specs, and the list on the page is enough for the names there are.
- **A second entry point for internals.** Nothing outside the package needs what is inside.
- **Keep the old names, deprecated, until 1.0.** Two names for each idea, in the reference and in the tests, for a package that is a few days old.
- **Leave the names, as they work.** After 1.0 each of the seventeen could only change in a major version, and each is a small question for everybody who meets it.

## Risks

- **A new `protected` member without `@internal`.** The check of D3 fails, with a message that says what to write.
- **An app uses a member that goes away.** The one known app uses none of them. From outside, a `protected` member can only be reached by extending a class, and `template` only by a query for one of the directives.
- **The changelog does not carry the table of names.** Look at the release pull request after each merge (see above). The page of D9 has the table too.
