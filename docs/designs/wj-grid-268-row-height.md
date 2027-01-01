# wj-grid #268: variable and content-based row height

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue:** [#268](https://github.com/wojciechjablonski96/wj-grid/issues/268)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#259 phone layout](./wj-grid-259-phone-layout.md),
  [#261 resizing](./wj-grid-261-resizing.md),
  [#263 pinning](./wj-grid-263-column-pinning.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  #448 fit to content, #451 header class and group label template (which moved header wrapping
  here)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md),
  [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

Every row of the grid has the height of its density (2, 2.5 or 3.5 rem), and every cell and
header shows one line, cut with an ellipsis. The scroller is built on that fixed height: row `n`
sits at `n × rowHeight`, the sizer is `count × rowHeight` tall, and the rows in view come from
one division. The analysis (`10-wj-grid.md`, phase 3) asks for more:

- a row height given per row by the app;
- text that wraps, in cells and in headers, with the row or the header as tall as its content
  (long translations, 200 % font size, notes);
- a layout where the grid grows with its rows, with no inner scroll, for short tables inside a
  page.

No app screen uses wj-grid yet; the CUJs below describe the screens the grid is meant for.

This design adds:

- **`rowMinHeight`**, a grid input: a function that gives a row's minimum height in rem;
- **`wrap`**, a column option: the cells' content wraps and the row grows to show it whole;
- **wrapped header labels**, always on: header and group labels wrap, and the header rows grow;
- **`growWithRows`**, a grid input: the grid is as tall as its rows and renders them all;
- **`RowLayout`**, the internal owner of row offsets, with a cache of measured heights.

The behaviour follows the per-row height, auto height and wrapped text of existing data grids, used
as a reference for behaviour only. No code, text or option names come from another grid.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | This design | none |
| 1 | `RowLayout` (offsets, range, Page targets), the `rowMinHeight` input, rows in flow, demo | rows of different heights |
| 2 | `wrap`, measured heights, scroll anchoring, demo | wrapped cells, content-sized rows |
| 3 | Wrapped header labels, measured header block, demo | wrapped headers |
| 4 | `growWithRows`, its warning, demo, full quality-bar checklist | a grid that grows with its rows |

### Terms

- **Base height:** the density's row height in rem, as today (density: compact, standard or
  comfortable).
- **Shown column:** a column in the view, not hidden by the user or by `hideBelow` (#264, D5).
- **Fixed rows:** no `rowMinHeight` function and no shown `wrap` column. Today's only mode.
- **Given rows:** a `rowMinHeight` function and no shown `wrap` column.
- **Content-sized rows:** at least one shown `wrap` column; rows are measured once rendered.
- **Variable rows:** given or content-sized rows.
- **Height of a row:** its cached measured height, else its `rowMinHeight` value, else the
  base height (D7). Before a content-sized row is measured, this height is its estimate.
- **Offset:** the distance in rem from the top of the first data row to the top of a row.
- **Sizer:** the element inside the scroller as tall as all the data rows.
- **Header block:** the sticky header rows (group rows and the leaf header row) above the data.
- **Anchor:** the row whose position on screen is kept while heights change (D8).
- **Units:** heights and offsets are stored in rem. Values read from the DOM (px) are divided
  by the root font size once, where they are read; `scrollTop` is converted the same way. The
  root font size is the one `measure()` reads today, read again on every host resize. Rem keeps
  stored heights right when the root font size changes, since the rows' content scales with it.
- **Quality bars:** the checks of
  [`10-wj-grid.md`](../analysis/10-wj-grid.md#quality-bars-every-phase).
- **`/dev/patterns`:** the app's demonstration page for the UI library and the grid.

## The Problem

- **One line per cell.** A notes column, an address or a long name is cut, and the full text is
  only in the tooltip.
- **One line per header.** Italian labels are often longer than English ones; at 200 % font
  size most headers of a narrow column are cut, which the quality bars forbid ("no clipped
  text").
- **Offsets are a multiplication.** Rows of different heights need offsets from a running sum,
  and the rows in view from a search, not a division.
- **Heights are not known before render.** Wrapped text is as tall as the browser lays it out,
  which depends on the width, the font and the language. A row's height is known only once it
  is in the DOM, and it changes when a column is resized.
- **Measuring moves the content.** When a row above the viewport turns out taller than its
  estimate, every row below moves down, and the reader loses their place.
- **A short table does not need a scroller.** Ten rows in a page with its own scroll get a
  second scroll bar and a box the app has to size.

## Goals

- Rows of different heights, given or measured, with correct scroll, focus and Page keys.
- Wrapped text in chosen columns and in every header.
- No frame in which a measured row overlaps another or the anchor row moves.
- A grow-with-rows layout with one switch.
- Fixed rows within noise of today's baseline: the same rendering path, no measuring, no
  array of offsets.

## Non-Goals

- **Card layout per row** (#328): it builds on content-sized rows, in its own issue.
- **Column virtualisation** (#267): see Technical Plan § 8 for the rule it must keep.
- **Rows the user resizes.** No real case asks for it.
- **A height per row in `WjGridState`.** Heights follow the content; they are not view state the
  user chooses.
- **Choosing `growWithRows` automatically** from the row count. The app chooses it.
- **A sticky header in the grow-with-rows layout.** The page scrolls, not the grid (D9).
- **`growWithRows` together with a height cap.** An app that also sets a height gets an inner
  scroll with every row rendered; the TSDoc advises against it.
- **A per-column header wrap option**, **animated height changes**, **maximum lines with a
  "more" control** (a cell template can do the last one today).

## Decisions

- **D1. Four combinations, two inputs.** The mode is a computed signal:

  | `rowMinHeight` | Shown `wrap` column | Mode | Height of a row |
  | :--- | :--- | :--- | :--- |
  | no | no | fixed | base height |
  | yes | no | given | its value |
  | no | yes | content-sized | measured, at least the base height |
  | yes | yes | content-sized | measured, at least its value |

  Fixed rows keep today's arithmetic and styles: no `RowLayout` offsets array, no observer;
  the new row bindings (height, `detached`) are null or false for them.
- **D2. `rowMinHeight: (row: T) => number` in rem, one meaning: the row's minimum height.** A
  row with no wrapped content is exactly that tall; a content-sized row grows past it. It
  receives the row, not the index: the index changes with the sort, the height of a row does
  not. A value that is not a finite number, or is below the base height, is replaced by the
  base height (`Number.isFinite(v) && v >= base ? v : base`), so a row never shrinks under its
  density's touch target; a dev warning names the first such row (see Dev warnings).
  Values are cached per row object (identity), so a sort reuses them; they are computed again
  only for new row objects or a new function.
- **D3. `wrap` on a column.** The cell's content, text or template, is not clipped to one line:
  text wraps (`white-space: normal`, `overflow-wrap: anywhere`), no ellipsis, and the row grows
  to the tallest cell. Wrapped content is never limited in height. The truncation tooltip checks
  only horizontal overflow (`scrollWidth > clientWidth`), so wrapped text gets none; a template
  that forces one line inside a wrapped cell can still overflow and get one. For a template
  column, `wrap` means "size the row to this cell". Its TSDoc recommends `rowId`: without it,
  replacing the data replaces every key and drops every measured height (D6).
- **D4. Cells in a variable row are top-aligned.** Every cell of a given or content-sized row,
  wrapped or not, aligns its first line with the first line of the others, so the eye reads
  across a row as on a one-line row. Cells of such rows use a new token,
  `--wj-grid-line-height` (default 1.25 rem), as their `line-height`, and are padded with
  `padding-block: calc((base − 0.0625rem − var(--wj-grid-line-height)) / 2)`: with the row's
  1 px bottom border, a one-line cell is exactly as tall as a fixed row. `--wj-grid-row-height`
  keeps the base height. Fixed rows keep today's centring by `line-height`.
- **D5. Variable rows are placed in normal flow.** Fixed rows keep today's absolute rows moved
  with `transform`. In variable rows, the rendered rows follow each other in the sizer's flow,
  after a top padding equal to the offset of the first rendered row; the sizer is as tall as
  the total. A row that grows pushes the rows below it in the same layout, so no frame ever
  shows rows overlapping, whatever the timing of change detection. The active row, kept in the
  DOM while out of view, is the one exception: it stays absolute at its offset from
  `RowLayout`, outside the flow.
- **D6. Content-sized rows are measured with one `ResizeObserver`.** An internal directive on
  each rendered data row registers it while rendered. The first callback after `observe` gives
  a new row's height; later callbacks give changes (a resized column, a language switch, an
  image loaded by a template, the font size). Each callback is applied as one change: heights
  (border box, rounded to device pixels, converted to rem, clamped to at least the row's
  minimum) go to `RowLayout`, then D8 runs. Entries with a block size of 0, and every callback
  while the host has no layout box (a hidden tab, a collapsed panel), are skipped.
- **D7. Cache and estimate.** A measured height is kept by `rowKey` (the `rowId`, else the row),
  so a sort or a filter keeps it. A rendered row is measured again on every change of its size,
  so the cache needs no invalidation: a height measured before a column resize is still a
  better estimate of an unrendered row than the base height. Keys no longer in the rows are
  pruned when the rows change. The cache is cleared when the mode leaves content-sized and when
  the density changes, since both change every row's height. The estimate of an unmeasured row
  is its `rowMinHeight` value, else the base height; never a mean of measured rows, which would
  move the scroll position and the scroll thumb on every measure.
- **D8. Measuring never moves the anchor row.** The anchor is the active row (the row of the
  cell that has, or last had, keyboard focus in the grid) if any part of it is visible below
  the header block; otherwise the row at `scrollTop`. In the observer callback, before the
  heights are applied, the grid reads the anchor and its offset from `RowLayout`; after them,
  the new scroll position is the old one moved by as much as the anchor's offset moved. When
  the active row was all in view, the position also shows its bottom, but never moves its top
  under the header (D13). The callback writes only signals: the rows' new heights reach the
  DOM on the next render, so the position is written in that render's write phase
  (`afterNextRender`), when the body is tall enough for it, and the grid's own `scrollTop`
  signal is updated to match. Several callbacks before one render add up: each reads the
  pending position as the scroll position, and the last one wins. New rows are never created
  inside the callback. The host sets `overflow-anchor: none`, so the browser's own anchoring
  does not correct a second time. The correction applies during a fling or a drag of the
  scroll thumb as well; Safari's momentum scroll is part of the Verification Plan. The anchor
  and the new position are pure functions in `core/logic/row-anchor.ts`.
- **D9. `growWithRows` renders every row and has no inner vertical scroll.** Rows are in flow
  (D5) with no top padding; the host's height is the height of its content; the header is not
  sticky, as the page scrolls, not the grid; horizontal scroll stays inside the grid, with its
  scroll bar below the last row (stated in the TSDoc). Content-sized rows are measured as in D6
  so Page keys have heights, with no anchoring. The Page key's page (D11) is computed when the
  key is pressed: the height of the intersection of the host's box with its nearest scrolling
  ancestor's box, or with the visual viewport when no ancestor scrolls (`grid/shown-height.ts`,
  an optional `shownHeight` input of `GridView`). The header block is not subtracted, as it
  scrolls away. The grid adds no scroll listener of its own (the tooltip's is in section 6).
  The grid's own "back to the top" reveal (on sort and filter) does nothing here, as the page
  owns its scroll. A dev warning fires once when such a grid renders more than
  `GROW_WITH_ROWS_LIMIT` rows: 1000, from the measure of PR 4 (see the plan).
- **D10. Header labels always wrap.** Header and group labels wrap with no ellipsis; each header
  row is as tall as its tallest cell, at least today's header height. A one-line label keeps
  today's height, so a grid whose labels fit looks as today. It is not an option: the quality
  bars forbid clipped text at 200 % font size and in every language, which reach every column
  alike. The header block's height is read in the existing observer of the header rows, and
  feeds `scroll-padding-top` and the Page keys. A wrapped label is never cut, so a header's
  tooltip opens only for its description (#451), or for a label template that still overflows.
  The sort sign and the menu button sit on the first line, unless the longest word of the label
  needs their room: then they go under it, and only a word wider than the column is broken (#964).
- **D11. Page keys step by height and keep one row of context.** The page is the viewport minus the
  header block minus the base height (the row of context today's count keeps), in rem. Page Down
  from a data row goes to the last row whose top is `≤ top(active) + page`; Page Up to the first row
  whose top is `≥ top(active) − page`. Each step moves at least one row, so a row taller than a page
  never traps focus. From the header row, Page Down counts the header as a row of base height above
  row 0, Page Up stays on it, and Page Up from a data row stops on the first data row, as today.
  With fixed rows it equals today's `max(1, floor((viewport − header) / row) − 1)` rows, at every
  density (a spec checks both formulas).
- **D12. Offsets come from a running sum, the range from a binary search.** `RowLayout` keeps
  the heights by display index, rebuilt when the rows or their order change, and their running
  sum; a measure recomputes the sum from the lowest changed index only. The first row in view
  is the last row whose offset is `≤ scrollTop`, found by binary search; the range
  grows down until the viewport is filled, plus today's overscan of 6 rows, and keeps
  `visibleRange`'s clamp of a stale scroll position and its equality by first and end. Fixed
  rows keep today's arithmetic with no array.
- **D13. Accessibility does not change.** `aria-rowindex`, focus and the active row kept in the
  DOM while out of view work as today. `scrollIntoView` reveals a row at its estimated offset;
  once it is measured, D8 keeps it in view, since it is then the anchor. A row measured while
  focused keeps focus: only heights and the scroll position change, not the DOM order.

### Dev warnings

- A `rowMinHeight` value replaced by the base height (D2): one warning with the first row's
  index and value, from a scan of at most the first 1 000 rows, run when the rows or the
  function change.
- `growWithRows` with more rows than its threshold (D9): one warning with the count.
- Rows higher in all than 17,895,697 px (#714): one warning with the count. It is the tallest
  element of Firefox; Chrome and Safari stop at about 33.5 million. The rows past it cannot be
  reached. The scroll position is not scaled to go further: pages, or rows of a server in pages,
  cover such data.

## Critical User Journeys (CUJs)

### CUJ 1: Rows of known heights (PR 1)

An app gives `rowMinHeight` a function that returns 4 rem for rows that start a week and
nothing for the others. Scroll, Home, End and the Page keys land on the right rows, and the text
of a 4 rem row sits on its first line.

### CUJ 2: Notes that wrap (PR 2)

A manager opens a list of members with a Notes column set to `wrap`. Short notes keep the row at
its usual height; a long one makes its row taller and shows the whole text. The manager scrolls
down fast and back up: the row at the top of the list keeps its place on screen while the rows
above it are measured, and no row ever covers another.

### CUJ 3: Resize a wrapped column (PR 2)

The manager narrows the Notes column with the keyboard. The rows in view grow as the text takes
more lines; the row with focus stays where it was on the screen.

### CUJ 4: Long headers in Italian at 200 % (PR 3)

A user switches the language to Italian and the font size to 200 %. The header labels wrap onto
two lines, the header grows, and Page Down still moves by one screen of rows below the header.

### CUJ 5: A short table in a page (PR 4)

A settings page shows twelve rows with `growWithRows`. The grid has no inner scroll bar; the
page scrolls. A keyboard user moves with the arrows down to the last row, and the page scrolls
to keep it in view; Page Down moves by the part of the grid visible in the page.

## Technical Plan (Architecture)

### 1. `RowLayout` (`grid/row-layout.ts`, PR 1)

The owner of where each row sits. It takes over the range from `RowModel`, which keeps its
items and keys, and replaces `index × rowHeight` in `GridView` (rendered offsets, sizer height,
Page keys) and the template. The `src/README.md` ownership table and construction order are
updated: `RowLayout` is built after `RowModel` and before `GridView`.

```ts
interface RowLayoutInputs<T> {
  readonly items: Signal<readonly T[]>;            // RowModel.items, display order
  readonly keys: Signal<readonly unknown[]>;       // RowModel.keys (PR 2)
  readonly baseRowHeight: Signal<number>;          // rem
  readonly rowMinHeight: Signal<((row: T) => number) | undefined>; // rem
  readonly contentSized: Signal<boolean>;          // a shown column has `wrap` (PR 2)
  readonly scrollTop: Signal<number>;              // rem
  readonly viewportHeight: Signal<number>;         // rem
  readonly growWithRows: Signal<boolean>;          // PR 4
}

class RowLayout<T> {
  readonly mode: Signal<'fixed' | 'given' | 'content'>;
  readonly total: Signal<number>;                  // rem
  readonly range: Signal<VisibleRange>;            // indices
  offsetOf(index: number): number;                 // rem
  heightOf(index: number): number;                 // rem
  /** The logical row a Page key lands on (0 is the header row), D11. */
  pageTarget(row: number, direction: 1 | -1, page: number /* rem */): number;
  /** PR 2: heights read by the observer, in rem, by row key. */
  measured(heights: ReadonlyMap<unknown, number>): void;
}
```

The shape above is the end state: PR 1 ships `items`, `baseRowHeight`, `rowMinHeight`,
`scrollTop` and `viewportHeight` and the modes `'fixed' | 'given'`; the members marked PR 2 or
PR 4 arrive with those PRs.

`scrollTop` and `viewportHeight` move from `RowModelInputs` to `RowLayoutInputs`, converted to
rem where they are read. The pure parts are in `core/logic/row-offsets.ts`: the running sum,
the binary search and the range, with `visibleRange` kept for fixed rows, and the Page target.

### 2. Page keys (PR 1)

`GridDims.pageRows`, a count, becomes `GridDims.pageTarget(row, direction)`, a function that
returns the logical row. The chain changes with it: `GridView.pageTarget` (from `RowLayout` and
the page of D11 or D9) → `ViewMetrics.pageTarget` → `FocusPort.pageTarget` → the dims built in
`grid-focus.ts`. `pageRows()` in `grid-navigation.ts` is removed. Group cells keep Page keys
reserved (`group-navigation.ts`), so they do not change.

### 3. Measuring (`grid/row-measure.ts`, PR 2)

One `ResizeObserver` per grid, created when the mode becomes content-sized, disconnected when
it leaves it and on destroy. The row directive (`grid/measured-row.ts`) takes the row's key as
an input and registers and unregisters its element; the observer maps elements back to keys.
The callback follows D6 and D8 and runs no change detection.

### 4. Styles

- PR 1: `:host(.variable-rows) .sizer > .row` is `position: relative`, its transform bound to
  null (`RenderedRow.transform`), with its height bound from `RenderedRow.height` (rem, a new
  field); the sizer gets the top padding
  of D5; the active row out of view keeps the absolute rule. `RenderedRow.offset` stays for
  fixed rows and that active row. The top alignment and the token of D4.
- PR 2: in content-sized mode the row's height binding becomes `min-height`; `.cell.wrap`:
  `white-space: normal`, `overflow-wrap: anywhere`, `text-overflow: clip`.
- PR 3: header `.row` elements get `min-height` instead of `height`; `.header-text` and
  `.group-label .header-text` (with the #451 label template) wrap with the line-height token;
  `wj-grid-groups.scss`: `.group-label` aligns to the start, `.group-cell` keeps `overflow:
  clip` only inline. Header cells keep the sort indicator and the menu glyph on the first line.
- PR 4: `:host(.grow-with-rows)`: `height: auto`, header rows not sticky.
- The token goes in `core/styles/_tokens.scss` (read as `tokens.$line-height`),
  `theme/material.scss` and the tokens table of the README. Each PR checks the 4 kB component
  style budget.

### 5. Header block (PR 3)

The existing observer of `.header-rows` (`wj-grid.ts`, "header rows are sized in rem") also
stores the block's measured height in rem in a signal. `GridView.headerBlockHeight` becomes the
larger of today's computed height and that measure. Its readers, `scroll-padding-top` and the
page of D11, do not change. The column drag does not read it: its drop line spans the host.

### 6. Grow with rows (PR 4)

`RowLayout.range` returns all rows. The host observer reacts only to changes of the host's
inline size and of the header block: a change of the host's height alone, which every measure
and data change now causes, neither measures again nor cancels a column drag. While a tooltip is
open, a capture-phase, passive scroll listener on the document applies the grid's own scroll
rule to any box around the grid: a tooltip opened by focus follows its cell while the cell is in
view, any other closes. It is removed with the tooltip. (The draft closed every tooltip; the
built PR keeps the rule the grid already had for its own scroll, so focus tooltips stay usable
while the page scrolls.)

### 7. Inputs and API

- `WjGrid`: `rowMinHeight` (PR 1) and `growWithRows` (PR 4) inputs; the internal `rowHeight`
  signal is renamed `baseRowHeight` (PR 1).
- `WjGridColumn`: `wrap?: boolean` (PR 2), with TSDoc starting "Whether…".
- No change to `WjGridApi` or `WjGridState`.

### 8. Interaction with other features

- **Resizing (#261, #448):** a drag changes widths every frame; the observer reports the rows
  that grow, and D8 keeps the anchor. Fit to content measures width only, as today; a header
  label is measured on one line, so a fit shows it without wrapping.
- **Pinning (#263):** stuck cells are in the row, so the row's height covers them.
- **Phone layout (#259):** a column hidden by `hideBelow` is not shown, so it does not make the
  mode content-sized.
- **Column groups (#264):** group rows are header rows; D10 applies. This closes the header
  wrapping item that #264 deferred and #451 moved here.
- **Tooltip:** see D3.
- **Column virtualisation (#267), later:** a row's height can be measured only from rendered
  cells. #267 must render every shown `wrap` column of a rendered row, or switch column
  virtualisation off with content-sized rows.

## Risks

- **Rows in flow cost a layout of the rendered rows** when the range changes, where transforms
  cost a composite. With about 30 rendered rows this is small, and fixed rows keep transforms;
  PR 1 records the scroll numbers with given rows next to the fixed-row baseline.
- **Observer loops.** A row whose height depends on the scroll position would loop; none does,
  and the callback never renders rows (D8). The browser's loop error would fail the specs.
- **A short scroll bar at first** (D7). The scroll bar of a long, mostly unvisited grid with
  tall rows is short at first and grows as rows are measured. Accepted: an estimate learned
  from measured rows would move the thumb on every measure; one learned while scrolling is idle
  could follow later.
- **The sizer's height lags one tick** after a measure. Rows in flow overflow it, so nothing is
  clipped; only the scroll thumb's size is a frame late.
- **Writing `scrollTop` during a fling** may stop momentum on Safari. If the manual check shows
  it, corrections are held while a fling runs (no scroll event for one frame) and applied at
  its end.
- **A header block taller than the grid.** Long labels in narrow columns of a short grid, at
  200 %, can make the sticky header block taller than the grid, and hide the rows under it.
  Accepted: the cut it replaces hid the labels instead. An app keeps such labels short, gives
  the column room, or moves the detail into `headerDescription`.

## Alternatives Considered

- **Absolute rows with `transform`, as fixed rows.** One placement for every mode. Rejected by
  author: the observer fires after layout, and the new offsets reach the DOM only on a later
  change detection, so a grown row overlaps the next and the anchor jumps for a frame; doing it
  inside the callback renders new rows there, which loops the observer.
- **Measure every row up front, off screen.** Exact from the first frame. Rejected by author: it
  lays out every row, which defeats virtualisation on 50 000 rows.
- **A Fenwick tree for offsets.** O(log n) updates. Rejected by author: a running sum from the
  lowest changed index is enough for the rows a frame measures, and an array is simpler to read
  and test. PR 2 measures it on 50 000 rows (expected under 1 ms).
- **The mean of measured heights as the estimate.** A more accurate scroll bar. Rejected by
  author: see Risks.
- **An option to wrap headers, per grid or per column.** Rejected by author: the need comes from
  translations and font size, which touch every column, and clipped headers fail the quality
  bars.

## Detailed Implementation Plan

### PR 1: `RowLayout`, given heights, rows in flow

- `core/logic/row-offsets.ts` and spec (new): running sum, search, range, Page target.
- `grid/row-layout.ts` and spec (new): modes, heights per mode, `rowMinHeight` clamped (D2).
- `grid/row-model.ts`: the range moves out; `grid/grid-view.ts`: offsets, `height` of
  `RenderedRow`, sizer height and Page target from `RowLayout`; `headerHeight` derived from
  `baseRowHeight`.
- `grid/wj-grid.ts`, `grid/wj-grid.html`, `grid/wj-grid.scss`: the input, `baseRowHeight`,
  `RowLayout` built after `RowModel` (in the constructor's fixed order), the host class
  `variable-rows`, rows in flow, the class TSDoc "Rows have a fixed height" updated.
- Page keys (§ 2): `core/logic/grid-navigation.ts`, `core/contracts/view-metrics.ts`,
  `core/contracts/focus-port.ts`, `features/focus/grid-focus.ts`, the port in `wj-grid.ts`.
- `grid/dev-warnings.ts`: `DevWarningInputs` gains the items, `rowMinHeight` and the base
  height; the call in `wj-grid.ts` passes them; the README's warnings list is updated.
- `core/styles/_tokens.scss`, `theme/material.scss`: the line-height token (D4).
- `src/README.md` (ownership, construction order, invariants "`RowLayout` owns offsets" and
  "fixed rows never observe"), `grid/README.md`, `docs/analysis/10-wj-grid.md` line on fixed
  row height, the API report.
- `/dev/patterns`: a toggle for taller rows at the start of each week.
- Quality bars: the fixed-row scroll, first paint and sort against the baseline (pass rule of
  the bars); the same with given rows, recorded.

### PR 2: wrapped cells and measured rows

- `grid/row-measure.ts`, `grid/measured-row.ts`, `core/logic/row-anchor.ts` and specs (new):
  directive, observer, skipping hidden entries, the anchor.
- `grid/row-layout.ts`: `measured`, pruning, clearing (D7), the sum from the lowest index.
- `core/model/wj-grid-column.ts`: `wrap`; `grid/wj-grid.ts`, `grid/wj-grid.html`,
  `grid/wj-grid.scss`: the mode, the directive on data rows, the anchor (D8), the host's
  `overflow-anchor`.
- `etc/wj-grid.api.md`, READMEs.
- `/dev/patterns`: a Notes column with `wrap`.
- Quality bars: fixed rows against the baseline (pass rule); one wrapped column, recorded.

### PR 3: wrapped headers

- `grid/wj-grid.ts` (the header block measure), `grid/grid-view.ts` (`headerBlockHeight`),
  `grid/wj-grid.scss`, `grid/wj-grid-groups.scss`. As built, the sort indicator rules move to
  their own `grid/wj-grid-sort.scss`, in the same layer: `wj-grid.scss` passed the 8 kB
  component style budget.
- Specs and visual checks of the #451 label template and header classes.
- `/dev/patterns`: long labels in both languages. Breaking change listed in the PR: long labels
  wrap instead of being cut.

### PR 4: grow with rows

- `grid/wj-grid.ts` (input, page of D9, host observer filter, reveal), `grid/row-layout.ts`
  (all rows), `grid/wj-grid.scss`, `grid/dev-warnings.ts`, the tooltip's scroll listener.
- The warning's threshold: the largest row count, with 10 columns, that meets the first-paint
  bar on the reference machine, rounded down to a hundred. Measured in a real browser (median
  time from creation to the frame after it): 500 rows 98 ms, 1000 rows 178 ms, 1100 to 1200 rows
  about 200 to 226 ms, 1500 rows 272 ms, 2000 rows 402 ms. `GROW_WITH_ROWS_LIMIT` is 1000.
- `/dev/patterns`: a short grow-with-rows grid in a scrolling page.
- `docs/analysis/10-wj-grid.md`: the phase 3 bullets for row height and auto height marked done;
  full quality-bar checklist in the PR.

Every PR updates `src/README.md`, `grid/README.md` and the API report where its API changes.

## Verification Plan

Unit specs use a stubbed observer with a manual trigger (as in `wj-grid.spec.ts`); one
integration spec per PR uses the real observer.

### `row-offsets` cases (PR 1), heights in rem

| Case | Heights | Input | Expected |
| :--- | :--- | :--- | :--- |
| empty | `[]` | top 0, size 10 | range 0–0, total 0 |
| one row | `[2]` | top 0, size 10 | range 0–1, total 2 |
| top on a boundary | `[2, 4, 2, 2]` | top 6 | first row 2 |
| top inside a row | `[2, 4, 2, 2]` | top 5 | first row 1 |
| past the total | `[2, 2]` | top 50 | clamped as `visibleRange` |
| overscan | 100 × `[2]` | top 100, size 10 | rows in view from 50, plus 6 each side |
| mixed | `[2, 4, 2]` | offsets | `[0, 2, 6, 8]` |

### Page keys (PR 1)

- Fixed rows at 2, 2.5 and 3.5 rem, viewports of 20, 33 and 50 rem, header 2.5 rem: the new
  target equals today's count, from the header, the first, a middle and the last row.
- Given rows `[2, 12, 2, …]`, page 10 rem: Page Down from data row 2 (14 rem tall) lands on
  data row 3 (one step minimum past a tall row); from data row 3 it moves by the rows that fit,
  to data row 8.
- Page Up never lands on the header from a data row; from the header both keys behave as today.

### Behaviour specs

- PR 1: CUJ 1; fixed rows build no array; `rowMinHeight` with NaN, Infinity and below-base
  values; the active row out of view placed at its offset; a 4 rem row's text on its first line.
- PR 2: CUJs 2 and 3; in the frame a row grows, the anchor's `getBoundingClientRect().top` is
  unchanged and no two rows overlap; a sort keeps measured heights; pruning on new rows;
  clearing on density change; a hidden grid stores no heights; End or Page Down onto an
  unmeasured tall row leaves it fully in view once measured; fixed rows create no observer; the
  D7 estimate.
- PR 3: CUJ 4 on the header block height and the Page keys; group rows wrap.
- PR 4: CUJ 5; all rows rendered; no sticky header; Page Down in a scrolling ancestor; a change
  of the host's height alone does not cancel a column drag; the warning.

### Manual checks

- On `/dev/patterns` at 360, 840 and 1280 px, light, dark and forced colours, 200 % font size,
  English and Italian switched at runtime: wrapped cells and headers, resize, sort, scroll.
- Keyboard only and with a screen reader: Page keys, Home and End, focus kept while rows grow.
- Safari on macOS and iOS: momentum scroll over content-sized rows (D8, Risks).
- Performance on the 50 000-row, 30-column set, per PR as listed above.
