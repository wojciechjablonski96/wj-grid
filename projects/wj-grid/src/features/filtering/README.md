# filtering

## Overview

Filtering by the user (#273): the filter items of the header menu, the dialog that edits the filter
of one column, and the filters in words. The rules that decide which rows pass are pure and live in
`../../core/logic/filter-rows.ts` (#272); `RowModel` applies them. Design:
`docs/designs/wj-grid-273-filter-interface.md`.

## Interface

- `GridFiltering<T>` (`grid-filtering.ts`), built with the `filters` model and a `FilteringPort`:
  - `words` (each filter that takes effect in words, by column id) and `sentence` (all of them, for
    cards), read by the header, the chooser and the dialog;
  - `applyFilter(columnId, filter | null)`, `clearAll()`;
  - a `MenuContributor`: Filter…, Remove filter, Clear all filters (`filter-menu-items.ts`).
- `FilterDialogState<T>` (`filter-dialog-state.ts`), built with a `FilterDialogPort`: `subject` (what
  the dialog is about, `null` while closed), `isStale`, `openFor(columnId, returnTo)`, `onClosed()`.
- `WjGridFilterDialog` (`wj-grid-filter-dialog.ts`), selector `wj-grid-filter-dialog`:
  - Inputs: `subject`, `fold`, `texts`, `idPrefix`, all required.
  - Outputs: `applied` (the filter, or `null` to remove it), `closed`.
  - `close()`, for a column that went.
- `filterText` (`filter-text.ts`), `draftOf`, `readDraft`, `isSameDraft`, `operatorsOf`, `endsOf`,
  `emptyRow` (`filter-draft.ts`): pure.

## Invariants

- `GridFiltering` is the only writer of `filters` after a user action. A write changes one entry, or
  empties the model; entries without effect stay. A filter equal to the one there writes nothing.
- The menu has Filter… on a `filterable` column, Remove filter when its filter takes effect, and
  Clear all filters in any menu while another column is filtered, hidden or not.
- The dialog works on a snapshot. It writes on Apply or Enter only, and nothing when nothing changed.
- Rows with nothing entered are left out. A half-filled one, or a value that cannot be read, stops
  Apply: a message under the field, which takes focus.
- A set of values cannot be shown yet: a condition replaces it, and nothing else but Remove does.
- One dialog of the grid is open at a time.
- A text the browser cannot read ("4e") stays in its field, which the draft never
  writes over; Apply reads the fields again, as a half-typed date sends no event.

## Side Effects

- Each write calls the port's `written` (`stateChange`, and the first page of a bound paginator) and
  announces the filter with the rows left, 300 ms later, when focus is back.
- `openFor` ends a gesture, closes the header menu and hides the tooltip. The dialog calls
  `showModal()`; closing it returns focus as the chooser's does (`../../core/logic/return-focus.ts`).

## Verification

- `filter-text.spec.ts`, `filter-draft.spec.ts`, and on a real grid
  `../../grid/filter-interface.spec.ts`.
- Run (from `client/`): `ng test wj-grid --include='**/filter*.spec.ts'`
