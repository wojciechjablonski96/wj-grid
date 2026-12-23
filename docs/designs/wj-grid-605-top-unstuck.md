# wj-grid #605: a top block taller than the grid stops sticking

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, three rounds)
- **Date:** 2026-12-23
- **Issue:** [#605](https://github.com/wojciechjablonski96/rota/issues/605)
- **Builds on:** [#270 pinned rows](./wj-grid-270-pinned-rows.md) (D11, `bottomUnstuck`),
  [#328 card layout](./wj-grid-328-card-layout.md) (D6, D12)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The header rows and the pinned top rows stick to the top of a grid that scrolls itself. When they
leave less than one row of room, no whole data row can ever be seen: the rows scroll under them. That happens on
a phone in landscape, with text at 200 %, with a header label that wraps, or with pinned cards,
which are taller than rows. WCAG 1.4.4 and 1.4.10 ask that nothing is lost there.

The bottom rows already give way (#270, D11): the class `bottom-unstuck` lets them follow the last
data row. This design does the same for the top block: it scrolls away with the data.

## Terms

- **Top block:** `.stuck-top`, the header rows and the pinned top rows; its height is
  `topBlock` (rem).
- **Stuck, unstuck:** whether the top block stays at the top while the data scroll.
- **`bodyStart`:** how far down the data start when the grid is at its top, beyond what the block
  covers: 0 while it is stuck, `topBlock` when it is not (rem).
- **Host scroll:** `host.scrollTop`. **Data scroll:** host scroll − `bodyStart`, the offset in the
  data of what is at the top of the rows' area. Negative while an unstuck block is in view.

## Goals

- A data row can always be scrolled into view, in table and in card layout, at any grid height
  that holds a row.
- The rows drawn, the Page keys, the reveal of a cell, the measured rows and the switch of layout
  stay right while the block is unstuck.
- A resize, a rotation or a block that changes height keeps the row in view (#328, D12).
- A grid whose top block fits does not change at all.

## Non-Goals

- Keeping the header stuck while only the pinned top rows give way: a third layout, for grids that
  have room for the header but not for the rows under it. The block moves as one.
- A grid that grows with its rows: nothing sticks there.

## Decisions

- **D1. When.** `GridView.topUnstuck` is
  `!growWithRows && viewportHeight > 0 && topBlock + rowBase > viewportHeight`: the rule of
  `bottomUnstuck`, without the bottom rows. Before the grid is measured it is false. Neither the
  height of the block nor the scrollbars depend on whether it sticks, so it cannot flip back and forth.
- **D2. The bottom gives way first.** `bottomUnstuck` keeps its formula, which counts the top block
  as if stuck. So as a grid gets lower, first the bottom rows let go, then the top block, and the
  bottom never sticks again in between.
- **D3. In the flow.** With the host class `top-unstuck`, `.stuck-top` is `position: relative`, as
  under `grow-with-rows`. Its cells keep `position: sticky` sideways, so pinned columns stay.
- **D4. One owner of the data scroll.** A new class, `DataScroll` (`grid/data-scroll.ts`), turns
  one scroll into the other; nothing else adds or subtracts `bodyStart`. It works in px, so larger
  text counts as a taller block, and gives rem where its readers want them.
  - `drawnStart`, a plain field: the `bodyStart` that the element's scroll position stands for. It
    changes only when the element is written, or when D5 leaves it alone.
  - `top`, a signal: the data scroll the next render draws the rows for. The range functions of
    `RowLayout` already clamp a negative value to the first row.
  - `read()`: `host.scrollTop − drawnStart`, right at any moment, also when `bodyStart` has a new
    value that is not drawn yet.
  - `write(target)`: scrolls the host to `target + bodyStart`, after a render. The browser clamps
    it to the grid's range.
  - `drawAt(target)`: sets `top` for the render to come (#328, D12).

  Stuck, `bodyStart` is 0 and every value is today's.
- **D5. A change of `bodyStart` keeps the data scroll.** It changes when the block unsticks, sticks
  again, or changes height while unstuck. An effect, before the render, calls `drawAt(read())` and
  keeps that value as pending; the `write` phase after the render writes it, then the grid reads
  its scroll again, as after a row measure.
  - **An absolute write wins.** `write()` drops the pending value, so a target of `RowMeasure` in
    the same render is neither moved twice nor overwritten. `GridFocus.sync` and the callback of
    `LayoutSwitch` run in later phases, so a reveal and a switch win too.
  - A target written with a `bodyStart` that is about to change is still right: the block's new
    height is known only after the render of a switch, from its `ResizeObserver`, and the change
    then moves the scroll. This covers cards to a table of fixed rows, which no row measure
    follows.
  - **The start stays the start.** With the host scroll at 0 nothing moves, unless DOM focus is on a
    data row: a grid that opens low shows its header and its pinned rows first.
  - **A hidden grid** (no box) changes nothing, and `drawnStart` stays. The effect also reads the
    height of the grid, so a grid shown again, at any height, is compared again and is where it
    was.
  - **Focus in the top block** goes out of view when the block unsticks under a scrolled grid, for
    example when a keyboard on the screen lowers it. `write()` then scrolls the focused element into view, whoever calls it: focus wins
    over the row in view. It does so when the write itself takes the element
    out of view, never for a focused header that the user scrolled away from.
  - The effect is registered after the one of `LayoutSwitch`, which so reads the position as drawn;
    its `drawAt` target is the pending value that this effect keeps. `RowLayout` is built before
    `GridView`, so `DataScroll` takes `bodyStart` as a function.
- **D6. What reads the block's height.** `GridView.topBlockHeight` becomes 0 when unstuck, as
  `bottomBlockHeight` already does. The scroll padding, `--wj-grid-top-block-internal` and
  `bodyInView` read it unchanged, so a Page key moves by the whole grid. `bodyStart` and
  `topUnstuck` read the height itself.
- **D7. Reveal.** `inStuckRow` is false for the header and the top rows while the block is unstuck,
  so moving focus there scrolls them into view, as for any row. A header cell that stands in for a
  row not drawn (`GridFocus.sync`) also does; an active data row is always drawn, so that is only
  the frame of a grid without rows, which is at its top.
- **D8. The switch of layout.** The line that rows are kept at is the bottom edge of a stuck block,
  or the top edge of the host when it is unstuck: `LayoutSwitch.visibleArea` uses that rule,
  and takes stuck or unstuck from the host's class, which is what is drawn.
  `findAnchor`, in a grid that scrolls itself, takes the data scroll from `DataScroll.read()`
  instead of measuring boxes, which the browser has already reflowed. The distance is measured
  from the old line and applied from the new one, so when only one of the two layouts is stuck the
  row can move on screen, by at most the block, and stays in view.
  - **From the start.** With the host scroll at 0, when the row to hold is the first one and DOM
    focus is neither on a data row nor in the header (whose focus goes to that row), the switch
    holds nothing. A stuck grid stays at 0 as today; an unstuck one does not scroll past its pinned
    cards. A grid that opens as cards, a switch on the first measure, is this case.
  - **No row in view,** as with an unstuck block taller than the grid at its start: nothing is held,
    as today, and the focus of a header goes to the first pinned card, which is in view.
  - **Whole pixels.** The browser scrolls by whole pixels, so up to one pixel of the row above the
    held one can stay in view. It counts as scrolled past, and a row less
    than a pixel below the line as at the line, or the switches would add up to a row.
- **D9. What stays in host scroll:** `GridPager` (a new page shows the start, block first),
  `ColumnDrag.dropLine` (drawn over the host's box, from `WjGrid.scrollTop`) and `revealCell`'s start and end.
- **D10. `RowMeasure` works with a negative data scroll.** `anchorOf` is then exact while the block
  is partly in view. `scrollAfter` (`core/logic/row-anchor.ts`), `measureAroundSwitchAnchor` and
  `LayoutSwitch` no longer raise a target to 0: `write` leaves that to the browser.

## Alternatives

- **Unstick only the pinned top rows.** The header keeps its place, but it is the header that
  wraps on narrow grids, and it alone can fill a low one. Two unstuck layouts cost more than one.
- **A top block with its own vertical scroll, capped in height.** The offsets would not change,
  but it would be a scroll container for the cells pinned sideways inside it, which would stop
  following the grid's sideways scroll; and a scroll area in a scroll area is hard on touch and on
  the keyboard.
- **A block that slides up just enough** (`top: −e`, with one row of room). No jump at the limit,
  and part of the block stays; but only one base row would ever show, less than a card, and the
  offset is still there.
- **The status quo**, chosen by #270 for D11 because of the offset of the data. D4 keeps that cost
  in one class.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| A site still takes the host scroll for the data scroll | D4 and D9 come from a search of every `scrollTop` in the library; specs scroll an unstuck grid to its last row, measured rows included |
| Low grids of existing apps change | only grids where no whole data row could be seen |

## Implementation Plan

One PR, test first.

| File | Change |
| :--- | :--- |
| `grid/data-scroll.ts` | new: D4, D5 |
| `grid/grid-view.ts` | `topUnstuck`, `bodyStart`; `topBlockHeight`, `inStuckRow` |
| `grid/wj-grid.ts` | the class `top-unstuck`; `DataScroll` in place of the `scrollTop` input of `RowLayout`, `RowMeasure` and `LayoutSwitch`; TSDoc of `pinnedTopRows` |
| `grid/wj-grid-pinned-rows.scss` | the class |
| `grid/row-measure.ts`, `core/logic/row-anchor.ts`, `grid/layout-switch.ts` | D8, D10 |
| `src/README.md`, `grid/README.md` (order of the effects), #270 (D11 and its alternative), #328 (D6) | point here |

Specs:

- `grid-view.spec.ts`: on and off at the exact height; off with `growWithRows` and before a
  measure; `topBlockHeight`, `bodyInView`, `inStuckRow`.
- `data-scroll.spec.ts`: stuck, both scrolls are equal; a change of `bodyStart` keeps the data
  scroll, twice in one turn too; `read()` between the change and the effect; a `write()` and a
  change in one render; larger text; at the start nothing moves, unless focus is on a data row; a
  hidden grid; focus in the top block.
- `pinned-rows.spec.ts`, in the browser, on a low grid with top and bottom rows: the first and the
  last data row can be seen; Page keys, arrows up into the header, Ctrl+Home and Ctrl+End keep the
  active cell in view; scrolled to the middle, the first row in view stays when the grid gets lower
  and when it gets taller again, and when a top row grows; a grid that opens low is at its top; no
  change at the height that just fits.
- `row-measure.spec.ts`: while unstuck, rows above the one in view that grow leave it in place, in
  two batches of one frame too; with the block partly in view, nothing scrolls by itself.
- `row-anchor.spec.ts`: a target above the first row.
- `wj-grid-cards-switch.spec.ts`: from the middle, to cards whose pinned card fills the grid and
  back to fixed rows, the row stays in view; a grid that opens as such cards is at its top,
  whether their least heights or only their measured ones unstick the block.
- 200 % text: a grid that fits at 100 % unsticks, and its rows can be seen.
