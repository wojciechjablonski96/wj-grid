# wj-grid #892: notes on cells

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-31
- **Issue:** [#892](https://github.com/wojciechjablonski96/wj-grid/issues/892)
- **Builds on:** [#278 cell menu](./wj-grid-278-context-menu.md), [#280 wrong values](./wj-grid-280-cell-validation.md) (the
  mark and the tooltip of an error), [#281 undo](./wj-grid-281-row-batch-undo.md) (the mark of a changed cell),
  [#882 find](./wj-grid-882-find.md) (a sibling bound with `for`), [#288 joined cells](./wj-grid-288-spanning.md),
  [#328 cards](./wj-grid-328-card-layout.md), [#290 export](./wj-grid-290-export.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

People who review data want to write "check with the supplier" on a cell. Today it takes one more column, or another
tool.

`wj-grid-notes` is a component next to the grid. The app gives it the notes; the grid marks their cells and shows
them. Who may do it writes, changes and deletes a note, and the app receives the change and saves it.

```html
<wj-grid #grid [columns]="columns" [rows]="rows()" [rowId]="rowId" [cellMenu]="true" />
<wj-grid-notes [for]="grid" [notes]="notes()" [editable]="true" (noteChange)="save($event)" />
```

## Terms

- **Note:** a text about one cell. It is not the value of the cell, nor a part of it.
- **Byline:** a line under the text of a note, such as "Anna Rossi, 30 Dec 2026".
- **Row key:** what `rowId` gives for a row, else the row object, as in `selectedKeys`.
- **Mark:** the corner that tells that a cell has a note.

## Goals

- A cell with a note is told from the others, and its note is read, with the pointer, the keyboard and a finger.
- A note stays with its row and its column when rows are sorted, filtered or replaced, and columns are moved.
- The notes can be in the Excel file, when the app asks for it.
- An app without the component pays at most 1 kB gzip: the port, the mark, the key, the wiring of the menu, the line
  in a card and in the tooltip, one icon and a few texts. Each PR measures it on a built app that does not import the
  component, before and after, and says the number. The limit is for all of them together: above it, what costs most
  moves behind the port, into the component, before the merge.

## Non-Goals

- Conversations: replies, mentions, a note marked as done.
- Text with a format, links, pictures.
- Notes on headers, groups, totals and pinned rows.
- Commands of the grid for notes in cards (D9), as no cell is edited there. The app can have its own.
- Finding, filtering or listing notes. The app has them all, and can do each with a `rowFilter` of its own.

## Decisions

### What a note is

- **D1. A plain text, and a byline that the app writes.** The grid does not know people or time zones, and an app that
  has no users has no use for an author. So who and when are one optional line, already in the words and the format of
  the app. Nobody edits it in the grid.

  ```ts
  /** A place that can have a note. */
  export interface WjGridNotePlace {
    /** The `rowId` of the row; without `rowId`, the row object. */
    readonly rowKey: unknown;
    readonly columnId: string;
  }

  export interface WjGridNote extends WjGridNotePlace {
    readonly text: string;
    /** A line under the text, such as who wrote it and when. */
    readonly byline?: string;
  }
  ```

- **D2. The notes are a list, apart from the rows.** They often come from another table of the server than the rows
  do. The component keeps them in a map by row key and column, made again when the list changes; a cell that is drawn
  looks its note up. Of two notes for one cell the last one counts. A note for a row or a column that is not here is
  ignored, without a warning: the row may be on another page of a server. So is one whose text is blank.
- **D3. Which cells can have one:** those of the columns of the app, in data rows. Not those of the columns of the
  grid (selection, handle, numbers), nor a full-width row, a group, a footer or a pinned row, whose key may be the one
  of a data row.
  - A cell under another one that spans columns (#288) is not there, so its note is not seen until it is.
  - Cells joined over rows keep their own notes: each row has its cell, and its mark.
  - A card of a pinned row shows no notes either.

### Reading

- **D4. The mark is a corner at the top, where the row ends.** The corner where the row starts is that of a changed
  cell (#281), and a wrong value has a triangle with an exclamation mark at half the height and a line at the bottom
  (#280). A cell can have all three, and none covers another. The place tells them apart without the colour.
  - It has the size of the other corner, so it shows beside the ring of the focus. Its colour is a token,
    `--wj-grid-cell-note-color`, with 3:1 on every background of a row. Forced colours draw it with `CanvasText`.
  - It is a `role="img"` whose label is the whole note, "Note: check with the supplier, Anna Rossi, 30 Dec 2026", with
    a comma for each line break, so assistive technology reads it after the value. In a cell with a button, which has
    `aria-labelledby`, its id is added to the list, as for an error.
  - The name of a row header is read again at each row, so there the label is only "Has a note", and the note is the
    `aria-description` of the cell.
  - It has `data-wj-grid-overlay`, and the note in a card `data-wj-grid-added`: find and the width that fits the
    content leave them out.
- **D5. The tooltip of the grid shows the note:** when the pointer rests on the cell, when the cell has the focus, and
  at a tap, which gives it the focus. This is what an error does already. It has the text of the cell if it is cut
  off, the problem, and the note with its byline, each on its own line. The line breaks of a note are kept.
  - It never shows while the cell is edited, as today. Escape closes it. As today too, while the tooltip of the
    focused cell is open, resting on another cell opens none.
  - When the note of the focused cell changes, so does its tooltip, as for an error. An equal note in a new object is
    no change: a tooltip closed with Escape stays closed when the app loads its notes again.
  - A long note is cut after six lines, with an ellipsis, so that the end of the tooltip is on the screen of a phone
    with large text. The cut is of the note only: the text of the cell and the problem are whole. Its block is made in
    code, so its style is without encapsulation, with that of the marks (D14). The dialog of D7 shows all of it, by
    key and by touch.
- **D6. In cards** the default card writes the note under its value, with the byline, as it writes a problem. A card
  with the template of the app draws what the app wants: the app has the notes.

### Writing

- **D7. Shift+F2 opens the note of the active cell,** the key of spreadsheets. F2 alone still edits the value. It
  opens a dialog in each of these cases, and does nothing in the others:

  | The cell | `editable` | What opens              | In the menu of the cell    |
  | :------- | :--------- | :---------------------- | :------------------------- |
  | no note  | yes        | an empty field          | "Add note"                 |
  | a note   | yes        | the note, to be changed | "Edit note", "Delete note" |
  | a note   | no         | the note, to be read    | "Show note"                |
  - `editable` is a boolean or a function of a `WjGridNotePlace`, and `false` by default. The function is for "only
    who wrote a note may change it". It is apart from the `editable` of the column: people write notes on values they
    cannot change.
  - The items are there even when `cellMenu` is `false`, or a long note could not be read by touch. The menu of a cell
    then has these items only, and does not open on a cell with none of them. The handle of a row keeps its menu. Its
    number has none, as today, and a press on it marks nothing.
  - While the component is there the grid treats a held finger as with `cellMenu`: the text of the cells is not
    selected by touch (`has-cell-menu`, `isTextLocked`), or the finger would select a text and open the menu together.
    The docs say that with `editable` the menu of the grid takes the place of that of the browser.
  - They come after "Edit cell", in its group. "Add", "Edit" and "Show" have a new icon, a note, and the key as their
    hint; "Delete note" has the `close` icon.
  - With a range the items are about the cell of the menu, by the rule of "Edit cell". The menu of a whole row (#883)
    has none.
  - The key is for the navigation of the grid. While a cell is edited it does nothing. In a cell opened for its
    widgets it goes back to the cell, as F2 does. On a place under a joined cell it is about the cell that is drawn
    there (#288, D7). On a card it does nothing (D9).
  - The dialog is part of the grid for the focus: with `rowEditing` (#281, D6) a note on a changed row does not end
    the row.
  - The component has the same as a method, `open(place): boolean`, for a button of the app: in a template of a card,
    or in a list of notes. It works for every data row that the grid was given or has loaded, and every column, shown
    or not: a list of notes has those of rows that are filtered out or on another page. It is `false` for the other
    cells that D3 leaves out, and when nothing opens.

- **D8. The dialog is modal,** a `<dialog>` as that of a filter. Its title is the name of the cell, "Ward, Anna
  Rossi", as `cellName` gives it. It has a field of several lines with its label, the byline, and "Save", "Cancel"
  and, with a note, "Delete".
  - Enter is a new line. Ctrl+Enter, or Cmd+Enter, saves.
  - Escape, and the Back gesture of a phone, cancel. If the text changed, the first one keeps the dialog open and a
    `role="status"` line says that the text is not saved and that Escape again discards it. "Cancel" discards at once.
  - White space at the ends of the text is cut. A blank text deletes the note, and sends nothing if there was none. A
    text sends nothing either when it is what the field had at the start, both without the white space at the ends.
  - To be read, the field is `readonly` and the only button is "Close".
  - What it shows, and its title, are of the moment it opened. The app may write the note meanwhile, and the row may
    go: the text of the user stays, and "Save" sends the change with the same row key.
  - It closes before `noteChange` is sent, so an app that opens a dialog of its own does it on a free page. The focus
    goes back where it was, as the browser does; if that element is gone, to the active cell (`focusActiveCell`).
  - It goes away without a change when `for` changes, and when the component or the grid is destroyed. A hidden column
    and the turn into cards do not close it.
- **D9. The grid has no command for notes in cards,** by the rule of the values: the menu of a card has only the
  commands of its row. A phone, and a large text, can turn the table into cards, so an app that lets people write
  notes there puts a button in its template, with `open` of D7. The docs show it.
- **D10. The app applies the change.** `noteChange` gives one `WjGridNoteChange`. The grid shows the new note when it
  is in `notes`, as for the values (#276). "Note sent" is always announced. The focus is back before the app has the
  change (D8), so what it reads is the old note, and with `open` it may be on a button of the app.

  ```ts
  export interface WjGridNoteChange extends WjGridNotePlace {
    /** The new text; `null` when the note is deleted. */
    readonly text: string | null;
    /**
     * The text as the app gave it when the dialog or the menu opened, `null` without a note. If the app has another one
     * now, someone else wrote.
     */
    readonly previous: string | null;
  }
  ```

- **D11. Notes are apart from the values.** Ctrl+Z does not bring one back, since the history is of values. Delete,
  fill, copy and paste leave them alone: a note about one value is not true of another one. "Delete note" asks
  nothing: the app receives the text that goes, and can ask, or offer to undo.

### Files

- **D12. `getTable()` says the note of a cell,** as `note`, one text with the byline as its last line. It is there
  only with the component, and only for the cells of D3. The notes of columns that the table leaves out, and of
  covered cells, are not in it. CSV has no place for notes, and the printed page is the table only. An app that sends
  the table elsewhere, as JSON for example, sends the notes too: the docs say so.
- **D13. The Excel file has the notes if asked,** `wjGridXlsx(table, { notes: wjGridXlsxNotes })`. They are the notes
  of Excel, not its comments with replies. An app that does not name the function does not get its code, and nobody
  sends notes in a file by accident: they may be for colleagues only.

  ```ts
  export interface WjGridXlsxOptions {
    readonly sheetName?: string;
    /** `wjGridXlsxNotes`, to write the notes of the cells. Without it the file has none. */
    readonly notes?: WjGridXlsxNotesWriter;
  }

  /** The parts of the file for the notes of a table; `null` when it has none. */
  export type WjGridXlsxNotesWriter = (table: WjGridTable) => WjGridXlsxNoteParts | null;

  export interface WjGridXlsxNoteParts {
    readonly comments: string;
    readonly drawing: string;
  }
  ```

  - `comments` is `xl/comments1.xml`, with the texts, and `drawing` is `xl/drawings/vmlDrawing1.vml`, with a hidden
    box for each. Excel needs both. The writer of the file adds what joins them: two content types, `sheet1.xml.rels`,
    `<legacyDrawing>` after the rows of the sheet, and the namespace `r` that it needs. Every box has the same size,
    15 by 6 rem: Excel shows the rest of a longer text when the box is made larger. It is about at the right of its
    cell, from the widths in the table: LibreOffice shows a box without a place in the corner of the sheet.
  - The text is cut at 32,767 characters, what a cell can have. The author is empty.
  - Without notes in the table, or without the option, the file is the one of today, byte for byte.

### How it is built

- **D14. The component does the work, the grid gives a port,** as for find (#882, D16). The map, the rules of D7, the
  dialog and its styles are in `features/notes/`, which only the component imports.

  ```ts
  /** What `wj-grid-notes` gives the grid. The grid asks `noteAt` for cells of D3 only. */
  export interface CellNotes extends CellMenuCommands {
    /** The note as one text, the byline as its last line; `null` without one. It reads signals. */
    noteAt(rowKey: unknown, columnId: string): string | null;
    /** A note as part of a sentence: a comma for each line break. */
    inOneLine(note: string): string;
    /** Shift+F2 (D7). */
    onKey(event: KeyboardEvent): KeyOutcome;
    /** A note is open in its dialog. It reads signals. */
    isOpen(): boolean;
  }

  /** What a grid gives `wj-grid-notes` next to it. */
  export interface NotesPort {
    /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
    bind(notes: CellNotes, onGone: () => void): (() => void) | null;
    /** The columns, hidden ones too, and every row that was given or loaded. */
    readonly allColumns: Signal<readonly NoteColumn[]>;
    readonly rows: Signal<readonly unknown[]>;
    rowKey(row: unknown): unknown;
    isFullWidth(row: unknown): boolean;
    /** The cell at a place of the page; `null` for one of no row. */
    cellAt(place: CellPlace): NoteCell | null;
    /** The active cell; `null` for one of no row, and in cards. */
    activeCell(): NoteCell | null;
    /** Gives the focus to the active cell, or to what stands for it. */
    focusCell(): void;
    readonly intl: Pick<WjGridIntl, 'texts'>;
    readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  }
  ```

  - The component keeps the text that a note had when `menuItems` was asked: it is the `previous` of "Delete note".
  - One text for a note, joined by the component, is what the mark, the tooltip, the card and the table all need. A
    text that is equal is no change for a signal (D5), and a drawn cell makes no object to ask for it.
  - `grid/note-places.ts` has the port, and is one of the `CellMenuCommands` and of the handlers of keys, which it
    passes on to the `CellNotes` that is bound: its one signal. Which cell is one of D3, for the menu, the key and the
    title, is in `features/notes/note-cells.ts`. With that in the grid, and with the styles of the marks there, an app
    without the component paid 1.3 kB.
  - The styles of the marks, of the line in a card and of the note in the tooltip are of the component too, without
    encapsulation: the grid draws those elements only when the component is there.
  - The cell has its note in `data-wj-grid-note`, which the tooltip reads as it reads `data-wj-grid-problem`. The
    effect that refreshes the tooltip also reads the note of the active cell.
  - Shift+F2 comes before `editing` in the order of the keys, where the other keys for one cell are.
  - One component for each grid. A second one is refused with a warning in development, as is a `for` that is no grid.

## Alternatives

- **Inputs of the grid,** `[notes]` and `(noteChange)`. One tag less in the app, but every app would have the dialog
  and its rules in its bundle.
- **A `note` function of the column,** as `validate`. It suits notes that are in the row, and an app can make the list
  from its rows with one `flatMap`. The other way round, each app would need its own map.
- **`author` and `date` as two fields.** The grid would have to choose a format, and an app with "2 hours ago" or a
  role could not have it.
- **An object by row and column instead of a list.** Keys of an object are strings, and row keys may be numbers or
  objects.
- **A popover beside the cell instead of a modal dialog.** The cell may scroll away or be replaced by live data while
  someone writes, and on a phone the keyboard leaves no room next to it.
- **The row in `noteChange` and `editable`.** The component does not know the type of the rows, as `for` takes any
  grid, so it would be `unknown`. The key finds the row in the app.
- **A question before a note is deleted.** See D11.
- **A line in the dialog when the app changes the note meanwhile.** `previous` lets the app find it out, and only the
  app can say who wins.
- **`notes: true` for the Excel file.** Simpler, but every app that makes an Excel file would get the code of the
  notes.
- **Notes always in the Excel file.** See D13.

## Risks

| Risk                                                              | Mitigation                                                                  |
| :---------------------------------------------------------------- | :-------------------------------------------------------------------------- |
| Every drawn cell asks for its note                                | without the component it reads one signal; else two lookups in a map        |
| The tooltip of a note covers the rows under the active cell       | as that of an error; Escape closes it, and it goes when the focus moves     |
| The app refuses a text, and the dialog is gone                    | the change has the text: the app can keep it, and open the dialog again     |
| Without `rowId`, a replaced row loses its notes                   | the docs ask for `rowId`, as for the selection                              |
| Excel refuses a file with a wrong drawing and offers to repair it | specs on the parts; opened by hand in LibreOffice, and in Excel for the web |
| Texts of people end in a file as XML                              | `escapedXml` and the rules of `cellText`, with specs                        |

## Implementation Plan

Three PRs, which go out in the same release.

**1. Reading** (D1 to D6, D14).

| File                                                                                 | Change                                                                         |
| :----------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `core/model/wj-grid-note.ts`, `public-api.ts`                                        | the types of D1                                                                |
| `core/contracts/notes-port.ts`, `core/services/grid-ports.ts`                        | the port, without what is for writing                                          |
| `features/notes/note-index.ts`                                                       | pure: the map of D2 and the joined text                                        |
| `features/notes/wj-grid-notes.ts`                                                    | the component, with `for` and `notes`                                          |
| `grid/note-places.ts`, `grid/wj-grid.ts`, `grid/dev-warnings.ts`                     | which cells (D3), the port, the warnings                                       |
| `grid/wj-grid.html`, `features/notes/wj-grid-notes.scss`, `core/styles/_tokens.scss` | the mark; the note in a card, whose `cardValue` also gets the section (D4, D6) |
| `features/tooltip/cell-tooltip.ts`, `grid/wj-grid.scss`                              | the note in the tooltip, its line breaks and its cut (D5)                      |
| `core/i18n/note-texts.ts`, `core/i18n/wj-grid-texts.ts`                              | the texts in English and Italian                                               |
| `projects/wj-grid/theme/material.scss`                                               | the colour                                                                     |

**2. Writing** (D7 to D11).

| File                                                                      | Change                                                |
| :------------------------------------------------------------------------ | :---------------------------------------------------- |
| `core/model/wj-grid-note.ts`, `public-api.ts`                             | the type of D10                                       |
| `features/notes/wj-grid-notes.{ts,html}`, `features/notes/note-cells.ts`  | `editable`, `noteChange`, `open`, the items (D7, D10) |
| `features/notes/wj-grid-note-dialog.{ts,html,scss}`                       | the dialog (D8)                                       |
| `grid/note-places.ts`, `grid/key-router.ts`, `grid/wj-grid.ts`            | the key and the menu                                  |
| `features/menu/cell-menu-state.ts`, `core/logic/icon-paths.ts`            | the menu without `cellMenu`; the icon                 |
| `wj-grid-docs`: a page "Notes on cells"; `wj-grid-examples`: `cell-notes` | docs and example                                      |

**3. Files** (D12, D13): `core/model/wj-grid-table.ts`, `grid/table-cells.ts`, `grid/view-table.ts`,
`grid/wj-grid.ts`, `core/export/xlsx-notes.ts`, `core/export/{xlsx,xlsx-sheet}.ts`, `public-api.ts`, the page of the
export, the roadmap.

Each PR updates the READMEs and the API report.

Specs, test first.

- **Pure:** the map: two notes for one cell, blank ones, keys that are `1` and `"1"`, keys that are objects.
- **Reading, on a real grid:** the mark and its label, in a plain cell, a template, a row header, a cell with a button
  of a tree; each cell of D3 that has none, a pinned row with the key of a data row, and its card; a sort, a moved
  column, a replaced row; a note that comes, changes and goes under the focus; the same notes in new objects after
  Escape; the lines of the tooltip with a cut text and a problem; a card with and without a template.
- **Writing:** each line of the table of D7, by key, by menu and by `open`; `cellMenu` that is `false`, on a cell with
  and without items, by a long press too; the class `has-cell-menu` with the component; the number of a row without
  `cellMenu`; `open` for a filtered row, a hidden column and a pinned row; a note that changes while the menu is open;
  a range; the menu of a whole row; Shift+F2 while a cell is edited, in a cell opened for its widgets, on a covered
  place, and during a gesture; F2 still edits; `editable` as a function.
- **The dialog:** Save, Ctrl+Enter, while a text is composed too, Cancel, Delete, a blank text, the same text, a note
  with `\r\n` or a space at its end; Escape with and without a changed text; a note changed by the app meanwhile; a
  row that goes; `for` that changes; that it is closed when `noteChange` is sent; where the focus is after each; what
  is announced; accessibility.
- **The component:** a second one, `for` that changes or is no grid, a destroyed grid.
- **Files:** `note` in the table, and none on a pinned row; the parts of the file, their links and types; characters
  that XML refuses; a file without notes is the same as before.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, touch, the three engines; a
file with notes opened in LibreOffice and in Excel for the web.
