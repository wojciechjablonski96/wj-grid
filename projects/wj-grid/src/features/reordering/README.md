# reordering

## Overview

Two ways to move a unit, a column or a group (#447), both only with `reorderColumns`:

- `MoveMode` (`move-mode.ts`) is move mode. Move column, or Move group for each group of the
  column's chain (innermost first), in the header menu enters it. Arrows or a click then place
  the unit, and Enter, Tab or a focus-out confirm.
- `ColumnDrag` (`column-drag.ts`) drags a header, or a group cell with its shown columns, with
  the mouse. It handles the threshold, the
  drop line, edge scroll and every way a drag is cancelled. Its press is `ColumnPress`
  (`column-press.ts`).

Each owns its gesture. `ColumnModel` owns the move preview and the `order` model.
`moveMenuItems` (`move-menu-items.ts`) builds the Move column and Move group items.

## Interface

- `MoveMode`:
  - built with `MoveModePort<T>` (`../../core/contracts/move-mode-port.ts`): the texts, the
    announcer, `reorderColumns`, the column reads and the commands `move`, `previewMove` and
    `clearPreview`, `hideTooltip`, `activate`, `ownCell`, `headerCellOf` and `isRtl`;
  - a `GestureOwner`: `moveMode`, `onKey`, `end`, `onFocusLeft` (confirms) and
    `onPointerDownElsewhere`;
  - `enterMoveMode`, `onMoveClick`, `confirmMove`;
  - `unitText`, what is announced of a unit: a column by its position, a group by the span
    of its shown columns;
  - a `MenuContributor`, sixth in menu order: Move column, then Move group; a grouped
    column gets a menu with `reorderColumns` even with nothing else in it.
- `ColumnDrag`:
  - built with `ColumnDragPort<T>` (`../../core/contracts/column-drag-port.ts`): the host, the
    texts, the announcer, `reorderColumns`, the root font size, the scroll position,
    the column reads and `move`, `busy`, the gate's `swallowNext`,
    `hideTooltip`, `moving.unitText`, `headerCellOf` and `isRtl`;
  - a `GestureOwner`: `movePress`, `onKey`, `end`, `onHostResize` (cancels a drag) and
    `suppressesTooltip`;
  - `startColumnPress`, called by the host's `pointerdown`;
  - the `columnDrag` and `dropLine` signals the template draws.

## Invariants

- Moves stay inside the column's pin side, and go only to legal places
  (`legalPlacements`, `../../core/logic/column-moves.ts`, #447): a kept group is never split. By
  keys, click, chooser or drag.
- `order` is written once per confirmed move, never during move mode or a drag.
- Move mode goes through `applyMoveKey` (`../../core/logic/column-order.ts`):
  - arrows step to the next legal place, crossing a kept group in one press, and Home and End
    go to the first and last legal place; at a kept group's edge the position is announced with
    `keptInGroup`;
  - Enter and Tab confirm, Escape cancels;
  - Space, Shift+F10 and modified keys do nothing (`isIgnoredInModalMode`,
    `../../core/logic/mode-keys.ts`, shared with resize mode).
- A click in move mode that ends a pan (`isPan`) or chose Move column in the menu
  (`isInsideMenu`) leaves the mode on; a click on a group cell or on a header of the unit
  confirms where it is (#447); any other click places the unit
  (`placeFromHeaderClick`, at the nearest legal place, `nearestPlacement`) and confirms. A drag
  drops at the nearest legal place too, and draws its line only there.
- A mouse press on a header or a group cell drags only past `DRAG_THRESHOLD` (4 px); a press
  on a collapse toggle never drags. A group move ends silently when its origin column hides.
- During a press Escape ends the press, or cancels its drag with an announcement. Either way the
  click that follows does not sort. A host resize also cancels a drag.
- A header or a group cell that goes ends its press or its drag, without a word (#750).
- A drag of a stuck column never scrolls the grid. A drag of a scrolling column scrolls from the
  inner edges of the stuck areas, and its drop line stays out of them.
- No move starts while another gesture runs.

## Side Effects

- Pointer capture (`capturePointer`, `../../core/logic/capture-pointer.ts`) and, from the press to
  its end, listeners on the document (`followPointer`, same file). `requestAnimationFrame` and
  `host.scrollLeft` during a drag, for the frames and the edge scroll.
- Writes `order` through `ColumnModel`. Announces through `GridAnnouncer`.

## Verification

- `move-menu-items.spec.ts`
- The DOM specs `../../grid/wj-grid-moving.spec.ts` and `../../grid/wj-grid-dragging.spec.ts`
- `../../core/logic/column-order.spec.ts` and `../../core/logic/column-moves.spec.ts`
- Run: `ng test wj-grid --include='**/features/reordering/**/*.spec.ts'`
- By hand, on the live examples: a screen reader pass of move mode.
