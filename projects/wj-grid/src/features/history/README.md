# history

## Overview

Undo and redo of what the user changed in cells (#281). Design: `docs/designs/wj-grid-281-row-batch-undo.md`.

## Interface

- `CellHistory` (`cell-history.ts`), built with `CellHistoryPort` (`../../core/contracts/cell-history-port.ts`):
  - `note(change)`: called before each `cellsChange`, its own too;
  - `onKey`: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, asked by `KeyRouter` before the other handlers of cells;
  - `undo()`, `redo()`, `clear()`, `canUndo` and `canRedo`: behind `WjGridApi`;
  - `forgetWritten()`: run by an effect of the grid, which the rows run again.
- The steps are plain data, in `../../core/logic/undo-steps.ts`.

## Invariants

- It writes nothing itself: it asks the app with `cellsChange`, `source` `'undo'` or `'redo'`.
- A cell is written only when it has the value the step left there. A value that was sent counts as the cell's until the cell is seen with
  another value than it had then; from then on the cell's own counts.
- A step holds row keys and values, not rows (without `rowId` the key is the row object). One that can write nothing is dropped.
- `validate` is not asked: the value was there.

## Side Effects

- Makes the first written cell that is shown the active one, and announces how many were written.

## Verification

- `../../core/logic/undo-steps.spec.ts` and the DOM spec `../../grid/undo-redo.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/undo-redo.spec.ts'`
