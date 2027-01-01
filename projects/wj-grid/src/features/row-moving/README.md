# row-moving

## Overview

Rows the user moves (#289, design in `docs/designs/wj-grid-289-row-dragging.md`): `RowMoving` holds what moves and
where it would go, and runs the move mode, for keys and for two taps; `RowDrag` drags rows by their handle with any
pointer, and tells `RowMoving` the place. The held row follows the pointer, and the others make room
(#947, design in `docs/designs/wj-grid-947-lifted-drag.md`). The places are listed in
`core/logic/row-places.ts`, and those of a tree in `core/logic/tree-places.ts`.

## Interface

- Reads `RowMovingPort`: the rows of the page, the selection, the active cell, where rows are and the texts.
- Implements `KeyHandler`: Enter on a handle, and every key in move mode. Implements `CellMenuCommands`: "Move row".
- Is a gesture of the grid in move mode (`GestureOwner`); during a drag `RowDrag` is.
- `canDrag`, `takeUp`, `isHeld`, `placeOn`, `letGo`: what `RowDrag` calls (`RowMoveCommands`).
- `onMouseDown`, `onClick`: the handle of a row. `onModeClick`: any click in move mode.
- `MovableRows` (`movable-rows.ts`): the rows of the page as a move sees them, those of closed groups with them, and
  the groups they may go to with the values that takes (`core/logic/group-moves.ts`).
- `MovableTree` (`movable-tree.ts`): the same for a tree, where rows go with all that is under them. Both are a
  `MoveScope` (`move-scope.ts`), the only thing `RowMoving` knows of groups and trees.
- `canMove`, `isOn`, `isMoving`, `line`, `shiftOf`, `dragLabel`: what the template draws. `line` is a line between two
  rows, an outline around one, or the slot a dragged row goes to; `shiftOf` is the room a row makes
  (`roomFor`, `../../core/logic/row-room.ts`).
- `RowLift` (`row-lift.ts`): draws the held row and its open detail under the pointer, by the CSS property `translate`
  and the class `wj-grid-lifted` (`LiftedElements`, `../../core/logic/lifted.ts`).
- `RowGlide` (`row-glide.ts`): at the end of a drag the rows glide to their places.
- `WjGridDragLabel` (`wj-grid-drag-label.ts`): what is held, next to the pointer.
- `noteRows()`: after the rows changed; `forgetAsked()`: at the next key or press; `dropStale()`: in an effect.
- `RowExchange` (`row-exchange.ts`): the grid as the others of its group see it (`ExchangeGrid`), and what `RowMoving`
  calls to give them rows (`RowGiveCommands`). The grids and the rows dragged between two are in
  `core/services/row-exchanges.ts`, a root service.
- `lineAt` (`row-line.ts`): where a place is drawn, for rows of this grid or of another.

## Invariants

- Of two grids the source keeps the pointer, the keys and the end of a drag; the target finds the place, scrolls, draws
  the line and emits `rowsReceive`. The source emits nothing.
- The target is the grid on top under the pointer, whatever shadow roots it and the source are in (`topmostAt`,
  `../../core/logic/shadow-root.ts`, #751).
- Rows are given once some of them are gone from the app's `rows`, not from the page: a filter gives none away.
- A grid that goes away ends what is dragged from it or over it.
- It changes no row: it emits `rowsMove`, once for a move, and never for a place where the rows are already.
- Selected rows of a closed group that a server has more of (#785) stay when others move. A place in a group is said among
  its loaded rows, of all that it has.
- The anchor of a place is always a row of the group it is in, so `changes` are the anchor's values.
- A place is a row and a side, not an index, so it holds when the rows change.
- "Moved" is said, and the row shown, only once the app's rows show the move, and not after the user went on.
- The handle is no widget of its cell: a press on it leaves the focus on the cell.
- `isOffered` comes from the grid's inputs alone: the columns depend on it.

- The order, the offsets and the DOM stay as they are during a drag. The place is found from the offsets, never from
  where a row is seen, so no row jumps back and forth.
- Only the held row is lifted. Others that go along stay dimmed among the rest, and the label has their number.
- The template binds `translate` of the rows that make room and never of the held one, where `RowLift` writes it.
- In the grid that gets the rows of another nothing makes room: its line glides from place to place, by CSS alone.
- The held row is looked up by its key at each write: a scroll or a render can draw it again.
- Release, Escape and a lost pointer let the rows glide; what takes over a drag, rows that can no longer move and the
  end of the grid put everything down at once. Nothing glides with reduced motion or in forced colours.

## Side Effects

- The class `wj-grid-lifted` and `style.translate` on the held row and its detail, during a drag.
- `element.animate` on the rows that glide (`Glides`, `../../core/logic/glide.ts`).
- Moves the focus to the handle's cell, announces, and emits.

## Verification

- `../../grid/row-moving.spec.ts`, `../../grid/row-dragging.spec.ts`, `../../grid/row-group-moves.spec.ts`,
  `../../grid/row-lift.spec.ts` (what a drag shows), `../../grid/row-glide.spec.ts` (how it ends),
  `wj-grid-drag-label.spec.ts`, `../../core/logic/row-room.spec.ts`,
  `../../grid/row-tree-moves.spec.ts`, `../../grid/row-exchange.spec.ts`,
  `../../grid/row-exchange-shadow-roots.spec.ts`,
  `../../core/logic/row-places.spec.ts`, `../../core/logic/tree-places.spec.ts`, `../../core/model/wj-grid-rows-move.spec.ts`
- Run: `ng test wj-grid --include='**/row-moving.spec.ts'`
