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
- Row heights: rows take the density's height. Give `rowMinHeight` a function of the row that
  returns rem to let some rows be taller (a value below the density's height, or not a finite
  number, keeps the density's height). Taller rows put their text on the first line. Keep the
  function's identity stable: a new function asks every row again.
- Column groups: declare `columnGroups` as a flat list (`{ id, header, parent? }`) and set
  `columnGroup` on each column to its innermost group. The grid draws one header row per level
  above the column headers; a group split by a move or a pin side shows its label over each
  part. Group headers are reached with Up from a column header.
- Collapsible groups: set `showWhen: 'open'` or `'closed'` on columns of a group. The group
  then has a toggle and `aria-expanded`, starts closed, and opens with Enter on its header or a
  click on the toggle. It must show a column in both states, or it does not collapse.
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
- Cards: see [Card layout](#card-layout).
- Texts: English by default. `inject(WjGridIntl).use(WJ_GRID_IT)` switches them at runtime, and
  `use({ ...WJ_GRID_EN, ...overrides })` replaces some of them. A text set written in full needs
  every text of `WjGridTexts`, so also those a new version adds, such as `sortBy` and `sortOption`.
- Theme: set the `--wj-grid-*` properties, or import `theme/material.scss` in an app that uses
  Material 3.

### Filters

Declare the columns `filterable`. Their header menu then has Filter…, a dialog with one or two
conditions, or a list of the column's values to choose from; a filtered column shows a funnel, and its filter in words in the menu and the tooltip.
Bind `filters`, by column id, to read them, save them, or write your own:

```ts
readonly filters = signal<WjGridFilters>({
  name: { conditions: [{ operator: 'contains', value: 'ann' }] },
  born: { conditions: [{ operator: 'between', value: '1980-01-01', to: '1989-12-31' }] },
  role: { values: ['LEAD', null] },
});
```

- `filterRow` adds a row under the header with a field per `filterable` column: a text it contains, a
  number or day it is, or yes and no. It filters while the user types; any other filter shows there
  in words, on a button that opens the dialog. A date needs a column of about 9 rem.
- A row shows when it passes the filter of every column. The conditions of one column all have to
  match; `join: 'or'` makes one enough.
- `text` columns compare the text shown (`contains`, `notContains`, `startsWith`, `endsWith`,
  `equals`, `notEquals`), whatever the case and the accents, by the rules of the grid's language.
  `number` and `date` columns compare the value (`equals`, `notEquals`, `lessThan`, `atMost`,
  `greaterThan`, `atLeast`, `between`); a day is `YYYY-MM-DD`, in local time. Every type has
  `blank` and `notBlank`.
- `values` keeps the rows with one of those keys, `null` for a blank value; a boolean column filters
  by `'true'` and `'false'`. The key is the value as a string, or the day of a date. Give a column
  of objects a `valueKey`, so a saved filter does not depend on the language.
- A condition with nothing to compare with yet has no effect, so a half-typed filter leaves the rows
  as they are.
- The paginator counts the rows that pass. A filter the app writes stays on the page shown: write
  `pageIndex` 0 too when it should go back to the first.
- Cards have no header menu and no filter row: call `openColumnFilter('name')` of the grid's API from a button of your
  own.
- The values listed are those of all the rows. Give a column whose values are objects a `valueKey`,
  so that two rows with the same one count as one value. A saved value that no row has any more shows
  its key.
- With no row left the grid shows your `wjGridEmpty` content, as with no data: read `filters` there
  to say which one it is.
- Pinned rows are not filtered: compute totals from the rows you want in them.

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

### Select rows

```html
<wj-grid
  [columns]="columns"
  [rows]="rows()"
  [rowId]="rowId"
  rowSelection="multiple"
  [(selectedKeys)]="selected"
/>
<button type="button" (click)="approve(selected())">Approve {{ selected().length }}</button>
```

- Space selects the row of the active cell or unselects it, Shift+Space selects from the last row
  picked, Shift with the up and down arrows grows a range, and Ctrl+A (Cmd+A) selects every row that
  passes the filters, on every page. `rowSelection="single"` keeps one row.
- Checkboxes: add a column `{ id: 'pick', header: 'Select', rowSelector: true, pinned: 'start' }`. Its
  header selects every row that passes the filters. In cards the checkbox comes first in each card;
  there call `selectAll()` of the grid's API from a button of your own.
- `selectedKeys` holds the `rowId` of each row, in the order they were selected. Give `rowId`: without
  it the key is the row object, and the selection is lost when you load the rows again.
- **Selected rows stay selected when a filter hides them,** and keys whose row is gone stay too. Show how
  many there are before you delete or change them, and write `selectedKeys` after you did.
- A click selects only with `selectOnClick`: then it selects the row alone, Ctrl+click adds one,
  Shift+click a range. Links, buttons and fields in the cells work as before.
- The selection is not part of `getState()`. Pinned rows cannot be selected.
- The look: `--wj-grid-row-selected-background`, and `--wj-grid-row-selected-marker-color` for the bar at
  the start of the row, which says it without colour.

### Rows in groups

Columns that are `groupable` can group the rows; those with an `aggregate` show a total on each group:

```ts
{ id: 'ward', header: 'Ward', field: 'ward', groupable: true },
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum' },
```

```html
<wj-grid [rows]="shifts()" [columns]="columns" [(groupBy)]="groupBy" [(openRowGroups)]="open" />
```

- `groupBy` has the ids of the columns, the outermost first. The user changes it from the header menu, and in cards from
  `wj-grid-sort-control`, which has a "Group by" too.
- `openRowGroups` says which groups the user opened or closed, by a key you can save; the others are as `rowGroupsOpen` says.
  `openAllRowGroups()` and `closeAllRowGroups()` of the API do it for all. Give a column of objects a `valueKey`, or its groups count by their text.
- `aggregate` is `sum`, `count`, `min`, `max`, `average` or your function of the values that are not blank and of the rows. Only rows that pass the
  filters count. `min` and `max` show with the column's `format`; the text of the others comes from `aggregateFormat`.
- Groups are in the order of the sort when it is by their column or by a total, else in that of their column; blanks come last.
- `rowGroupFooters` adds a row with the totals under the rows of each open group; the group row then has them only while closed. No column with an `aggregate`, shown or not, no such rows.
- Enter opens or closes a group, Left and Right too on its label, and a click on the label.
- While the rows of an open group scroll in the grid, its row stays in view under the header, up to three levels; a click there scrolls to the row itself.
- With `rowSelection="multiple"` a group has a checkbox for its rows, unless `rowGroupSelection` is `false`; `selectedKeys` has the keys of rows only.
  `selectAllRows="all"` makes Ctrl+A and the header's checkbox take every row, also those the filters hide.
- `cell`, `cellClass` and `rowClass` never get a group. Your own label:

  ```html
  <ng-template [wjGridRowGroupLabel]="shifts()" let-value let-rows="rows"
    >{{ value }}, {{ rows.length }} shifts</ng-template
  >
  ```

- Pages count the rows shown, those of groups included.
- The grid has `role="treegrid"` while its rows are in groups: a test that looks for `role="grid"` does not find it then.
- `groupBy` does nothing with `remote`, as the grid has only some of the rows.
- The look: `--wj-grid-row-group-background`, `--wj-grid-row-group-font-weight` and `--wj-grid-row-group-indent`.

### Rows in a tree

Say the parent of each row, and the rows open and close:

```html
<wj-grid
  [rows]="units()"
  [rowId]="unitId"
  [parentId]="parentOf"
  [columns]="columns"
  [(openRows)]="open"
/>
```

```ts
protected readonly unitId = (unit: Unit) => unit.id;
protected readonly parentOf = (unit: Unit) => unit.parentId; // null or undefined at the top
```

- `rows` stays a flat list, in any order: add, move and remove rows as in any grid. A row whose parent is not there is at the top.
- `openRows` says which rows the user opened or closed, by `rowId`; the others are as `rowsOpen` says, closed by default. It is not in
  `getState()`: save it with your data. `openAllRows()` and `closeAllRows()` of the API do it for all.
- The first column that is not the checkboxes has the button of each row. On its cells Enter opens or closes a row, Right opens it, Left closes it
  or goes to its parent; F2, typing or a double click edits the cell. In cards the button is at the start of the card, and the keys work on it.
- Rows are sorted among those with the same parent.
- A row that passes a filter shows with those above it, open. One that does not pass itself is dimmed (`--wj-grid-row-context-color`), and is not
  selected, filled, pasted on or emptied. What the user closes meanwhile is forgotten with the filter. `rowFilter` leaves rows out in the same way, but opens none.
- With `rowSelection="multiple"` selecting a row selects those under it too, shown or not, but not the ones a filter leaves out.
  Unselecting one also unselects the rows above it, and selecting all of them does not select those above. `treeSelection="self"` selects each row alone.
  A row added later is not selected with its parent.
- `lazyChildren` loads what is under a row when the user opens it, into your own `rows`:

  ```ts
  protected readonly lazy: WjGridLazyChildren<Unit> = {
    toLoad: (unit) => unit.hasMore,
    load: async (unit, abortSignal) => {
      const children = await this.api.childrenOf(unit.id, abortSignal);
      this.units.update((units) =>
        withRowChanges(units, { rowId: this.unitId, put: children }).map((other) =>
          other.id === unit.id ? { ...other, hasMore: false } : other,
        ),
      );
    },
  };
  ```

  Such a row shows closed until the user opens it, whatever `openRows` says: code never starts a load. One that fails closes, says so, and goes to
  Angular's `ErrorHandler`; opening it asks again. Rows that come under a selected one are selected too, unless `treeSelection` is `"self"`.

- Pages count the rows shown. `groupBy` does nothing in a tree, and `parentId` nothing with `remote` or without `rowId`.

### More under a row

Put a template in the grid, and each row has a button that shows it under the row:

```html
<wj-grid [rows]="orders()" [rowId]="orderId" [columns]="columns" [(openRowDetails)]="open">
  <ng-template [wjGridRowDetail]="orders()" let-order>
    <p>{{ order.notes }}</p>
  </ng-template>
</wj-grid>
```

- It needs `rowId`, and does nothing in a tree. `hasRowDetail` says which rows have one; without it, all.
- `openRowDetails` says which are open, by `rowId`. It is not in `getState()`: save it with your data.
  For one at a time, keep only the key that became `true` last in `(openRowDetailsChange)`.
- It may hold anything, a form too, as tall as it likes. It is made again when its row comes back from another page or from far out of view, so keep what the user types in your own code.
- The first column that is not the checkboxes has the button. Enter on its cells opens and closes; F2, typing or a double click edits. In cards the button is at the start of the card.
- Down goes from a row to what is under it, and on to the next row. Enter or F2 goes to its first control, Tab through them, and Escape back. Selecting, marking, copying, sorting and pages pass it by.
- It may hold another grid, with rows, keys and details of its own: Enter goes into it, to the cell the user was on, and Escape ends what
  is open in it, then leaves it.

  ```html
  <ng-template [wjGridRowDetail]="orders()" let-order>
    <wj-grid
      [ariaLabel]="'Lines of ' + order.name"
      [rows]="order.lines"
      [columns]="lineColumns"
      [growWithRows]="true"
    />
  </ng-template>
  ```

### A value once for several rows

`spanRows` on a column shows a value once for the rows below that repeat it:

```ts
{ id: 'unit', header: 'Unit', field: 'unit', spanRows: true },
{ id: 'role', header: 'Role', field: 'role', spanRows: (row, above) => row.role === above.role && row.unit === above.unit },
```

- `true` joins the rows with the same `valueKey`, blanks never. With a function you decide, for example to end a role with its unit.
- It is only how the cells look: each row keeps its own, for the keyboard, screen readers, copying and editing. The cell with the focus shows its value, and a run that began above the view shows it in the first row in view.
- Only rows next to each other are joined, so sort by the column. A group row, an open detail and the end of a page end a run.
- The cells of a run have the background of the grid, without stripes nor a colour given with `rowClass`: colour them with `cellClass`.
- It does nothing in cards, nor in the first column of a grid with groups, a tree or details. Use it for values to read: a button in a hidden value is not seen.

### A cell over several columns

`spanColumns` on a column names the columns its cell covers in a row:

```ts
{ id: 'mon', header: 'Mon', field: 'mon', spanColumns: (row) => (row.mon === 'leave' ? row.leaveDays : []) },
```

- It covers the named columns that follow it without a gap. One that the user moves, hides or pins apart shows its own cell again.
- Up and Down keep the column across a wide cell; Left and Right go on from its sides.
- A covered cell is not shown, copied, filled, pasted on, emptied nor edited. Sorting, filters and totals still use its value: give the row the values you mean.
- It works in pinned rows too, as "Total" over the names. It does nothing in cards, nor in the first column of the other rows of a grid with groups, a tree or details.

### A row that is one cell

`fullWidthRow` says which rows are one cell as wide as the grid, such as a notice between the others; the template is what they show:

```html
<wj-grid [columns]="columns" [rows]="rows()" [fullWidthRow]="isNotice">
  <ng-template [wjGridFullWidthRow]="rows()" let-row>{{ row.text }}</ng-template>
</wj-grid>
```

- It is a row as the others: sorted, filtered, grouped, paged and counted with them. Without a value in the sorted column it goes last, and a filter may hide it. To keep it in its place, give it the values that put it there, or do not make those columns sortable.
- It has the height of the others: one line, whose end is cut with dots, or more with `rowMinHeight` or where a column wraps.
- Up and Down go through it in the same column; Enter goes into its controls.
- It cannot be selected, edited, filled or copied, and has no detail and no cell menu.
- In cards it is a card. It does nothing for pinned rows, nor with `parentId`.

### Rows the user moves

`moveRows` lets the user put rows in an order of their own: `true`, or a function that says which rows. The grid moves none itself. It emits `rowsMove`, and `wjGridMoveRows` gives the rows in their new order:

```html
<wj-grid moveRows [columns]="columns" [rowId]="taskId" [rows]="tasks()" (rowsMove)="move($event)" />
```

```ts
columns = [{ id: 'move', header: 'Move', rowHandle: true }, …];
move(move: WjGridRowsMove<Task>) {
  this.tasks.update((tasks) => wjGridMoveRows(tasks, move));
}
```

- A column with `rowHandle` has a handle in each row that may move; in cards the handle is at the end of the card. The menu of a cell (`cellMenu`) has "Move row" too, and so has that of a handle or a card.
- Enter on the cell of the handle or a click on the handle starts the move; on a card, a click on it, or the menu (Shift+F10). The arrows, Page Up, Page Down, Home and End choose the place, Enter confirms and Escape gives up. A click on a row confirms too: on its upper half the rows go before it, on the lower one after it.
- The handle drags the row too, with the mouse, a pen or a finger; near the top or the bottom the grid scrolls. Escape gives up. With `growWithRows` the page does not scroll by itself during a drag: use the keys or two taps to go further.
- When the row is selected, the selected rows of the page that may move go with it, and end up together.
- Rows in groups move within their group, and to another one. Then `changes` has the values that put them there, one for each row and column that differs: call `wjGridMoveRows` first, as it knows the rows by identity, then write them. A closed group takes the rows as its last ones.
- A group takes only rows that may have its value: the column needs `editable`, and `validate` must accept it. It takes none when it says less than the value, such as the day of a date with a time, or a `valueKey` of a plain value: the row would get an hour or a day that nobody chose.
- With `parentId`, rows move with all that is under them, before, after or inside other rows. `parent` is the row they go under, `null` at the top: call `wjGridMoveRows`, then give each of `rows` that parent. A row under another one that moves is not in `rows`. Inside a closed row they go last; inside one whose rows did not load yet, `anchor` is `null`.
- The rows of a server (`remote`) with `parentId` do not move: they are in no tree.
- In a tree, a drag to the side picks the level where several end; the middle of a row that shows none under it is inside it.
- `rowsMove` names the row they go next to (`anchor`) and the `side` of it, not an index: that is right with a filter or pages too, and it is what to send to a server. An app that refuses a move does nothing.
- It needs `rowId`. Rows do not move while a sort is in effect (the handles are dimmed and say why). Pinned and full-width rows have no handle.

#### Rows between grids

Grids with the same `group` in `rowExchange` give rows to each other: dragged by their handle, or with "Move to …" in the menu of the row, which needs no `cellMenu` on a column with handles.

```html
<wj-grid
  [columns]="columns"
  [rowExchange]="{ group: 'tasks', id: 'later', label: 'Later' }"
  [rowId]="taskId"
  [rows]="later()"
  (rowsReceive)="receive($event)"
/>
```

```ts
receive(move: WjGridRowsReceive<Task>) {
  this.later.update((tasks) => wjGridMoveRows(tasks, move));
  const moved = new Set(move.rows);
  this.today.update((tasks) => tasks.filter((task) => !moved.has(task)));
}
```

- The grid that gets the rows emits `rowsReceive`, with `from`, the `id` of the other one. Write both lists in the same handler, so that a row is never in two or in none.
- The rows of a group have the same type. Each grid needs an `id` of its own.
- Without `moveRows` rows have no order of the user's here, and only go to other grids. A function there also says which ones may go. A sort does not stop them from going.
- An empty or sorted grid, or one with a tree, takes rows as a whole: `anchor` is `null`. From a tree, a row goes with all that is under it, which is in `rows` too, also what `moveRows` does not let the user move by itself. Between two trees, write `parent` only for the rows whose own parent is not in `rows`.
- With groups, `changes` has the values that put the rows in theirs: write them after `wjGridMoveRows`.
- Rows let go outside the grids stay where they are.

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

### Marking cells

With `cellSelection` the user marks a rectangle of cells: Shift with the arrow, Home, End and Page keys, a
drag of the mouse, Shift+click, or Ctrl+A for the page. Escape ends it. `cellRangeChange` tells you which:

```html
<wj-grid cellSelection (cellRangeChange)="range.set($event)" ... />
```

- The event has `rows`, your row objects, and `columnIds`, or is `null` when nothing is marked. It comes
  once at the end of a drag, and again when one of its rows is another object. Give `rowId`, or new row objects end the range.
- The range ends when the active cell moves without Shift, and with other columns, or when a row between its
  corners comes, goes or moves. Rows that come and go elsewhere leave it.
- It is for tables: cards and pinned rows have none. With `rowSelection` too, Space still selects the row, and the keys
  on the checkboxes are the rows'; `selectOnClick` does nothing then.
- **Filling.** With `editable` on a column, Ctrl+D repeats the first marked row over the others, and a drag of the
  handle in the corner repeats the marked rows below. The grid changes no row: `cellsChange` has one event
  per action with the `changes` (`row`, `columnId`, `value`), and you write them:

  ```ts
  { id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: (row) => !row.approved }
  ```

- **Copying.** Ctrl+C copies the marked cells, or the active one, as text and as a table for spreadsheets:
  the text the column's `format` gives. Give a `format` to a column with a `cell` template that shows
  something else. Plain text that starts with `=` is a formula for a program that reads no HTML.
- **Pasting.** Ctrl+V writes cells from a spreadsheet, or from the grid, on the `editable` cells: `cellsChange`
  comes with `source: 'paste'`. One cell pasted on a range fills it. A text is taken as it is where the cell
  holds a text or nothing, a boolean is read by its words (yes, no, `true`, `false`), a number is read as
  the grid's locale writes it; a date, and a column with `format`, need a `parse`:

  ```ts
  { id: 'day', header: 'Day', field: 'day', type: 'date', editable: true, parse: (text) => parseDay(text) }
  ```

  Return `undefined` for a text you cannot read. Cells pasted in the column they were copied from keep their
  exact value. From a spreadsheet in another language "1,234" may mean another number, and one that shows
  fewer decimals than the grid gives back rounded numbers: neither can be told from what the user meant.

- The look: `--wj-grid-cell-range-background`, and `--wj-grid-cell-range-border-color` for the line around it.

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

### Editing cells

Enter, F2, a double click or typing edits a cell of an `editable` column. Enter and Tab keep the value, Escape gives up. The grid
changes no row: `cellsChange` comes with `source: 'edit'` and one change, and you write it. Give the grid `rowId`.

```ts
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: true }
{ id: 'role', header: 'Role', field: 'role', editable: true, editor: { options: [{ value: 'nurse', label: 'Nurse' }] } }
{ id: 'notes', header: 'Notes', field: 'notes', editable: true, editor: 'large-text' }
```

- The `type` chooses the control: a text, a number as the grid's locale writes it, a date (`Date` or `YYYY-MM-DD`) or a checkbox. The user
  edits the value, not the text of `format`.
- With `parse` the user edits the text the cell shows, and `parse` reads it; a date comes as `YYYY-MM-DD`. Return `undefined` for a text you cannot
  read: the field stays open and says so.
- A cell whose value the control cannot hold, such as an object without `parse`, a letter in a `boolean` column or a text of several lines without
  `'large-text'`, is not edited. An empty `date` cell gives `YYYY-MM-DD`: use `parse` when your rows hold a `Date`.
- **Your own control**: give `editor` a template. It gets the value, `row`, `columnId`, `label` (its accessible name), `change`, `commit` and
  `cancel`:

  ```html
  <ng-template #shift let-value let-label="label" let-change="change">
    <app-shift-picker [value]="value" [label]="label" (picked)="change($event)" />
  </ng-template>
  ```

  Enter, Tab and Escape work as in the other cells, unless your control calls `preventDefault()`. It stays open while focus is in a panel of
  yours outside the grid, and what you give to `change` then is sent at once.

- Columns that were `editable` for filling and pasting are edited too. Cards and pinned rows are not.
- With an input method that writes its first letter in another place, press F2 first.

### Saying what is wrong

Two functions of a column, with your own words, already translated:

```ts
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: true,
  validate: (hours) => (Number(hours) > 24 ? 'At most 24 hours' : null),
  cellError: (row) => this.answers()[row.id] ?? null }
```

- `validate` refuses a value before it is sent: the field stays open with the message, and a fill or a paste leaves the cell out. It must answer
  at once. It is asked about new values only.
- `cellError` marks a cell as it is, whoever put the value there: an icon that says the message, `aria-invalid`, and the tooltip. In the default
  card it is a text; in your own card template, call it yourself.
- **A check on a server**: in `cellsChange` write the value, clear the old answer of that cell, ask the server, and put the answer in a signal
  `cellError` reads. The grid announces the errors of the cells the user changed, whenever they come.
- A rule about two editable columns, such as a start before an end, belongs to `cellError`: a paste may change both.
- In your own `editor` template bind `error()` to `aria-invalid` and `errorId` to `aria-describedby`; the grid draws the line.
- The look: `--wj-grid-cell-error-color`.

### Undo, redo and Delete

```html
<wj-grid
  undo
  cellSelection
  [rowId]="rowId"
  (cellsChange)="write($event)"
  (apiReady)="api = $event"
  …
/>
<button [attr.aria-disabled]="!api?.canUndo()" (click)="api?.undo()">Undo</button>
```

- With `undo`, Ctrl+Z takes back the last change made in the cells, and Ctrl+Y or Ctrl+Shift+Z does it again. The grid asks for the values with
  `cellsChange` (`source: 'undo'` or `'redo'`): the same handler writes them, and your server hears of them too.
- A cell that has another value since stays as it is, so undo does not overwrite what someone else wrote.
- `disabled` on a button that has just been pressed takes focus away: use `aria-disabled`, or `disabledInteractive` of Angular Material.
- Give `rowId`. Call `clearHistory()` when you refuse a change, which undo would else ask for; when you save, if a saved change must stay, and when you show other rows.
- With `cellSelection`, Delete and Backspace empty the marked cells that are `editable`: `''` for a text, `null` for a number or a date, `parse('')` with
  `parse`. Checkboxes and options need `parse` for it. Refuse an empty value with `validate`.
- Each change has `previous`, the value the cell had.

### Saving changes together, or row by row

`wjGridDraft` keeps the changes until you save or discard them:

```ts
readonly draft = wjGridDraft({ rows: this.shifts, rowId: (shift) => shift.id });
```

```html
<wj-grid
  [rows]="draft.rows()"
  [rowId]="shiftId"
  [cellChanged]="draft.isChanged"
  (cellsChange)="draft.write($event)"
  …
/>
<button (click)="save(draft.changes())">Save {{ draft.count() }}</button>
<button (click)="draft.discard()">Discard</button>
```

- Once your rows have the new values, the changes are gone by themselves: saving needs no call. Call `draft.discard(rowKey)` after you write your rows when the
  server stores another value than it was sent, when a value is an object or a list, or when nothing shows the draft at that time.
- Changes of a row that is no longer in your rows, as on another page of a server, are kept until it is back. Save or ask before you change
  page, or warn with `draft.asideCount()`.
- Where a column's `id` is not the name of a field, give `read` and `write`.
- `cellChanged` marks the cells; its colour is `--wj-grid-cell-changed-color`.

To save each row as the user leaves it, set `rowEditing`:

```html
<wj-grid rowEditing [rows]="draft.rows()" … (rowEditEnd)="onRowEnd($event)" />
```

```ts
onRowEnd({ row, isKept }: WjGridRowEditEnd<Shift>): void {
  if (isKept) { this.saveShift(row); } else { this.draft.discard(row.id); }
}
```

It comes when another row becomes active or focus leaves the grid, and with `isKept: false` when the user presses Escape on the row.

### A menu on cells and headers

With `cellMenu` a right click, a finger held for half a second, Shift+F10 or the ContextMenu key opens a menu on a
data cell of the table. Give a function that returns your items, or `true` for the grid's own only:

```ts
protected readonly cellMenu: WjGridCellMenu<Shift> = ({ row, range }) => [
  { label: 'Open', run: () => this.open(row) },
  { label: 'Delete', startsGroup: true, disabled: row.locked, hint: 'Locked', run: () => this.remove(row) },
];
```

- The function is asked once, when the menu opens. `range` has the marked cells when the menu is on one of them.
- Labels are already translated, and unique in the menu. When `run` is called the menu is closed and the focus is
  back on the cell, where a dialog you open will return it.
- The grid adds Edit on a cell that can be edited (above).
- With `cellSelection` it adds Copy, Paste, Fill down and Select up to here, so a finger can mark and copy too:
  tap the first cell, hold the last one, choose Select up to here. Copy and Paste need HTTPS, and the browser may ask the user.
  It may also clean what a menu copies, so "007" can reach a spreadsheet as 7: Ctrl+C is the exact way.
- The browser's menu stays on links and other widgets of a cell, on marked text, and where there are no items.
- Users do not see that there is a menu: mention it, and offer what matters in another place too.
- `headerMenu` adds items at the end of a column's header menu: `(columnId) => [...]`. It is asked for every column when the
  header is drawn, so keep it quick. Every header menu opens with a right click and a held finger too.

### Search and a filter of your own

`wj-grid-quick-filter` is a field that searches every column of the grid it is bound to. It writes the
grid's `quickFilter`, which you can bind to read or store. `rowFilter` is a rule of yours, on top of
the user's filters:

```html
<wj-grid-quick-filter [for]="grid" />
<button type="button" [attr.aria-pressed]="onlyMyTeam()" (click)="toggleMyTeam()">My team</button>
<wj-grid
  #grid
  [columns]="columns"
  [rows]="rows()"
  [rowFilter]="isWanted"
  [(quickFilter)]="search"
/>
```

```ts
private readonly announcer = inject(LiveAnnouncer);
private readonly grid = viewChild.required<WjGrid<Person>>('grid');
protected readonly search = signal('');
protected readonly onlyMyTeam = signal(false);
protected readonly isWanted = (row: Person): boolean => !this.onlyMyTeam() || row.team === MY_TEAM;

protected toggleMyTeam(): void {
  this.onlyMyTeam.update((onlyMyTeam) => !onlyMyTeam);
  void this.announcer.announce(`${this.grid().filteredRowCount()} people`);
}
```

- A row is found when each word of the search is in the text of some column, whatever the case and the
  accents: "rossi night" finds Ada Rossi's night shift.
- It searches the text `format` gives to a value: give one to a column of objects, and a `value` to a
  column that shows several fields. A column the user hid is not
  searched; one hidden by `hideBelow` is, so a phone finds the same rows. `quickFilter: false` on a
  column leaves it out.
- `rowFilter` runs again when a signal it reads changes. The grid does not announce its result: tell it,
  as above, with `filteredRowCount`.
- With a field of your own bound to `quickFilter`, the announcement and going back to the first page
  are yours too. With two grids on a page, give each control its `label`.

### Card layout

Set `cardBelow` to a width in rem, and each row becomes a card while the grid itself, not the
page, is narrower than that:

```html
<wj-grid-sort-control [for]="grid" />
<wj-grid
  #grid
  [columns]="columns"
  [rows]="people()"
  [cardBelow]="40"
  [(sort)]="sort"
  ariaLabel="People"
>
  <ng-template [wjGridCard]="people()" let-person let-text="text">
    <strong>{{ person.name }}</strong>
    <span>{{ text(bornColumn) }}</span>
    <button type="button" (click)="edit(person)">Edit</button>
  </ng-template>
</wj-grid>
```

- Without a template the grid draws the card: the row header column as its title, then the other
  columns as names and values, with each column's `cell` template or text.
- `[wjGridCard]` takes the rows only for their type, so a misspelt field is a build error. With a
  plain `wjGridCard` the row is `any`. Import `WjGridCard` in the component.
- The context gives the row, `columns` (the ones a card shows, in order), `text(column)` (the
  value as the table shows it) and `section` (`'top'`, `'data'` or `'bottom'`).
- A card shows the columns that `hideBelow` hides, never those the user hid. `rowClass` applies
  to cards, `cellClass` does not. A card is as tall as its content, at least 3 rem, the
  density's row height or its `rowMinHeight`, whichever is more.
- Cards have no header to sort from: place a `wj-grid-sort-control` and name the grid in `for`. It
  offers both directions of each sortable column a card shows, on the grid's own `sort`, and shows
  only with cards. Or show a control of your own while `layout()` is `'cards'`. Neither may change
  the grid's width when it shows, or the two layouts would alternate: above the grid is fine,
  beside it is not.
- Up, Down, the Page keys and Ctrl+Home or End move between cards; Enter or F2 goes to the buttons
  and fields in a card, Escape comes back.
- A switch, on a rotation for example, keeps the row in view and focus where they were. It creates
  the widgets of a card again, so save what a field holds on its `input` event.
- Screen readers on phones: only the cards near the view are in the page. Swiping past the last of
  them with VoiceOver on iOS or TalkBack on Android **has not been tested on real devices**. If a
  screen needs to be sure, draw every card of a page: `growWithRows` with a `wj-grid-paginator`.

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
