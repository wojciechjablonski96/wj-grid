# wj-grid #274: quick filter and external filter

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-24
- **Issue:** [#274](https://github.com/wojciechjablonski96/rota/issues/274)
- **Builds on:** [#272 column filters](./wj-grid-272-column-filters.md) (blank, folded texts, the view
  rows), [#273 filter interface](./wj-grid-273-filter-interface.md) (D13: when a field applies),
  [#606 sort control](./wj-grid-606-sort-control.md) (a sibling bound with `for`),
  [#266 grid state](./wj-grid-266-grid-state.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The filters of #272 and #273 ask one column at a time. Two needs are left:

- **Quick filter:** the user types what they remember of a row, "rossi night", without saying in which
  columns it is.
- **External filter:** the app has a rule of its own, "only the people of my team", from a control
  outside the grid, on data that may not even be a column.

```html
<wj-grid-quick-filter [for]="grid" />
<wj-grid #grid [columns]="columns" [rows]="rows()" [rowFilter]="isInMyTeam" [(quickFilter)]="search" />
```

```ts
protected readonly search = signal('');
protected readonly onlyMyTeam = signal(false);
/** Reads a signal: the grid filters again when it changes. */
protected readonly isInMyTeam = (row: Person): boolean => !this.onlyMyTeam() || row.team === MY_TEAM;
```

## Terms

- **Word:** a part of the quick filter between white space, folded by `textFold` (#272, D5).
- **Searched column:** a column whose text the quick filter reads (D3).

Blank, folded, effective filter and view rows are those of #272.

## Goals

- A row is found by any of its texts as shown, whatever the case and the accents, in any order of words.
- 100 000 rows with 8 columns: each further key press filters in under 200 ms; the first one may take
  1 s. Targets on the machine of #268, recorded in the PR and not enforced in CI.
- The app adds its own rule with one function, and without telling the grid when to run it again.

## Non-Goals

- Marking the words found in the cells: cells may be templates, which the grid cannot mark.
- Phrases in quotes, `OR`, "column:value": the filter dialog has the exact questions.
- Filtering on a server: phase 7 of the roadmap.
- Showing the external filter: the app's control shows it.

## Decisions

- **D1. `quickFilter`,** a two-way model of text, `''` by default, and a field of `WjGridState`. It holds
  what the user typed, as typed. Without a word left after folding it has no effect. `setState` without
  the field empties it, as for the others: its empty value is `''`, not `{}`. In a state, a value that is
  not a text is dropped with the warning of #266; bound by the app, it is read as `''` and left in the
  model, as `filters` of the wrong shape are (#272).
- **D2. A row passes when every word is in the text of one of its searched columns.** Two words may be in
  two columns: "rossi night" finds the row with Rossi in one and Night in another. A word is found inside
  a text, not only at its start. It is never found across two columns.
- **D3. The searched columns** are every column but the ones the user, or the app for them, hid: a
  `hideable` column whose `visibility`, else `visible`, is `false`. The always-shown column is searched
  always. This is `isHiddenByUser` of `core/logic/shown-columns.ts`, not the first reason of
  `hiddenReasons`, which may name the width for a column hidden for both.
  - A column hidden by `hideBelow` or by a collapsed group is searched: the rows found must not depend on
    the width of the window or on a group being open.
  - `quickFilter: false` on a column leaves it out: a column of buttons, or an internal code. It is safe
    in the defaults of a preset (#307). `filterable` has no part in it: it is about the column's own filter.
  - The text is the one `format` gives, as for `text` filters (#272), and for a cell template too. The
    TSDoc says what follows: a template that shows something else, or a column of objects, needs a
    `format`; a boolean is found by "yes" and "no"; "1234" does not find "1,234". A blank value has none.
- **D4. The texts are kept.** Folding every text of every row on each key press is the expensive part, so
  a `computed` holds one folded text per row, in a `Map` by the row itself, as the tests get a row and no
  index: the texts of its searched columns, joined by a line break,
  which no word can hold. It depends on the rows, the searched columns, the texts and the locale, not on
  the words, the sort or the widths. The searched columns are compared as a list of the same
  objects, as `visibility` may be a new object that says the same. It is read only while there is a word, so a grid without a quick filter pays
  nothing. It is computed for all the rows at once, not row by row on demand: a `format` may read signals,
  and a text stored on demand would not follow them.
- **D5. `rowFilter`,** an input: `(row: T) => boolean`, `undefined` by default. It gets the row and says
  whether it stays.
  - It runs inside the `computed` of the view rows, so a signal it reads runs it again: the app needs no
    call to refresh. A function that reads a plain field is not run again until it is another function;
    the TSDoc says so.
  - It is a function, so it is not part of `WjGridState`; the app stores its own control.
  - A change of its result is the app's doing, like a write of a model: no `stateChange` and no
    announcement, and the page stays, or is the last one left. The app says the result, in its own words
    and live region, so it can read the count: `filteredRowCount`, a read-only signal of the grid next
    to `layout`, the rows that pass every filter. It is 0 until the grid has its inputs, or a template that
    reads it above the grid would throw. The README has the example: the app announces from its control,
    with a `rowFilter` that reads a signal, as an effect on the count would also run for the grid's own
    filters; an app that swaps the function reads the count after the render.
  - It must not write signals (Angular throws in a `computed`), and it runs for every row.
- **D6. Order.** `rowFilter`, then the column filters, then the quick filter: the cheap ones first. All
  have to pass, so the order changes no result. The first two make
  one `computed` and the quick filter another on top of it, so a key press runs only the quick filter.
  Pinned rows are not filtered, and `distinctValues` still reads all the rows (#273, D11).
- **D7. With nothing left** nothing is new: a table shows the app's `wjGridEmpty` content, and the cell in
  place of the cards is named "no matching rows" (#272, #328), as both follow the rows left.
- **D8. `WjGridQuickFilter`,** selector `wj-grid-quick-filter`, bound with `for` as the paginator and the
  sort control are, and found through `gridPortsOf`. It shows in both layouts: with cards it is the
  quickest way to filter.
  - A `<label>` "Search", and an `<input type="search">`, 40 px high and 48 px on touch, as wide as its
    host up to 20 rem. The label is seen, not only read; an input `label` replaces it, for a page
    with two grids.
  - While the field holds a text, applied or not, a button "Clear the search" of the same height, in the Tab order: it empties the
    field, drops what is pending, applies at once and gives focus back to the field. The browser's own is hidden: it is small,
    not in the Tab order and not in every browser. Escape stays the browser's.
  - A `for` that is not a grid hides the control, with a warning in development, as for the sort control.
  - It applies as the fields of the filter row do (#273, D13): 300 ms after the last change, at once on Enter,
    which never submits the app's form; the timer runs while composing, and Enter is then the
    composition's. Leaving changes nothing: what is pending applies in its time.
  - A `quickFilter` written elsewhere rewrites the field and drops what is pending; its own value coming
    back does not. An app may set another text in answer to the user's, a shorter one for example, and
    the field shows it. Setting back the one before does nothing: Angular passes no change on, and the
    grid and the field both keep the user's.
  - It writes through `QuickFiltering.apply(text)`, the only writer of the model for the user, which writes only a text that differs.
    Each write gives one `stateChange`, as the saved text is the one typed. If the words changed too, a
    bound paginator goes to the first page and the grid announces "12 of 200 rows", or "Search removed. 200
    rows". So its port has two callbacks: the state was written, the rows changed. The words
    are a signal of `RowModel`, the same array while they are the same: the writer compares it before and
    after.
  - The field keeps focus: it is outside the grid, and `sync` never takes focus from outside.
- **D9. An app with its own field** binds `quickFilter`. A write by the app is not a user action, as for
  the other models: no `stateChange`, no announcement, and the page stays. The README says so.
- **D10. "Clear all filters"** of the header menu clears the column filters only. The search is in sight in
  its own field, with its clear button. The description of the cards (#273, D4) leaves it out for the same reason.

## Alternatives

- **The field inside the grid,** with an input to show it. The grid has no toolbar (#606), and the field
  would need a place in the grid's Tab order and layout.
- **Searching shown columns only.** The same search would find other rows on a phone.
- **`rowFilter` with a `refresh()` in the API.** It is what a grid without signals needs.
- **A `quickFilter` prop per column with its own text** (as `valueKey`): no caller needs it yet; `format`
  covers it.
- **A search by any word.** Each word added would find more rows, not fewer.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| The first key press reads and folds every text | D4 keeps them; measured on the bench page |
| One more text per row in memory | about the size of the texts shown; freed with the grid |
| A `rowFilter` written in the template or made by a method is a new function at each render | the TSDoc asks for a field; the result is right, only slower |

## Implementation Plan

One PR.

| File | Change |
| :--- | :--- |
| `core/logic/quick-filter.ts` | pure: `wordsOf`, `searchTexts`, `quickTest` (D2, D4) |
| `core/logic/shown-columns.ts` | `searchedColumns` on top of `isHiddenByUser` (D3) |
| `core/model/{wj-grid-column,wj-grid-state}.ts`, `core/logic/grid-state.ts`, `grid/grid-state.ts` | D1, D3 |
| `grid/row-model.ts`, `grid/wj-grid.ts` | the inputs, `filteredRowCount`, D4 to D6, the two callbacks |
| `features/filtering/quick-filtering.ts`, `core/contracts/quick-filter-port.ts`, `core/services/grid-ports.ts` | the write and the port (D8) |
| `features/filtering/wj-grid-quick-filter.{ts,html,scss}`, `public-api.ts` | the control |
| texts (`quickFilter`, `quickFilterClear`, `quickFilterRemoved`), READMEs, API report, roadmap, the bench page | docs, numbers |
| `client/projects/rota/src/app/dev/patterns/filters-demo` | the control and a `rowFilter` |

Specs, test first. Pure: words, folding, two words in two columns, never across two, blank values. The
row model: each searched-column rule (hidden by the user and by the width, `visible: false` without
`hideable`, the always-shown column), `rowFilter` that reads a signal, all three filters together, no text
read without a word, texts read once for several words. The state: saved, restored, of the wrong shape.
The control on a real grid: the timer, Enter, composition, a form, a write from elsewhere, one the app changes,
the clear button, a space added, one `stateChange`, the paginator, the announcement, focus kept with no row left, `for` that is not a grid.
By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark.
