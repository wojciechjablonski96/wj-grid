# selection

## Overview

`RowSelection` (`row-selection.ts`, #275) lets the user select rows by keyboard and, when the app
wants it, by click. For a user action it is the only writer of the `selectedKeys` model.

## Interface

- Built with the `selectedKeys` model and `RowSelectionPort` (`../../core/contracts/row-selection-port.ts`).
- `isSelected(key)`: for `aria-selected` and the row's checkbox; `null` without `rowSelection`.
- `rowPart(key)`, `canPick(key)`: what the checkbox of a row shows, and whether it does something.
- `allRows()`: what the header's checkbox shows; `null`, disabled, without a row that passes the filters.
- `selectAll()`: for `WjGridApi`.
- `onKey`: Space, Shift+Space, Shift+Up, Shift+Down and Ctrl+A (Cmd+A). `KeyRouter` asks it before
  `GridFocus`, which reserves those keys.
- `notePress()`, `onMouseDown(event, cell)`, `onClick(event, cell, pressed)`: the pointer, in that order.
  They do something only on a checkbox, or with `selectOnClick`.

## Invariants

- The rules on keys are pure, in `../../core/logic/row-selection.ts`.
- **Where a range starts** is kept with the selection and the page's rows it belongs to. When either holds
  other keys (a write by the app, a sort, a filter, a page), the next range starts anew; an app that
  stores a copy of the keys changes nothing.
- **A row that selects others** (`groupOf`): a group's never is in `selectedKeys`; a row of a tree (#286) is, with those
  under it. Unselecting takes out the rows above too (`tree.goingWith`); nothing selects them again.
- **A row of a server's tree** (#885) stands for all that is in it, here or not. The rows that come under a selected
  one are added by the grid with `addSilently`, which says nothing; unselecting it takes out also those that left the
  grid (`goingWith`). A row that is there only for those below it is an incomplete group until all of them are here.
- **A group that is not all here** (`isComplete`, #785): a server has more of its rows. It is never ticked, only in between
  or empty; a press unselects those that are selected, else says why nothing is. A range leaves its rows out unless it
  is spread (`isSpread`): open, so that its rows are passed one by one.
- A range adds the rows under a closed row, and an open one by itself, but all those of the row that was picked where
  it starts: it never shrinks as it grows.
- Shift+arrow goes on with a range only from the row where that range ended.
- `notePress` reads the active row at `pointerdown`: the browser moves focus before the click.
- `viewKeys` and `allKeys` are read only by a select all, the checkbox of the header, an announcement, `status` (for a status bar, #292, while a key is selected) and, for `allKeys`, the
  selected row in `single` mode: a grid that is only shown computes neither.

- A checkbox (`data-wj-grid-select`) only shows the model. The template cancels its click, so the browser
  never ticks it, and focus on it goes to its cell (`GridFocus.onFocusIn`), where the keys work.

## Side Effects

- Writes `selectedKeys`, moves the active cell on Shift+arrow, and announces the count after a pause.
- Cancels the `mousedown` of a Shift+click that selects, which would mark text, and focuses the cell.

## Verification

- `../../core/logic/row-selection.spec.ts`, `../../core/logic/tree-selection.spec.ts` and the DOM specs
  `../../grid/row-selection.spec.ts`, `../../grid/tree-selection.spec.ts`, `../../grid/remote-tree-selection.spec.ts`
  and `../../grid/remote-tree-selection-filter.spec.ts`
- Run: `ng test wj-grid --include='**/row-selection.spec.ts'`
