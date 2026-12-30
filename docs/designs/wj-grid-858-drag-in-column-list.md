# wj-grid #858: columns are dragged in the column chooser and the side panel

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-30
- **Issue:** [#858](https://github.com/wojciechjablonski96/wj-grid/issues/858)
- **Amends:** the non-goals "Drag inside the chooser" of [#262](wj-grid-262-column-reorder.md) and "Drag and drop
  in the list" of [#450](wj-grid-450-groups-in-chooser.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The column chooser and the side panel draw the same list of columns, `core/column-list/`. With
`reorderColumns` each row has Move up and Move down, one place per press. With twenty columns that is a lot of
presses.

This design gives each row a handle. Dragged by it, with a mouse, a finger or a pen, a column or a group goes
to its new place while the other rows make room, as the columns do in the header (#857). The grid moves its
columns once, at the release.

## Terms

- **Unit:** what is dragged, a column or a run of a group with its columns (#447, #450). The columns of a group unit
  are those of the run that holds its `originId` in the tree of its own place.
- **Place:** one of the legal placements of the unit among all the declared columns, its own among them, as for
  the buttons (#450, D6).
- **Tree:** the list as `chooserTree` nests it, columns and runs of groups.
- **Heading:** the row of a group, above the rows of its run.
- **Items of the unit:** the outermost nodes of a tree that hold only columns of the unit.
- **Copy:** the box with the name of the unit that follows the pointer.
- **Slot:** the items of the unit where a release leaves them.
- **List:** the outermost `ul`. **Host:** the element `wj-grid-column-list` around it.
- **Scroller:** what scrolls the list. In the chooser it is the host; for the side panel it is the panel, a drawer
  around it, or the page.
- **Owner:** what answers for the list, `ColumnChooserState` for both the chooser and the panel.

## Goals

- Any legal place is one drag away, also in a list longer than its box.
- The list shows the result before the release.
- Mouse, finger and pen. A finger elsewhere on the row scrolls the list, as today.
- The same places as the buttons, from the same function.
- `order` is written once, at the release. Escape leaves everything as it was, and the dialog open.

## Non-Goals

- A drag from the list to the grid, or from one list to another.
- Any change to the buttons or the keys. They are the way without a drag (WCAG 2.2, 2.5.7).
- New public API: no input, output, text or custom property.

## Decisions

### D1. A handle at the start of the row

With `reorderColumns` each row and each heading starts with a handle: the six dots of the rows that are moved by
drag (#289), with the same colour, hover background and cursors.

- **It is a `span` with `aria-hidden="true"`, not a button.** The buttons beside it do the same for the keyboard,
  assistive technology and voice control. A second control with the same purpose would only add noise.
- **It is outside the label**, so pressing it never ticks the box.
- **The buttons wrap where they do today.** The handle and the label share a box with the `flex: 1 1 8rem` that the
  label has now, and the handle goes 0.5 rem into the padding of the row. The name gets 1 rem less, 2.5 rem on touch.
  The notes under the name move by as much, from one variable, so they still line up with it.
- **Size:** 1.5 by 2.5 rem; 3 by 3 rem on touch, by the rule of the buttons.
- **`touch-action: none`** on it, so a finger on it drags and a finger elsewhere scrolls. `user-select: none` on it,
  and on the list during a drag, so a long press selects nothing and does nothing else.
- **A unit with no other place**, whose two buttons are both unavailable, has a dimmed handle that does nothing, has
  no hover background and lets a finger scroll. The rows keep the same shape.

The whole row is not draggable: with a finger that would take the scroll away, and with a mouse a press on the
name ticks the box.

### D2. The list drags, its owner says where

The gesture belongs to the list, because the chooser and the panel share it. What can go where stays with the owner,
which already answers for the buttons. One new input connects the two, `drag = input<ColumnListDrag | null>(null)`:

```ts
/** A place of a unit, and the list as it would be with the unit there. */
export interface ListPlace {
  /** `null` is the place it has. */
  readonly target: MoveTarget | null;
  readonly tree: readonly ChooserNode[];
}

/** What a drag in the list asks of its owner. */
export interface ColumnListDrag {
  /** The places `unit` can go, in list order; empty when it can no longer be moved. Reads signals. */
  placesOf(unit: MoveUnit): readonly ListPlace[];
  /** The user let go of `unit` at `target`, or left it where it is with `null`. */
  drop(unit: MoveUnit, target: MoveTarget | null): void;
}
```

Handles are there when both `moves` and `drag` are set. The object is the same for the life of its owner.

- **`placesOf`** takes `legalPlacements(unit, 'declared')`. The tree of each is made as the list itself is:
  `orderWith(unit, target, 'declared')`, grouped by `pinSideOrder`, without the ids that are not declared, then
  `chooserTree`. One function, `treeOf(order)`, does it for both. Without `reorderColumns` there are no places.
- **`drop`** writes `order` once with `ColumnModel.move`, if the target is still among the legal ones, and announces
  `chooserPosition` with the name and the position, as a button does. With `null`, or a target that is no longer
  legal, it writes nothing and says the position the unit still has; it says nothing when the unit has no row.
- **In the side panel** `GridPanel` runs a drop with a target inside `act`, which first ends a gesture of the grid
  (#292, D8). A drop with `null` does not go through `act`: a move or a resize by keys that is still open in the grid
  would be written by an Escape in the panel. It only announces, if the grid is still there.
- One private method moves, writes and announces for the drop and for the buttons, which today do it in two places.

The preview is the list's own, and it is only the unit and a target. The place shown is computed: the one of
`placesOf(unit)` with that target, else the own one. So a render between two frames, after the app removed a column,
never draws a tree with a column that is gone.

The list draws the tree with `previewItems(items, tree)`: the row of each column by its id, and for a heading the row
of the run that holds the node's `originId` now, with the `key`, `originId` and `depth` of the node. That run is always
there, and two halves of a split run get different keys. The boxes and the buttons therefore keep the state they had, and the owner computes
nothing. It hears nothing before the release either, so the grid, the filters of the panel and the other list do not
move.

The grid does not preview the move. Behind the dialog it is hardly seen, and beside the panel each change of place
would render its cells while the user looks at the list.

### D3. The place is where the unit would be nearest to the copy

In the header the place is the gap nearest the pointer, on the measures of the start. Here that is not good enough:

- a group is held by its heading, at its top, and is as tall as all its rows: the pointer would have to cross the
  whole group before it moves down by one;
- headings come and go. A column dropped inside a group that may be split makes two runs of it, with two headings,
  so every row after it is one row lower than it was measured.

So the list works out where the unit would start in each place, and compares that with where the user holds it.

- **The start** of the unit in a tree is the sum of the heights of the rows above its first item.
- **Where it is held** is the top of the copy, less the **lead**: the heights of the unit's own headings above the
  pressed row, in the tree of its own place. A column that
  is alone in its group is an item with its heading, but the user holds the row under it. Without this the unit would
  jump to the next place as the drag starts.
- **The place** is the one whose start is nearest to where it is held. On a tie the own place wins, then the first.

The heights are those of the rows on screen: `li.row` by column id, `.group-row` by group id. They are the same in
every place, because the nesting of a row comes from its own groups, and every group has a heading in every tree. All
is measured from the top of the list. A frame that finds a row without a height, because the app added a column and
the render is still to come, changes nothing.

So the place depends on the pointer and not on the preview: a still pointer over a still list never swaps two rows
back and forth. D6 keeps the list still.

Only the distance of the pointer from the top of the pressed row, the size of that row and the point of the press are
kept from the start. The places and the heights are read at each frame, so when the app changes the columns or the
width, the drag goes on over the new list. It ends without a word when there are no places: the unit is gone, or
`reorderColumns` is off.

**Cost.** The places are a `computed`: one tree for each, at the start and when the columns change. A frame reads the
heights and adds them up: for 100 columns, 10 000 additions. Rows are rendered when the place changes, at most once
per frame.

### D4. Slot and copy

They look as in #857, from shared mixins.

- **The slot** is a class on the items of the unit: the tint of marked cells, and an edge of 2 px in the colour of the
  focus ring, `Highlight` in forced colours. It is on the rows themselves, so it is right in the same render, with
  nothing measured. The edge is an outline drawn inside, so the rows keep their size. A group that joins another run of
  its group has no heading of its own there, so each of its rows has the slot.
- **The copy** is an element after the list, inside the host, which gets `position: relative`. It has the dots and the
  name, the size of the pressed row, and its start edge, also for a nested row. It is `aria-hidden`, lets the pointer
  through and is above the rows that glide.
- The copy moves up and down only, at the distance from the pointer that the press had. It stays inside the part of the
  list that is in view, so it never adds to what scrolls. The frame writes its `translate` on the element, so the rows
  are not checked.
- The cursor is `grabbing` over the whole list during a drag.

### D5. The others glide

Rows that change place glide there in 150 ms, by the steps of #857, D5: read where the rows and the headings are
seen, change the preview, wait for the render, end the running glides, read again, animate the difference.

- What glides is `li.row` and `.group-row`, never `li.group`, which holds its rows and would move them twice.
- A column that enters or leaves a group is a new element, and so is a run whose first column changed, with all its
  rows: each run has its own `@for`. So the elements are looked up again after the render, a column by its id and a
  heading by its group and the columns under it, as in the header. A heading that covers other columns is new, and is
  at its place at once.
- Places are measured from the top of the list, so scrolling is not a movement.
- The unit does not glide. Nothing glides with reduced motion or in forced colours.
- Escape glides back: `ListDrag` wraps the `onKey` of its base in a glide, as the drag of a header does. Every release
  lets the glides end, also the one its last look has just started. A drag that ends in any other way stops them.

What `ColumnGlide` and the list have in common moves to `core/logic/glide.ts`: whether to glide, how far each thing
went, and the running animations.

### D6. The list stays still, and scrolls near the edge

**Still.** D3 needs a list that does not move under a still pointer. Three things would move it:

- **Its height.** Headings that split or join change it, and at the end of a list the browser then scrolls. So from the
  first frame the list has the `min-block-size` of its tallest place, from the same sums as D3. When a group can be split
  that is one or two empty rows at the end during a drag. It is worked out again at each frame and removed at the end.
- **The centre of the dialog.** A dialog that grows by a heading moves up by half of it. So the list has an output,
  `dragging`, and while it is on the chooser keeps the top edge of the dialog where it is, with its `margin-block-start`
  as measured and `margin-block-end: auto`. The output comes before the height is set, or the dialog has already moved.
- **Scroll anchoring.** When rows change place across the top edge, the browser corrects the scroll to hold one of them.
  So the scroller has `overflow-anchor: none` during a drag, as the grid always has. A list may only begin to overflow
  once its height is set, so this goes on each scroller that a frame finds.

The list gives all of this back at every end, its own destruction included: the scroller may be an element of the app.

**The scroll.** Near the top or the bottom of the scroller's box the scroller scrolls, at the speed of the header
(`edgeScrollStep`).

- The zone is 3 rem, as in the header, but at most a third of the part of the list in view.
- It scrolls down only while the pointer is below the point of the press on the screen, and up only while it is above it,
  however far outside the box. A row is as high as the zone, so the last row in view, taken to go up, would otherwise
  first scroll down.
- It scrolls up only while the first place starts above the box. It scrolls down only while the last place ends below it,
  or the copy held at that place would: its start, the lead (D3) and the height of the copy. Without the lead, a column
  that leaves a group of its own could not reach the last place. So a pinned column does not scroll past its side, and
  the panel does not scroll on to its filters.
- The scroller is found at each frame by `listScroller(list)`: the nearest element around the list that scrolls, the
  `scrollingElement` of the document for the page, or `null` when nothing may scroll. An element that is
  `position: fixed`, as a modal dialog and a popover are by the browser's own styles, is first looked at as a scroller
  itself, as a drawer is, and then ends the search: nothing behind it scrolls.
- The box is cut by the visual viewport, so a finger can reach the zone of a panel that goes on below the screen.

`grid/shown-height.ts`, whose `scrollingAncestor` has the test for an element that scrolls, moves to `core/logic/`.

### D7. The gesture is a `PointerDrag`

`PointerDrag` (#276, #289) has all that is needed: the main button of the first pointer, 4 px for a mouse and 10 px for
a finger or a pen, the capture by the host, one frame loop that scrolls and then follows, one more look at the release,
and an end without a word when the unit is gone. `ListDrag` extends it, with the host of the list as its host, no
other gesture and no tooltip.

- **Its target** is a place and where the copy goes, `{ place: MeasuredPlace; copyTop: number }`, so the own place is a
  target like the others. `targetAt` gives `null` only when a height is missing. The base calls it once before `begin`,
  so what D3 keeps from the start is read at the press.
- **Its ends:** `outcomeWhenLost` is `'cancel'`. `finish` first asks whether the unit is still there, because the app may
  have removed it since the last frame; if not, it does what `abandon` does, without a `drop`.
- **A press while a drag runs is ignored**, as for the rows: a mouse is a first pointer too while a finger drags.
- The host takes the capture as the drag starts, before the first preview, and is never moved. The pressed handle is
  moved or removed with its row.
- A pointer that is taken away cancels the drag, with the words of D8. When the list itself goes, as with the back
  button of a phone, the drag ends without a word.
- The click that may follow a drag is swallowed. It could close a drawer that closes on a click outside, and in the panel
  it would move the focus (`focusPressed`). A finger often gives no click, so the swallow must not wait for a later one:
  it is one capturing listener on the document, which goes with that click or at the next `pointerdown`, whichever is
  first. It lets a click with `detail` 0 pass, which is one by a key.
- The press does not bubble. In the chooser it would reach the grid, which on a device with both mouse and finger then
  makes its targets larger, and the rows would grow under the finger.
- A second finger may still press a box or a button. That is a change like those of the app: the drag goes on.

### D8. Escape ends the drag, not the dialog

During a drag the list listens for keys on the document, capturing. Every key is stopped and prevented, and Escape
ends the drag. The browser closes a dialog on Escape only when the event was not prevented, so the dialog stays open.
Escape stays prevented until it is let go, or the window loses the focus: held down, it repeats. The next Escape closes
the dialog, as today. A press that is not yet a drag leaves the keys alone.

A cancelled drag says where the unit still is, as in the header. So does a release at the own place, which looks the
same to the user. Both are `drop(unit, null)`, and need no new text.

### D9. Focus

A press on the handle would take the focus away, so the list prevents the default of its `mousedown`. Rows are moved
and made again while they make room, which takes the focus from what is in them. So, after the render that follows the
end, and without scrolling:

| The drag ends               | The focus                                                                          |
| :-------------------------- | :--------------------------------------------------------------------------------- |
| with a move                 | goes to the box of the unit's row                                                  |
| in any other way            | goes there only if it was in the list at the start; elsewhere it stays where it is |
| and the unit is gone        | goes to the first box of the list, only if it was in the list at the start         |
| before it started (no 4 px) | stays where it is                                                                  |

From the box, Tab reaches the buttons of what was just moved. For a group it is the box of the heading of the run that
holds its `originId`, as after a button (#450, D9).

The chooser's first focus goes to the first `input` or `button`, so never to a handle.

## Structure

| File                                                                              | Change                                                                            |
| :-------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- |
| `core/column-list/column-list-drag.ts`, new                                       | `ColumnListDrag`, `ListPlace` (D2)                                                |
| `core/column-list/list-places.ts`, new                                            | the pure functions of D3, below                                                   |
| `core/column-list/preview-items.ts`, new                                          | `previewItems` (D2)                                                               |
| `core/column-list/list-drag.ts`, new                                              | `ListDrag extends PointerDrag`: preview, scroll, end (D6, D7)                     |
| `core/column-list/list-rows.ts`, new                                              | `ListRows`: the elements, their heights and places, the box in view               |
| `core/column-list/list-glide.ts`, new                                             | `ListGlide` (D5)                                                                  |
| `core/column-list/list-drag-keys.ts`, new                                         | `ListDragKeys`: the keys during a drag (D8)                                       |
| `core/logic/swallow-click.ts`, new                                                | the click after a drag (D7)                                                       |
| `core/column-list/wj-grid-column-list.ts`, `.html`, `.scss`                       | `drag`, `dragging`, the handles, the slot, the copy, the focus                    |
| `core/column-list/README.md`, new                                                 | the interface and the invariants of the list                                      |
| `core/logic/glide.ts`, new; `features/reordering/column-glide.ts`                 | the shared part of the glides                                                     |
| `core/logic/shown-height.ts`, from `grid/`                                        | the end of the search is new, for the list only; three imports in `grid/`         |
| `core/logic/column-order.ts`, `features/reordering/column-drag.ts`                | the 3 rem of the zone go beside `EDGE_SCROLL_SPEED`                               |
| `core/styles/_drag.scss`, new                                                     | mixins: the dots, the slot, the copy; the size of the row stays with each user    |
| `features/reordering/wj-grid-dragged-column.scss`, `grid/wj-grid-row-moving.scss` | use the mixins, with the same result                                              |
| `features/column-chooser/column-chooser-moves.ts`, new                            | from `ColumnChooserState`, which is too long: `treeOf`, steps, `placesOf`, `drop` |
| `features/column-chooser/wj-grid-column-chooser.ts`, `.html`                      | hands `drag` to the list; holds the dialog's top (D6)                             |
| `core/contracts/panel-port.ts`, `grid/grid-panel.ts`, `features/side-panel/`      | `PanelColumns.drag`, its `drop` as in D2                                          |
| `grid/wj-grid.html`                                                               | hands `drag` to the chooser                                                       |

The functions of `list-places.ts`, over trees and heights:

```ts
/** The heights of the rows, in px. */
export interface RowHeights {
  readonly columns: ReadonlyMap<string, number>;
  readonly groups: ReadonlyMap<string, number>;
}

/** The ids of the unit's columns, in the tree of its own place. */
export function columnsOf(unit: MoveUnit, tree: readonly ChooserNode[]): ReadonlySet<string>;

/** A place, with where the unit starts and ends in it and how tall its list is, in px from the top of the list. */
export interface MeasuredPlace extends ListPlace {
  readonly start: number;
  readonly end: number;
  readonly listHeight: number;
}

/** The heights of the unit's own headings above the pressed row (D3); 0 for a group held by its outermost heading. */
export function leadOf(
  own: ListPlace,
  unitIds: ReadonlySet<string>,
  unit: MoveUnit,
  heights: RowHeights,
): number;

/** Each place with its measures; `null` when a height is missing. */
export function measurePlaces(
  places: readonly ListPlace[],
  unitIds: ReadonlySet<string>,
  heights: RowHeights,
): readonly MeasuredPlace[] | null;

/** The place whose start is nearest to `held`; on a tie the own one, then the first. */
export function nearestPlace(places: readonly MeasuredPlace[], held: number): MeasuredPlace;
```

## Verification

Tests first. In `core/column-list/list-places.spec.ts`, on plain trees:

- the start and the end of a column, of a whole group, of a column that gets a heading, of a group that joins another
  run; a missing height;
- the nearest place; the tie; a tall group that goes down by one row after half of the next row;
- a column dragged through a group that it splits, and out of one that joins again; the last place for a column that
  leaves its group.

`preview-items.spec.ts`: rows by id; a run that is split, with keys that differ; a run with a new first column; two runs
of a group whose buttons are not in the same state.

In `core/column-list/wj-grid-column-list.spec.ts` (new), with an owner made for the test:

- the rows have the order of the place before the release; `drop` is called once, at the release;
- a column alone in its group, and a group alone in its group, do not jump as the drag starts;
- mouse, finger and pen, and their thresholds; no drag by another button, a second finger, the name, or a dimmed handle;
- the slot is on the right items: a column, a group, a joined group;
- the copy: name, distance from the pointer, inside the list at both ends, no change of `scrollHeight`;
- Escape, `pointercancel` and a lost capture drop `null`; the end of the list and a press that never drags do nothing;
- the app removes a neighbour, and the render comes before the next frame: the drag goes on; the unit goes, and it ends,
  without a `drop` also when the release or Escape comes before the next frame;
- the scroll at both edges, also with the pointer far outside the box, its limits, and a scroll that only the edge moves
  when the unit crosses the top; in a box of three rows with `G[X], Z, G[A]`, X can be dropped after A;
- the scroller has its own `overflow-anchor` back after each end, the destruction of the list included;
- one crossing of a group that splits is one change of the preview, and the list keeps one height;
- the glide: which rows, none for the unit, none with reduced motion;
- a frame inside one place does not check the rows (the calls of `chooserMoveUp` are counted);
- the focus, for each row of the table of D9;
- the click after a drag does nothing; the next tap after a finger's drag works, and so does Space on the focused box;
- a press on another handle during a drag is ignored;
- no handle without `reorderColumns`; it is hidden from assistive technology; its size on touch.

In `features/column-chooser/column-chooser-moves.spec.ts`: a pinned column that is declared last, an id of `order` that
is not declared, a target that is no longer legal.

`core/logic/shown-height.spec.ts`: which element scrolls the list.

On a real grid, in `grid/drag-in-column-list.spec.ts` (new), for the chooser and the panel:

- a drag writes `order` once, gives the same order as the buttons, and announces the position in the right region;
- pin sides and kept groups hold; a hidden column is moved; the filters of the panel do not move before the release;
- a column of the grid is being moved by keys, and a drag in the panel is cancelled: `order` is not written, and the move
  by keys goes on;
- a short list in the chooser over a long grid: the grid does not scroll; the dialog keeps its top;
- in the three engines, pointer events of the test with the browser's own Escape: the drag ends and the dialog stays
  open, also when Escape repeats; the next one closes it;
- in Chromium, the browser's own mouse and finger (`Input.dispatchMouseEvent`, `Input.dispatchTouchEvent`, in
  `grid/testing/`): a move in one run, one out of its group, one that becomes the first of its run; a finger on the name
  scrolls.

The specs of `ColumnGlide`, of the rows moved by drag and of the drag of a header stay as they are: they show that
the shared parts did not change. `accessibility.spec.ts` and `look-contrast.spec.ts` get the list with its handles.

By hand, on the example, light and dark: a list longer than the dialog, a group, a panel of 16 rem with a nested row,
360 px with text at 200 %, and 300 columns.

The example `choose-columns` gets `reorderColumns` and more columns, and its guide says how to drag. The guides
`columns/move.mdx` and `beside/side-panel.mdx` name the handle, and so do the READMEs of the folders in the table. In the
index of the designs the rows of #262 and #450 get this one, and the note that it is not implemented goes.

## Alternatives considered

1. **The header's rule with the top of the copy instead of the pointer.** The tall group would then be fine, but the
   measures of the start would put the slot up to a row away from the copy when headings come and go (D3).
2. **Move the rows with CSS and leave the DOM as it is.** The headings that split and join would have to be faked.
3. **A line that says where the unit goes.** #857 replaced it in the header; one gesture should have one look.
4. **The grid previews the move too.** See D2.
5. **The handle at the end of the row, by the buttons.** Three controls and a name do not fit in 16 rem.
6. **A handle that is a button, as for the rows of the grid.** There it is the only control for the move. Here two
   buttons already are (D1).
7. **The list only never gets shorter**, instead of one height for all places. It would still grow under the pointer,
   and would need rules for when to forget the height (D6).
8. **`draggable` of HTML, or a library.** #262 rejected both, and the first does not work with a finger.

## Risks

| Risk                                                                 | Answer                                                                                                                                              |
| :------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- |
| A phone's browser drops a finger whose element is moved or removed   | Specs try it in Chromium. iOS is not tried: there a drag could end with nothing written, and the buttons remain. If so, the pressed element is kept |
| A browser closes the dialog on Escape though the event was prevented | A spec in the three engines, written first. If so, the chooser prevents the `cancel` of the dialog too                                              |
| Hundreds of columns                                                  | One tree for each place, only at the start and when the columns change; tried by hand with 300                                                      |
| Less room for the names                                              | 1 rem, 2.5 on touch; names wrap, as today                                                                                                           |

## Plan

One PR, as a new feature (`/ecc:orch-add-feature`): the shared parts moved with no change; the pure functions; the
owner; the drag with slot and copy; the still list and the scroll; glide, Escape and focus; the chooser and the panel;
the guides and READMEs.
