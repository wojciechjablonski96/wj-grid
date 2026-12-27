# wj-grid

## System Overview

The Angular data grid `@wojciechjablonski/grid` (`0.x`); roadmap in
[`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md). Source in `src/`, entry
point `src/public-api.ts` (`WjGrid`, `WjGridCard`, `WjGridPaginator`, `WjGridSortControl`, `WjGridStatusBar`, `WjGridSidePanel`, `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT` and the public
types). ng-packagr builds it into `dist/wj-grid` (`ng-package.json`); `theme/material.scss` ships
alongside as a stylesheet.

## Usage

```ts
import { WjGrid, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      [columns]="columns"
      [rows]="people()"
      [rowId]="idOf"
      [(sort)]="sort"
      [(widths)]="widths"
      reorderColumns
      pinColumns
      ariaLabel="People"
    />
  `,
})
export class People {
  readonly people = input.required<readonly Person[]>();
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, rowHeader: true },
    { id: 'born', header: 'Born', field: 'born', type: 'date', sortable: true },
  ];
  readonly idOf = (p: Person) => p.id;
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
}
```

- Inputs: `columns` and `rows` (required), `columnGroups`, `rowId`, `density`, `striped`,
  `loading`, `error`, `reorderColumns`, `pinColumns`, `rowClass`, `cellClass`, `rowMinHeight`,
  `cardBelow`, `ariaLabel`, `ariaLabelledby`.
- Columns: how to define, size, pin, move, group and choose them is in the guides,
  [`wj-grid-docs/src/content/docs/columns/`](../wj-grid-docs/src/content/docs/columns/define.mdx).
- Rows: how to sort, filter, search, select, group, pin and move them, trees, details, heights and
  cards, is in the guides too, [`rows/`](../wj-grid-docs/src/content/docs/rows/sort.mdx).
- Cells: templates, long texts, cells over rows and columns, marking, copying, colours, menus and
  tooltips are in [`cells/`](../wj-grid-docs/src/content/docs/cells/template.mdx). How to edit,
  check, undo and save is in [`editing/`](../wj-grid-docs/src/content/docs/editing/edit.mdx).
- Two-way models, which the grid writes once per finished user action: `sort`, `widths`,
  `order`, `visibility`, `pinning`, `openColumnGroups`, `filters`, `groupBy`, `openRowGroups`. Bind them to keep the state, for example in storage.
- Output: `apiReady` gives a `WjGridApi`.
- Pagination: put a `wj-grid-paginator` next to the grid and bind it with a template reference:
  `<wj-grid #grid … growWithRows />` then
  `<wj-grid-paginator [for]="grid" [(pageIndex)]="page" [(pageSize)]="size" />`. The grid sorts
  every row and shows the page; a user sort goes back to the first page, a sort the app writes
  keeps it. Set `pageIndex` to 0 yourself when you change the rows for a new search. With
  `mode="load-more"` the grid shows the first `pageSize` rows and one button adds the next batch;
  a sort keeps the rows shown. One paginator per grid.
- Texts: English by default. `inject(WjGridIntl).use(WJ_GRID_IT)` switches them at runtime, and
  `use({ ...WJ_GRID_EN, ...overrides })` replaces some of them. A text set written in full needs
  every text of `WjGridTexts`, so also those a new version adds, such as `sortBy` and `sortOption`.
- Theme: set the `--wj-grid-*` properties, or import `theme/material.scss` in an app that uses
  Material 3.

### Rows that change

Keep your rows in a signal and give the grid a new array when some change. `withRowChanges` makes it:

```ts
this.shifts.update((rows) =>
  withRowChanges(rows, { rowId: (shift) => shift.id, put: [changed, added], remove: [7] }),
);
```

- `put` writes rows over those with their key and adds the others `at` the `'end'`, the `'start'` or an index. A changed row is a new object.
- With `rowId`, focus, the selected rows and the marked cells stay on their rows, and what is in view does not move when rows come or go
  above it. A grid at its start stays there, so a row added at the top is seen. Not with
  `growWithRows`, where the page scrolls, nor while the user drags over cells.
- When few rows change, only those are sorted again. Keep the other rows the same objects: with every row a new one, all are sorted.
- A row that goes keeps its key in `selectedKeys`: take it out where you delete the row.

### Values that change

`flashChanges` shows which values changed while the user looks: the cell, or the value in a card, gets a tint that fades within
a second. In a card of your own the whole card does.

```html
<wj-grid flashChanges [rowId]="rowId" [rows]="shifts()" [columns]="columns" />
```

- It compares the row objects drawn for the same `rowId`, which it needs. A row changed in place is not seen, nor what a cell reads outside its
  text and its value.
- With a `cell` template the value counts too; one that is a new object or array each time counts as changed, unless the column has a `valueKey`.
- What the user changed does not flash, once you write the value of `cellsChange`; rows that come or move, a sort, a filter or another page do not either.
- When the same rows show another period, put the period in `rowId`, that of pinned rows included; with `remote` the grid knows by itself.
- With reduced motion the tint does not fade; with forced colours it is a dotted line. A cell never flashes more than twice a second.
- Nothing is announced, as a stream of changes would cover the rest: announce what matters to your users yourself.
- The look: `--wj-grid-cell-flash-background`. Keep it pale, with a good contrast with the text; do not style `::before` of the cells.

### Rows of a server

When a server sorts, filters and pages the rows, say how to read one page. The grid asks for the page it shows:

```ts
readonly shifts = wjGridRemoteRows({
  params: () => ({ unitId: this.unitId() }),
  maxSortKeys: 1,
  load: ({ page, size, sort: [key], quickFilter, params }) =>
    this.api
      .shifts({ ...params, page, size, q: quickFilter, sort: key?.columnId, direction: key?.direction })
      .pipe(map(({ content, totalElements }) => ({ rows: content, total: totalElements }))),
});
```

```html
<wj-grid #grid [rows]="shifts.rows" [remote]="shifts" [columns]="columns" [rowId]="rowId" />
<wj-grid-paginator [for]="grid" />
```

- Call `wjGridRemoteRows` where you can `inject`, such as in a field of a component; one serves one grid. `load` returns
  a `Promise` or an `Observable`, whose first value counts. An answer that is no longer needed is given up: the
  `Observable` is unsubscribed, and the `AbortSignal` that `load` gets as its second argument is aborted.
- With a paginator the `total` of the answer is needed; its `load-more` mode adds a page at each press.
- Without a paginator the rows are one list: the next `pageSize` rows (50) come as the user nears its end, which is a page that is
  not full, or the `total`. Give the grid a height. With `growWithRows` use a paginator: every row is drawn, so the end is always near.
- When rows come or go on the server, the pages of a list shift. Rows that come twice are left out, which needs `rowId`; one
  may be missed until `reload()`, which reads all the pages shown again. Prefer `update()` after a save.
- `params` is what else the server is asked. When a signal it reads makes it another value, the first page shows. Signals
  read in `load` are not followed.
- `sort` and `filters` have only what takes effect; the texts of the filters are as the user typed them. With an empty `sort`
  the server answers in its own order. With `maxSortKeys` the user cannot sort by more columns.
- While the grid waits, the rows shown stay, and a line moves under the header. When it fails, `wjGridError` shows
  with a "Try again" button. `status`, `failure` and `retry()` are there for your own page.
- After a save, `update((rows) => withRowChanges(rows, …))` changes the rows shown without asking the server; `reload()` asks again. The last ten pages are kept until then, so going back is at once.
- The filter of a column offers values to choose from when the column has `filterValues`; `boolean` columns always do.
- `rowFilter` does nothing. Ctrl+A and the checkbox of the header select the rows of the page; `selectedKeys` may hold keys of
  other pages. Undo works on the rows of the page: call `clearHistory()` when the page changes if you would rather not have it.

### Saving what is shown as a file

`getTable()` of the grid's API gives what the grid shows as plain data, and `wjGridXlsx` writes it as an Excel file:

```ts
async save(): Promise<void> {
  wjGridDownload(await wjGridXlsx(this.gridApi.getTable(), { sheetName: 'Visits' }), 'visits.xlsx');
}
```

`wjGridCsv(table)` writes a CSV instead, for other programs. For a person prefer the Excel file: its numbers, days and texts mean the same in every country.

- The table has the rows that pass the filters, on every page and in closed groups too, in the order of the sort, and the columns the user did not hide. `getTable({ rows: 'selected' })` gives the selected ones, `columns: ['name', 'day']` the columns you name.
- **Rows of a server** are only those loaded. Ask your server for all of them, and give them: `getTable({ rows: all })`.
- The Excel file has every row of the table: groups and rows of a tree open and close as in the grid, down to seven levels, and totals are in bold. No text runs as a formula. Whole numbers of 16 digits or more, and days before March 1900, are written as text, as Excel would change them. A table with more lines or columns than a sheet can have is refused with a `RangeError`.
- The CSV has a line for each row, without groups, totals and pinned rows. The table has them, by `kind`: change the table before you write it. Numbers and days are written as such, with the decimal sign and the separator a spreadsheet in the grid's locale expects.
- A `number` column gives its number also when it has a `format`. If the number means something else to the reader, as minutes shown as "1:30", take `value` away from those cells.
- In a CSV, a text that a spreadsheet would run as a formula gets an apostrophe, as others may have typed it. A negative number does not, nor a phone number of only digits and spaces.
- What a `cell` template draws is not in the file: give the column a `format`.
- With tens of thousands of rows it takes a moment, in which the page does nothing: show a sign first, and start in the next task (`setTimeout`).

### Printing

The browser's own print (Ctrl+P) has only the rows in view. `wjGridPrint` prints the table of `getTable()`, on as many sheets as it needs, with the headers on each and without your app around it. In the dialog the user can also save it as a PDF:

```ts
async print(): Promise<void> {
  await wjGridPrint(this.gridApi.getTable(), { title: 'Visits of March' });
}
```

- **Rows in closed groups, and those under closed rows of a tree, are left out,** unlike in the files, as paper cannot open them; the totals stay. To print them all, open them in the table: `{ ...table, rows: table.rows.map((row) => ({ ...row, isOpen: true })) }`.
- With many columns the text gets narrow: name those to print, `getTable({ columns: [...] })`, or ask for landscape with `isLandscape: true`. Some browsers then do not let the user change it.
- The promise resolves when the browser is done with the document, whether the user printed or not. It is rejected where the browser cannot print it: offer a file instead.
- For thousands of rows prefer a file: the preview takes long, and few people read so many sheets.
- Tried in Chromium only. Safari, Firefox and phones are still to be tried.

### A status bar

Place `wj-grid-status-bar` next to the grid and name the grid in `for`:

```html
<wj-grid #grid cellSelection [rows]="weeks()" [columns]="columns" />
<wj-grid-status-bar [for]="grid" />
```

- It says how many rows there are and how many a filter leaves, how many are selected with those the filters hide, and
  of two or more marked cells how many are not blank, with the sum, average, least and greatest of the numbers.
- Numbers of every marked column are added up together, without the column's `format`. Dates and texts only count.
- The rows of a server are as many as it says; until it does, those that came.
- A screen reader hears the sum from the grid, after the size of the range; the bar is not read out by itself.
- `label` names the bar, for a page with two grids.

### A side panel

Place `wj-grid-side-panel` next to the grid, and its columns and filters are always in view:

```html
<wj-grid #grid reorderColumns [rows]="members()" [columns]="columns" [(filters)]="filters" />
<wj-grid-side-panel [for]="grid" />
```

- "Columns" is the list of the column chooser: there when a column is `hideable` or the grid has `reorderColumns`.
- "Filters" has the `filterable` columns, hidden ones too, each with its filter in words. A click opens the filter dialog.
  The search and a `rowFilter` of yours are not in it, and "Clear all filters" leaves them.
- It fills the width you give it, and scrolls when you give it a height. The grid does not open or close it: show it in your
  layout or in your drawer.
- Put it after the grid in the page: it has up to five Tab stops for each column.
- Keep the grid shown while the panel is, neither `display: none` nor `visibility: hidden`: the filter dialog is in the grid.
- `label` names the panel, for a page with two grids.

### Right to left

The grid follows the `dir` attribute of the page or of an element around it, also when it changes.
The CSS property `direction` alone is not enough.

- Each value reads as it was written: its first Hebrew, Arabic or Latin letter decides the order,
  and "14:00 – 22:00" or "-5", with no letter, read left to right. The column keeps its side.
- To decide the order yourself, start what `format` returns with U+200F (right to left) or U+200E.
- What your own templates show keeps the order of the page: put `dir="auto"` where you need it.
- `align` is a rule of the grid's cascade layer, so a `text-align` of your own on a cell wins over it.
- In a sentence of the grid, a name in the other script takes the order of the sentence.

## Subdirectories & System Boundaries

- [src](./src/README.md): the architecture (owners, ports, event flows, keyboard map,
  glossary). Its three layers have their own READMEs:
  - [core](./src/core/README.md): public types, texts, pure logic and the contracts;
  - [features](./src/features/README.md): one folder per interaction, each with its README;
  - [grid](./src/grid/README.md): the `WjGrid` component and the models it builds.
- `theme/material.scss`: optional Material 3 values for the `--wj-grid-*` properties, in the
  `wj-grid` cascade layer; no code.

## Global Invariants

- The public API is exactly what `src/public-api.ts` exports; internal files can change in any
  release.
- Peers are `@angular/core` and `@angular/common` only; the one dependency is `tslib`.
- The grid never imports from the Rota app.
- Every user-facing string comes from `WjGridIntl` texts (`WJ_GRID_EN`, `WJ_GRID_IT` or the
  consumer's overrides).
- Every shipped style sits in the `wj-grid` cascade layer and reads `--wj-grid-*` properties.

## Global Side Effects

- None at import time. A rendered `WjGrid` writes only its own `sort`, `widths`, `order`,
  `visibility` and `pinning` models, its DOM and live region (a `WjGridPaginator` writes its own
  `pageIndex` and `pageSize`), and its own popovers and dialog (see
  [src](./src/README.md)).

## System Verification

- `grid/accessibility.spec.ts` checks the main parts of the grid with axe-core against WCAG 2.2 A and AA, left to right in light and right to left in dark (#293). A new part of the grid gets a scene there. It is not a test with a screen reader: those are in #638.

From `client/`:

- `ng test wj-grid`
- `ng lint wj-grid`
- `npm run build:grid`

Coding rules, measured and not: [CODING_STANDARDS.md](./CODING_STANDARDS.md).
