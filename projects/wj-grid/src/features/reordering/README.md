# reordering

## Overview

Two ways to move a unit, a column or a group (#447), both only with `reorderColumns`:

- `MoveMode` (`move-mode.ts`) is move mode. Move column, or Move group for each group of the
  column's chain (innermost first), in the header menu enters it. Arrows or a click then place
  the unit, and Enter, Tab or a focus-out confirm.
- `ColumnDrag` (`column-drag.ts`) drags a header, or a group cell with its shown columns, with
  the mouse. The columns show the order of the drop while it goes on (#857). It handles the
  threshold, the preview, edge scroll and every way a drag is cancelled. Its press is
  `ColumnPress` (`column-press.ts`). Its parts:
  - `DragConditions` (`drag-conditions.ts`): what must not change for the measures of the start
    to hold;
  - `DragGeometry` (`drag-geometry.ts`): the edges of the headers, and where the unit and the
    slot are;
  - `ColumnLift` (`column-lift.ts`): draws the cells of the unit under the pointer, by the CSS
    property `translate` and the class `wj-grid-lifted` (`LiftedElements`,
    `../../core/logic/lifted.ts`, #947);
  - `column-cells.ts`: which cells are of a unit, and which are the group cells of the header;
  - `ColumnGlide` (`column-glide.ts`): the other columns glide to their new place, and so does the
    unit when it is put down;
  - `WjGridDraggedColumn` (`wj-grid-dragged-column.ts`): draws the slot, where a release leaves the
    unit, and the shadow around the lifted cells.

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
    texts, the announcer, `reorderColumns`, the root font size, the column reads and the
    commands `move`, `previewMove` and `clearPreview`, `busy`, the gate's `swallowNext`,
    `hideTooltip`, `moving.unitText`, `headerCellOf`, `filterCellOf`, `afterRender` and `isRtl`;
  - a `GestureOwner`: `isActive`, `columnId`, `onKey`, `end` and `suppressesTooltip`;
  - `startColumnPress`, called by the host's `pointerdown`, and `giveUpPress`;
  - the signals `isDragging`, `unitIds`, the columns that are dragged, `liftedIds`, those and the
    ones on their way to their place, which the rows keep drawn, and `picture`, where the unit and
    the slot are. `picture` changes at each frame, so no template
    of the grid reads it: only `WjGridDraggedColumn` and an effect after the render do;
  - `showLifted`, called by that effect: a render can draw other cells of the unit.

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
  shows the unit at the nearest legal place too, and drops it there.
- A drag chooses the place on the edges measured at its start, so a still pointer keeps the
  columns still. It compares the conditions of those measures at each frame and before the drop,
  and any difference cancels it with an announcement: the width inside the grid, the root font,
  the legal places, the side and the width of each column. A resize alone does not.
- The columns render only when the place changes, at most once per frame.
- The lifted cells are the cells of the grid, not copies of them. A cell over several columns is one
  of the unit only when all its columns are. An element of the app inside a cell is never one, not
  even with a `data-col` (`COLUMN_CELL`). However a drag ends, no cell keeps the class or the
  `translate`.
- `movingIds` is only that of move mode: a drag has none of its look.
- A mouse press on a header or a group cell drags only past `DRAG_THRESHOLD` (4 px); a press
  on a collapse toggle never drags. A group move ends silently when its origin column hides.
- During a press Escape ends the press, or cancels its drag with an announcement. Either way the
  click that follows does not sort.
- A header or a group cell that goes ends its press (#750). A drag does not need its cell, which
  the preview moves or replaces: it ends, without a word, when the unit no longer shows the column
  it was taken by.
- A drag that ends clears the preview, releases the pointer and only then announces, so the text
  names the real place.
- A drag of a stuck column never scrolls the grid. A drag of a scrolling column scrolls from the
  inner edges of the stuck areas, and its slot is cut there.
- Nothing glides with reduced motion or in forced colours.
- No move starts while another gesture runs.

## Side Effects

- Pointer capture (`capturePointer`, `../../core/logic/capture-pointer.ts`) and, from the press to
  its end, listeners on the document and on the element that captures (`followPointer`, same
  file). The pressed cell captures, and the grid takes over when the drag starts.
  `requestAnimationFrame` and `host.scrollLeft` during a drag, for the frames and the edge scroll.
- The class `wj-grid-lifted` and `style.translate` on the cells of the dragged unit.
- `element.animate` on the cells that glide (`Glides`, `../../core/logic/glide.ts`).
- Writes `order` through `ColumnModel`. Announces through `GridAnnouncer`.

## Verification

- `move-menu-items.spec.ts` and `drag-conditions.spec.ts`
- The DOM specs in `../../grid/`: `wj-grid-moving.spec.ts` (move mode), `wj-grid-dragging.spec.ts`
  (when a drag starts, what it writes, how it ends), `wj-grid-dragged-column.spec.ts` (what it
  shows), `column-lift.spec.ts` (which cells follow the pointer) and `column-glide.spec.ts`
- `../../core/logic/column-order.spec.ts` and `../../core/logic/column-moves.spec.ts`
- Run: `ng test wj-grid --include='**/features/reordering/**/*.spec.ts'`
- By hand, on the live examples: a screen reader pass of move mode.
