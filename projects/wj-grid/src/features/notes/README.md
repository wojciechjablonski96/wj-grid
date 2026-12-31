# notes

## Overview

`WjGridNotes` (`wj-grid-notes.ts`, #892) is a public sibling of the grid: it has the notes of the app and
answers which one a cell has. The grid draws them: a mark at the corner of the cell, a part of its tooltip, a
line in the default card. It also opens them in a dialog, to be read or written, and gives the app the change.

## Interface

- Selector `wj-grid-notes`. Inputs `for` (required, a template reference to a `wj-grid`), `notes` (required) and
  `editable` (a boolean or a function of the place, `false` by default). Output `noteChange`. Method `open(place)`.
- Finds the grid's `NotesPort` (`../../core/contracts/notes-port.ts`) with `gridPortsOf`. `NotePlaces`
  (`../../grid/note-places.ts`) is the grid's side: it asks for the note of a cell, and passes the menu and the key on.
- `bind(notes, onGone)` takes the one place there is and returns the function that leaves it, or `null` when it
  is taken. `onGone` runs when the grid is destroyed first.
- The grid asks it, through `CellNotes`, what the menu of a cell offers and to open a note with Shift+F2 (D7).
  `isOpen` says that the dialog is open: it counts as part of the grid, so a row that is edited does not end (#281).
- `note-cells.ts`: which cells can have a note and what they are called, from the columns and rows of the port.
- `WjGridNoteDialog` (`wj-grid-note-dialog.ts`, not public): one for each note that is opened, with the note as it
  was then. `saved` gives the new text, `null` to delete it, and `closed` says that nothing changes.
  Its keys and its focus are those of `FormDialog` (`../../core/services/form-dialog.ts`), shared with #886.
- `noteIndexOf(notes)` (`note-index.ts`): the notes that count, by row key and column id.

## Invariants

- One for each grid: a second one is refused with a dev warning and shows nothing.
- A note is found by the row key and the column id (D2): it follows its cell when rows or columns move, and one
  for a cell that is not here is left out without a warning.
- A note is one text for the grid, with the byline as its last line, so the same note in a new object is no
  change: a tooltip closed with Escape stays closed (D5).
- Only cells of data rows, in the columns of the app, have notes (D3). A pinned row may have the key of a data
  row, and has none.
- Plain text, never HTML.
- One dialog at a time; `open` is `false` while one is there. It is closed, and the focus is back, before
  `noteChange`: the app may open another dialog, or another note, in it (D8).
- A grid without the component does not carry what notes do, only the port and the elements: `wj-grid-notes.scss`
  is without encapsulation, and has the look of what the grid draws (D14).
- The component writes no note: it shows what is in `notes` (D10).
- A change of `for`, the end of the component or that of the grid drop the dialog without a change.

## Side Effects

- The place it takes in the grid, the modal dialog, the focus that it gives back, and "Note sent" in the live region
  of the grid. The element has no box.

## Verification

- `note-index.spec.ts`, `wj-grid-note-dialog.spec.ts`; on a real grid, in `../../grid/`: `cell-notes.spec.ts`,
  `cell-notes-tooltip.spec.ts`, `cell-notes-writing.spec.ts` (the key, the menu, `open`) and
  `cell-notes-dialog.spec.ts`.
