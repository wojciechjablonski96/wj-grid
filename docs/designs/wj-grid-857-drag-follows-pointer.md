# wj-grid #857: a dragged column follows the pointer, and the others make room

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-30
- **Issue:** [#857](https://github.com/wojciechjablonski96/wj-grid/issues/857)
- **Amends:** [#262](wj-grid-262-column-reorder.md) D6, § 9, CUJ 6, the note on
  rendering cost and alternative 18 (the drop line, "the column moves only on release")

Code paths are relative to `projects/wj-grid/src`.

## Overview

Today a header dragged with the mouse stays where it is. A thin line says where it would go, and the
columns move after the release. This design makes the drag show its result: a copy of the header follows
the pointer, the columns take the order they would have, and the free place is marked.

Move mode (#262, D8) already shows a pending move without writing it, through
`ColumnModel.previewMove`. The drag uses the same preview. What is new is the copy, the mark, and a short
glide of the columns that change place.

## Terms

- **Unit:** what is dragged, a column or a group (#447).
- **Place:** one of the legal placements of the unit (#447, D4), its own among them.
- **Copy:** the box with the name of the unit that follows the pointer.
- **Slot:** where the unit is while it is dragged, so where a release leaves it.
- **Side:** the columns pinned at the start, those at the end, or those that scroll (#263).

## Goals

- The user sees the result before the release: headers, group headers and the rows in view.
- A header that can be dragged says so before the press.
- `order` is written once, at the release. Escape puts everything back.
- Crossing a place costs one move of a column, 14 ms at the size [#294](wj-grid-294-performance.md) measured; a frame that crosses none
  renders no row.
- Chromium, Firefox and WebKit, also right to left.

## Non-Goals

- Dragging from the column chooser and the side panel (#858).
- Any change to move mode, the menu or the chooser. They stay the ways without a drag (WCAG 2.2, 2.5.7).
- New public API: no input, output, text or custom property.

## Decisions

### D1. The whole columns move, through the preview of move mode

When the place under the pointer changes, the drag calls `previewMove({ unit, target })`. The grid renders
the order with the move applied, as it does for each key of move mode: headers, filter row, body cells,
pinned rows, and the headers of groups, which split and join as they will after the drop.

- **Cost.** A render is made when the place changes, at most once per frame, never for a movement inside
  the same place. Only the columns in view are drawn, as always (#267).
- **`order` is not touched.** The preview is state of `ColumnModel`, so the app, the saved state and the
  history hear nothing before the release.
- **The release** takes the place under the pointer at that moment, clears the preview and writes `order` in the
  same task. Mostly that is the place already shown, and nothing moves on screen. When the pointer moved on after
  the last frame, the columns go there at once.
- **Escape and every other cancel** clear the preview.

#262 rejected moving the body (alternative 18) because it would render on each frame. It does not: only on a
change of place, and #267 has since cut what a render draws.

### D2. The place is chosen on the measures of the start

The drag keeps the edges of the headers as measured when it starts (#262, D5) and never measures again to
choose a place. The place nearest the pointer is found by `nearestPlacement` on those, as today.

This is what keeps the columns still under a still pointer. Choosing on the columns as they are now would
swap a narrow column and a wide one back and forth: after the swap the pointer lies on the other column again.
On the first measures the same x always gives the same place. The order does not change the widths, so
the measures hold for the whole drag, but for a rounding of 1/64 rem.

They hold as long as nothing else changes. So at each frame and before the drop the drag compares these with the
start, and any difference cancels it, with its announcement:

- the width inside the grid, and the size of the root font;
- the legal places of the unit, which do not depend on the preview;
- the side of each shown column;
- the width of each shown column, by its id. The list of widths follows the shown order, so the preview changes it;
  and a difference up to the rounding above does not count.

The last three change when the app writes `columns`, `order`, `visibility`, pins, groups or widths meanwhile. The
same columns given again change nothing, so the drag goes on, as today.

A resize no longer cancels by itself: `onHostResize` only lets the grid measure. One comes also when the header
gets taller, and that must not end a drag: a column shown inside a group splits it, the name of the group wraps over a
narrower cell, and the preview would cancel its own drag.

When the dragged column itself goes, or leaves its group, the drag ends without a word, as today.

### D3. The copy

A box with the name of the unit, in the row of the pressed cell. It moves along the row only, as the columns
do, and keeps the distance from the pointer that the press had.

| Property             | Value                                                                                               |
| :------------------- | :-------------------------------------------------------------------------------------------------- |
| Size                 | that of the pressed cell, at most 20 rem and the width of the grid                                  |
| Position             | under the pointer at the point of the press, inside the visible box                                 |
| Text                 | the header of the column or group, on one line, cut with an ellipsis; never the template of the app |
| Look                 | background, colour, corners and shadow of the menus; weight of the headers                          |
| Forced colours       | `Canvas`, with an edge of 1 px in `CanvasText`                                                      |
| Assistive technology | `aria-hidden`: the release is announced, as today                                                   |

When the copy is narrower than the cell, the point of the press is moved inside it, so the pointer is on
the copy as long as it is inside the visible box. The top of the copy is that of the header row, which is kept at the
press and read at each frame: the pressed cell itself may go. It goes over the stuck columns, because it is what the user holds, but its slot stays in its side.

The template of the app is not repeated: it may hold ids, controls or state that must exist once.

### D4. The slot

The slot replaces the drop line. It is one element over the cells of the unit where they are now, from the row of
the pressed cell, read as for the copy, to the bottom of the grid; the header of a group above a dragged column is not covered. It has the
tint of marked cells and an edge of 2 px in `--wj-grid-focus-ring-color`, `Highlight` in forced colours: the edge that
a closed group has when rows would go into it (#289). The cells under it keep their content, so the user sees the column in
its new place.

- Its x is computed from the first measures, by a pure function next to `nearestPlacement`:
  a unit that moved towards the end finishes where the column before the place ended, one that moved towards the
  start begins where the column after it began, and one in its own place has its own edges.
- A slot of the side that scrolls is cut at the inner edges of the stuck areas. One in a stuck side follows
  the scroll. When nothing of it is left to see, it is not drawn.
- It shows from the first frame, also at the unit's own place: "nothing changes" is seen as well.
- A drag does not take the look of move mode: the dashed outline, the pointer cursor and the hidden menu buttons.
  Today they follow from any preview (`movingIds`). `previewMove` now says whose preview it is, and `movingIds` is
  only that of move mode.

The place the unit came from has no mark of its own once others have filled it. Escape brings it back.

### D5. The others glide

A column that changes place glides from where it was seen to where it is now, in 150 ms.

For each change of place, in this order:

1. read the x where the headers of the side and the group cells are seen, running glides included;
2. change the preview and wait for the render;
3. cancel the running glides, and read the x again;
4. where the two differ by 1 px or more, run `element.animate` with `translate` from the difference to none, on the
   header, the filter cell and the drawn body cells of that column.

- Body cells are found by their position (`data-col`), without those of a grid inside this one, as
  `features/resizing/resize-widths.ts` finds them.
- A group cell glides when a cell over the same columns was there before. One that was split or joined appears
  at once: its key alone would match it with another part of the group.
- The unit does not glide: the slot is at its place at once.
- The x is in the coordinates of the content, as in the first measures, so an edge scroll in between does not
  count as movement.
- Cells that span several columns (#288), the copies of group rows that stay at the top (#285) and the gaps for
  columns that are not drawn change place without a glide.
- Nothing glides with `prefers-reduced-motion: reduce` or in forced colours, as for the small buttons
  (#854, D6). The columns change place at once.
- Escape glides back, by the same steps. Every other end of a drag cancels the running glides, which were made for the
  places of the preview, but for a release at the place already shown.

Web Animations and not a CSS transition: the elements are moved in the DOM by the render, which ends
transitions, and the grid already uses them for the cells that flash.

### D6. The pointer belongs to the grid during a drag

The render moves the pressed header in the DOM, or replaces a group cell that is split or joined. An element that
leaves the document, even to come back at once, loses the capture of the pointer, and that cancels the drag today
(#750).

So the press still captures on the header, whose click sorts, but at the threshold the grid takes over:

- The listeners of the press are removed, the host captures, and `followPointer` follows the host.
- The old element still sends its `lostpointercapture` after that. `followPointer` listens on the document, so it now
  ignores one that is not of the element it follows, unless that element is gone.
- There is no need to wait for the host to have the capture. Tried with a real mouse in Chromium, Firefox and WebKit,
  with the pressed element moved or removed right after the call: the host gets the capture and every later event.

A press that is not yet a drag ends with its cell, as #750 decided. A drag no longer looks at the element: when its unit no longer shows the column it was taken by, it ends without a word.
A cancel that the drag decides, by Escape, a lost pointer or a difference of D2, is announced. One that the grid asks
for with `end('cancel')`, when it is destroyed, changes layout or gets a saved state, stays silent, as today.

It ends in this order: the preview is cleared, the capture released, then the text is made and announced, so that it
names the real place and not the previewed one.

Focus stays on the header pressed: `GridFocus` already gives it back after a render that moves it.

### D7. The cursor

With `reorderColumns`, header cells and group cells have the cursor `grab`; the whole grid has `grabbing` from
the threshold on. A sortable header keeps its hover background and its arrow, which say that a click sorts. The
parts with their own action keep `pointer` (menu, toggle) or `col-resize` (handle). Without `reorderColumns`
nothing changes.

### D8. Leaving the grid does not hide the column

A column dragged out of the grid stays at the nearest place, and a release leaves it there. Hiding it is easy to
do by mistake, a few pixels above the header, and would need an undo of its own. Hide column is in the menu, and
Columns… brings a column back.

### D9. Touch and pen stay as they are

#262 D7 holds. A finger on a header scrolls the grid, and a long press opens the menu (#278), where Move column
is. A drag by touch would need to take one of the two away.

## Structure

| File                                                                   | Change                                                                         |
| :--------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `core/logic/column-moves.ts`                                           | `slotOf(placement, bounds, unitIds, rtl)`: the edges of the slot               |
| `core/logic/capture-pointer.ts`                                        | `followPointer` ignores the lost capture of another element (D6)               |
| `core/contracts/column-drag-port.ts`, `column-commands.ts`             | the preview, the shown ids and the name of the unit, the widths, `afterRender` |
| `features/reordering/column-drag.ts`, `column-press.ts`                | previews, compares with the start, hands the capture over; the drop line goes  |
| `features/reordering/column-glide.ts`, new                             | `ColumnGlide`: reads the x of the columns, runs and cancels the glides (D5)    |
| `features/reordering/wj-grid-dragged-column.ts`, `.html`, `.scss`, new | the copy and the slot                                                          |
| `grid/column-arrangement.ts`, `features/reordering/move-mode.ts`       | whose preview it is; `movingIds` only for move mode (D4)                       |
| `grid/wj-grid.ts`, `.html`, `.scss`                                    | the port; the component in place of `.drop-line`; the cursor                   |

The copy moves at each frame. It is a component of its own, `OnPush`, that reads the signals itself: Angular then
refreshes that component and not the template of the grid with all its cells. Its x is a signal apart from the one
that says a drag is on, which the class of the host and the tooltips read.

The two elements stand after the table, in the scroll box, as the drop line does. They are kept inside the visible
box, so they never add to what scrolls (#459).

## Verification

Tests first, in `grid/wj-grid-dragging.spec.ts` unless said otherwise:

- during a drag the headers, the filter cells and the body cells have the order of the drop; `orderChange` is not
  emitted before the release, and once at it;
- Escape, `pointercancel`, and a change of the width or of the root font give the first order back, and the
  announcement names the first place;
- a write of the app named in D2 gives the order of the app, and the announcement names the place in it;
- a dragged column that is hidden, removed or taken out of its group ends the drag without an announcement;
- flexible columns whose shares do not divide evenly, next to a fixed one: crossing a place does not end the drag;
- a header that gets taller, by a long group name over a part of the group, does not end the drag;
- a still pointer keeps the order still, with a narrow column next to a wide one;
- with a real mouse (`userEvent.dragAndDrop` with steps), a header and a group cell that the preview replaces are
  dropped in their new place: the other specs send synthetic events, which never capture. The test also checks that
  a preview was drawn, and the pressed group cell gone, before the `pointerup`;
- `core/logic/capture-pointer.spec.ts`: the lost capture of another element is ignored, that of the followed one cancels;
- no look of move mode during a drag;
- the slot covers the header of the unit after the render: both directions, right to left, in a stuck side, with an
  edge scroll, cut at the stuck areas, with a kept group and with a whole group;
- the copy: name, distance from the pointer, inside the visible box at both edges, at most 20 rem, hidden from
  assistive technology, no change of `scrollWidth` and `scrollHeight`;
- a frame inside the same place does not check the cells of the body (a cell template that counts);
- the glide: the right cells, the unit and the cells of a grid inside not among them, a second change during a glide, none with reduced motion, with a value given by
  the test in place of `matchMedia`;
- focus is on the pressed header after the drop and after Escape;
- the cursor of a header, a menu button and a handle, with and without `reorderColumns`;
- `core/logic/column-moves.spec.ts`: `slotOf`.

The specs of the drop line are rewritten for the slot, also in `frame.spec.ts`, `pinned-rows.spec.ts` and
`wj-grid-column-window.spec.ts`. Two others change their meaning: a neighbour that is removed cancels at once and not
at the drop (D2), and the lost capture that cancels is that of the host (D6). CI runs all
of them in the three engines. The benchmark in CI has no measure of a move, so it only shows that the rest did not
get slower; the move itself is read with "Measure move and hide" of the bench app before and after.

By hand, on the example of the guide in light and dark: a drag over many columns, with an edge scroll, and a group.

The guide `columns/move.mdx` says what is seen in a drag and that Escape puts the column back; its example already
moves columns. The READMEs of `features/reordering`, `grid` and `src` (host resize), and the index of the designs, change with the code.

## Alternatives considered

1. **Only the headers move, the body waits for the release.** Cheaper, but names would stand over the values of other
   columns during the drag.
2. **Shift the columns by CSS and leave the DOM as it is.** No render, but the group headers, the columns drawn at
   the edge of the window and the insets of the stuck cells would all have to be computed a second time, and each cell
   would need a binding that costs on every scroll.
3. **The CSS property `order` on the cells.** The same second computation, and the order for assistive technology
   would differ from the one seen.
4. **Keep the drop line beside the slot.** Two marks of one thing.
5. **A copy that follows the pointer up and down too.** It suggests a drop outside the grid, which does nothing (D8).
6. **Clone the pressed header as the copy.** It repeats ids and the content of the app (D3).
7. **`draggable` of HTML, or a library.** #262 rejected both, and nothing has changed.

## Risks

| Risk                                                                  | Answer                                                                                         |
| :-------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| Slow cell templates of an app make a change of place slow             | One render per frame at most; the copy waits with it. Move mode has the same cost for each key |
| An app reacts to cells that move, such as a video that starts again   | Cells are moved, not made again, as on the drop today, but more often                          |
| Many glides at once in a large jump                                   | Only the columns between the two places and only the drawn cells; measured by hand             |
| A header that gets taller brings a scroll bar, which narrows the grid | The drag is cancelled and says so. Only where the rows just fit and a group is split           |
| Texts that glide cross the text of the unit                           | Accepted for 150 ms: cells have no background of their own                                     |

## Plan

One PR, as a change of an existing feature (`/ecc:orch-change-feature`): the pure functions, then the preview with
the capture on the grid, the slot and the copy, the glide, the cursor, and the guide with the READMEs.
