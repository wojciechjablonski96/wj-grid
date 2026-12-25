# wj-grid #279: editing a cell

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#279](https://github.com/wojciechjablonski96/rota/issues/279)
- **Builds on:** [#258 keyboard](./wj-grid-258-aria-keyboard-texts.md) (interaction mode),
  [#276 cell selection](./wj-grid-276-cell-selection.md) (`editable`, `cellsChange`), [#277 clipboard](./wj-grid-277-clipboard.md) (`parse`)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

Enter, F2, a double click or simply typing turns an `editable` cell into a field. Enter and Tab keep what was typed, Escape gives
up. The grid tells the app the new value with `cellsChange`, as filling and pasting do, and the app writes it.

```ts
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: true }
{ id: 'role', header: 'Role', field: 'role', editable: true, editor: { options: ROLES } }
```

## Goals

- Editing works with the keyboard alone, and typing starts it without losing the first letter, accents and input methods included.
- The `type` of a column is enough for a text, a number, a date and a yes or no.
- The app can put any control of its own in a cell.

## Non-Goals

- Validation rules and messages of the app, also asynchronous: #280. A whole row at once, undo, clearing cells with Delete: #281.
- Cards: their template has the app's own form. Header, pinned rows.
- Writing one value in every marked cell.

## Decisions

- **D1. Which cells.** Those that are `editable` (#276, D8), in a table, now without `cellSelection` too. No new input turns editing on.
  A cell whose value its editor cannot carry has none (D3). Without `cellSelection` only cells with an editor have
  `aria-readonly="false"`.
  - Editing needs `rowId` when the app replaces its row objects, else the row is another one after each change; a warning in
    development says so.
- **D2. `editor` on the column,** for what `type` does not tell:

  ```ts
  type WjGridEditor<T> =
    | 'large-text'
    | { readonly options: readonly WjGridOption[] }
    | TemplateRef<WjGridEditorContext<T>>;
  interface WjGridOption { readonly value: unknown; readonly label: string }
  ```

- **D3. The built-in editors** are the browser's controls:

  | Column | Control | Starts with | Gives |
  | :--- | :--- | :--- | :--- |
  | `text`, or none | `input` | the string of the cell | the text |
  | `number` | `input` | the number as the locale writes it, every digit, no groups | the number as in #277, D4 (`numberParser`, exported), also with `format`; `null` when empty |
  | `date` | `input type="date"` | the day | a `Date` where the cell holds one, with its time of day; else `YYYY-MM-DD`; `null` when empty; a date half typed (`validity.badInput`), or before the year 1000, as a year half typed is, cannot be read |
  | `boolean` | checkbox | the value; not set is `indeterminate`, neither yes nor no | `true` or `false` |
  | `editor: 'large-text'` | `textarea` over the cell (D7) | as text | as text |
  | `editor: { options }` | `select` | the option with the value (`Object.is`, dates by time) | the option's value |

  - With `parse` the text, large text and number fields start with the text the cell shows, and `parse` reads the result; a date field gives it `YYYY-MM-DD`.
    An empty field gives `parse('')`, not `null`. `format` alone changes nothing here: the field has the value, not its text.
  - A text with a line break has an editor only with `'large-text'`, also with `parse`. A boolean cell that holds anything but `true`, `false` or
    nothing has none.
  - Options and a template take any value. Without `parse` these cells of the other columns have no editor: a text cell that holds anything but a string or nothing; a
    number cell that holds anything but a number or nothing; a date cell that holds anything but a `Date`, a `YYYY-MM-DD` string or nothing.
  - A value that no option has is shown as a first option, with the text of the cell, that cannot be chosen again.
- **D4. Starting,** on the active cell in navigation mode:

  | Way | What the field has |
  | :--- | :--- |
  | F2, or Enter | the value, all of it marked |
  | a `keydown` whose `key` is one character but Space, or `Dead` or `Process`, without Ctrl or Cmd (AltGr and Option may), on a cell with a text, number or large text field; on others typing starts nothing | what is typed, in place of the value |
  | double click or double tap, not on a widget | the value, all of it marked |
  | Edit, in the menu of the cell (#278) | the value, all of it marked |

  - Every way draws the grid at once (`ChangeDetectorRef.detectChanges()`) and focuses the field within the event, so the browser itself
    writes the first character, and a phone opens its keyboard. A held Enter or F2 (`event.repeat`) does nothing on an editable cell, and goes
    to no other handler.
  - Space starts nothing: it is the rows' (#275).
  - Edit in the menu makes the menu's cell the active one first. It needs `cellMenu`, not `cellSelection`.
  - On a cell with widgets in its `cell` template, Enter goes to the widgets as today, and F2 edits.
  - Starting ends the marked range, and closes the tooltip. It does nothing while a gesture runs.
- **D5. Ending:**

  | Way | What happens |
  | :--- | :--- |
  | Enter; in a large text Ctrl+Enter or Cmd+Enter | keeps the value, focus goes to the cell |
  | Tab, Shift+Tab | keeps it, and edits the next or previous cell of the row that has an editor, chosen before the event; without one, focus goes to the cell |
  | Escape | gives up, focus goes to the cell |
  | focus leaves for another place of the page, or a press on another cell | keeps it; focus stays where it went |
  | the row leaves the page (a filter, a sort, an error too), the column goes, the cell is no longer `editable`, the table turns to cards | gives up, and announces "Not changed" if a change was not sent |

  - Another window in front does not end it. Nor do a scroll, a sort within the page, or new row objects with the same key, which leave the field as
    it is. Focus that lands on the grid itself, as with a press on its scrollbar, or on the edited cell goes back to the field.
  - F2 does nothing in a field.
  - Keys of an input method that composes belong to it, Enter and Escape too.
- **D6. Keeping a value.** A field the user has not changed, or that has again what it started with, is not read and sends nothing, whatever
  the cell has by now. A field started by typing counts as unchanged until text is written in it, which
  a cancelled composition does not; then it is compared with the value the cell had. A date half typed counts as changed. Else it is read, and the value the cell has already sends
  nothing. Else `cellsChange` comes with `source: 'edit'` and one change, whose `row` is the row object of now. The cell shows its old value until the app
  writes the new one.
  - What cannot be read keeps the field open after Enter and Tab, with `aria-invalid` and a line under it: "Not a number", "Not a date", or
    "Cannot be read" with `parse`. The line describes the field (`aria-describedby`) and is announced. When focus leaves, it is dropped, and the
    grid announces "Not changed".
- **D7. Look.** The field lies over the content of the cell, which stays under it, so no row changes its height; it has the font and the
  alignment of the cell. The outline of the active cell stays around it. After a touch its text is at least 16 px, or iOS zooms in.
  - A large text and the line of D6 are popovers (`manual`) in the top layer, on the cell and under it, inside the window; a large text is at
    least 20 rem by 6 rem. They follow the cell on a scroll, and are shown again after a render that moved the row. A press on the
    line leaves focus in the field.
- **D8. What is said.** The field is named by the header of the column and the text of the row header: "Hours, Ada Rossi". It is what
  a screen reader reads on focus. After a kept value focus on the cell reads the cell; when the cell does not have
  the new value by then, the grid announces "Changed".
- **D9. The app's own control.** The template's context:

  ```ts
  interface WjGridEditorContext<T> {
    readonly $implicit: unknown;       // the value
    readonly row: T;
    readonly columnId: string;
    /** The accessible name, as D8. */
    readonly label: string;
    /** Says the value to keep. */
    readonly change: (value: unknown) => void;
    readonly commit: () => void;
    readonly cancel: () => void;
  }
  ```

  - The grid focuses the first control in it. The keys of D5 work as above, unless the control calls `preventDefault()`.
  - Its panel may be drawn elsewhere in the page (a calendar, a list), so focus that leaves the grid does not end it. While focus is
    outside, a value given to `change` is sent at once, as is one given before; inside, it waits for the end. Escape does not take back what was sent.
    A value that was sent is from then on the one a new value is compared with. A press or focus on another cell of the
    grid ends it. `commit` and `cancel` focus the cell.
- **D10. Owners.** `CellEditing` in `features/editing/`, a `KeyHandler` asked after the menus: which cell is edited, how it starts and
  ends, the event. `WjGridCellEditor` draws the built-in controls. `core/logic/cell-editor.ts`: which editor a cell has, what it starts
  with, what its text means; it uses `numberParser` and `isSameValue`. While a cell is edited `GridFocus` has it open in interaction mode, also
  while focus is outside the grid (D9), and the keys go to `CellEditing` first.

## Alternatives

- **Enter moves to the row below,** as a spreadsheet does. A screen reader would hear another cell than the one just written; an arrow key does it.
- **A key toggles a yes or no without an editor.** One key less, but a slip changes data, and it differs from every other cell.
- **The first character set by the grid.** It loses accents typed with a dead key, and every input method.
- **Material controls.** The grid has no dependency on them; D9 lets the app use them.
- **An editor registry by name** (#307). A template in the column is enough: nothing needs a name yet.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Drawing the field inside the `keydown` is a whole render of the grid | target: under 16 ms with 30 × 15 cells, measured on the bench page |
| An input method may lose its first key | tried in Chromium before PR 1 ends, on macOS and Android by a person; if it fails, the README says F2 first |
| Escape or Enter in an open `select` or date picker may reach the grid | a person tries it in Safari and Firefox |
| Existing columns that are `editable` for filling get an editor | the library has no release; the README says it |

## Implementation Plan

One PR: `cell-editor.ts`, `CellEditing`, `WjGridCellEditor`, texts, styles, the item in the menu, demo, READMEs, analysis, API report.

Specs, test first: what each value starts with and gives, per type and locale; each row of D4 and D5; the first character, with a real
keyboard; composition; a field not touched, for every editor and an odd value (0.1234 shown as 0.12, `null`, 1e20, a value that came meanwhile); a text that cannot be read, by Enter and by leaving; rows that go, come new or are sorted; widgets and F2; no
`cellSelection`; two grids; RTL. By hand: 360, 840 and 1280 px, 200 % text, forced colours, dark; a real phone; NVDA and VoiceOver.
