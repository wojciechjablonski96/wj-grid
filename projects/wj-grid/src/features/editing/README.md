# editing

## Overview

Editing one cell (#279): Enter, F2, typing, a double click or Edit in its menu open a control over the cell, and the app is told
the new value with `cellsChange`. Design: `docs/designs/wj-grid-279-cell-editing.md`. A long list of options is searched in the cell
(#786): `docs/designs/wj-grid-786-searchable-options.md`. In a column with `formulas` the key `=` opens a field for a formula (#887, D15): `docs/designs/wj-grid-887-cell-formulas.md`.

## Interface

- `RowEditing` (`row-editing.ts`, #281), built with `RowEditingPort`: tells the app, with `rowEditEnd`, when the user is done with the rows they
  changed. `note` before each `cellsChange`; `settle` after a render, run by an effect of the grid, so the rows have the last value; `onKey`: Escape
  gives the active row up, asked by `KeyRouter` after `CellSelection`.
- `CellEditing` (`cell-editing.ts`): the only writer of the cell that is edited. Built with `CellEditingPort`.
  - `edited()`, `isEditing(rowKey, columnId)`, `error()`: what the template draws; `isReadonly` is `aria-readonly` of a cell.
  - `onKey`: asked by `KeyRouter` after the menus; `onFieldKey` gets every key while a cell is edited.
  - `onDoubleClick`; `menuItems` and `runMenuItem` (a `CellMenuCommands`): the other ways to start.
  - `takesFocusBack(event)`, asked before `GridFocus` hears a `focusin`; `onFocusIn`, `onFocusOut`; `staysOpen()`, for `GridFocus`.
  - `dropStale()`: run by an effect of the grid when `isStale()`.
  - `onChosen()`: an option of the list was pressed. `onMouseDown`, before every press on the grid: tells the double click that
    chose an option from the next one.
- `CellPointing` (`cell-pointing.ts`, #887, D20), as `CellEditing.pointing`: a press on a cell while a formula is written. `takes(event)` is asked
  by the grid before a press starts anything else; `onMouseDown` writes the reference, or gives `false`.
- `CellPlaces` (`cell-places.ts`): where the cells that can be edited are by now, by row and column or by element. It changes nothing.
- `WjGridCellEditor` (`wj-grid-cell-editor.ts`): the built-in controls. An
  `EditorField`: `focus` and `text()`, what the control has now.
- `OptionList` (`option-list.ts`, #786): one open list. `type`, `move`, `moveTo` and `askAgain` say what the user does; `status()`, `found()`,
  `active()` and `checked()` are what is drawn; `choice('chosen' | 'left')` is what it gives at the end; `end()` silences it. `CellEditing` makes it and ends it, also in `destroy()`, when the grid goes.
- `OptionLoads` (`option-loads.ts`, #786): the questions of one open list to the app's function. `want(text)` asks when typing rests, `askNow()`
  at once, `stop()` gives up; `status()` and `options()` are the answer.
- `WjGridOptionSearch` (`wj-grid-option-search.ts`, #786): draws that list in a popover, and its field, an `EditorField` without `text()`.
  `ListPlacement` (`list-placement.ts`) keeps the popover beside the cell.
- `WjGridCellMessage` (`wj-grid-cell-message.ts`): the line under the cell that says why a value cannot be kept, for the grid's controls and
  the app's (#280). `../../core/services/editing-popover.ts` places it, and the large text.
- The field for a formula (#887) is a `FormulaEditor` (`../../core/contracts/formula-editor.ts`): `CellFormulas` gives it, and the grid puts
  its template in the cell. It is made and drawn in `../formulas`.
- `fieldOutcome` (`field-outcome.ts`): what the text of a field puts in the cell, a formula or a value, or why it is refused. It changes nothing.
- What each cell is edited with, what it starts with and what its text means: `core/logic/cell-editor.ts`.

## Invariants

- The grid writes no row: `cellsChange` with `source: 'edit'` and the row object of now; the app writes it.
- A field that has what it started with is not read, so a value the control shows only in part stays exact.
- In a field that typing opened, a composition that is cancelled leaves nothing written, so the cell keeps its value (D6); a text that was
  written and then deleted clears it. The field for formulas does the same.
- A cell whose value its control cannot carry whole is not editable here (`canEdit`).
- The control is drawn and focused within the event that starts it: the browser writes the first character itself.
- `validate` of the column (#280) is asked about every new value before it is sent; one it refuses is never sent.
- An option that is only the first found is kept by Enter, Tab and a press, never by focus that leaves (#786, D6).
- Options are of the text in the field, or not shown: the old ones leave with the key, before the question is asked. An answer is not searched again.
- What did not load, or not yet, is said by the line in place of the options, never as an error of the field.
- Only the options in view are drawn, and the active one; all have the same height, measured on the longest labels.
- The popover of the list chooses its side again only when the cell or the window moves, with room for the reason of a refusal, which it
  holds itself.
- The text is searched while an input method composes it, and never written back to the field: that would disturb the composition.
- A text that starts with `=` is a formula in every field of a column with `formulas`; any other one is a value, read as the column's own
  field reads it (`core/logic/written-value.ts`). `validate` is asked about the result.
- While a field in which a formula can be written is open, its `FormulaCell` keeps the numbers of the rows; it is closed with the field, however that ends.
- A press that writes a reference selects, drags and sorts nothing, and the field keeps the focus. One on a button in a cell is the button's.
- Where formulas are not calculated, a cell with one is not opened; it can be cleared (#887, D2).
- The app's own control stays open while focus is outside the grid; every other one ends.

## Side Effects

- Draws the grid at once (`ChangeDetectorRef.detectChanges()`) and moves focus; makes the cell the active one.
- Calls the app's function for the options, aborts it when its answer is not needed, and hands its failures to the `ErrorHandler`.
- Announces what cannot be read, how many options were found, that they are slow or did not load, "Not changed" for a value that is lost, and "Changed" when the cell does not show the value.
- The control listens to scrolls, to the window's size and to its part in view (`visualViewport`), to keep its popovers on the cell.

## Verification

- `../../core/logic/cell-editor.spec.ts` and the DOM spec `../../grid/cell-editing.spec.ts`
- Formulas: the DOM specs `../../grid/formula-field.spec.ts` and `../../grid/formula-pointing.spec.ts`
- The list: `../../core/logic/option-search.spec.ts`, `option-list.spec.ts`, `option-loads.spec.ts` and the DOM specs
  `../../grid/option-{search,loading,paste}.spec.ts`
- Run: `ng test wj-grid --include='**/{cell-edit*,formula-field,formula-pointing,option-*}.spec.ts'`
