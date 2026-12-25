# validation

## Overview

What the app says is wrong with a cell (#280): `CellErrors` announces the errors that come to the cells the user changed, maybe later and
from a server. Design: `docs/designs/wj-grid-280-cell-validation.md`.

## Interface

- `CellErrors` (`cell-errors.ts`), built with `CellErrorsPort` (`../../core/contracts/cell-errors-port.ts`):
  - `watch(changes)`: called before each `cellsChange`, so an error set by its handler counts as new;
  - `check()`: run by an effect of the grid, which the signals the app's `cellError` reads run again;
  - `stop()`: when the grid is destroyed.
- `errorOf` and `refusalOf` (`../../core/logic/cell-validation.ts`): the two questions to the app. The template draws the first; editing,
  filling and pasting ask the second before a value is sent.
- The line under a field is `WjGridCellMessage`, in `../editing/`.

## Invariants

- Only cells the user changed are announced, each error once; an error on another cell is the app's to tell.
- It looks at every row and column, shown or not: a sort, a page or a filter may have moved the cell away.
- An error is new when it differs from the one before the change, or when the cell has the value that was sent.
- Without `cellError` on a column nothing here reads the rows.

## Side Effects

- Announces after 300 ms, with an announcement that is waiting said first.

## Verification

- `../../core/logic/cell-validation.spec.ts` and the DOM spec `../../grid/cell-errors.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/cell-errors.spec.ts'`
