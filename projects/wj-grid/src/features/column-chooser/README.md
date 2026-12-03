# column-chooser

## Overview

The grid's internal column chooser: a modal `<dialog>` that lists every declared column with a
show/hide checkbox and, with `reorderColumns`, Move up and Move down buttons, plus Reset columns
and Done. The component only reports what the user asked for; `ColumnChooserState` owns every
write to the grid's `order` and `visibility` models, every announcement and every focus return.
Nothing here is exported from `../../public-api.ts`; it is built by `../../grid/wj-grid.ts` with
its `ColumnChooserPort` (`../../core/contracts/column-chooser-port.ts`).

## Interface

- `WjGridColumnChooser` (`wj-grid-column-chooser.ts`): OnPush component, selector
  `wj-grid-column-chooser`.
  - Inputs: `rows` (required, `readonly ChooserRow[]`), `moves` (default `false`; shows the move
    buttons), `canReset` (default `false`), `announcement` (`ChooserAnnouncement | null`), `texts`
    (required, `WjGridTexts`), `idPrefix` (required, unique per grid).
  - Outputs: `toggleColumn` (`{ id, visible }`), `moveColumn` (`{ id, direction }`),
    `resetColumns`, `closed` (on Escape or Done).
- `ChooserRow` (`wj-grid-column-chooser.ts`): one declared column: `id`, `header`, `checked`,
  `hideable`, `reason` (`'cannot-hide' | 'space' | null`), `position` (1-based), `count`,
  `up`, `down` (`ChooserStep`: `possible`, and `keptIn`, the header of the kept group that
  stops the move, or null), `pinned` (`'left' | 'right' |
null`, the physical side of a pinned column).
- `ChooserDirection` (`wj-grid-column-chooser.ts`): `'up' | 'down'`.
- `ChooserAnnouncement` (`wj-grid-column-chooser.ts`): `{ text, seq }` for the chooser's own live
  region; a new `seq` reads the same text again.
- `ColumnChooserState<T>` (`column-chooser-state.ts`): controller built with a `ColumnChooserPort<T>`.
  - Signals: `chooserOpen` (`{ columnId } | { element } | null`), `chooserAnnouncement`, computed
    `chooserRows` and `chooserCanReset`.
  - Methods: `openChooser(returnTo)`, `hideFromMenu(columnId)` (the header menu's Hide column),
    `onChooserToggle`, `onChooserMove`, `onChooserReset`, `onChooserClosed`.

## Invariants

- `ColumnChooserState.openChooser` does nothing while the chooser is open, or when
  `chooserAvailable()` is false (no hideable column and no `reorderColumns`; a dev-mode
  `console.warn`). Before opening it ends any gesture as a release would (a dragged resize commits
  its width, a dragged column drops), confirms resize and move modes, and closes the header menu
  and the cell tooltip.
- `chooserRows` lists every declared column in `effectiveIds()` order, skipping unknown ids. A
  column that cannot be hidden is always `checked`; otherwise `checked` is
  `visibility[id] ?? column.visible ?? true`. `reason` is `'space'` when `hideBelow` hides the
  column now (never the always-shown column), else `'cannot-hide'` when not hideable.
- `chooserRows` lists the declared columns grouped by pin side (start, unpinned, end). `pinned`
  is the chosen side mapped to a physical one (RTL swaps them), also while the side is paused.
- A row with a `reason` or `pinned` shows them under the name, reason first, joined by a
  hidden `·`, and its checkbox is described by them.
- `chooserCanReset` is true only when `order` is non-empty or `visibility` or `pinning` has a key.
- `setVisible` writes nothing for an unknown column, a column `canHide` refuses, or a value equal
  to the effective visibility.
- `onChooserMove` steps to the next legal place among the declared columns
  (`legalPlacements(unit, 'declared')`, #447) and writes nothing when the order would not change.
  A button that a kept group stops is described by `keptInGroup`.
- `onChooserReset` clears `order`, `visibility` and `pinning` only when they are non-empty;
  `widths` and `sort` are never touched.
- `onChooserClosed` returns focus to the header that opened it (if that column still exists),
  else to a still-connected saved element, else to the active cell.
- `WjGridColumnChooser` never emits `toggleColumn` for a non-hideable row (its box stays checked
  via `preventDefault`), `moveColumn` where no legal place is left (`atEdge`), or `resetColumns` when
  `canReset` is false.
- Unavailable controls use `aria-disabled="true"`, never `disabled`, so they stay focusable.
  Initial focus goes to the first control that is not `aria-disabled`.
- `liveText` appends a no-break space on odd `seq`s so a repeated text is announced again.

## Side Effects

- `WjGridColumnChooser` calls `dialog.showModal()` after the first render (the rest of the page
  becomes inert, hence its own `aria-live="polite"` region) and focuses the first enabled control.
- After a move, the same move button is re-focused once the row has moved in the DOM.
- Escape's `keydown` is stopped from propagating; Done calls `dialog.close()`, and the native
  `close` event emits `closed`.
- `ColumnChooserState` writes `grid.visibility` (toggle, hide from menu, reset) and `grid.order`
  (move, reset), and `grid.pinning` (reset); `openChooser` may write `widths` or `order` while
  ending a gesture.
- `hideFromMenu` moves the active cell to the header now at the column's place (else the previous
  one) and announces `columnHidden` through the grid's announcer.
- The chooser announces `columnShown`/`columnHidden`, `chooserPosition` and `columnsReset`.

## Verification

- Run (from `client/`): `ng test wj-grid`
