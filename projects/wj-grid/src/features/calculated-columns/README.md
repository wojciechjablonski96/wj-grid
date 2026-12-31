# calculated-columns

## Overview

`WjGridCalculatedColumns` (`wj-grid-calculated-columns.ts`, #886) is a public sibling of the grid: it makes a
column of each entry in the grid's `calculatedColumns`, from an expression such as `[price] * [quantity]`. For the
grid it is a column like the others, so sort, filters, groups, totals, find, copy, files and cards know nothing of it.

## Interface

- Selector `wj-grid-calculated-columns`. Inputs `for` (required, a template reference to a `wj-grid`), `column` (the
  app's last word on a column, D10) and `texts` (`WjGridCalculatedTexts`, English by default, D17).
- Finds the grid's `CalculatedColumnsPort` (`../../core/contracts/calculated-columns-port.ts`) with `gridPortsOf`.
  `CalculatedPlaces` (`../../grid/calculated-places.ts`) is the grid's side: it has the columns that the component made,
  and the grid puts them after those of the app.
- `bind(calculated, onGone)` takes the one place there is and returns the function that leaves it, or `null` when it
  is taken. `onGone` runs when the grid is destroyed first.
- `calculatedColumns(port, options)` (`calculated-columns.ts`): the columns of the list. `repeatedIds`: the ids that
  the app has given to its own columns.
- `problemText(problem, stored, notation, texts)` (`problem-text.ts`): why an expression is wrong, in words.
- The language is in `../../core/logic/expression-*.ts`; `checkExpressions` is where it starts.

## Invariants

- One for each grid: a second one is refused with a dev warning and adds nothing.
- The columns are made from the app's columns, the list, the texts and whether a server has the rows. They must not
  read all the columns of the grid, which they are part of.
- An id of the app wins over the same id in the list (D2), with a dev warning.
- An app column without `field` and `value`, or one of the grid's own (a row selector, a row handle, a row number),
  cannot be in an expression.
- A wrong expression makes a column of blanks whose header description says why, never an error (D9). It is right
  again when what it misses comes back.
- `column` cannot change `id`, `type` and `value`, nor make the column editable; its `format` never gets a blank (D10).
- With the rows of a server, a calculated column has no sort, filter, group or total unless `column` turns them on (D15).
- Nothing is calculated for a row that the app pinned, unless it is also a data row (D2).
- `TODAY()` is the day when the columns were made; it does not change at midnight (D16).
- A grid without the component does not carry the language or its words, only the model, its cleaning and the port.

## Side Effects

- The place it takes in the grid. The element has no box.

## Verification

- `calculated-columns.spec.ts`, `problem-text.spec.ts`; on a real grid, `../../grid/calculated-columns.spec.ts`; the
  place, `../../grid/calculated-places.spec.ts`; the state, `../../grid/grid-state.spec.ts`.
