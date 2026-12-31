# calculated-columns

## Overview

`WjGridCalculatedColumns` (`wj-grid-calculated-columns.ts`, #886) is a public sibling of the grid: it makes a
column of each entry in the grid's `calculatedColumns`, from an expression such as `[price] * [quantity]`. For the
grid it is a column like the others, so sort, filters, groups, totals, find, copy, files and cards know nothing of it.

## Interface

- Selector `wj-grid-calculated-columns`. Inputs `for` (required, a template reference to a `wj-grid`), `column` (the
  app's last word on a column, D10), `texts` (`WjGridCalculatedTexts`, English by default, D17) and `editable` (`true`
  by default). `add()` and `edit(id)` open the dialog, and are `false` when they cannot (D11).
- Finds the grid's `CalculatedColumnsPort` (`../../core/contracts/calculated-columns-port.ts`) with `gridPortsOf`.
  `CalculatedPlaces` (`../../grid/calculated-places.ts`) is the grid's side: it has the columns that the component made,
  and the grid puts them after those of the app.
- `bind(calculated, onGone)` takes the one place there is and returns the function that leaves it, or `null` when it
  is taken. `onGone` runs when the grid is destroyed first.
- `calculatedColumns(port, options)` (`calculated-columns.ts`): the columns of the list. `calculationOf(port, options)`
  (`calculation.ts`): what they are made from, for the dialog as well; `repeatedIds`: the ids that the app has given
  to its own columns.
- `calculatedMenuItems` (`calculated-menu-items.ts`): what the menu of a header has, and why something cannot be
  chosen.
- `WjGridCalculatedDialog` (`wj-grid-calculated-dialog.ts`, not public): one for each column that is written. `saved`
  gives the entry with its stored text, and `closed` says that nothing changes. `calculated-draft.ts` checks what is
  in its fields, `calculated-insertions.ts` has the list of what can be put in the expression.
- The language is in `../../core/logic/expression-*.ts`; `checkExpressions` is where it starts, and `problemText`
  (`../../core/logic/problem-text.ts`) says in words why an expression is wrong.

## Invariants

- One for each grid: a second one is refused with a dev warning and adds nothing.
- The columns are made from the app's columns, the list, the texts and whether a server has the rows. They must not
  read all the columns of the grid, which they are part of.
- An id of the app wins over the same id in the list (D2), with a dev warning.
- An app column without `field` and `value`, or one of the grid's own (a row selector, a row handle, a row number),
  cannot be in an expression.
- A wrong expression makes a column of blanks whose header description says why, never an error (D9). It is right
  again when what it misses comes back.
- The menu of a column that a pivot made has nothing of this: only the columns of the rows have it (#888).
- `column` cannot change `id`, `type` and `value`, nor make the column editable; its `format` never gets a blank (D10).
- With the rows of a server, a calculated column has no sort, filter, group or total unless `column` turns them on (D15).
- Nothing is calculated for a row that the app pinned, unless it is also a data row (D2).
- `TODAY()` is the day when the columns were made; it does not change at midnight (D16).
- One dialog at a time. It writes to the list as it is when it is saved, and closes without a change when the grid
  goes, `for` changes or the app takes its entry away (D13).
- A column that others use cannot be removed (D11). A removed one leaves its width, sort and filter in the state,
  without effect.
- An expression that is opened and saved is the same text as before: its headers lead back to the same ids (D4).
- A grid without the component does not carry the language or its words, only the model, its cleaning and the port.

## Side Effects

- The place it takes in the grid, the list it writes for the user (`stateChange`), the modal dialog, the focus on the
  header of a new column, and "Column Margin added" in the live region of the grid. The element has no box.

## Verification

- `calculated-columns.spec.ts`, `calculated-draft.spec.ts`, `calculated-insertions.spec.ts`,
  `calculated-menu-items.spec.ts`, `wj-grid-calculated-dialog.spec.ts`; on a real grid,
  `../../grid/calculated-columns.spec.ts` and `../../grid/calculated-writing.spec.ts`; the place, `../../grid/calculated-places.spec.ts`; the state, `../../grid/grid-state.spec.ts`.
