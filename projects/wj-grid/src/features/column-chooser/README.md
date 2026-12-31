# column-chooser

## Overview

The grid's internal column chooser: a modal `<dialog>` that lists every declared column with a
show/hide checkbox, under a row for each run of a column group (#450), and, with `reorderColumns`,
Move up and Move down buttons and a handle that drags the row (#858), plus Reset columns and Done. The component only reports what the user asked for; `ColumnChooserState` owns every
write to the grid's `order` and `visibility` models, every announcement and every focus return.
The list itself is `WjGridColumnList` (`../../core/column-list/`), which the side panel draws too (#292): it has the rows, the
drag and the focus after a move. See [its README](../../core/column-list/README.md). Nothing here is exported from `../../public-api.ts`; it is built by `../../grid/wj-grid.ts` with
its `ColumnChooserPort` (`../../core/contracts/column-chooser-port.ts`).

## Interface

- `WjGridColumnChooser` (`wj-grid-column-chooser.ts`): OnPush component, selector
  `wj-grid-column-chooser`.
  - Inputs: `items` (required, `readonly ChooserItem[]`), `moves` (default `false`; shows the move
    buttons), `drag` (`ColumnListDrag | null`; with `moves`, the handles), `canReset` (default `false`), `announcement` (`ChooserAnnouncement | null`), `texts`
    (required, `WjGridTexts`), `idPrefix` (required, unique per grid).
  - Outputs: `toggleColumn` (`{ id, visible }`), `toggleGroup` (`{ groupId, visible }`),
    `moveColumn` (`{ id, direction }`), `moveGroup` (`{ groupId, originId, direction }`),
    `resetColumns`, `closed` (on Escape or Done).
- `ChooserItem` (`../../core/column-list/chooser-item.ts`): `{ kind: 'column', row }` or
  `{ kind: 'group', row, children }`, a group row over its run's items.
- `ChooserGroupRow` (same file): `key` (`<groupId>:<originId>`), `groupId`, `originId` (the run's
  first column), `header`, `depth` (0 outermost), `state` (`'checked' | 'unchecked' | 'mixed'`),
  `reason`, `up`, `down` (`ChooserStep`, as for a column row).
- `ChooserRow` (`../../core/column-list/chooser-item.ts`): one declared column: `id`, `header`, `checked`,
  `boxAction` (`'toggle' | 'reveal' | 'none'`), `reason` (`'cannot-hide' | 'space' |
'collapsed' | null`), `position` (1-based), `count`,
  `up`, `down` (`ChooserStep`: `possible`, and `keptIn`, the header of the kept group that
  stops the move, or null), `pinned` (`'left' | 'right' |
null`, the physical side of a pinned column), `filter` (its filter in words, or null).
- `ChooserDirection` (`../../core/column-list/chooser-item.ts`): `'up' | 'down'`.
- `ChooserAnnouncement` (`wj-grid-column-chooser.ts`): `{ text, seq }` for the chooser's own live
  region; a new `seq` reads the same text again.
- `ColumnChooserState<T>` (`column-chooser-state.ts`): controller built with a `ColumnChooserPort<T>`.
  - Signals: `chooserOpen` (`{ columnId } | { element } | null`), `chooserAnnouncement`, computed
    `chooserRows`, `chooserItems` and `chooserCanReset`.
  - Methods: `openChooser(returnTo)`, `hideFromMenu(columnId)` (the header menu's Hide column),
    `onChooserToggle`, `onChooserGroupToggle`, `onChooserMove`, `onChooserGroupMove`,
    `onChooserReset`, `onChooserClosed`.
  - `moves`: its `ColumnChooserMoves`.
- `ColumnChooserMoves` (`column-chooser-moves.ts`): the order of the list and the moves from it. `tree`,
  `ids`, `step` and `stepOf` for the buttons; `placesOf` and `drop` for a drag (`ColumnListDrag`, #858).

## Invariants

- `ColumnChooserState.openChooser` does nothing while the chooser is open, or when
  `chooserAvailable()` is false (no hideable column and no `reorderColumns`; a dev-mode
  `console.warn`). Before opening it ends any gesture as a release would (a dragged resize commits
  its width, a dragged column drops), confirms resize and move modes, and closes the header menu
  and the cell tooltip.
- When `chooserAvailable()` turns false while it is open, as in a pivot (#888), the dialog closes
  itself (its input `isAvailable`), so that the focus goes back as after Escape.
- `chooserRows` lists every declared column in `effectiveIds()` order, skipping unknown ids. A
  column that cannot be hidden is always `checked`; otherwise `checked` is
  `visibility[id] ?? column.visible ?? true`. `reason` is `'space'` when `hideBelow` hides the
  column now (never the always-shown column, and never in the card layout, #328), else `'cannot-hide'` when not hideable.
- A collapse-hidden column (the open state of a group around it hides it, not `hideBelow`) is
  unchecked with
  `boxAction: 'reveal'`, even when it cannot be hidden. Ticking any column writes `visibility`
  if needed, then, for each group whose state would hide it, the state that shows it, in one
  write (`setGroupsOpen`), announced as `chooserShownOpening` or `chooserShownClosing` (#450, D5;
  #888, D8).
- `chooserItems` builds the tree with `chooserTree(ids, chains, sides)`
  (`../../core/logic/chooser-tree.ts`): a group row above each run of adjacent columns of a
  group, on the same pin side; nested groups nest. A group's box counts its members that
  `canHide` and that no group's state hides, in every run (D4): `checked` when all of them are
  visible, `unchecked` when none, else `mixed`. With none counted its
  `reason` says why the box does nothing: `'collapsed'` when the groups around its columns hide all of
  them (#888, D8), else `'cannot-hide'`.
- `onChooserGroupToggle` writes the counted members whose value differs in one
  `setVisibleMany`, and announces `groupShown` or `groupHidden`; nothing when none differs.
- Nested lists indent by 1rem for the first two levels and no further.
- `chooserRows` lists the declared columns grouped by pin side (start, unpinned, end). `pinned`
  is the chosen side mapped to a physical one (RTL swaps them), also while the side is paused.
- A row with a `reason`, `pinned` or `filter` (its filter in words, #273) shows them under the
  name, in that order, joined by a
  hidden `·`, and its checkbox is described by them.
- `chooserRows` does not follow the width: only which columns `hideBelow` hides, compared by value. Without `canMove` no row works
  out its moves. The side panel keeps both alive (#292).
- `chooserCanReset` is true only when `order` is non-empty or `visibility` or `pinning` has a key.
- `setVisible` writes nothing for an unknown column, a column `canHide` refuses, or a value equal
  to the effective visibility.
- `onChooserMove` steps to the next legal place among the declared columns
  (`legalPlacements(unit, 'declared')`, #447) and writes nothing when the order would not change.
  A button that a kept group stops is described by `keptInGroup`.
- `onChooserGroupMove` moves a group row's run as the group unit over the run's first column
  (#450, D6), the same way, its run found among the declared columns
  (`orderWith(unit, target, 'declared')`), so a run whose columns are hidden still moves. It
  announces `chooserPosition` with the group header and the position of the first column of the
  run now holding the origin column.
- `ColumnChooserMoves.drop` looks for the place again among the legal ones: one that is no longer legal,
  or `null`, writes nothing. Either way it says where the unit is, as after a button (#858, D8).
- While a row is dragged the dialog keeps the top it had, since the list may get higher (#858, D6).
- `onChooserReset` clears `order`, `visibility` and `pinning` only when they are non-empty;
  `widths` and `sort` are never touched.
- `onChooserClosed` returns focus to the header that opened it (if that column still exists and the
  grid is a table), else to a still-connected saved element, else to `focusTarget()`: the active
  cell, or the state cell of the cards (#328).
- `WjGridColumnChooser` never emits `toggleColumn` for a row whose `boxAction` is `'none'`, nor
  `toggleGroup` for a group row that cannot toggle (their boxes keep their state via
  `preventDefault`), `moveColumn` or `moveGroup` where no legal place is left, or
  `resetColumns` when `canReset` is false.
- Unavailable controls use `aria-disabled="true"`, never `disabled`, so they stay focusable.
  Initial focus goes to the first control that is not `aria-disabled`.
- `liveText` appends a no-break space on odd `seq`s so a repeated text is announced again.

## Side Effects

- `WjGridColumnChooser` calls `dialog.showModal()` after the first render (the rest of the page
  becomes inert, hence its own `aria-live="polite"` region) and focuses the first enabled control.
- After a move, the same move button is re-focused once the row has moved in the DOM. After a
  group move, it is the button of the group row whose run holds the origin column, so a move that
  merges two runs focuses the merged run's row (#450, D9).
- Escape's `keydown` is stopped from propagating; Done calls `dialog.close()`, and the native
  `close` event emits `closed`.
- `ColumnChooserState` writes `grid.visibility` (toggle, hide from menu, reset) and `grid.order`
  (move, reset), and `grid.pinning` (reset); `openChooser` may write `widths` or `order` while
  ending a gesture.
- Hide group (a group cell's menu, when a counted member is shown) hides the counted members in
  one write; the active cell becomes the group cell over the fragment's first column still shown,
  else the header now at its place (else the previous one); `groupHidden` is announced through
  the grid's announcer (#450, D7).
- `hideFromMenu` moves the active cell to the header now at the column's place (else the previous
  one) and announces `columnHidden` through the grid's announcer.
- Closed, `ColumnChooserState` says what the side panel changes through the grid's announcer (#292).
- The chooser announces `columnShown`/`columnHidden`, `groupShown`/`groupHidden`,
  `chooserShownOpening`/`chooserShownClosing`, `chooserPosition` and `columnsReset`.

## Verification

- Run: `ng test wj-grid`
