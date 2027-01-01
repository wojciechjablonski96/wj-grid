# filtering

## Overview

Filtering by the user (#273): the filter items of the header menu, the dialog that edits the filter
of one column, by condition, by value or by both, the filter row, the filters in words, and the control of the
filter across columns (#787, `docs/designs/wj-grid-787-filter-across-columns.md`). The rules that decide which rows pass are pure and live in
`../../core/logic/filter-rows.ts` (#272); `RowModel` applies them. Design:
`docs/designs/wj-grid-273-filter-interface.md`.

## Interface

- `GridFiltering<T>` (`grid-filtering.ts`), built with the `filters` model and a `FilteringPort`:
  - `words` (each filter that takes effect in words, by column id) and `sentence` (all of them, for
    cards), read by the header, the chooser and the dialog;
  - `applyFilter(columnId, filter | null)`, `clearAll()`, and `clears`, how many times it was called;
  - a `MenuContributor`: Filter…, Remove filter, Clear all filters (`filter-menu-items.ts`).
- `FilterDialogState<T>` (`filter-dialog-state.ts`), built with a `FilterDialogPort`: `subject` (what
  the dialog is about, `null` while closed), `isStale`, `openFor(columnId, returnTo)`, `onClosed()`,
  `distinctValues()`.
- `WjGridFilterDialog` (`wj-grid-filter-dialog.ts`), selector `wj-grid-filter-dialog`:
  - Inputs: `subject`, `distinctValues` (a function, called only to show the values), `fold`,
    `texts`, `locale`, `idPrefix`, all required.
  - Outputs: `applied` (the filter, or `null` to remove it), `closed`.
  - `close()`, for a column that went.
- `filter-answer.ts` (#884, `docs/designs/wj-grid-884-conditions-and-values.md`), pure: which kinds
  the dialog offers (`kindsOf`), on which it opens (`kindOf`), and what Apply does with what it holds
  (`answerOf`).
- `draftOf`, `readDraft`, `isSameDraft`, `operatorsOf`, `endsOf`,
  `emptyRow` (`filter-draft.ts`): pure.
- `WjGridConditionFields` (`wj-grid-condition-fields.ts`), selector `wj-grid-condition-fields`: the
  operator and the values of one condition, drawn by both dialogs. Inputs `row`, `type`, `texts`,
  `names` (`condition-names.ts`: what each control is called), `problem`, `problemId`; output
  `changed`, the whole row; `read()`, the row with what the fields hold now.
- `WjGridFilterValues` (`wj-grid-filter-values.ts`), selector `wj-grid-filter-values`, drawn by the
  dialog: the search, Select all, Only these and a checkbox per value. Inputs `choices`, `fold`,
  `texts`, `locale`, `problemId`; model `checked`, the keys. What it lists and what it means as a filter is
  pure, in `value-draft.ts`; the values come from `../../core/logic/distinct-values.ts`.
- `WjGridFilterCell` (`wj-grid-filter-cell.ts`), selector `wj-grid-filter-cell`: the element is the
  `gridcell` of a column in the filter row.
  - Inputs, all required: `columnId`, `header`, `type`, `filterable`, `filter` (the one that takes
    effect), `words`, `clears`, `fold`, `texts`, `idPrefix`, `hintId`.
  - Outputs: `applied` (the filter, or `null`), `opened` (the button asks for the dialog),
    `problemChange` (the message of a value that cannot be read, or `null`).
  - Which filters its control shows and writes is pure, in `simple-filter.ts`. `isSameFilter`
    (`../../core/logic/same-filter.ts`) compares two filters by what they ask.
- `QuickFiltering` (`quick-filtering.ts`, #274), built with the `quickFilter` model and a
  `QuickFilteringPort`: `text` and `apply(text)`, the `QuickFilterPort` the grid registers for the
  control.
- `WjGridQuickFilter` (`wj-grid-quick-filter.ts`), selector `wj-grid-quick-filter`, public: a sibling of
  the grid. Inputs `for` (the grid, required) and `label`.

The filter across columns (#787):

- `CombinedFiltering` (`combined-filtering.ts`), built with the `combinedFilter` model and a
  `CombinedFilteringPort`: the `CombinedFilterPort` the grid registers for the control, with
  `apply(filter | null)` and `dialogOpens()`, by which the control says that its dialog is open.
- `WjGridCombinedFilterBar` (`wj-grid-combined-filter-bar.ts`), selector `wj-grid-combined-filter`,
  public: a sibling of the grid. Inputs `for` (the grid, required) and `label`. The filter in words,
  how many conditions have no effect, the button that opens the dialog and the one that removes.
- `WjGridCombinedFilterDialog` (`wj-grid-combined-filter-dialog.ts`), drawn by the bar while open:
  inputs `port` and `idPrefix`, outputs `applied` and `closed`. It draws the outermost
  `WjGridCombinedGroup` (`wj-grid-combined-group.ts`), which draws the groups in it.
- `CombinedEditor` (`combined-editor.ts`): the state that the dialog and its groups share, and what
  the user does to it. `combined-draft.ts`: that state as plain data, its changes and its reading as a
  filter; `combinedFilterText`, `combinedConditionText` (`combined-filter-text.ts`): pure.

## Invariants

- `GridFiltering` is the only writer of `filters` after a user action. A write changes one entry, or
  empties the model; entries without effect stay. A filter equal to the one there writes nothing.
- The menu has Filter… on a `filterable` column, Remove filter when its filter takes effect, and
  Clear all filters in any menu while another column is filtered, hidden or not.
- The dialog works on a snapshot. It writes on Apply or Enter only, and nothing when nothing changed.
- Rows with nothing entered are left out. A half-filled one, or a value that cannot be read, stops
  Apply: a message under the field, which takes focus.
- A filter is conditions, a set of values, or conditions with a set (`andValues`): a row must then
  pass both. Both are offered where there is a list and the server reads them (`canAskBoth`), never on
  a `boolean` column; a filter that has both always shows both.
- Each half keeps its draft until the dialog closes, whatever kind is shown. Apply reads the halves
  shown: from both, one kind alone drops the other half; from one kind to the other, a kind with
  nothing entered changes nothing.
- A half the user did not change is written as it was, also what its controls cannot show.
- The problems are shown one at a time, the conditions first.
- The values and their counts are those of all the rows, whatever the filters, as they were when first
  shown. Values of the current set that no row has come first, with 0, or without a count on a column
  that has no list.
- Values that the app gives are followed while the dialog is open. A new one is checked when no set of
  values is there; one that goes and comes back is as the user left it.
- Everything checked is no filter, or no set beside the conditions; nothing checked stops Apply.
- The search is there from 10 values, and stays when they get fewer while the list is shown. At most 200 values are drawn, but Select all and Only these act on all the search finds.
- A field of the filter row applies 300 ms after its last change, or on Enter. Leaving it applies
  nothing at that moment, but reads it again: some changes of a date send no event.
- A field is rewritten only when its column's filter is not the one it wrote or was given last, or
  after `clearAll()`. It checks after each of its own writes too: the app may refuse one. Its value is set on the element, never bound.
- A value that cannot be read is a problem only on Enter or on leaving.
- `QuickFiltering` is the only writer of `quickFilter` after a user action. Each write emits
  `stateChange`; only one that changes the words goes to the first page and is announced.
- One dialog of the grid is open at a time, that of the filter across columns included (#991).
- `CombinedFiltering` is the only writer of `combinedFilter` after a user action. A write goes to the
  first page and is announced only when what takes effect changes.
- The dialog across columns reads the filter and the columns when it opens, and keeps them. It writes
  on Apply only, and nothing when nothing changed; what its controls cannot show stays as it is, in words.
- It closes without writing when the bar turns to another grid. Whatever way it closes, focus goes to
  the bar's button; in it, focus never lands on a button that removes.
- Every control in it has a name of its own, with the place of its condition: "Condition 2.1, column".
- A half-typed value goes back to the last one that could be read when the kind changes.
- A text the browser cannot read ("4e") stays in its field, which the draft never
  writes over; Apply reads the fields again, as a half-typed date sends no event.

The side panel (#292, `../../grid/grid-panel.ts`) opens the dialog with the element it was pressed on, and removes filters
through `GridFiltering`.

## Side Effects

- Each write calls the port's `written` (`stateChange`, and the first page of a bound paginator) and
  announces the filter with the rows left, 300 ms later, when focus is back.
- `openFor` ends a gesture, closes the header menu and hides the tooltip. The dialog calls
  `showModal()`; closing it returns focus as the chooser's does (`../../core/services/return-focus.ts`).

## Verification

- `filter-answer.spec.ts`, `filter-draft.spec.ts`, `value-draft.spec.ts`, and on a real grid
  `../../grid/filter-interface.spec.ts`, `../../grid/filter-both.spec.ts`,
  `../../grid/remote-filter-both.spec.ts` and `../../grid/filter-row.spec.ts`; `simple-filter.spec.ts`;
  `../../grid/quick-filter.spec.ts`.
- The filter across columns: `combined-draft.spec.ts`, `combined-filter-text.spec.ts`,
  `combined-filtering.spec.ts` and, on a real grid, `../../grid/combined-filter-bar.spec.ts`.
- Run: `ng test wj-grid --include='**/filter*.spec.ts' --include='**/combined-*.spec.ts'`
