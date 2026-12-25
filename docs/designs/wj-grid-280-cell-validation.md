# wj-grid #280: validation of cells

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#280](https://github.com/wojciechjablonski96/rota/issues/280)
- **Builds on:** [#279 cell editing](./wj-grid-279-cell-editing.md) (D5, D6, D9), [#276](./wj-grid-276-cell-selection.md) (`cellsChange`), [#277 clipboard](./wj-grid-277-clipboard.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The app says what is wrong with a value, in its own words, at two moments. `validate` on a column refuses a value before it is
sent: the field stays open with the message. `cellError` on a column marks a cell that is shown with an icon and the message, whatever put the value
there: the user, the server, a check that ended later.

```ts
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: true,
  validate: (hours) => (Number(hours) > 24 ? t('tooManyHours') : null),
  cellError: (row) => this.serverErrors().get(row.id)?.hours ?? null }
```

## Goals

- A rule of the app stops a wrong value where it is typed, and says why.
- A cell with a wrong value is recognised without colour, by eye, keyboard and screen reader.
- A check that takes time, such as a call to a server, needs no waiting in the field.

## Non-Goals

- Built-in rules (required, minimum…) and their texts: one line in the app. Rules across rows: `cellError` can compute them.
- Holding wrong values back, or sending many at once: #281. A list of all errors of the grid.
- Warnings that are not errors.

## Decisions

- **D1. `validate?: (value: unknown, row: T) => string | null`** on a column. Called with a value that is about to be sent, and
  the row as it is. A string that is not empty refuses it; the text is the app's, already translated.
  - It is asked after the value is read and found new (#279, D6), so a cell that was wrong already is not a trap: Enter on an untouched
    field ends it.
  - A rule that compares two editable cells belongs to `cellError`: a paste changes both, and each would be checked against the old other.
  - It must answer at once. What takes time belongs to D3; a promise is refused by the type.
- **D2. A refused value** keeps the field open as a text that cannot be read does (#279, D6): `aria-invalid`, the line under it with the app's
  message, announced. When focus leaves a built-in field, the value is dropped and the grid announces "Not changed" with the message.
  - The app's own control (#279, D9) gets the same line under its cell, drawn by the grid, and in its context `error: Signal<string | null>` and `errorId: string`, for its `aria-invalid` and
    `aria-describedby`. `change` clears the error. A value refused while focus is outside the grid is not sent; the line shows, is announced, and the control
    stays open. A press or focus on another cell drops it. The checkbox and the select get both attributes too.
  - Filling and pasting ask it only for cells that would get a new value, and leave a refused one out. A paste counts it with those that could not be
    written: "3 cells pasted, 1 not". `cellsFilled(filled, refused)` counts as refused only what `validate` refused; with none filled:
    "Nothing filled, 3 not valid".
- **D3. `cellError?: (row: T) => string | null`** on a column: what is wrong with the cell as it is. The grid asks it for every cell it
  draws, so it must be quick; it reads signals, so a cell is drawn again when an answer arrives.
  - A check on a server: the app writes the value it got, clears its old answer for the cell, calls the server, and puts the answer in a signal that `cellError` reads. The grid knows no
    promises, no "checking" state and no order of answers: the app has them already, for its form pages too.
- **D4. Look.** An icon at the inline end of the cell (at its start where the text is aligned to the end), an exclamation mark in a triangle, and a line of 2 px inside the cell, which is not its
  `::after`: the marked range uses that. `--wj-grid-cell-error-color`; `CanvasText` in
  forced colours. The text of the cell gives way to the icon; the row keeps its height.
  - The message is in the tooltip of the cell, on focus and on pointer rest, also when the text is not cut off; under the full text when it is, alone on
    a cell with a template. When the message of the focused cell comes, changes or goes, the tooltip follows after that render. A cell that is
    edited has no tooltip: the line under the field says it.
  - Fit to content (`measureFit`) adds the room of the icon.
  - With a `cell` template the icon is drawn over the end of the cell, after the app's content.
- **D5. For a screen reader** the cell has `aria-invalid="true"`, and the icon is an image named by the message (`role="img"`, `aria-label`), after the content, so it is
  read with the cell. It is not text: neither the tooltip, nor the width that fits, nor a copy can take it for the value.
- **D6. An error that comes later is said.** The grid remembers each cell of a `cellsChange`, by row key and column, until its error is said, it is
  changed again or its row is no longer in `rows`. It asks `cellError` for these cells, also on another page, filtered out or in a hidden column.
  - A cell gets an error when its message is not empty and differs from the one just before `cellsChange` was sent, or from a later one, or when the cell
    has the value that was sent.
  - Errors are gathered for 300 ms, on a timer of their own, and said once, after the count of a paste or fill: "Hours, Ada Rossi: at most 24 hours", or
    "3 cells are not valid". The messages are read when the 300 ms end, so one that went is not said; an announcement that waits is said with
    them, not cancelled. An error on another cell is not said: the app changed it, not the user.
- **D7. Editing a cell with an error** shows its message under the field from the start, until the user types. The message alone
  stops nothing; a new value goes through `validate` as in D1. The app's control has it in `error`.
- **D8. Cards.** The default card shows icon and message as text under the value. An app template has `cellError` of its columns to call.
  Pinned rows show errors as data rows do; totals may be wrong too.
- **D9. Owners.** `CellErrors` in `features/validation/`, with its port in `core/contracts/`: the message of a cell, and D6. `WjGridCellMessage`, the line under
  a field, comes out of `WjGridCellEditor`, stays in `features/editing/` and serves the app's control too. `core/logic/cell-validation.ts`: `refusalOf(column, value, row)`, used by `CellEditing`,
  `fillChanges` and `pasteBlock`; the name of a cell (`CellEditing.labelOf`) moves to `core/logic/`.

## Alternatives

- **`validate` that may return a promise.** The field would wait, closed to typing, for each cell; the user types the next one meanwhile, answers come out of order, and rows
  change under them. Writing first and marking after is what spreadsheets on a server do.
- **An `errors` input, a map by row key and column.** A second place for what the app has beside its rows; a function reads either.
- **The message always visible in the cell.** It changes the height of rows, or cuts the text.
- **An object with a severity.** No caller needs it yet; a string can become `string | object` later.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| `cellError` is asked for each drawn cell | only for columns that have it; the bench page is run with and without it on one column |
| `aria-invalid` on a `gridcell` is not read by every screen reader | the named icon says it too |
| The app's message is long | both wrap: the tooltip at 30 rem, the line at 20 rem |

## Implementation Plan

One PR: `cell-validation.ts`, `CellErrors`, `WjGridCellMessage`, template, styles, tooltip, texts, demo (a rule, and a slow made-up server), READMEs, analysis, API report.

Specs, test first: the app's control refused with focus inside and outside; a late error after another edit, one set inside the `cellsChange` handler, one on a pasted row
that is not drawn; count and error both said; a fill with refused, unchanged and not editable cells; fit with an error; refused by Enter, Tab, leaving, D9 of #279, fill and paste; an untouched wrong value; each announcement of D6; tooltip, none on an edited cell; named icon; a row that a sort moved; the same wrong message for another value; template cells;
RTL and text aligned to the end; default card; pinned rows. By hand: 360, 840 and 1280 px, 200 % text, forced colours, dark.
