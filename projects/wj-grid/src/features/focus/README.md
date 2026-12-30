# focus

## Overview

`GridFocus` (`grid-focus.ts`) owns the active cell and DOM focus. The active cell is the
grid's single Tab stop. `GridFocus` also owns its mode (navigation or interaction), whether the
grid holds focus, the open cell and its widgets, the last focused element, `moved`, and the
reveal the next render does. It is the only writer of that state: other features call its
commands. Terms are defined in the [src glossary](../../README.md#glossary).

## Interface

- Built with `FocusPort<T>` (`../../core/contracts/focus-port.ts`):
  - the host, the injector, `state`, `layout` and the row keys;
  - the resolved columns, and the home column of the cards (#328);
  - the running gesture and whether the tooltip is suppressed;
  - the tooltip commands it shows and hides;
  - `filterRow`, whether the filter row is drawn (#273);
  - the DOM accessors (`cellAt`, `spanAt`, `groupCellAt`, `filterCellOf`, `stateCell`,
    `ownFocusTarget`, `activeAt`, `isRtl`);
  - the open details (`openDetails`, `hasOpenDetail`, `detailCellAt`, `scrollDetail`, #287), and
    `staysOpen`;
  - `pageTarget` and `inStuckRow`, which are late-bound to `GridView`;
  - `isLastInputKey`, whether the last input in the grid was a key (#789).
- Implements `FocusCommands` (`../../core/contracts/focus-commands.ts`): `active` (read only),
  `activate(position, options)`, `activateGroup(groupId, originColumnId, options)`,
  `activateFilter(columnId, options)`, `openCellAt`, `closeCell`, `reclaim`, `holds`,
  `focusTarget` (the element DOM focus belongs on).
- `isInStuckRow`: whether the active cell stays in view as the data scroll. The host has no block
  scroll padding meanwhile (#789, D8).
- Implements `KeyHandler`. Its `onKey` is the last navigation handler: Enter or F2 opens a cell
  with widgets (until the render that brings a newly active column in, the key does nothing,
  #267), and every other key goes to `nextCell`. `onInteractionKey` takes every key in
  interaction mode.
- Called by `WjGrid`:
  - `onFocusIn` and `onFocusOut`, from the host listeners. `onFocusIn` also comes from a `focus`
    listener for date fields, which fire no `focusin` in WebKit: elsewhere it comes twice, and the
    second time must change nothing (#789, D6);
  - `onMouseDown`, first in the grid's own, before the handlers that give a cell the focus;
  - `sync`, from the `afterRenderEffect`. It runs three steps in this order:
    `closeStaleOpenCell` (the open cell is no longer the active one), `restoreFocus` (a
    re-render took focus from a grid that held it) and `revealCell` (scrolls the cell
    `activate` asked to reveal; on a stuck row, the header, top or bottom rows, only sideways,
    as `inStuckRow` of the port says, #270; with `revealedColumn`, the line of that value in a
    card, which may be taller than the grid, #882);
  - `observeWidgets`, after the first render;
  - `openCellAt` and `closeCell`.
- A widget in a stuck row is focused with `preventScroll`, then revealed sideways by
  `revealCell`, on Enter, F2 and Tab between widgets (#270, D9).

## Invariants

- The open detail of a row is a place of its own (`DetailFocus`, #287): `activateDetail(master, options)`
  makes it active, and the keys reach it below its row.
- One cell is tabbable, the active one, and only `GridFocus` writes it. After rows or columns
  change, `recoverFocus` finds it again: the row by its key, the column by its id.
- A cell of the filter row is a `FilterFocus`, by its column (#273, D14): it has no logical row, and
  counts as row 0. Its keys come first (`../../core/logic/filter-navigation.ts`); a key without a
  rule there does what it does on the leaf header. Tab goes across the controls of the whole row.
  When the row goes, focus goes to the column's leaf header.
- `activate` writes, in this order, the focus claim, `moved` and the reveal, then the cell, so
  `sync` sees all of them together. Each write is a new object, so the same position still
  triggers a render.
- Cards (#328, D8 to D10): the active cell is a card by its row alone and keeps its table column,
  so a table that comes back has focus on it. While there are no cards, `sync` runs only its
  first branch: it closes the open cell and moves focus the grid held to the state cell. When the
  cards return, focus goes back to the same card, or to the first one when the rows are others,
  and it is revealed.
- The state cell counts as inside the grid, but it is never the active cell.
- `moved` stays a plain field, read inside the `active` linked signal. It is not a signal.
- `onFocusIn` shows the tooltip of a truncated cell synchronously, unless a gesture suppresses
  it.
- The focus-out work runs in a microtask, after `afterRenderEffect` has run `sync`. In that
  microtask the running gesture gets `onFocusLeft` first, then `GridFocus` closes the open cell
  and clears "holds focus". A removed element changes neither: `sync` recovers it.
  After a real press the browser runs it with the focus still on the body: then what counts is
  where the focus goes (`relatedTarget`), or a press in move mode would end the mode (#649).
- `sync` focuses with `focusAfterInput`, or Firefox would show no ring after a click and then a key
  (#789, D3).
- When the focus goes from a stuck row to the data, the next `sync` reveals the element that got it,
  unless a reveal is waiting: with no scroll padding the browser may have left it covered (#789, D8).
  Not when the cell was pressed with the mouse (`onMouseDown`, before the focus it gives): the data
  would move before the release, and the click would miss a checkbox.
- WebKit fires no `focusout` for a focused element that is removed: `observeWidgets` finds it, and
  calls `sync` (#789, D7).
- `sync` never takes focus back from outside the grid. It gives focus back only when the grid
  held it and a re-render took it away.
- In navigation mode the widgets in cells are parked out of the Tab order
  (`../../core/logic/grid-widgets.ts`). Opening a cell gives its widgets their `tabindex` back,
  and closing the cell parks them again.

## Side Effects

- Moves DOM focus (`focus({ preventScroll: true })`) and scrolls the active cell into view.
  Ctrl+Home also sets `scrollTop` to 0.
- From the first render until destroy, a `MutationObserver` parks the widgets of new cells,
  searching only the added nodes, so a sideways scroll costs only the cells it adds (#267). It also
  recovers the focus of a removed widget (#789, D7).
- Writes `tabindex` and `data-wj-grid-tabindex` on the widgets inside cells.

## Verification

- `grid-focus.spec.ts`
- The DOM specs `../../grid/wj-grid-focus.spec.ts`, `../../grid/wj-grid-cards-focus.spec.ts` and `../../grid/wj-grid-hide.spec.ts`
- Run: `ng test wj-grid --include='**/features/focus/**/*.spec.ts'`
- By hand, on the live examples: a keyboard-only pass.
