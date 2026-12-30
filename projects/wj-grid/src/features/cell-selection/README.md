# cell-selection

## Overview

The rectangle of cells the user marks, by keyboard and mouse, repeats over the rows below (#276) and
copies and pastes (#277). Designs: `docs/designs/wj-grid-276-cell-selection.md`, `docs/designs/wj-grid-277-clipboard.md`.

## Interface

- `CellSelection` (`cell-selection.ts`): the only writer of the range. Built with `CellSelectionPort`. Its corners move with
  their rows (`held-corners.ts`, #282).
  - `range()`: the marked rows and column ids, for `cellRangeChange`; `edges(row, column)` and
    `isSelected(row, column)`: what a cell shows, by its logical row.
  - `onKey`: asked by `KeyRouter` before `RowSelection`, to which it leaves the rows' keys.
  - `onMouseDown(event, cell)`: Shift+press marks, a plain press ends the range, one for the menu keeps it.
  - `notePress()`, before a press moves the active cell, and `pressStart`, `markFromPress`: Select up to here.
  - `clear()`: ends the range, for a cell that is edited (#279).
  - `dropStale()`: run by an effect of the grid when `isStale()`.
  - `CellRangeCommands`: `preview`, `commit` and `restore`, for a drag.
- `RowMarks` (`row-marks.ts`, #883): marks whole rows from the column of their numbers, by press, Shift+press and
  Enter, asked by `KeyRouter` before `CellSelection`. `cellForMenu` and `markFromPress` serve the menu of a number.
- `CellDrag` (`cell-drag.ts`): what the two drags share: the mouse alone, and the cell under it. The press,
  the threshold, the capture and the frame loop are in `core/services/pointer-drag.ts`, which rows use too (#289).
- `RangeDrag` (`range-drag.ts`): marks cells. A press becomes a drag only in another cell.
- `CellFill` (`cell-fill.ts`): the fill handle and Ctrl+D, asked by `KeyRouter` before `CellSelection`.
  `hasHandle` and `targetEdges` are what a cell shows; `emit` of its port tells the app.
- `CellClear` (`cell-clear.ts`, #281): Delete and Backspace empty the marked cells, or the active one. What empty is comes from
  `../../core/logic/cell-clear.ts`.
- `CellClipboard` (`cell-clipboard.ts`): takes the browser's `copy` and `paste` when the focus is on a cell, the active
  one is a data cell and no gesture runs. Right after a key the focus may still be on the cell before it (#789). `listen()` starts it on the document, `cellSelection` on; it returns what stops it.
  `copy()` and `paste()` do the same from the grid's menu, through `navigator.clipboard`.
  The row for the rest of a group (#785) is copied as an empty line: a paste over the same rows still meets each of them.
- `CellCommands` (`cell-commands.ts`): the grid's own items in the menu of a cell (#278), a `CellMenuCommands`.
- `PointerCells` (`pointer-cells.ts`): the data cell nearest a point, and the scroll at the edges.

## Invariants

- **The end of the range is the active cell.** The corners hold only while it is, and while the row keys of
  the page and the shown columns are those they were set for. Corners and active cell are written
  together, before any effect runs.
- A range of whole rows goes from the last data cell to the first, which is the active one: focus never stays on
  a pressed number.
- One cell is no range, but keeps its corners, so a drag may go back over its first cell.
- While `isPreviewing()` the app gets no event and nothing is announced.
- The place under a pointer comes from row offsets and column widths: right after a scroll the DOM still
  has the old cells.
- A fill or a paste writes no row: the app does. A drag of the fill handle that is interrupted, by a lost
  pointer too, fills nothing.
- A paste from the menu waits for the browser: it writes only when the marked cells, the row keys and the
  columns are still the same.
- Text marked inside the active cell is the browser's to copy, unless there is a range.
- Without `cellSelection` nothing here reads the rows, the columns or the active cell.

## Side Effects

- Moves the active cell, and focus with it; announces the size of the range after a pause, with
  the port's `rangeNote` (the sum, next to a status bar, #292).
- Cancels the `mousedown` of a Shift+press and of a secondary press in the range; a drag drops the
  marked text, captures the pointer on the host, scrolls the grid and swallows its click.
- Cancels a `copy` or `paste` it takes and announces it. The values of the last copy are kept, for an exact
  paste in the same column.
- Cancels the repeats of a held Ctrl+V.
- No tooltip opens while a range is marked.

## Verification

- `../../core/logic/{cell-range,cell-fill,cell-paste,clipboard-table,parse-text}.spec.ts` and the DOM specs `../../grid/{cell-selection,cell-fill,cell-clipboard,row-marks}.spec.ts`
- Run: `ng test wj-grid --include='**/cell-*.spec.ts'`
