# editing

## Overview

Editing one cell (#279): Enter, F2, typing, a double click or Edit in its menu open a control over the cell, and the app is told
the new value with `cellsChange`. Design: `docs/designs/wj-grid-279-cell-editing.md`.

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
- `WjGridCellEditor` (`wj-grid-cell-editor.ts`): the built-in controls. An
  `EditorField`: `focus` and `text()`, what the control has now.
- `WjGridCellMessage` (`wj-grid-cell-message.ts`): the line under the cell that says why a value cannot be kept, for the grid's controls and
  the app's (#280). `editing-popover.ts` places it, and the large text.
- What each cell is edited with, what it starts with and what its text means: `core/logic/cell-editor.ts`.

## Invariants

- The grid writes no row: `cellsChange` with `source: 'edit'` and the row object of now; the app writes it.
- A field that has what it started with is not read, so a value the control shows only in part stays exact.
- A cell whose value its control cannot carry whole is not editable here (`canEdit`).
- The control is drawn and focused within the event that starts it: the browser writes the first character itself.
- `validate` of the column (#280) is asked about every new value before it is sent; one it refuses is never sent.
- The app's own control stays open while focus is outside the grid; every other one ends.

## Side Effects

- Draws the grid at once (`ChangeDetectorRef.detectChanges()`) and moves focus; makes the cell the active one.
- Announces what cannot be read, "Not changed" for a value that is lost, and "Changed" when the cell does not show the value.
- The control listens to scrolls and to the window's size, to keep its popovers on the cell.

## Verification

- `../../core/logic/cell-editor.spec.ts` and the DOM spec `../../grid/cell-editing.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/cell-edit*.spec.ts'`
