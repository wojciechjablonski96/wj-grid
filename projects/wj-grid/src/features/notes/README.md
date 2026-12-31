# notes

## Overview

`WjGridNotes` (`wj-grid-notes.ts`, #892) is a public sibling of the grid: it has the notes of the app and
answers which one a cell has. The grid draws them: a mark at the corner of the cell, a part of its tooltip, a
line in the default card.

## Interface

- Selector `wj-grid-notes`. Inputs `for` (required, a template reference to a `wj-grid`) and `notes` (required).
- Finds the grid's `NotesPort` (`../../core/contracts/notes-port.ts`) with `gridPortsOf`. `NotePlaces`
  (`../../grid/note-places.ts`) is the grid's side, and says which cells can have a note.
- `bind(notes, onGone)` takes the one place there is and returns the function that leaves it, or `null` when it
  is taken. `onGone` runs when the grid is destroyed first.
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

## Side Effects

- None but the place it takes in the grid. The element has no box.

## Verification

- `note-index.spec.ts`; on a real grid `../../grid/cell-notes.spec.ts` and `cell-notes-tooltip.spec.ts`.
