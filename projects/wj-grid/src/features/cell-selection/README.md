# cell-selection

## Overview

The rectangle of cells the user marks, by keyboard and mouse, and repeats over the rows below (#276, design in
`docs/designs/wj-grid-276-cell-selection.md`).

## Interface

- `CellSelection` (`cell-selection.ts`): the only writer of the range. Built with `CellSelectionPort`.
  - `range()`: the marked rows and column ids, for `cellRangeChange`; `edges(row, column)` and
    `isSelected(row, column)`: what a cell shows, by its logical row.
  - `onKey`: asked by `KeyRouter` before `RowSelection`, to which it leaves the rows' keys.
  - `onMouseDown(event, cell)`: Shift+press marks, a plain press ends the range, one for the menu keeps it.
  - `dropStale()`: run by an effect of the grid when `isStale()`.
  - `CellRangeCommands`: `preview`, `commit` and `restore`, for a drag.
- `CellDrag` (`cell-drag.ts`): what the two drags share: the press followed on the document, the
  threshold, the capture, the frame loop. A `GestureOwner`.
- `RangeDrag` (`range-drag.ts`): marks cells. A press becomes a drag only in another cell.
- `CellFill` (`cell-fill.ts`): the fill handle and Ctrl+D, asked by `KeyRouter` before `CellSelection`.
  `hasHandle`, `targetEdges` and `isReadonly` are what a cell shows; `emit` of its port tells the app.
- `PointerCells` (`pointer-cells.ts`): the data cell nearest a point, and the scroll at the edges.

## Invariants

- **The end of the range is the active cell.** The corners hold only while it is, and while the row keys of
  the page and the shown columns are those they were set for. Corners and active cell are written
  together, before any effect runs.
- One cell is no range, but keeps its corners, so a drag may go back over its first cell.
- While `isPreviewing()` the app gets no event and nothing is announced.
- The place under a pointer comes from row offsets and column widths: right after a scroll the DOM still
  has the old cells.
- A fill writes no row, and a drag of it that is interrupted, by a lost pointer too, fills nothing.
- Without `cellSelection` nothing here reads the rows, the columns or the active cell.

## Side Effects

- Moves the active cell, and focus with it; announces the size of the range after a pause.
- Cancels the `mousedown` of a Shift+press and of a secondary press in the range; a drag drops the
  marked text, captures the pointer on the host, scrolls the grid and swallows its click.
- No tooltip opens while a range is marked.

## Verification

- `../../core/logic/{cell-range,cell-fill}.spec.ts` and the DOM specs `../../grid/{cell-selection,cell-fill}.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/cell-*.spec.ts'`
