# wj-grid #947: a dragged row or column is seen under the pointer

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, 2026-12-31)
- **Date:** 2026-12-31
- **Issue:** [#947](https://github.com/wojciechjablonski96/wj-grid/issues/947)
- **Amends:** [#857](wj-grid-857-drag-follows-pointer.md) D3 (the copy with the name), D4 (what is under the slot) and D5 (the unit and the group rows at the top do not glide); [#289](wj-grid-289-row-dragging.md) D6 and D8 (a drag shows only a line)

Code paths are relative to `projects/wj-grid/src`.

## Overview

Today a dragged row stays where it is, with dimmed text, and a thin line marks where it would go. A dragged column
sends only a small box with its name after the pointer; its values stay behind. Over the page between two grids
nothing is seen at all.

With this design the user holds the thing itself. The grid lifts the real elements, the row or every drawn cell of the
column, by the CSS property `translate`, and moves them with the pointer. Nothing is copied, so the templates of the
app go along with their state, and no id or control exists twice. A prototype on the pages `move-rows` and
`move-columns` showed that it holds: 9 cells moved as one column, with a shadow around them.

## Terms

- **Unit:** the column or the group of columns that is dragged (#447).
- **Held row:** the row whose handle was pressed (#289, D3), not the row above it in a tree that moves with it. More
  rows may move with it.
- **Lifted:** drawn away from its place in the layout, under the pointer.
- **Slot:** the marked free place where a release leaves what is lifted (#857, D4).
- **Room:** the free space, as high as the held row, that the other rows open at the slot.
- **Start place:** the place of the held row as the move begins (`RowPlaces.start`).

## Goals

- The row or the column under the pointer looks as it did at its place: cells, templates, pinned cells, tints.
- The result is seen before the release for rows too: the others make room.
- Release and Escape end with a short way to the place, not with a jump.
- A movement of the pointer checks no template of the grid. A change of place of a row checks it once, as today.
- Chromium, Firefox and WebKit; right to left; reduced motion; forced colours; rows by mouse, pen and finger.

## Non-Goals

- Touch and pen for columns (#262, D7), and any change to the keyboard modes and menus.
- The list of columns, which already moves its rows (#858).
- New public API. The one new class, `wj-grid-lifted`, has the prefix the coding standards ask for.
- Rows shown in another order in the row model during a drag. #289 rejected it, and D5 does without.

## Decisions

### Columns (PR 1)

#### D1. The cells of the unit are lifted, not copied

What is lifted, always without the elements of a grid inside this one:

| Cells                                                                              | Found by                                                 |
| :--------------------------------------------------------------------------------- | :------------------------------------------------------- |
| header, data, pinned and group rows                                                | `data-col`                                               |
| the group rows that stay at the top                                                | `data-col`, which their cells get in `grid/wj-grid.html` |
| filter row                                                                         | `filterCellOf`                                           |
| group cells of the pressed header row and below, whose columns are all of the unit | `data-wj-grid-group`                                     |

A cell over several columns (`aria-colspan`, #288) is lifted when all its columns are of the unit, else it stays. The
search is one function, `cellsOfUnit` in `features/reordering/column-cells.ts`, with the `ownElements` that
`ColumnGlide` has today.

Each cell gets the class `wj-grid-lifted` and `translate: <x>px`. The `x` is one number for all, as the columns of a
unit keep their places next to each other: **where the unit should be, less where it is in the layout.** The layout is
read from the headers themselves, less the `x` they have now. So it is right after any render, whatever changed the
order, and needs no knowledge of the slot.

The grab distance, `x` and the bounds all use the box of the whole unit, from its leftmost to its rightmost header. In
right to left the first column of a group is at its right end, so one column would not do.

`x` keeps the distance from the pointer that the press had, and is bounded:

- a unit that fits stays inside the visible box of the grid, over the stuck columns too, as the copy does today;
- a wider one stays inside the content. Beyond the end of it, it would make the grid scroll without end.

The real width is used: the limit of 20 rem of the copy goes.

**All its cells are drawn.** The grid draws the cells of the columns near the view, by their place in the layout.
During a drag the ids of the unit are in `kept` of `ColumnWindow` too, else a unit whose place is far from the pointer
would be headers over nothing. `ColumnDrag` gives them as a signal, `unitIds`, empty without a drag.

#### D2. When it is written

The new class `ColumnLift` (`features/reordering/column-lift.ts`) finds the cells and writes the class and `x` where
they changed. `ColumnDrag` keeps its frame loop and calls it:

- **After the render**, when the picture, the order or the columns drawn changed. The order, the frame around the unit
  (D3), the slot and `x` then come in one paint. Written in the frame, the cells would be ahead of the shadow around
  them.
- **In the frame, right after `scrollLeft`** is set at an edge. The render comes after the paint of that frame, and
  the unit would trail by a step.

A pointer that stands still away from the edges asks for no render. Each run compares its cells with those of the run
before, and takes the class and `x` off those that are no longer of the unit: another order can make a cell one of
several columns. A run whose drag is over does nothing. Rows that a wheel draws during the drag are lifted by the next
run, which their scroll asks for.

**Cost.** A run reads the headers of the unit, asks for its cells, and writes one style on each: some 40 for a column.
A custom property on the host would write once, but make the browser compute the style of every cell again. The
template of the grid is not checked. The bench has no column drag; the frame time is measured by hand on its page of
100 columns, with one column and with a group, against the 16 ms of a frame. On 2026-12-31, with 364 cells drawn: 5.5 ms
for each move of the pointer with a column, 10 ms with a group of five, and no frame longer than 17 ms.

Angular never writes `translate` on a cell, and its class bindings add and remove single names, so nothing undoes
this.

#### D3. The look of what is lifted

- **Cells.** Opaque as a stuck cell: they share both its rules, `.cell.stuck` (the tint of the row over the base) and
  `.header .cell.stuck` (the background of the header). `z-index: 2`, above the stuck cells. A cell that is not stuck
  gets `position: relative`. The label of a group cell is not sticky while it is lifted: sticky does not know of
  `translate`.
- **Frame.** The `.copy` of `wj-grid-dragged-column` becomes `.held`: an empty box around the unit, from the pressed
  row to the bottom of the grid, with the shadow of the menus. One element, because shadows of single cells would draw
  a line between rows and between the columns of a group. Where the unit has no cell of its own, as in a full-width
  row or an open detail, the box shows what is below it. In forced colours, which drop shadows, it has an edge of 1 px
  in `CanvasText`. `aria-hidden`, and the pointer goes through.
- **Slot.** As in #857, D4, but now over an empty place. It is drawn over the cells, so `slotSeen`, which cuts it at
  the stuck columns already, cuts it where the unit covers it too. The unit is as wide as the slot, so what is left is
  one piece.

`DragPicture` loses `copyLeft` and gets `heldLeft` and `heldWidth`. `columnDrag`, which today gives the name for the
copy, becomes `isDragging: Signal<boolean>`: the host class, the tooltip and the template need no more. The mixin
`drag.copy` stays for the list of columns and for D9.

#### D4. How a drag of columns ends

`ColumnGlide` notes where things are seen, lets a change happen, and after the render glides what is elsewhere (#857,
D5). It gets a second method, `settle(drag, change)`, which does the same with the unit among them. A release and
Escape go through it.

| End                                                                | Glide                  | The unit is put down                                       |
| :----------------------------------------------------------------- | :--------------------- | :--------------------------------------------------------- |
| release, `end('commit')`, Escape                                   | yes, when `canGlide()` | `translate` goes as the glide starts, the class at its end |
| lost pointer, changed columns, `end('cancel')`, the grid goes away | no                     | at once                                                    |

- Until the render `translate` stays: taken off before, the cells would be seen at home for a frame. After it, one
  step reads the new place, takes the style off and starts the glide.
- That step always runs. Without a glide, with reduced motion as for a way that is too short, it puts the unit down.
- `settle` adds the unit to the notes of a `run` that still waits for its render: the others glide with it, by the
  same step.
- `Glides.start` takes a `done`, called exactly once: at the end of the glide, or when it is stopped. So nothing stays
  lifted. A new drag stops the glides before it measures.
- The rows keep the columns of the unit drawn until it is at its place (`liftedIds`): on the way to a place far out of
  view its cells would go before its header does.
- The frame and the slot go at once.

### Rows (PR 2)

#### D5. The other rows make room

#289, D6 rejected showing the rows in the new order: it needs another order in the row model, with its measures and focus. Moving what is drawn needs none of it. The order, the offsets and the DOM stay as they are, and the rows between the old place and the new one are drawn one held row further up or down.

A pure function, `roomFor` in `core/logic/row-room.ts`, gives it. With `held` the index of the held row, `height` its
height with its open detail, and `at` the index of the row the place is before (one more for a place after a row), the
first line that holds counts:

| Place                                             | Rows that move                                        | Slot                                 |
| :------------------------------------------------ | :---------------------------------------------------- | :----------------------------------- |
| none to go to: see below                          | none                                                  | at the held row                      |
| inside a row or a closed group below the held row | from `held` + 1 to the one before it: up by `height`  | none, the outline of today           |
| inside one above it                               | from the one after it to `held` − 1: down by `height` | none, the outline of today           |
| `at` ≤ `held`                                     | from `at` to `held` − 1: down by `height`             | at the offset of `at`                |
| `at` > `held`                                     | from `held` + 1 to `at` − 1: up by `height`           | at the offset of `at`, less `height` |

- **None to go to** comes first: the start place, no place in this grid, and a place with nothing between it and the
  held row but rows that go along. The last is the gap of the held row told in another way: after a selected row
  above, or before the next row at a level of a tree, below the open rows of the held one. Nothing may jump before the
  user has gone anywhere, so `roomFor` is told which rows go along. An "inside" there keeps its outline and shows no
  slot. Selected rows that are apart come together at a release there too, as today; the label with their number (D9)
  is the sign of it.
- **Inside** has the room of the place on the held row's side of it. So the row it means is where the pointer is, and
  a pointer that crosses the rows of a tree moves each of them once, not twice.
- **No place in this grid** is a sorted grid, or one without `moveRows`, that can still give rows to another (#289,
  D11). A release there puts the row back.
- **What moves is bounded** by one held row. The rows that are seen moved have their place in the layout in the view
  or next to it, and the rows drawn beyond the edges (#267, #268) are more than that for all but very high rows.
- **Several rows.** Only the held one is lifted. The others that move with it, those under it in a tree among them,
  stay dimmed where they are, as today; they shift with the rest. Closing the gaps of all of them would need rows that
  are not drawn.
- **The template binds it:** `[style.translate]="rowMoving.shiftOf(entry.index)"` on the row, and the same on its open
  detail. It changes with the place, as the line does today, so the grid is checked no more often. For the held row it
  stays `null`, as D6 writes there.
- **On the way** the rows glide by a CSS transition of `translate` in 150 ms. They stay where they are in the DOM, so
  nothing ends it, unlike for columns. It is on only while a row is dragged, only for the rows and details that are
  direct children of this grid's `.sizer` and are not lifted, and not with reduced motion or in forced colours. A row
  that a scroll draws starts at its shift.
- **Choosing the place does not change.** `PointerCells.nearestRow` counts from the offsets and never looks at the
  DOM. So the same pointer always means the same place, and no row jumps back and forth. A row makes room when the
  pointer passes its middle, or its last quarter where it can take rows inside.

#### D6. The held row is lifted

The class `RowLift` (`features/row-moving/row-lift.ts`) moves the held row and its open detail up and down with the
pointer, by `translate`: where it should be, less where the row is in the layout, which is `dataTop()` and its offset,
with nothing to measure. `RowDrag.follow` writes it each frame, and once more after a render that changed the offsets:
rows that come above, or are measured, move its place in the layout.

- **Bounds.** The visible part of the rows: under the header, the rows pinned at the top and the group rows that stay
  there, and above the rows pinned at the bottom. A row higher than that part keeps its top at the top of it.
- **It never moves sideways.** In a tree the pointer to the side chooses the level (#289, D10), which the slot shows
  by where it starts.
- **Look.** The class `wj-grid-lifted` on the row and on its detail: the tint over the opaque base, by a rule stronger
  than those of selected, focused, hovered and striped rows, and of the cells of a run; one shadow around both, that
  of the menus, and a line above and below. The text is not dimmed. In forced colours the line is `CanvasText`. A
  value that is repeated in the rows (#288) shows in it: the row above no longer says it.
- **Inside a row or a closed group** the held row covers the one it goes to. There, and only there, it is see-through
  (opacity 0.6), so the name below can be recognised, and the outline is drawn above both.
- **Order** in the box of the rows, whose isolation keeps all of it under the header and the pinned rows: the slot at
  0, the held row at 3, above the stuck cells and the bar of a selected row, the outline and the line at 4.
- **Which element.** The drawn row with the key of the held one (`RowMove.held`), looked up at each write. `takeFocus`
  makes its cell the active one for every pointer, so it stays drawn when it is scrolled away (#289, D6). When it is
  not drawn, nothing is written.
- **Outside.** Where the pointer is on no grid, or on another one, and rows can go to another, the held row glides
  home and is dimmed as today, the rows close the room, and there is no slot. When it comes back, the glide is stopped
  first, and then the row is lifted again: a glide that runs is stronger than the style, and its `done` takes the
  class off. Where rows can go to no other grid the row stays lifted at the edge of its own, as the place does today.

#### D7. The slot of a row

The element `.row-line` stays, with three looks, told by a new `kind` of `RowLine`: `'line'` in move mode and in the
grid that gets rows, `'outline'` around a row, a closed group or a whole grid, and `'slot'`, new, during a drag in its
own grid. The outline of a whole grid stays on the host. The slot is as high as the held row and has the look of the
slot of a column (`_drag.scss`). In a tree it starts at the level, as the line does. It does not glide: it is where
the release leaves the row, at once. It is there from the first frame, at the start place too.

`height` stays, for the outline and the slot. `lineAt` stays for the line and the outline, which `RowExchange` shares;
`RowMoving.line` takes the slot from `roomFor`.

#### D8. How a drag of rows ends

The class `RowGlide` (`features/row-moving/row-glide.ts`), made as `core/column-list/list-glide.ts` is, notes where
**all** the drawn rows are seen, from the top of `.sizer` so that a scroll does not count, and after the render glides
those that are elsewhere. A row and its open detail are noted apart, and `waysBetween` takes keys of any type, as
those of rows are. The class of the drag, the shifts and the slot go in that same render.

- One row and an app that writes the new order at once: only the held row is elsewhere, and glides from under the
  pointer to its place.
- Escape, a pointer that is lost, and an app that refuses: all glide home together.
- An app that writes the order later, as with a server: all glide home, and the order changes when it comes, without a
  glide, as today. The grid cannot know the answer.
- What takes over a drag (`end()`), rows that can no longer move (`abandon()`) and the end of the grid (`destroy()`):
  no glide, everything is put down at once.
- A held row that is not drawn after the render, as in a closed group or given away, has nothing to put down.

`translate` and the class go as in D4.

#### D9. A label by the pointer

A small label says what is held where the row alone does not: **when more than one row moves**, "3 rows", and **where
the row is not under the pointer** (D6, Outside), "Ada Lovelace" or "3 rows". It is `RowMove.name`, which the
announcements use, so there are no new texts.

- It is a component of its own, `wj-grid-drag-label` (`features/row-moving/`), a `div` with `popover="manual"` as the
  tooltip is, so no box cuts it and nothing is above it. It has the look of `drag.copy`, at most 20 rem, and is
  `aria-hidden`: the name is announced as today.
- `placeTooltip` places it from the pointer, 0.75 rem below, or above it without room below. `RowDrag` gives the point
  as a signal that only the label reads, as `WjGridDraggedColumn` reads the picture, so the template of the grid is
  not checked. It closes at every end of D8.
- PR 2 has it for both cases. PR 3 is what another grid shows (D10).

### Between two grids (PR 3)

#### D10. The grid that gets the rows

It shows the line or the outline it shows today; how high the rows will be there is not known. New is the way of its
rows: they do not make room, but the line glides from place to place, by a transition of `translate` in place of its
`top`, in the 150 ms of the others and under the same conditions. The guide and the example `exchange-rows` say and
show what is held.

## Ports

What the classes need beyond the ports of today (`core/contracts/row-drag-port.ts`):

| Port          | New                                         | From                                       |
| :------------ | :------------------------------------------ | :----------------------------------------- |
| `RowDragPort` | the drawn row and its detail by key         | `grid/row-measure.ts`                      |
|               | the visible box of the rows                 | `PointerCells.scrollingBox`, private today |
|               | the place of a row in the layout            | `dataTop()`, `offsetOf`                    |
|               | `afterRender`                               | as in `ColumnDragPort`                     |
|               | the name of what is held, and how many rows | `RowMoving`                                |

`ColumnWindow` gets `ColumnDrag.unitIds` as an input of its `kept`; the port of the drag stays as it is. `PointerDrag`
passes the point of the pointer to `follow` beside the target, and `RowDrag.pressed` keeps the distance from the top
of the row to the press.

## Alternatives

1. **Clone the row or the cells.** `cloneNode` repeats ids and the names of radio buttons, which unchecks the
   original; custom elements start again, a canvas is empty. A second render of the templates has the same trouble
   with state. #857 rejected it for headers.
2. **A picture of the row**, as native drag and drop makes. It cannot be styled or bounded, does not work with a
   finger, and #289 rejected native dragging.
3. **Keep the line and only lift the row.** The lifted row hides the two rows the line is between, which say where it
   goes. This is why the others make room.
4. **A see-through row everywhere.** Two texts over each other are hard to read, and contrast fails. D6 accepts it
   only where the row below is the target.
5. **The lifted `x` in a custom property**, or a style bound in the template for each cell: D2.
6. **Room for all the rows that move.** Rows that are not drawn would be needed at once, and 100 selected rows would
   open a hole larger than the grid.
7. **No room in trees**, only the line. Simpler, but the same drag would look different with and without `treeRows`,
   and the rule for "inside" is two lines of the table.
8. **A badge with the number on the row.** Cells cut what leaves them, and a card has no cell for the handle. The
   label of D9 is needed anyway.

## Accessibility

Nothing changes for a keyboard or a screen reader: the order in the DOM, the roles, the focus and the announcements
are those of today. What is new is `aria-hidden` or only seen. Every drag keeps its way without one (WCAG 2.2, 2.5.7).
The slot and the frames have 3:1 against the background, as `--wj-grid-focus-ring-color` does (1.4.11).

## Tests

- **Pure:** `row-room.spec.ts`: up, down, inside above and below, an open detail, the first and the last place; the
  start place and the other places of the same gap, with a selected row above, with an open parent before a next row,
  as the only child, and at another level.
- **Columns** (`grid/wj-grid-dragging.spec.ts`, `grid/wj-grid-dragged-column.spec.ts`, `grid/column-glide.spec.ts`):
  the header, filter, body, pinned and group cells and those of the group rows at the top are under the pointer,
  within 1 px, after each move and after a change of place; a dragged group, in right to left too, with all its cells
  drawn; spans; bounds, with a unit wider than the grid; no longer sideways scroll; rows drawn by a scroll; stuck
  side; a grid in a detail stays; class and style are gone after each end of D4; no glide with reduced motion.
- **Rows** (`grid/row-dragging.spec.ts`, `row-group-moves`, `row-tree-moves`, `row-exchange`, `row-moving`): the row
  is under the pointer; the others make room and the slot is there; a pointer that crosses three rows of a tree moves
  each once; bounds under a sticky header; scrolled out and back; an open detail; variable heights; a selected held
  row is opaque; cards; closed groups keep the outline; move mode keeps the line; a grid that can only give; each end
  of D8, with an app that answers late; finger and pen.
- **Label:** shown with several rows and outside, over the other grid too, inside the viewport, gone at every end.
- Real mouse in the three browsers, as the specs of #857 do. Pictures in light, dark and forced colours are looked at
  by hand before each PR.
- Existing specs that look for the copy or the line during a drag change with their decision.

## Risks

- **A style of the app on `.row` or a cell with its own `translate`.** The view is encapsulated, so only global styles
  could; the written style wins.
- **An app element with `position: fixed` in a cell** is placed from the lifted cell for the length of the drag. In
  rows of fixed height it already is from the row, whose `transform` makes the same box.
- **A row as high as the grid** hides the slot, and its place follows the pointer, not its edge, so several rows below
  are covered before one makes room. Accepted: the place is announced on the release, and the scroll at the edges
  works.
- **Group rows that stay at the top** are chosen from the offsets, without the shifts. At that edge a group row can be
  missing or seen twice by up to one held row, during the drag only.
- **Leaves of a tree** can take rows inside, so a pointer that crosses them changes between slot and outline, and the
  held row between opaque and see-through, at each. Accepted: the rows move once each, and this is what says "inside".
- **The first row of a run** (#288) that is lifted leaves rows behind that hide the value it said. Accepted during the
  drag: the lifted row says it.

## Implementation plan

1. **Columns:** `column-cells`, `ColumnLift`, `settle` and `done`, the frame and the cut slot, `kept`, `data-col` in
   the group rows at the top; `src/README.md`, README of `features/reordering`; the guide `columns/move.mdx`, which
   says that the name follows. `feat: a dragged column follows the pointer with its values`.
2. **Rows:** `roomFor`, `shiftOf`, `RowLift`, `RowGlide`, the slot, the label; the ports; README of
   `features/row-moving`; the guide `rows/move.mdx`. `feat: a dragged row follows the pointer and the others make
room`.
3. **Between two grids:** the line that glides; the guide `rows/exchange.mdx`; closes #947. `feat: the line glides in
the grid that gets the rows`.
