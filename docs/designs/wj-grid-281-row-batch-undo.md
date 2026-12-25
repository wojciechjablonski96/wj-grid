# wj-grid #281: rows and batches of changes, undo and redo

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#281](https://github.com/wojciechjablonski96/rota/issues/281)
- **Builds on:** [#276](./wj-grid-276-cell-selection.md) (`cellsChange`), [#279 cell editing](./wj-grid-279-cell-editing.md), [#280 validation](./wj-grid-280-cell-validation.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

Changes that are not final yet live in the app, in a small object the package gives: a `WjGridDraft` holds the rows as the user
changed them, says what differs, and is saved or thrown away, whole or by row. The grid shows the draft's rows as any others, so sorting, filters,
`cellError` and templates see the new values. The grid itself adds what only it can know: Ctrl+Z and Ctrl+Y, Delete on the marked cells, a mark on changed cells, and
when the user is done with a row.

```ts
readonly draft = wjGridDraft({ rows: this.weeks, rowId: (week) => week.id });
```
```html
<wj-grid undo [rows]="draft.rows()" [rowId]="weekId" [cellChanged]="draft.isChanged"
         (cellsChange)="draft.write($event)" />
<button [disabled]="draft.count() === 0" (click)="save(draft.changes())">Save {{ draft.count() }}</button>
```

To save row by row, set `rowEditing` and bind `(rowEditEnd)` instead of the button.

## Goals

- Many changes are looked at, then saved or thrown away together; or row by row.
- A wrong key press is undone with the keys people know.
- The grid still changes no row and holds no value that is not shown.

## Non-Goals

- Adding and deleting rows. Saving to a server, retries, conflicts: the app. Undo of sorts, filters and widths. A history that outlives the page.
- All the fields of a row open at once: Tab already goes from one to the next (#279, D5), columns out of view are not drawn, and a screen reader hears one field at a time.

## Decisions

- **D1. `previous` on a change.** `WjGridCellChange` gets `readonly previous: unknown`, the value the cell had. Every source sets it.
- **D2. `undo`, an input,** off by default. The grid then notes each `cellsChange`: row key, column, value before and after.
  - Ctrl+Z (Cmd+Z) takes back the last one, Ctrl+Y or Ctrl+Shift+Z (Cmd+Shift+Z) does it again, on any cell of a table in navigation mode; in a field these keys are the
    browser's. `undo()` and `redo()` in `WjGridApi`, with `canUndo` and `canRedo` as signals, serve buttons and cards.
  - They send a `cellsChange` with `source: 'undo'` or `'redo'` and the values to write. `validate` is not asked: the value was there.
  - A cell is written only when it still has the value the step left there (`isSameValue`): what someone else wrote since is not lost. A value that was sent counts as the cell's only until the
    cell is first seen with another value than it had when that was sent; from then on the cell's own value counts. Rows out of the page or filtered out are written too; rows
    and columns that are gone, and cells no longer `editable`, are left out.
  - The first written cell that is shown becomes the active one. Announced: "Undone, 3 cells", "Undone, 2 cells, 1 not", "Nothing to undo".
  - Each press takes one step, and only what it wrote can be redone. A step that can write nothing is dropped, sends no event, and "Nothing undone" is announced.
  - A new change empties what could be redone. The last 100 steps are kept. `clearHistory()` in `WjGridApi` is for the app that saves or loads other rows. New `rows` do not clear it.
  - A held key repeats it.
- **D3. Delete** (and Backspace) on the marked cells, or the active one, empties those that are `editable`: `source: 'clear'`. Empty is what the field gives when it is empty (#279, D3): `''` for a text,
  `null` for a number or date, `parse('')` with `parse`. A cell with a checkbox, options or a template is left out unless its column has `parse`. Left out and not counted: a cell that is `null`, `undefined` or `''` already, and, without `parse`, one whose value is not of the
  column's type (a text with line breaks is). `validate` is asked. When it refuses, or `parse('')` gives `undefined`, the cell stays and counts as "not". With `cellSelection` only, as
  filling. Announced: "3 cells emptied, 1 not".
- **D4. `wjGridDraft<T>({ rows, rowId, read?, write? })`,** a function of the package that needs no injection context, returns `WjGridDraft<T>`:

  | Member | Meaning |
  | :--- | :--- |
  | `rows: Signal<readonly T[]>` | the app's rows with the changes in; a row without changes is the same object |
  | `write(change)` | takes a `cellsChange` |
  | `changes: Signal<readonly WjGridCellChange<T>[]>` | what differs from the app's rows, `row` and `previous` being the app's |
  | `count: Signal<number>` | how many cells |
  | `asideCount: Signal<number>` | how many changes belong to rows that are not in the app's rows |
  | `isChanged(row, columnId)` | for D5 |
  | `discard(rowKey?)` | forgets the changes, of one row or all |

  - A change is `{ ...row, [columnId]: value }`; `write: (row, columnId, value) => T` says otherwise, for a column whose `id` is not the name of a field, or a class.
    `read: (row, columnId) => unknown`, by default `row[columnId]`, goes with it: give both or neither.
  - A cell that gets the app's value back is no longer a change. When the app writes the new values to its rows, the changes equal them and are forgotten for good (a `linkedSignal`
    over the app's rows): saving needs no call, and a value that someone else writes later is not covered by the old one. When the app's
    value changes to a third one the draft keeps the user's.
  - Changes of a row that leaves the app's rows, on another page of a server or during a reload, are kept aside: not in `changes` or `count`, and back when the row is. `discard()` forgets them too. An app that pages on a server saves
    or asks before it changes page, or warns with `asideCount`.
  - The app calls `discard(rowKey)` after it writes its rows when the server stores another value than it was sent, when a value is an object, which comes back as
    another one, or when nothing reads the draft at that time, as it then may miss a value that is overwritten.
- **D5. `cellChanged?: (row: T, columnId: string) => boolean`,** an input: marks a cell with a small corner at the top and start, `--wj-grid-cell-changed-color`, and the word "changed" for a screen reader, as the icon of #280 (`role="img"`). The
  default card shows the word.
- **D6. `rowEditing`,** an input, off by default, and `rowEditEnd`, an output, for saving row by row. It is an input so that Escape is left to the page where nobody listens. `{ row: T, isKept: boolean }`, once, when the user is done with a row they changed:
  - `isKept: true` when the active cell moves to another row, or focus leaves the grid. Another window, the grid's own menus and dialogs, and the panel of the app's control
    (#279, D9) do not count; if that control ends with focus outside, the event comes then;
  - `isKept: false` on Escape in navigation mode, on that row: the app discards it (`draft.discard(key)`), and Ctrl+Z does not bring it back. Escape first ends a marked range (#276), as today.
  - A row counts as changed from any `cellsChange` of one of its cells, undo and redo too, until the event. When one action changed several rows, moving among them sends nothing, the event comes for each when the
    user leaves them all, and Escape ends only the active one: the others still wait until the user leaves them all. A changed row that is not on the page counts as left when the active row is.
    A change that comes while focus is outside the grid, as from `undo()` on a button, counts as left at once, unless the app's control is still open.
  - The event comes after the render that follows the last `cellsChange`, so `row` has the last value; it is found by key among all the app's rows. A row that is gone gets its event when it is back: a reload may empty the rows for a while.
  - A held Escape gives nothing up. An Escape that the grid takes, for a row, a field or a range, does not reach the page: a Material dialog around it would close.
- **D7. Owners.** `core/logic/undo-steps.ts` and `cell-clear.ts`: pure. `features/history/`: `CellHistory`, a `KeyHandler` before `CellFill`. `features/cell-selection/cell-clear.ts`: Delete. `features/editing/row-editing.ts`: D6, asked after
  `CellSelection`; it takes Escape only on a changed row, and cancels the key so that a dialog around the grid stays open.
  `core/draft/wj-grid-draft.ts`: D4, which imports nothing of the grid but types and `isSameValue`.

## Alternatives

- **The grid holds the unsaved values and draws them over the rows.** Sorting, filters, `cellError`, `validate` and every template would see the old row; each would need a second way to ask.
- **All fields of the row open.** See Non-Goals.
- **The history in the draft.** An app that writes at once wants Ctrl+Z too.
- **Undo writes whatever the cell has now.** It would silently throw away what another person wrote.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Undo after a save asks the server again | the app gets `source: 'undo'`; the README says to call `clearHistory()` when that is wrong |
| `rowEditEnd` and a dialog of the app that takes focus | the event has the row; the README shows a dialog that asks before saving |
| A draft over many rows | `rows` goes through all rows only when there are changes |

## Implementation Plan

**PR 1:** D1, D2, D3. **PR 2:** D4, D5, D6. Each with texts, demo, READMEs, analysis, API report.

Specs, test first: each source sets `previous`; undo and redo of an edit, a fill and a paste; a cell changed by someone else; rows sorted, filtered out, gone; 101 steps; keys in a field; Delete per type and with `parse`; the draft: same objects, back to the
app's value, saved, third value, a later value of someone else, row gone and back, `read` with `write`; `rowEditEnd` by arrow, click, Tab out, window blur, Escape with and without a range, several rows, a click elsewhere right after typing, an undo after the event, `undo()` from a button outside the grid, a panel of the app's control. Undo right after
a change the app has not written; a step that writes nothing; two edits, a discard, then undo; a slow write overtaken by someone else's value; Delete on empty cells and on a value of another type. By hand: 360, 840 and 1280 px, forced colours, dark.
