# wj-grid #288: cells over several rows or columns, and rows that are one cell

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-25
- **Issue:** [#288](https://github.com/wojciechjablonski96/rota/issues/288)
- **Builds on:** [#258 focus](./wj-grid-258-aria-keyboard-texts.md), [#267 column window](./wj-grid-267-column-virtualisation.md), [#268 row heights](./wj-grid-268-row-height.md), [#276 marked cells](./wj-grid-276-cell-selection.md), [#285 groups](./wj-grid-285-row-grouping.md), [#287 row details](./wj-grid-287-row-details.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

Three things an app cannot do today: show a value once for the rows below that repeat it, let a cell take the room of the ones after it, and put a row between the others that has no columns at all.

```html
<wj-grid [rows]="shifts()" [rowId]="idOf" [columns]="columns" [fullWidthRow]="isNotice">
  <ng-template [wjGridFullWidthRow]="shifts()" let-shift>{{ shift.notice }}</ng-template>
</wj-grid>
```

```ts
readonly columns: WjGridColumn<Shift>[] = [
  { id: 'unit', header: 'Unit', field: 'unit', spanRows: true },
  { id: 'mon', header: 'Mon', field: 'mon', spanColumns: (shift) => (shift.isLeave ? ['tue', 'wed'] : []) },
  { id: 'tue', header: 'Tue', field: 'tue' },
  { id: 'wed', header: 'Wed', field: 'wed' },
];
```

**Words.** A *run* is a series of rows, one after the other, that share a value in a column with `spanRows`. A cell with `spanColumns` *covers* the cells after it that it takes the room of; those are *covered*. A *full-width row* is a row of the app drawn as one cell.

## Goals

- The three of them in a table, with every key, the mouse and code, with virtual rows and columns.
- Hidden values never leave or change by accident: what is covered is not copied, filled, pasted on, cleared or edited.
- A grid that uses none of them does no more work than today.

## Non-Goals

- A real `rowspan`: one element over many rows (see Alternatives).
- Spans in headers: groups of columns do that (#264).
- One tall text spread over the rows of a run: each row keeps the height it has.
- Full-width rows in a tree, and full-width pinned rows.

## Decisions

### Runs of rows (PR 1)

- **D1. `spanRows?: boolean | ((row: T, above: T) => boolean)`** on a column. `true` joins a row to the one above when their `valueKey` (#272) is the same: the column's own, else the day in a `date` column, else the value. Two blanks are not joined. The function decides alone, for a run that must end with another column's: `(row, above) => row.unit === above.unit && row.role === above.role`.
  - A run is broken by what stands between two rows: a group row, a footer, an open detail, a full-width row, the edge of a page. Pinned rows have no runs.
  - Nothing is computed ahead. Whether a cell is joined to the one above is asked for the drawn cells only, from two items next to each other, so 50 000 rows cost what 50 do.
- **D2. Each row keeps its cell.** A run is only a look: every cell stays where it is, with its value, focus, marks, editor and place in what is copied. So sorting, filtering, editing one row of a run (which splits it), `remote`, totals and virtual rows need nothing.
  - The value shows in the first row of the run. When that is above the view it shows in the first row wholly in view, or in the last row of the run when none is (whose text may be cut, as that of any row there). That row is one computed index, from `RowLayout.indexAt` under the header and the stuck groups. A grid that grows with its rows does not know what is in view, and shows it in the first.
  - The others hide it with `opacity: 0` on a wrapper of the content, so a screen reader still reads every row's value: better support than `rowspan` has in grids. The cell that has the focus, or holds it, shows its own value. Errors, "changed" marks and flashes are not hidden: they are about one row.
  - A hidden template takes no pointer (`pointer-events: none`); a press falls on the cell, which then shows it.
  - Between two rows of a run the line, which is the border of the row, is covered by the cell: it reaches a line's width past its row's content, and paints the grid's background, `Canvas` in forced colours, without the stripe; the tint of hover, selection and focus stays that of its row. A colour the app gives with `rowClass` does not show there: it would cut the run up, and `cellClass` can give one. The stripe gets a variable of its own for this, as today it shares one with them.
- **D3. Where it does nothing:** in cards; in the selector column; in the label column of a grid with groups, a tree or details, whose cells name the row or hold a button.

### Cells over columns (PR 2)

- **D4. `spanColumns?: (row: T) => readonly string[]`** on a column: the ids of the columns the cell covers in this row. It covers those that follow it without a gap; the first shown column that is not among them ends it. Ids and not a number, because the user moves and hides columns: a column that is moved away shows its own cell again, and none is ever covered that the app did not name.
  - It also ends at the edge of the pinned columns, before the selector and the label column. In data rows the label column does not span while it holds buttons (as D3); in pinned rows, which have none, it does.
  - A covered cell covers nothing itself.
  - Cells of a run (D1) are joined only when they cover the same columns.
  - Pinned rows span too: "Total" over the first three columns.
- **D5. The rules are pure,** in `core/logic/column-spans.ts`: from a row and the shown columns, the cell over a place and the last column it covers. A drawn row asks once per draw; a key, a copy or a paste asks for the rows it touches. Nothing is kept, as for `cellClass`, so the function may read signals and must be quick. Without a column that spans nothing is asked.
- **D6. Drawing.** A row with a span has its own list of cells and gaps, made from that of `ColumnWindow`: each place that would be drawn gives the cell over it, once, and gaps fill the rest. So a cell whose own column is out of view is drawn when one it covers is in view, or has the focus.
  - Its width is the sum of the `solvedWidths` it stands for, as that of a group header (#264); pinned to the end, it is placed by the last column it covers. It has `aria-colspan`; `aria-colindex` stays its own.
  - Fitting a column to its content passes by cells that cover others.
- **D7. The focus keeps the place the user is at, covered or not,** as a card keeps its table column (#328, D9). Only its element is another: `cellAt`, `tabIndexOf` and `isActive` take the cell over a covered place, and `positionOf`, from an element back to a place, keeps the column of the focus when that is on the cell already, or when the cell has no column. So Enter, Escape and a press on a widget keep it too, and Up, Down, the Page keys, details, recovery and the end of a range need no rule, and a column moved out of a span shows its own cell with the focus.
  - Left and Right go on from the first and the last column of the cell, and stop in the own column of the cell they reach, with Shift too: so Shift+Left onto a wide cell marks it. A press on another cell goes to its own column.
  - What acts on the one active cell acts on the cell over it: `source` of `CellSelection` (copy, fill, menu), `activePlace` of `CellEditing`, `activeError` of `WjGrid`, the row toggles.
  - A range that starts on such a cell starts in the cell's own column and moves on from there, so Shift+Down marks one column. Once there is a range, its end is the place of the focus, covered or not: `activePlace` of `CellSelection` stays as it is, and only `source`, the anchor of a new range and `notePress` take the cell over it.
  - Opened by key while there is a range, the cell menu is that of the range, whatever cell its end is drawn as, and moves no focus.
- **D8. A covered cell is no cell** for what reads or writes cells.
  - A range stays a rectangle and does not grow to whole spans. The cell that covers is marked when a column of the range is its own, with the end edge on the last column of the range it covers. The fill handle is on the cell over the end corner, when that is marked. A range may end on a cell that is not marked, with the focus ring on it.
  - The pointer is over the cell that is drawn there: a press becomes a drag only over another drawn cell. In the row where the drag began, the end is the own column of the cell under the pointer; in the other rows it is the column under it, so a drag down one column stays in it.
  - Copied, a covered cell is an empty text without an exact value, so it is pasted as the empty text it shows. `CopiedCells.values` holds a box or `null` for each cell, as it does today for each row.
  - Fill, paste, clear and editing pass it by, as a cell that is not editable: one test, `isEditableAt` with the span of the row, for `cell-fill`, `cell-paste`, `cell-clear` and `cell-editor`. So Tab in an editor goes to the next cell that is drawn, and an edit whose cell becomes covered ends as one whose column went (so Tab from a value that makes the span ends on the wide cell). A fill leaves out a column where the cell it repeats is covered.
  - Undo and redo are not held to it: they put back what the grid itself asked for, and the step may be what made the span. The focus then goes to the cell over the covered one.
  - Its error, "changed" mark and flash are not shown (nor the flash of a wide cell whose own column is out of view), and `CellErrors` does not announce its error.
  - Sorting, filtering, the quick filter and totals still use the value of every row: they are about the data. The TSDoc says so.

### Full-width rows (PR 3)

- **D9. `fullWidthRow = input<(row: T) => boolean>()` and `ng-template[wjGridFullWidthRow]`** with `{ $implicit: row }`, typed as `wjGridRowDetail`. Without the template the input does nothing, with a dev warning.
  - It is a row of the app: sorted, filtered, grouped, paged and counted as the others, with the height the others have (`rowMinHeight`, or its content in rows sized by content). Without a value in the sorted column it goes last, in both directions, as every blank, and a filter on a column may hide it. An app that wants it at a place gives the row the values that put it there, or leaves those columns not sortable; the README says so.
  - Only data rows are asked for, not pinned ones.
  - It is never selected: `selectsNothing` is true for it, as for a footer, and it is left out of `selectableKeys` and of the rows a group selects. It has no checkbox, no `aria-selected` and no detail. A group with only such rows has no checkbox.
- **D10. One cell, with the focus of a cell.** The row holds one `gridcell` with `aria-colindex="1"` and `aria-colspan` over all columns, as wide as the grid's box and stuck to its start, as a detail is (#287, D6). It stands for every place of its row, as a card does, by the rule of D7: Up and Down go through it in the same column, and a range or a selection that ends on it goes on. Left, Right, Home and End do nothing, with Shift too. Enter, F2 and Escape work as in a cell with widgets, whose Tab cycles.
  - The cell has `data-wj-grid-cell` and `data-wj-grid-full-row`, and no `data-col`: a press keeps the column of the focus, and what looks for a column in a cell finds none. So no press or drag starts a range there (Shift with a key does, in the column of the focus), and it has no tooltip and no cell menu, and a range that ends there stays when the key of the menu is pressed; those that would read the column say so by the attribute.
  - For what reads or writes cells it is as a group row: `rowAt` gives no row, `mayWrite` is false (undo and redo still write there, as in a covered cell), `CellFill` leaves it out of the rows it repeats and of those it fills, so Ctrl+D repeats the first row that has cells, and it is not among the `rows` of `cellRangeChange`. It is not marked. Copied in a range, it is a line of empty texts; alone, it copies nothing. Totals count it, as every row of the app. It does not flash.
- **D11. Cards.** A full-width row is a card that holds the template.
- **D12. Dev warnings:** `fullWidthRow` without the template, or with `parentId`; `spanRows` or `spanColumns` on the selector column.

## Alternatives

- **One element for a run,** as tall as its rows. It must be drawn while any of its rows is, with a height that changes with each measure, over rows painted after it; focus, ranges and editing would need a cell for rows that have none. All that, for a text in the middle of the block.
- **`spanRows` as a number of rows.** The app would count again after every sort and filter, which it does not see.
- **`spanColumns` as a number.** With columns the user moves, hides and pins, it covers columns the app never meant to hide.
- **A range that grows to whole spans,** as in a spreadsheet. Dragging down one column past a wide cell would mark every column it covers, in all rows, and each step would look at every row of the range.
- **A focus that always moves to the drawn cell,** and remembers the column aside. Tried first in this design. A range holds only while the focus is at its end, so one that ends on a covered place would vanish, and the memory is lost wherever a focus is built again.
- **A kind of focus for full-width rows,** as details have. Ranges and row selection step from cell to cell, and would stop at each such row. A detail lies between two rows; this is a row.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| A reader of the active cell that takes its column for a drawn one | D7 lists them; a spec that walks a grid of spans with every key, and one that acts from a covered place with each feature |
| A reader of cells by column that finds none in a row | the readers of `data-col` are listed in PR 2, each with what it does |
| The first row in view changes at each row scrolled, and draws again | only the cells joined to the one above read it; a bench of scrolling with two columns of runs |
| A screen reader reads the value of a run in each row | meant: that is the value of the row |

## Implementation Plan

1. **PR 1:** D1 to D3; demo of a roster by unit and role; bench.
2. **PR 2:** D4 to D8; `cellAt`, `tabIndexOf`, `isActive` and `positionOf` learn that an element may stand for several places, as they know for cards; demo with leave over days and a pinned "Total".
3. **PR 3:** D9 to D12, on the same rule; demo with a notice between rows. Closes the issue.

Each with README, TSDoc and API report. Specs, test first, with real keys: runs that sorting, filtering, an edit, a group, a detail and a page break; a run that began above the view; the value a screen reader gets in each row; each reader of cells on a covered cell, in both directions of writing; columns moved, hidden and pinned away from a span; a span out of the window on either side; the column kept across a wide cell; copy and paste across spans and full-width rows; Shift+Down, a drag and Ctrl+A that end on a covered place and on a full-width last row; a range of selected rows across a notice; a detail entered and left from a wide cell; Tab in an editor over a covered cell; Shift+Down from a covered place marks one column; Shift+Left onto a wide cell; a shaky click in one; Shift+F10 at the end of such a range; undo of a paste that made a span; Ctrl+D with a notice as the first row; Enter and Escape in a full-width row, then Down; focus when a row becomes full-width; widgets in one. By hand: 360, 840 and 1280 px, dark, forced colours, 200 % font size.
