# formulas

## Overview

`WjGridFormulas` (`wj-grid-formulas.ts`, #887) is a sibling of the grid that calculates the formulas in its cells, such
as `=[price]"R-4" * 1.5`, in the columns with `formulas`. The row keeps the formula. What the grid shows, sorts,
filters, groups, adds up, finds, copies and exports is the result. The parts of the grid that fill, copy, paste and edit cells write the formulas, and ask here what a
text is.

## Interface

- Selector `wj-grid-formulas`. Inputs `for` (required, a template reference to a `wj-grid`) and `texts`
  (`WjGridFormulaTexts`, English by default). `resultOf(row, columnId)` gives the app the value of a cell.
- Finds the grid's `CellFormulasPort` (`../../core/contracts/cell-formulas-port.ts`) with `gridPortsOf`.
  `FormulaPlaces` (`../../grid/formula-places.ts`) is the grid's side.
- `formulaColumns(columns, results, texts)` (`formula-columns.ts`): the columns of the app, those with formulas replaced
  by ones whose `value` is the result and whose `cellError` says why there is none.
- `SheetResults` (`sheet-results.ts`): the result of a cell, and its row's address, as signals. It makes a
  `SheetReading` (`sheet-reading.ts`), one revision of the sheet, from a `SheetSource` (`sheet-source.ts`), what stays
  the same while only the rows change.
- `FormulaWriting` (`formula-writing.ts`): reads what people write before it is saved. `lift` and `readBlock` are for
  copies and fills, with the whole block in place but for what is refused; `open` is for a field, and keeps the addresses of that moment until
  its draft is closed. Its words are in `../../core/logic/formula-problem-text.ts`.
- `WrittenCell` (`written-cell.ts`): the `FormulaCell` that the grid edits, over such a draft. `outcome` says what a text puts in the
  cell, a formula or a value (`../../core/logic/written-value.ts`), or why it is refused.
- `FormulaField` (`formula-field.ts`): the field for a formula. `start` is its first text, `line()` the result or what is wrong, half a
  second after the last `onInput`; `explain` shows why a text is refused; `end()` silences it. `takes(place)` and `point(place)` are for a
  press on a cell (D20): `point` writes the reference at the cursor, or in place of the one that the press before wrote.
- `WjGridFormulaField` (`wj-grid-formula-field.ts`, not public): draws a `FormulaField`. The template of `WjGridFormulas` has it, and
  the grid puts that template in the cell; the keys are heard by `../editing`.
- The language and the calculation are in `../../core/logic/formula-*.ts`; `FormulaRevision` is where they start.
- What a cell holds, and whether it is wrong, goes with a replaced column under a symbol
  (`../../core/logic/cell-facts.ts`). `resolveColumn` makes `stored` and `isWrong` of it.

## Invariants

- One for each grid: a second one is refused with a dev warning.
- The sheet is all the `rows` of the app, in their order, whatever is sorted, filtered or closed. The columns are made
  from inputs of the app alone: all the columns of the grid, or the rows shown, would be a circle.
- The list of columns is a new one only when the columns or the language change, not with the rows.
- What writes compares and sends `stored`, never `value`: a result must not take the place of a formula (D10).
- A wrong formula is a blank with the sign of an error. The functions of the app get `null` for it, and its `format` is
  not called. A total over it is a blank too (D13).
- A text that is wrong is not saved, but for what can be repaired elsewhere: a wrong cell that it reads, a key without
  a row that was there when the field opened, and a circle that a block makes (D9, D13).
- A day is given as `YYYY-MM-DD`, also in a column whose other cells hold a `Date` (D3).
- The values of a column are read once for each change of the rows, and only when a formula names the column.
- A row that is not in `rows` (a pinned one, also a copy of a row, or one from before a change) is calculated with its
  own cells, each time it is asked for. It has no address, and no other row can name it (D5).
- The field is under its cell, or above it, never over it: the other cells of the row are there to be pressed (D20).
- The code of the field is reached only from `WjGridFormulas`: an app without formulas does not have it.
- With the rows of a server nothing is calculated: formulas are shown as texts, with a dev warning (D18).
- A column of texts with a `format` has no formulas, with a dev warning (D2).
- A row is found by the text of its key. Of two rows whose keys have the same text, as `12` and `"12"`, the first one
  counts, with a dev warning (D6). The grid warns of two equal keys.

## Side Effects

- The place it takes in the grid, and the dev warnings. The element has no box.

## Verification

- `formula-columns.spec.ts`, `formula-field.spec.ts`, `formula-warnings.spec.ts`, `formula-writing.spec.ts`,
  `../../core/logic/written-value.spec.ts`; on a real grid, `../../grid/formulas.spec.ts`,
  `../../grid/formula-parts.spec.ts`, `../../grid/formula-addresses.spec.ts`, `../../grid/formula-copying.spec.ts`,
  `../../grid/formula-field.spec.ts`, `../../grid/formula-pointing.spec.ts` and
  `../../grid/formula-warnings.spec.ts`; where a press writes, `../../core/logic/formula-insertion.spec.ts`.
