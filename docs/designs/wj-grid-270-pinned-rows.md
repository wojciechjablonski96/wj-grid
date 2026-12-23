# wj-grid #270: pinned rows

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-08
- **Issue:** [#270](https://github.com/wojciechjablonski96/rota/issues/270)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#263 pinning](./wj-grid-263-column-pinning.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  [#267 column virtualisation](./wj-grid-267-column-virtualisation.md),
  [#268 row height](./wj-grid-268-row-height.md)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
  (layering of `core`, `features` and `grid`)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

Paths in code font are relative to `client/projects/wj-grid/src/` unless they start with
`client/` or `docs/`.

---

## Overview

A table of figures often needs a row that never scrolls away: a totals row below the data, or
a row of targets above it. The analysis ([`10-wj-grid.md`](../analysis/10-wj-grid.md), phase 3)
asks for "sticky and pinned rows (top and bottom), for totals and headers of sections". Today
every row of the grid scrolls, so an app that wants totals draws them outside the grid, where
they do not line up with the columns and are not part of the grid for keyboard and
screen-reader users.

This design adds two inputs, `pinnedTopRows` and `pinnedBottomRows`: rows of the same type as
the data, drawn with the same columns, that stay at the top (below the header) and at the bottom
of the grid while the data rows scroll. They are not sorted and not virtualised. They are rows
of the grid like any other: the arrows reach them, they have `aria-rowindex`, they can hold the
Tab stop, and the column features (pinned columns, column virtualisation, fit to content,
`cellClass`) apply to them.

The grid does not compute totals: the app gives the rows, as values of its row type. A total
that does not fit the row type, such as "12 people" in a column of names, is drawn by the
column's `format` or cell template, which can recognise the app's own totals object. Phase 8
(row grouping and aggregation) will reuse the bottom section for footer rows it computes
itself.

The behaviour follows the pinned rows of AG Grid, used as a reference for behaviour only. No
code, text or option names come from another grid.

### Delivery

| PR  | Content                                                                                                                                                                                                   | Visible change                        |
| :-- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------ |
| 0   | This design; analysis phases 3 and 8 updated                                                                                                                                                              | none                                  |
| 1   | Pure logic (`row-sections.ts`, section-aware focus recovery), the plumbing that maps every logical row through it, the shared cell template, the page floor and the `.sizer` stacking fix; benchmark gate | none intended                         |
| 2   | Inputs, stuck blocks, rendering, heights and scroll padding, keys, focus recovery through the inputs, dev warnings, demo on `/dev/patterns`, TSDoc, API report, READMEs; benchmark gate                   | pinned rows                           |
| 3   | Reveal of stuck rows (D9), the `'bottom'` reveal of Ctrl+End, short grids (D11); quality-bar checklist; analysis phase 3 done                                                                             | pinned rows on short grids and reveal |

### Terms

- **`rows`:** the grid's input of data, and, in conditions such as `rows ? … : 0`, the boolean
  `state() === 'rows'` (below); the context tells them apart.
- **Data rows:** the rows of the `rows` input, sorted and virtualised (#268), in the body's
  rowgroup (`.sizer`).
- **Pinned rows:** the rows of `pinnedTopRows` (**top rows**) and `pinnedBottomRows` (**bottom
  rows**). A **cell of a pinned row** is any cell of such a row.
- **Section:** where a row below the header belongs: `'top'`, `'data'` or `'bottom'`. The
  internal type `RowPlace` (§ 1) adds `'header'` for row 0.
- **Logical row:** a row's number in keyboard and focus order (#258): 0 is the leaf header row.
  This design numbers the rows after it in visual order (D4).
- **`headerRowCount()`:** the number of header rows, column-group header rows included (#264);
  `aria-rowindex` of logical row `r` is `r + headerRowCount()`.
- **Data index:** a data row's 0-based index in the sorted data. "Data `i`", "top `i`" and
  "bottom `i`" name a row by its 0-based index in its section; "data 17 (20)" is data 17 at
  logical row 20.
- **Data position:** the numbering of `core/logic/row-offsets.ts`: data index plus 1, with 0
  for "above the data". Without top rows it equals the logical row, as today.
- **`state()`:** the grid's display state (`grid/wj-grid.ts`): `'error'` when `error` is set,
  else `'rows'` when there are data rows (also while `loading` is set), else `'loading'` or
  `'empty'`. Rows are rendered only in `'rows'`.
- **Host height:** the host's `clientHeight`, so a horizontal scrollbar is already taken off.
  `grid/wj-grid.ts` holds it in px as the signal `viewportHeight` and in rem as `viewportRem`;
  `GridView` receives the rem value as its input `viewportHeight`. This design writes
  `viewportRem` for the rem value everywhere.
- **Row layouts** (#268): **fixed** (one height, no `rowMinHeight`, no wrapped column),
  **given** (`rowMinHeight` set, no wrapped column) and **content** (a wrapped column: rows
  measured). `RowLayout.mode()` returns `'fixed'`, `'given'` or `'content'`. "Variable rows"
  (host class `variable-rows`) are the given and content layouts.
- **Offset kinds:** the two implementations of `RowOffsets` in `core/logic/row-offsets.ts`, one
  for one height (fixed) and one over an array of heights (given and content).
- **Body:** the part of the host's scroll area between the stuck blocks, where data rows show.
- **Header block:** the header's rowgroup, `.header-rows`: its column-group header rows and its leaf
  row (#264).
- **Top block:** the header block and the top rows, stuck together at the top of the grid (D3).
- **Bottom block:** the bottom rows, stuck at the bottom of the grid (D3).
- **Sticks:** a block placed with `position: sticky`, so it stays in view while the body
  scrolls. A **stuck row** is a row of a block that sticks: a header row, a top row, or a bottom
  row unless D11 unsticks the bottom block; in a scrolling grid only. A **pinned cell** (#263)
  is a cell of a pinned column, which sticks sideways in every row (CSS class `.stuck`); it is a
  different thing.
- **Scrolling grid:** a grid that scrolls its own rows, that is without `growWithRows` (#268,
  D9).
- **Base row height:** the height of one row of the density (`tokens.$row-height`, 2.5 rem for
  the default `comfortable`), in rem. All heights in this design are in rem; measured pixel
  heights are divided by the root font size, as `headerBlockPx` is today.
- **`rowMinHeight`, `givenHeight`:** the input that gives a data row its own minimum height,
  and the function (`grid/row-layout.ts`) that turns its value into a height of at least the
  base row height (#268, D1–D2).
- **Mode:** the active cell's interaction mode, `'navigation'` or `'interaction'` (#258).
- **Moved:** set once the user moves the active cell with a key, a click or Tab entry (#258);
  until then, rows that arrive take focus from the header to the first row.
- **Reveal:** what `GridFocus` does after a key moves the active cell: `scrollIntoView` with
  `block` and `inline` `'nearest'`, inside the host's scroll padding.
- **Page distance:** the distance PageUp and PageDown move (#268, D11; defined once in § 2).
- **Web page:** the page the grid sits in, which scrolls instead of the host under
  `growWithRows`.
- **`RowMeasure`** (#268, D8): measures data rows sized by their content, and keeps an
  **anchor** row in place while their heights change.
- **The benchmark:** `GridMeasure` (`client/projects/rota/src/app/dev/patterns/grid-measure.ts`),
  the timing harness of `/dev/patterns` (#258), behind its section "Performance: 50,000 rows ×
  30 columns" (`patterns.gridMeasure.*`). Its **render and scroll run** (the "Measure" button)
  reports, for the chosen column sizing (`fixed`, `flexible`, `wrapped`, or `wide` with 100
  columns and the column window; `MeasureSizing` in `grid-measure.ts`), the first frame,
  the dropped frames and the mean frame time of a scroll.
- **Column window:** the columns rendered when column virtualisation is on,
  `columnWindow.columns()`: cells and gap items (#267). **Kept columns** are the columns it
  renders even out of view, such as the active cell's (#267, D4).
- **Internal classes** (all in `grid/` or `features/focus/`; the library's
  [glossary](../../client/projects/wj-grid/src/README.md#glossary) has the rest): **`RowModel`**
  holds the data rows and their keys; **`RowLayout`** their heights and offsets;
  **`GridView`** the derived view state (rendered rows, heights, page targets);
  **`GridFocus`** the active cell, DOM focus and the reveal. **`shownHeight`**
  (`grid/shown-height.ts`) is the height of the host the page shows, used under
  `growWithRows`; **`recoveredColumn`** (`core/logic/grid-navigation.ts`) finds the active
  column again by its id, else keeps its index, clamped.
- **`GridDims`:** the row and column counts that `nextCell` moves within
  (`core/logic/grid-navigation.ts`).
- **Late binding:** a function the grid gives a feature after the feature is built, because
  the view it reads is built last (#402); `ViewMetrics` is one.
- **Quality bars:** the checks of
  [`10-wj-grid.md`](../analysis/10-wj-grid.md#quality-bars-every-phase).
- **`/dev/patterns`:** the app's demonstration page for the UI library and the grid.

## The Problem

1. **Totals scroll away.** With 200 data rows, a totals row given as the last data row is seen
   only at the end of the scroll, and a sort moves it among the others.
2. **Totals outside the grid do not line up.** A row the app draws below the grid does not know
   the solved widths, the display order, the pinned columns, the hidden columns or the
   horizontal scroll, so it drifts from its columns as soon as the user changes any of them.
3. **Totals outside the grid are not in the grid.** A keyboard user cannot reach them with the
   arrows, and a screen reader does not read them as a row of the table, with their column
   headers.

## Goals

- **G1. Rows that stay (Problem 1).** Top and bottom rows stay in view while the data rows
  scroll, in every row layout (fixed, given, content). On a grid too short for both blocks and
  a data row, the bottom rows give way (D11).
- **G2. Rows that line up (Problem 2).** Pinned rows line up with the columns in every column
  state: widths, order, visibility, `hideBelow`, groups, pinned columns and the column window.
- **G3. Rows of the grid (Problem 3).** Pinned rows are rows of the `grid` role, with
  `aria-rowindex` and their column headers, and one keyboard model covers every row: the
  arrows and Ctrl+Home and Ctrl+End cross from the header to the top rows, the data rows and
  the bottom rows; Home and End move within a row; the Page keys move among the data rows
  (D6).
- **G4. Nothing hidden, nothing jumps.** A revealed data row is never hidden by a stuck block,
  and a focus move the grid makes into a stuck row (header rows included) never changes the
  vertical scroll position, except Ctrl+Home and Ctrl+End, which show the top and the end of
  the data (D9).
- **G5. Focus follows its row.** Focus follows a pinned row by its key when the pinned rows
  change, as it follows a data row.
- **G6. No measurable cost for the data rows.** The data rows' elements and attributes stay as they
  are, and in a grid without pinned rows `.table`'s children are `.stuck-top`, containing
  `.header-rows`, then `.sizer`. Checked with the benchmark's render and scroll run, with no pinned
  rows, for each of the four column sizings: 5 runs each on `develop` and on the PR, on a production
  build (`ng build`, served statically), in Chromium on the same machine, in a 1280 × 800 window, at
  the default density and font size, in PR 1 (the shared cell template) and in PR 2 (the wrapper). A
  PR passes when, for each sizing, its median `paint` (the first frame) and median `mean` (the mean
  frame time of the scroll) are within 5 % of `develop`'s medians, or within the spread (slowest
  minus fastest) of the `develop` runs when that is larger.

## Non-Goals

- **Totals computed by the grid.** Aggregation is phase 8. The app computes the rows it pins.
- **Sticky section headers inside the body.** A row that sticks only while its own section
  scrolls is a group row (phase 8). The analysis bullet is split accordingly (PR 0).
- **Pinning a data row from the UI**, and moving a row between the data and a pinned list. The
  app owns the lists; a later issue can add the gesture.
- **Virtualising pinned rows.** Each pinned row takes body height on every screen, so the TSDoc
  asks for few (§ 4), and a few rows need no virtualisation.
- **A different column set for pinned rows** (spans, full-width rows): phase 8.
- **A section argument for `rowClass`, `cellClass` and cell templates.** The app gives the
  pinned rows, so it recognises them by object or by key; a section discriminator waits for
  phase 8, whose group and footer rows decide its shape.
- **Editing and selection of pinned rows.** The grid has neither today; the phases that add
  them decide for pinned rows.
- **Filtering, pagination, card layout and export.** Each later feature decides for pinned
  rows; § 9 states the default each starts from.
- **Grids shorter than the top block and one row.** A host shorter than the header block, the
  top rows and one base row shows no data row, as a host shorter than its header shows none
  today; the TSDoc asks for few top rows.

## Decisions

- **D1. Two inputs of the data's type.** `pinnedTopRows` and `pinnedBottomRows` take
  `readonly T[] | Signal<readonly T[]>`, as `rows` does, and default to `[]`. A pinned row is a
  `T`, so every column's `value`, `format` and cell template draws it with no new column
  option. Pinned rows are drawn in the order given, never sorted, and `rowId` gives their keys.
  Both inputs ship together: they share every mechanism (sections, focus, cells, measuring) and
  differ only in place, so shipping one first would test the sections half-way.
- **D2. Pinned rows go with the data rows.** Pinned rows exist, for focus and keys, only while
  there are data rows: `RowModel` empties both pinned lists when `rows` is empty, so totals of
  no rows say nothing and focus never rests on them. They are rendered and counted, as the data
  rows are today, only while `state()` is `'rows'`: in `'error'` the data and pinned keys stay,
  hidden, so focus comes back to the same row when the error clears, as it does for a data row
  today, if no key was pressed during the error (a key then moves focus to the header, as
  today).
- **D3. Two stuck blocks.** The header block and a new `role="rowgroup"` of top rows sit in one
  sticky wrapper (`.stuck-top`, no role), so the top rows always sit right after the header,
  whatever its height, with no `top` offset to keep in step. The bottom rows are a
  `role="rowgroup"` after the body's rowgroup, sticky at `bottom: 0`. When the data rows are
  shorter than the grid, the bottom rows follow the last data row instead of the bottom edge of
  the grid, as a table's footer does. With `growWithRows` neither block is sticky, as the header
  is not today (#268, D9): the page scrolls, and the pinned rows sit before and after the
  data.
- **D4. Logical rows in visual order.** With `topCount` top rows, `dataCount` data rows and
  `bottomCount` bottom rows, logical row 0 is the leaf header, rows `1…topCount` the top rows,
  then the data rows, then the bottom rows. DOM order, visual order, `data-row` and
  `aria-rowindex` (logical row plus `headerRowCount()`) agree, so `nextCell` keeps its
  arithmetic and only its `rowCount` grows: ArrowDown from the last top row goes to the first
  data row, and Ctrl+End goes to the last bottom row. One pure module,
  `core/logic/row-sections.ts`, maps a logical row to its section and its index in that section
  and back; every site that maps today with `+ 1` or `- 1` calls it instead (§ 7).
- **D5. Focus remembers its place and is recovered within its section.** `CellFocus` gains
  `place`: the section and the index in it, set together with the logical row by the one
  function that builds cell foci. When the rows change, `recoverFocus` looks for the active
  row's key among its own section's new keys: found, the cell follows it; not found, focus keeps
  its old index in the section, clamped. A section left empty sends focus to the nearest data
  row (from the top rows: the first; from the bottom rows: the last), or to the leaf header when
  there are no data rows. A pinned row's key may equal a data row's key (a totals row with id 0)
  without focus moving between them; the mode is kept only for the same row key in the same
  section, in the same column.
- **D6. Page keys move through the data rows.** PageDown from the header or a top row lands as
  PageDown from the header does today; PageUp there stays. PageUp from a bottom row lands one
  page distance above the end of the data; PageDown there stays. From a data row both keys stay
  among the data rows, as today, in every layout. The page distance is at least one base row
  (§ 2), so from a data row a Page key always moves when there is a data row to move to.
- **D7. Pinned rows are rendered in full and in the flow.** No offsets, no range, no
  `RowMeasure`: each pinned row is a flex row of `height: auto` with a `min-height`, its
  `givenHeight` (the base row height without `rowMinHeight`), and it grows with a wrapped
  column's text as the header does (#268, D10). `RowLayout`, which owns `rowMinHeight` and the
  base height, computes the min heights of pinned rows with the same cache as the data rows
  (§ 4). Each pinned rowgroup is measured as a whole.
- **D8. Stuck blocks set the scroll padding.** The host's `scroll-padding-top` is the top
  block's height and a new `scroll-padding-bottom` the bottom block's, so a revealed data cell
  and the browser's own scrolling (Tab into a widget, find in page) keep data rows clear of both
  blocks (WCAG 2.4.11, focus not obscured).
- **D9. The grid reveals a stuck row sideways only.** In a scrolling grid, a focus move the
  grid makes (a key, or Tab and Enter between widgets) into a cell of a stuck row, header rows
  included, never changes the vertical scroll position: the cell is already in view on the
  block axis. Today ArrowUp into the header may scroll the data by the scroll padding; it no
  longer does. Two keys still scroll vertically: Ctrl+Home goes to the first header cell
  and shows the top of the data, as today, and Ctrl+End goes to the last cell of the last row
  and shows the end of the data. Focus the browser moves itself (Tab into the grid, a click,
  the app's own `.focus()`) scrolls as the browser decides. Without help, Chromium scrolls a
  clicked stuck cell out of the scroll padding, which the stuck blocks fill, so the data move by
  up to a block's height. The stuck blocks and everything in them therefore take a negative
  `scroll-margin` as deep as the scroll padding: `scroll-margin-top` from the top block's
  height on `.stuck-top`, `scroll-margin-bottom` from the bottom block's on `.pinned-rows.bottom`
  (0 under `bottom-unstuck`), so the browser sees them in view where they stand. A margin acts
  on every scroll container around its element, the page included, so the heights are 0 under
  `growWithRows`, where nothing sticks to the host, and the grid's own reveal turns the margins
  off while it scrolls (§ 7, step 3), so a page that scrolls around the grid shows the cell's
  real box. The Reveal specs check Tab into the grid and clicks in Chromium; other browsers,
  screen-reader browse modes and find in page are checked by hand (Manual checks, Risks).
- **D10. Same cells, same classes.** Pinned rows render their cells from the same template as
  the data rows, over the column window (#267), so pinned columns, the window, kept columns,
  `wrap`, `cellClass` and fit to content (which reads every rendered cell of a column) apply to
  them, on purpose. `rowClass` (`grid/wj-grid.ts`) receives, for a pinned row, its index in its
  own section; a data row's index is unchanged. Pinned rows are not striped; the pinned
  rowgroups are opaque and separated from the data by a 2 px line, both from tokens.
- **D11. The bottom rows give way on short grids.** When the header block, the top rows, the
  bottom rows (each block as measured, its 2 px line included) and one base row do not fit the
  host height, the bottom block does not stick: the
  bottom rows follow the last data row, as on a grid whose data rows are short. The top block
  keeps sticking, so the body keeps its offset and nothing else changes. One switch keeps one
  layout per grid size; a block's height does not depend on whether it sticks, so the switch,
  `bottomUnstuck` (§ 6), cannot oscillate. Since
  [#605](./wj-grid-605-top-unstuck.md) the top block stops sticking too, on a grid that it leaves
  less than one base row.

## Critical User Journeys (CUJs)

### CUJ 1: Read a total while scrolling (PR 2)

A manager scrolls a month of 400 shifts. The totals row, "Total hours", stays below the data
rows and lines up with the hours column; after the manager hides two columns and pins the name
column, the totals row follows. A screen reader reads it as row 402 of 402 (one header row,
400 data rows, one bottom row), with its column headers.

### CUJ 2: Reach the totals row with the keyboard (PR 3)

A keyboard user on the third data row presses Ctrl+End: focus goes to the last cell of the
totals row, and the data scroll to their end, as Ctrl+Home scrolls them to their top. ArrowUp
goes to the last data row, which shows fully above the totals row.

### CUJ 3: The totals change under focus (PR 2)

Focus is on the totals row when a shift is edited and the app gives a new totals object with
the same `rowId`. Focus stays on the totals row, in the same column. When the app removes the
totals row, focus goes to the last data row.

### CUJ 4: A target row on a phone (PR 3)

At 200 % font size the root font is 32 px, and the default density's header and rows are 2.5 rem (80
px) each. On a phone in portrait (360 × 640 px viewport, grid host 480 px, 15 rem high), a top row
of targets and a totals row stay in view and the body shows about three data rows (header, top,
bottom and one row need 10 rem, plus the two blocks' 2 px lines). In landscape (640 × 360 px
viewport, grid host 240 px, 7.5 rem high) the header and the targets row take 5.0625 rem with
their 2 px line (0.0625 rem at this size) and leave 2.4375 rem, less than one data row: the totals row follows the data (D11), and the body
shows part of a row at a time, the case the Non-Goals leave unserved.

## Technical Plan (Architecture)

### 1. Sections (`core/logic/row-sections.ts`, new, PR 1)

Pure functions over the counts of the sections:

```ts
/** Where a row below the header belongs. */
export type RowSection = "top" | "data" | "bottom";

/** The number of rows in each section below the header. */
export interface RowCounts {
  readonly top: number;
  readonly data: number;
  readonly bottom: number;
}

/** A logical row as its section and its 0-based index in that section. */
export type RowPlace =
  | { readonly section: "header" }
  | { readonly section: RowSection; readonly index: number };

/** The last logical row: `top + data + bottom`. */
export function lastRow(counts: RowCounts): number;
/** The place of `row`, for `0 <= row <= lastRow(counts)`; row 0 is the header. */
export function placeOf(row: number, counts: RowCounts): RowPlace;
/** The logical row of `index` in `section`, for `0 <= index < counts[section]`. */
export function rowOf(
  section: RowSection,
  index: number,
  counts: RowCounts,
): number;
```

Callers keep to the stated ranges; the specs cover only the ranges. The types stay internal
and live with the functions, since `core/model/` holds the public models.

### 2. Page targets and the page distance (`core/logic/row-sections.ts`, `grid/grid-view.ts`, PR 1)

```ts
export function sectionPageTarget(
  row: number,
  direction: 1 | -1,
  counts: RowCounts,
  dataTarget: (dataPosition: number, direction: 1 | -1) => number,
): number;
```

`dataTarget` is today's `RowLayout.pageTarget` with the page distance bound in. It takes and
returns data positions (Terms); its PageUp never returns 0 from a data row, as `pageUpTarget`
clamps to 1.
`sectionPageTarget` applies D6, with `top` and `data` the counts:

| From                                | PageDown                       | PageUp                           |
| :---------------------------------- | :----------------------------- | :------------------------------- |
| header or top row                   | `top + dataTarget(0, 1)`       | stays                            |
| logical row `r` in the data section | `top + dataTarget(r - top, 1)` | `top + dataTarget(r - top, -1)`  |
| bottom row                          | stays                          | `top + dataTarget(data + 1, -1)` |

With no data rows, every Page key stays (a state `RowModel` never produces, D2, but the
function is total). `dataTarget(data + 1, -1)` is PageUp from just below the last data row:
`pageUpTarget` reads `offsetOf(data)`, the total height, which both offset kinds of #268 return
for `count` (a spec in PR 1). With no pinned rows `top` is 0 and every target is today's, so
`row-offsets.ts`'s numbering (data rows from 1) is unchanged.

**The page distance** is defined here only, in `GridView.pageTarget`:
`max(view - base, base)`, with `base` the base row height and `view` the height of the rows in
view:

- **Scrolling grid:** `view` is `bodyInView`, a `computed` of `GridView`:
  `viewportRem − topBlockHeight − bottomBlockHeight` (§ 6). In PR 1, before the pinned blocks
  exist, `topBlockHeight` is `headerBlockHeight` and `bottomBlockHeight` is 0, which is today's
  `viewportRem − headerBlockHeight`.
- **`growWithRows`:** `view` is `shownHeight`, as today. `GridView` tells the two apart as it
  does today, by `shownHeight()` being non-null. There the header and the pinned rows scroll
  away with the page, so the page distance counts them as it counts the header today.

The floor of one base row is new. Today a host shorter than its header block and one base row
gives a distance of 0 or less, and `pageTarget`'s PageDown clamp and `pageUpTarget`
(`core/logic/row-offsets.ts`, at least one row down or up) then move one row. The floor gives
the same one-row move, so PR 1 changes no visible behaviour, and the clamps stay as the guard
of the pure functions. The floor states the intent in one place, now that a stuck bottom
block can make `bodyInView` small on grids where it is not small today, instead of leaving it
to clamps written for another purpose.

PageDown from the header or a top row starts from data position 0, the top of the data, as
PageDown from the header does today: the top rows' height is not counted, since it is outside
the body.

### 3. Focus recovery (`core/logic/grid-navigation.ts`, PR 1)

```ts
export interface CellFocus extends GridPosition {
  readonly kind: "cell";
  /** The row's section and its index in it, built with `row` (D5). */
  readonly place: RowPlace;
  /** The row's key, `null` on the header row. */
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly mode: GridMode;
}

/** The keys of each section, in display order. */
export interface RowKeys {
  readonly top: readonly unknown[];
  readonly data: readonly unknown[];
  readonly bottom: readonly unknown[];
}

export function recoverFocus(
  active: CellFocus | null,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  moved: boolean,
): CellFocus | null;

/** The one builder of cell foci: `place` and `rowKey` from `row` and the keys. */
export function cellFocusAt(
  row: number,
  column: number,
  rowKeys: RowKeys,
  columnIds: readonly string[],
  mode: GridMode,
): CellFocus;
```

`cellFocusAt` replaces `grid-navigation.ts`'s private `cellAt` and the code that builds a
`CellFocus` in `WjGrid.activeAt` and the specs' helpers, so `row` and `place` always agree.
Two places in `features/focus/grid-focus.ts` build a header `CellFocus` by hand, with
`place: { section: 'header' }` next to `row: 0`: `leafHeaderUnder` (its column clamped to the
current columns) and `moveActiveCell` (`{ ...active, row: 0 }` when there are no rows, keeping
the active cell's mode). Recovery, with `count(s)` the length of `rowKeys[s]`:

- **No active cell:** logical row 1 when any row exists below the header, whatever its section,
  else the header; column 0; navigation mode. As today. Initial focus on the first top row,
  rather than the first data row, is a decision: it keeps "row 1, column 0" true for every
  grid, and the top rows are what the user sees first below the header.
- **Header:** stays the header, unless any row exists below the header and `moved` is false:
  then row 1, the first top row when there is one, in navigation mode. With `moved` it stays
  the header, with its mode, and is the same object when its column is unchanged.
- **A row of section `s` at old index `i`:** its key is looked for in `rowKeys[s]` only. Found at
  `j`: row `rowOf(s, j)`. Not found: `rowOf(s, min(i, count(s) - 1))`. The old index comes from
  `place`, so the old counts are not needed.
- **Section `s` left empty:** from the top rows, the first data row; from the bottom rows, the
  last data row; with no data rows, the header, from any section (D2 empties the pinned lists
  with the data).
- **Column:** recovered as today (`recoveredColumn`), by its id.
- **Mode:** kept only when the new cell has the same section, row key and column id; else
  `'navigation'`.
- **Same object:** returned only when row, column, `place` (section and index), row key and
  mode are all equal to the active cell's. The same logical row can change section or index in
  one change (top rows added while the active data row moves up), so the row number alone no
  longer proves the cell unchanged.

The data section's `indexOf` is today's; pinned sections are short, so a linear search is
enough.

### 4. Inputs and keys (`grid/row-model.ts`, `grid/wj-grid.ts`, PR 1 and PR 2)

```ts
/**
 * Rows that stay at the top, below the header, while the data rows scroll: a row of targets,
 * of the previous period… Drawn with the same columns, in this order, never sorted, and only
 * while the grid has data rows. Keep them few: each takes body height on every screen. Give
 * them keys with `rowId`, so focus stays on a row that the app replaces with a new object.
 */
readonly pinnedTopRows = input<readonly T[] | Signal<readonly T[]>>([]);

/** Rows that stay at the bottom while the data rows scroll, such as totals. As `pinnedTopRows`. */
readonly pinnedBottomRows = input<readonly T[] | Signal<readonly T[]>>([]);
```

`RowModel` is the one owner of the sections; `WjGrid` and the template only read it.

- **PR 1:** `RowModel` exposes `sectionKeys: Signal<RowKeys>`, with both pinned lists empty, and
  `counts: Signal<RowCounts>`. `RowModel.keys` stays: `RowLayout` and the dev warnings read it.
  The focus port's `rowKeys` (`core/contracts/focus-port.ts`) becomes `Signal<RowKeys>`, and
  `GridDims.rowCount` is `rows ? lastRow(counts) : 0`, with the counts taken from the lengths
  of `rowKeys`; its TSDoc changes from data rows to rows below the header.
- **PR 2:** `RowModelInputs` gains `pinnedTopRows` and `pinnedBottomRows`. Signals, in
  dependency order, with no cycle:
  1. `topItems` and `bottomItems` (private): the inputs, or `[]` while `items()` is empty (D2);
     `pinnedItems`: both, top first, for `RowLayout`.
  2. `counts`: the lengths of `topItems`, `items` and `bottomItems`, with an `equal` function
     on the three numbers, so a data change that keeps the lengths recomputes nothing below.
  3. `topRows` and `bottomRows`: `computed` lists of `PinnedRowEntry<T>`
     (`grid/pinned-row-entry.ts`, new: `{ item, key, index, logicalRow }`): the item, its key, its
     index in its section and its logical row (`rowOf` with `counts`). The object is in
     `item`, as `RenderedRow<T>` (§ 5) keeps it in `row`: the field `row` of a rendered data
     row predates this design, and a pinned entry has no field that could be read as a row
     number.
  4. `sectionKeys`: the keys of the three lists.
- **PR 2, min heights:** `RowLayoutInputs` gains `pinnedItems` (from `RowModel`). `RowLayout`,
  which owns `rowMinHeight` and the base height, keeps a second `linkedSignal` cache,
  `pinnedValues`, built with today's `valuesOf` (`grid/row-layout.ts`) over `pinnedItems`
  instead of `items`: the same function, a second cache. So `rowMinHeight` runs once per
  pinned item while the function stays, as its TSDoc promises. From it, `pinnedMinHeights:
Signal<ReadonlyMap<T, number>>` is a `computed` that maps each pinned item to
  `givenHeight(pinnedValues().byRow.get(item) ?? base, base)`, as `minHeightOf` does for a
  data row. The logical row is not in the cache: a data change that moves the bottom rows'
  logical rows calls `rowMinHeight` again for no pinned row. The template reads
  `rowLayout.pinnedMinHeights().get(entry.item)`. Specs (`row-layout.spec.ts`): a pinned item's
  value is `givenHeight` of `rowMinHeight`, or the base without it; after a data change that
  keeps the pinned objects, a `rowMinHeight` spy's call count does not grow; a new pinned
  object calls it once.
- The dev warning on duplicate keys (`grid/dev-warnings.ts`) checks each list on its own; equal
  keys in different sections are allowed (D5). `DevWarningInputs.keys` becomes
  `sectionKeys: Signal<RowKeys>` (`RowModel.sectionKeys`), and `warnOfDuplicateKeys` keeps
  one flag per section and names the section in its message (`'wj-grid: duplicate row keys in
pinnedTopRows; set a unique rowId.'`, and the same for `rows` and `pinnedBottomRows`).

### 5. Rendering and styles (`grid/wj-grid.html`, `grid/wj-grid.scss`, PR 1 and PR 2)

**PR 1, the logical row of a rendered row.** `RenderedRow<T>` (`grid/grid-view.ts`) gains
`logicalRow: number`, set in `GridView.rendered` with `rowOf('data', index, counts())`. Its
field `row` stays the item, as today.

**PR 1, the shared cell template.** The cells of a data row move, unchanged, into one template
that owns the loop over the column window, gaps included. It is declared inside `.table`, as
its first child, before the header rows, and renders nothing where it is declared:

```html
<ng-template #cells let-rowData let-logicalRow="logicalRow">
  @for (item of columnWindow.columns(); track item.key) { @if (item.kind ===
  'cell') { @let column = columnModel.resolved()[item.position]; @let layout =
  columnModel.layout().get(column.id)!;
  <!-- today's cell, with all of its bindings, the column's `cell` template and its text
           fallback, with entry.row read as rowData and entry.index + 1 as logicalRow:
           [attr.data-row]="logicalRow", [tabindex]="tabIndexOf(logicalRow, item.position)",
           [class]="classOfCell(column, rowData)", the column's template context
           { $implicit: column.value(rowData), row: rowData, column: column.source } -->
  } @else {
  <div class="gap" aria-hidden="true" [style.flex-basis.rem]="item.width"></div>
  } }
</ng-template>
```

A data row uses it as
`<ng-container *ngTemplateOutlet="cells; context: { $implicit: entry.row, logicalRow: entry.logicalRow }" />`,
and binds `[attr.aria-rowindex]="entry.logicalRow + headerRowCount()"`. The public context of a
column's cell template does not change. The benchmark gate runs on PR 1, so the shared
template is kept or replaced (Risks) before any pinned-row code.

**PR 2, the blocks.** Inside `.table`, where the header rows and the sizer are today:

```html
<ng-template #cells …>…</ng-template>
<!-- PR 1 -->
<div class="stuck-top">
  <div class="header-rows" role="rowgroup">…</div>
  <!-- as today -->
  @if (state() === 'rows' && rowModel.topRows().length > 0) {
  <div
    class="pinned-rows top"
    role="rowgroup"
    (wjBlockHeight)="topRowsPx.set($event)"
  >
    @for (entry of rowModel.topRows(); track entry.key) {
    <div
      class="row pinned-row"
      role="row"
      [class]="classOfRow(entry.item, entry.index)"
      [style.min-height.rem]="rowLayout.pinnedMinHeights().get(entry.item)"
      [attr.aria-rowindex]="entry.logicalRow + headerRowCount()"
    >
      <ng-container
        *ngTemplateOutlet="cells; context: { $implicit: entry.item, logicalRow: entry.logicalRow }"
      />
    </div>
    }
  </div>
  }
</div>
@switch (state()) { @case ('rows') {
<div class="sizer" role="rowgroup">…</div>
<!-- data rows, as today -->
@if (rowModel.bottomRows().length > 0) {
<div
  class="pinned-rows bottom"
  role="rowgroup"
  (wjBlockHeight)="bottomRowsPx.set($event)"
>
  @for (entry of rowModel.bottomRows(); track entry.key) {
  <div
    class="row pinned-row"
    role="row"
    [class]="classOfRow(entry.item, entry.index)"
    [style.min-height.rem]="rowLayout.pinnedMinHeights().get(entry.item)"
    [attr.aria-rowindex]="entry.logicalRow + headerRowCount()"
  >
    <ng-container
      *ngTemplateOutlet="cells; context: { $implicit: entry.item, logicalRow: entry.logicalRow }"
    />
  </div>
  }
</div>
} } }
```

The state slots stay where they are today, in the `.live` region outside `.table`.

- **Cells.** Each cell of a pinned row therefore has `data-row` (its logical row), `data-col`,
  `aria-colindex`, `tabindex` and the column's classes and insets, as a data cell has. Pinned
  rows have no `wjMeasuredRow`: `RowMeasure` never sees their keys. Pinned rows never get
  `.odd`, and PR 2 scopes the striping rules (`wj-grid.scss`, today on `.row.odd` without a
  parent) to `.sizer` (`:host(.striped) .sizer > :where(.odd)`, whose weight lets the hover
  rule after it win), so an app class named `odd` from `rowClass` does not stripe a pinned row
  either.
- **Rows.** `.row` has a fixed `height` today; `.pinned-row` sets `height: auto` and binds its
  `min-height` (D7). `.pinned-row .cell` takes the padding and line height of `:host(.variable-rows)
.sizer .cell`, and not the `contain: size` of rows sized by their content, so a wrapped cell grows
  the row line by line in every row layout. Pinned rows get the hover and focus tint of data rows
  (the selectors on `.sizer .row` extend to `.pinned-row`), pinned cells of pinned rows included:
  a stuck cell paints the row's tint over `--wj-grid-row-base-internal`, the grid's background
  set on `:host` and the pinned-row background set on `.pinned-rows`.
- **Stacking.** `.stuck-top` takes today's rules of `.header-rows` (`position: sticky; top: 0;
z-index: 1`), which leave `.header-rows`; `.pinned-rows.bottom` is `position: sticky;
bottom: 0; z-index: 1`. `.sizer` and `.pinned-rows` get `isolation: isolate`, so the pinned
  cells (`z-index: 1`) of any row stack inside their own rowgroup and never paint over the
  cells of another rowgroup, in every row layout. The z-order is: `.sizer` and an unstuck
  bottom block at 0, `.stuck-top` and a stuck bottom block at 1, the drop line (the column-move
  drop indicator, outside `.table`) at 2. `isolation: isolate` on `.sizer` also fixes a bug of
  `develop`: in variable rows `.sizer` has no transform, so a pinned data cell at `z-index: 1`
  can paint over the sticky header, which is at `z-index: 1` too. PR 1 lands that rule with a
  spec (`elementFromPoint` at a header cell over a scrolled pinned column, in variable rows,
  returns the header cell).
- **Not sticky.** Under the host class `grow-with-rows`, `.stuck-top` and `.pinned-rows.bottom`
  take the rules `.header-rows` has there today (`wj-grid.scss`, the `grow-with-rows` block):
  `position: relative`, keeping `z-index: 1`, so they still paint over `.sizer`. The host binds
  their scroll margins (D9) to 0 there, as nothing is stuck to the host.
  Under `bottom-unstuck` (D11, PR 3, in `grid/wj-grid-pinned-rows.scss`), `.pinned-rows.bottom` takes the same rules and
  `z-index: auto`, keeping `isolation: isolate`, while `.stuck-top` keeps sticking: scrolled to
  the end, the bottom rows then pass under the header and the top rows, as data rows do, and do
  not paint over them. Its scroll margin is 0 there too (D9).
- **Tokens** (`core/styles/_tokens.scss`, each with its comment, as the other tokens there):
  `--wj-grid-pinned-row-background` (default: the grid's background, opaque) and
  `--wj-grid-pinned-row-border-color` (default: the border colour; the line is 2 px), with light and
  dark fallbacks in `_tokens.scss`; forced-colours rules go next to the pinned-row rules, as for
  the pinned-column border. They are distinct from #263's `--wj-grid-pinned-border-color`, which is for
  pinned columns. The background also feeds the pinned cells of pinned rows, through
  `--wj-grid-row-base-internal`; without it they would paint `tokens.$background`. The line is the bottom border of
  `.pinned-rows.top` and the top border of `.pinned-rows.bottom`, so a grid without pinned rows
  draws no line.

### 6. Heights and scroll padding (`grid/block-height.ts`, `grid/grid-view.ts`, `grid/wj-grid.ts`, PR 2 and PR 3)

The header block is measured as today: the host's `ResizeObserver`, set once, observes
`.header-rows`, and `WjGrid.onResize` writes `headerBlockPx`. A change there goes through the
gesture's `onHostResize()`, which cancels a column drag, and then `WjGrid.measure()`, which
re-reads the scroll and the root font size. The pinned rowgroups come and go with `@if`, so
each is measured by a small directive, `wjBlockHeight` (`grid/block-height.ts`, new, in the
component's `imports`):

- **API:** an attribute directive whose output has its selector's name,
  `wjBlockHeight = output<number>()`: the element's border-box height in px.
- **Behaviour:** a `ResizeObserver` on its own element, created after the first render and
  disconnected on destroy. It emits the `borderBoxSize` block size of every entry, or the
  element's `offsetHeight` where the entry has none (as `onResize` does), which includes the
  observer's first notification, so the height is known once the element is laid out.
- **Spec** (`grid/block-height.spec.ts`): emits once on observe, again on a resize, never after
  destroy.

`WjGrid`'s protected signals `topRowsPx` and `bottomRowsPx` take its output, in px, as
`headerBlockPx` does; `GridView` receives them divided by `rootFontSize`, as it receives
`measuredHeaderBlock`. The directive does not go through `onResize`, so neither
`onHostResize()` nor `measure()` runs: a pinned block that grows changes only the padding and
the page distance, and a column drag goes on. Spec (PR 2): a column drag in progress survives
a totals row that grows a line.

`GridViewInputs` gains, in PR 1, `counts: Signal<RowCounts>`; in PR 2, `state` (`WjGrid`'s `state`
computed, for the gate in the table below), `measuredTopRows` and `measuredBottomRows`
(`Signal<number>`, the measured heights in rem, parallel to `measuredHeaderBlock`); in PR 3,
`growWithRows` (`WjGrid`'s input signal), so the view learns the mode without calling
`shownHeight`, which reads layout. `GridView` derives:

| Signal                 | Value                                                                                                     | Read by                                                                         |
| :--------------------- | :-------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `headerBlockHeight`    | as today: max(`headerRowCount × headerHeight`, `measuredHeaderBlock`)                                     | `topBlockHeight`, `bottomUnstuck`                                               |
| `topRowsHeight`        | 0 outside the `rows` state or with no top rows, else max(`counts.top × base`, `measuredTopRows`)          | `topBlockHeight`, `bottomUnstuck`                                               |
| `bottomRowsHeight`     | 0 outside the `rows` state or with no bottom rows, else max(`counts.bottom × base`, `measuredBottomRows`) | `bottomBlockHeight`, `bottomUnstuck`                                            |
| `bottomUnstuck` (PR 3) | D11, below                                                                                                | host class, `bottomBlockHeight`, `inStuckRow`                                   |
| `topBlockHeight`       | `headerBlockHeight + topRowsHeight`                                                                       | `scroll-padding-top`, `bodyInView`, `--wj-grid-top-block-internal` (PR 3)       |
| `bottomBlockHeight`    | `bottomRowsHeight`, or 0 when `bottomUnstuck`                                                             | `scroll-padding-bottom`, `bodyInView`, `--wj-grid-bottom-block-internal` (PR 3) |
| `bodyInView`           | `viewportRem − topBlockHeight − bottomBlockHeight` (§ 2)                                                  | the page distance (§ 2), `RowMeasure.bodyHeight`                                |

`RowMeasure.bodyHeight` (`grid/wj-grid.ts`, today `viewportRem() − headerBlockHeight()`) reads
`view.bodyInView()` from PR 2, so the anchor (#268, D8) keeps the rows between the blocks in
place. PR 1 adds `bodyInView` with its PR 1 value (§ 2) and makes both readers use it.

The host binding `scroll-padding-top` (`grid/wj-grid.ts`, today `headerBlockHeight()`) becomes
`view.topBlockHeight()`, and a new `scroll-padding-bottom` binds `view.bottomBlockHeight()`.
`WjGrid` reads them, and `bottomUnstuck` for its host class, through protected aliases of the
same names, as it does `headerBlockHeight` today, so the template and the host bindings name no
private member. Gating each height on the state and its row count, rather than on the directive
reporting 0, keeps a stale measure from outliving its rows, in the `error` state too. The
floors of one base row per pinned row hold before the rowgroups are measured; they leave out
the 2 px line, which the measure then adds.

The top block is the sum of two measures, the header rows and the top rows, rather than one
observer on `.stuck-top`. That keeps a top-row change out of `onResize`, which would cancel a
column drag (above), and keeps each floor with its own rows. Every `ResizeObserver`
callback for one layout runs in the same rendering step, after layout and before paint (the
event loop's resize-observation step), so both measures are written before the next change
detection reads their sum, which never mixes two layouts.

**The body's scroll offset does not change.** The sizer follows the whole top block in the
scroll content, as it follows the header today, so a scroll of `s` shows the data from offset
`s` under the top block, and `RowLayout`'s and `RowMeasure`'s scroll inputs stay as they are.
The bottom block comes after the sizer, sticky or not, so it moves no data row.

**D11 (PR 3).** `bottomUnstuck` is
`!growWithRows && viewportRem > 0 && bottomRowsHeight > 0 && headerBlockHeight + topRowsHeight + bottomRowsHeight + base > viewportRem`:
without bottom rows there is nothing to unstick.
Before the host is measured (`viewportHeight` starts at 0) it is false, so the first frame
sticks as a grid that fits would. Its host class `bottom-unstuck` is documented in the TSDoc of
`pinnedBottomRows` and in `src/README.md`. With `growWithRows` the host does not scroll, so neither
block sticks, D11 does not apply, and the padding has no effect, as today.

**`RowMeasure`'s active index** is the data index of the active cell's `place`; on a top row it
is −1, and on a bottom row it is the last data index, so the end of the data stays put after
Ctrl+End.

### 7. Logical rows, focus and reveal (`grid/`, `features/focus/`, `core/`, PR 1, PR 2 and PR 3)

**PR 1** routes every site that maps between a logical row and a data row through
`row-sections.ts` and `cellFocusAt`; with no pinned rows each gives today's value:

| Site                                                                                | Today                                               | Becomes                                                                                                                            |
| :---------------------------------------------------------------------------------- | :-------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| `wj-grid.html`: data row `aria-rowindex`                                            | `entry.index + headerRowCount() + 1`                | `entry.logicalRow + headerRowCount()` (§ 5)                                                                                        |
| `wj-grid.html`: data cell `data-row`, `tabIndexOf`                                  | `entry.index + 1`                                   | `logicalRow` of the cell template's context (§ 5)                                                                                  |
| `WjGrid.activeAt`                                                                   | `rowModel.keys()[row - 1]`                          | `cellFocusAt`                                                                                                                      |
| `WjGrid`: `RowMeasure.activeIndex`                                                  | `active.row - 1`                                    | the data index of `active.place`; top: −1; bottom: the last data index (§ 6)                                                       |
| `GridView.rendered` (the data rows to render, plus the active one when out of view) | `active.row - 1`                                    | the data index of `active.place`; any other place: −1, as there is no data row to keep; each `RenderedRow` gets `logicalRow` (§ 5) |
| `WjGrid.ariaRowCount`                                                               | `headerRowCount + (rows ? items.length : 0)`        | `headerRowCount + (rows ? lastRow(counts) : 0)`                                                                                    |
| `GridFocus`: `GridDims.rowCount`                                                    | `rows ? rowKeys().length : 0`                       | `rows ? lastRow(counts) : 0`                                                                                                       |
| `GridFocus`: `FocusSource.keys` (`grid-focus.ts`, fed from `port.rowKeys()`)        | `readonly unknown[]`                                | `RowKeys`                                                                                                                          |
| `GridFocus`: `leafHeaderUnder`                                                      | builds a `CellFocus`                                | builds it with `place: { section: 'header' }` (§ 3)                                                                                |
| `GridView.pageTarget`                                                               | `rowLayout.pageTarget(row, direction, view − base)` | `sectionPageTarget` around it, with `bodyInView` and the floor of § 2; `GridViewInputs.counts`                                     |
| `WjGrid`: `RowMeasure.bodyHeight`                                                   | `viewportRem() − headerBlockHeight()`               | `view.bodyInView()` (§ 6)                                                                                                          |
| `grid-navigation.ts`: `recoverFocus`, `cellAt`                                      | `row - 1`                                           | `placeOf`, `rowOf`                                                                                                                 |
| `group-navigation.ts`: `ctrlKeyOnGroup`                                             | Ctrl+End to `dims.rowCount`, "the last data row"    | unchanged code; the comment says the last row                                                                                      |

Comments that state the old numbering or the old body change with them: the top of
`grid-navigation.ts` (`aria-rowindex` is `i + 2`), the TSDoc of `GridDims.rowCount` (data rows
becomes rows below the header), the comment in `GridView.rendered`, the TSDoc of
`RowMeasureInputs.bodyHeight` and `activeIndex` (`grid/row-measure.ts`, "less the header rows"
and "index in the displayed rows"), the top of `core/logic/row-anchor.ts` ("less the header
rows") and the top of `core/logic/row-offsets.ts` (data row `i` is logical row `i + 1`, which
becomes data position `i + 1`). `ViewMetrics` (`core/contracts/view-metrics.ts`) already says
"logical row" and does not change in PR 1.

The specs that build `CellFocus` or pass row keys change with them: `grid-navigation`,
`group-navigation`, `grid-focus`, `group-collapsing`, `grid-sorting`, `column-window`,
`grid-view` and `key-router`. PR 1 greps for `kind: 'cell'` and `rowKeys` in the specs and
`grid/testing/`; that grep finds exactly these files. Their expectations stay as they are: only how
they build foci and keys changes. `body-columns.ts` and its spec have their own `kind: 'cell'`
type, unrelated: they stay.

The code that tells the header by row 0 or `data-row === '0'` (the module function
`isSortClick` in `grid/wj-grid.ts`, `features/sorting/grid-sorting.ts`,
`GridView.tooltipTextOf`, column drag, move mode, resize mode, `HeaderMenuState`) is
unaffected: a pinned row never has row 0.

**PR 2, focus follows the pinned rows.** The `afterRenderEffect` that calls `focus.sync()`
(`grid/wj-grid.ts`) reads `rowModel.topRows()` and `rowModel.bottomRows()` too, so a new totals
object re-renders and the active cell, or the widget in it, keeps DOM focus. Until PR 3, a key
into a pinned row reveals as any cell does today.

**PR 3, reveal (D9).** `ViewMetrics` (`core/contracts/view-metrics.ts`), the late binding that
already carries `pageTarget`, gains `inStuckRow(row: number): boolean`, a pure predicate on the
logical row: true for row 0 (every header row, column-group header rows included) and the top
rows, and for the bottom rows unless
`bottomUnstuck`; always false with `growWithRows`. `GridView` implements it from `counts`, so
its spec needs no DOM and `GridFocus` depends on no class name. `FocusPort`
(`core/contracts/focus-port.ts`) gains `inStuckRow(row)`, which `WjGrid`'s focus port forwards
to `viewMetrics.get()`, as it does `pageTarget`. `revealCell` asks it for the row its caller
passes: `sync` passes the active cell's row, and row 0 when the active cell is a column-group
header cell (`kind: 'group'`, which has no row of its own) or when it stands in for a row not
drawn with the leaf header cell of its column; a column-group header cell is in the header
block, so it is stuck whenever the header is. Row 0 also stands in whenever `cellAt` returns
null, such as an active column the column window has not rendered yet. `ActivateOptions.reveal`
(`core/contracts/focus-commands.ts`, and `revealPending` in `features/focus/grid-focus.ts`)
widens from `'top' | 'nearest' | null` to add `'bottom'`. `GridFocus` routes every reveal
through one private function, `revealCell(target: HTMLElement, reveal: Reveal,
row: number)` (`Reveal` is `'top' | 'nearest' | 'bottom'`, exported by `focus-commands.ts`),
which replaces `revealTarget(target: HTMLElement)`: it takes the focused element as today, the
row of the element it reveals, and returns nothing; for a cell in a
stuck row it does not return early but takes step 3. Every `scrollTop` write goes through
`host.scrollTo({ top, behavior: 'instant' })`, and the reveal itself is `scrollIntoView` with
`behavior: 'instant'`, so neither the host's nor the document's `scroll-behavior` animates it:

1. **`'top'`** (Ctrl+Home): scroll to 0, then `'nearest'`, as today.
2. **`'bottom'`** (Ctrl+End): scroll to `scrollHeight`, then the cell as in 3. The key handler asks
   for it next to `'top'`, with `event.key === 'End' && isCtrlOrMeta(event)`, and only in the `rows`
   state, so a Ctrl+End on a column-group header row (`ctrlKeyOnGroup`) asks for it too, and a
   Ctrl+End in an empty, loading or failed grid asks for nothing. Whatever the last row is, the end
   of the data is shown. Under `growWithRows` the grid does not scroll, so the write does nothing,
   as for `'top'`.
3. **`'nearest'`, cell in a stuck row:** read `scrollTop`, call
   `scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })`, write
   `scrollTop` back in the same task, so only the host's horizontal scroll can change. Any other
   cell: `scrollIntoView` as today. Around the call the host carries the class `revealing`,
   which sets the stuck blocks' `scroll-margin` to 0 (D9): the write-back already keeps the
   host's vertical scroll, and a page that scrolls around the grid then reveals the cell's real
   box, not the box the margins shrink.
4. **Widgets:** `cycleWidgets` (Tab between widgets) and `openActiveCell` (Enter or F2) focus
   a widget through the private `focusWidget(widget, row)`: in a stuck row with
   `preventScroll: true`, then `revealCell(widget, 'nearest', row)`; any other widget as today,
   with no reveal.

`behavior: 'instant'` keeps a `scroll-behavior: smooth` document from animating the vertical
scroll before it is written back. Writing `scrollTop` back in the same task leaves the vertical
scroll as it was, which also keeps a pending anchor correction of `RowMeasure` (#268, D8)
valid. `scrollIntoView` may still scroll the page around a grid that is not fully in view,
as every reveal does today. At a zoom that is not a whole number `scrollTop` may be
fractional, so specs compare within 1 px or run at 100 %; the write-back also stops a smooth
scroll of the host already under way, which a key press ends anyway.

**A jump wins over a pending anchor correction.** `RowMeasure` writes a pending `scrollTop` in
the write phase of an `afterNextRender` (`grid/row-measure.ts`, `scrollAfterRender`), which runs
before the `afterRenderEffect` that calls `sync()` (`grid/wj-grid.ts`), so the `'top'` and
`'bottom'` writes of `revealCell` come last and win, and the rows they show are measured on
the next frame. Specs (PR 3): a Ctrl+End while rows of the last page are still being measured
ends at the maximum `scrollTop`; a Ctrl+Home in the same state ends at 0. If either fails,
`RowMeasure` gains a method that drops its pending target, which `revealCell` calls through
the focus port before those writes.

### 8. Public API (PR 2)

- `WjGrid`: `pinnedTopRows`, `pinnedBottomRows`; the class TSDoc gets a paragraph on pinned
  rows.
- `rowClass`: its TSDoc says that a pinned row receives its index in its own section.
- The TSDoc of the column's `cell` template and of `WjGrid`'s `cellClass` says that they also
  draw pinned rows.
- The tokens `--wj-grid-pinned-row-background` and `--wj-grid-pinned-row-border-color`, with
  their comments in `core/styles/_tokens.scss`.
- `client/projects/wj-grid/etc/wj-grid.api.md` regenerated.

The library adds no text, shown or announced; the demo's texts are in § 10.

### 9. Interaction with other features

| Feature                                                                        | With pinned rows                                                       |
| :----------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| Sorting (#259)                                                                 | sorts the data rows only; pinned rows keep their order                 |
| Column resize, move, hide, `hideBelow`, groups and group collapse (#262, #264) | cells of pinned rows follow the columns, as data cells do              |
| Pinned columns (#263)                                                          | pinned cells stick sideways in pinned rows too                         |
| Column window (#267)                                                           | pinned rows render the column window                                   |
| Fit to content (#262)                                                          | measures cells of pinned rows too, so a wide total widens its column   |
| Header menu, column drag                                                       | started from the header only; their drop line spans the stuck blocks   |
| Tooltip of a truncated cell (#258)                                             | works on cells of pinned rows as on data cells                         |
| `RowMeasure` (#268)                                                            | never sees pinned rows                                                 |
| Filtering (phase 4)                                                            | starts from: filters the data rows only; the app recomputes its totals |
| Pagination (phase 4)                                                           | starts from: pinned rows on every page                                 |
| Card layout (#328)                                                             | starts from: pinned rows as cards before and after the data            |
| Export (phase 9)                                                               | starts from: top rows, data rows, bottom rows, in that order           |

### 10. Demonstration (`/dev/patterns`, PR 2)

The striped sample grid under the `patterns.grid` heading of `/dev/patterns`
(`client/projects/rota/src/app/dev/patterns/`, aria-label `patterns.gridLabel`) gets:

- **A bottom row of totals,** computed by the demo from the shown rows: `name` shows "Total"
  (`patterns.gridTotal`), `amount` the sum of the amounts, and the other columns are blank. It
  is a `GridSample` object of its own with `id` −1, so `gridRowId` (shared by three grids) stays
  `row.id`, and `rowMinHeight`'s `row.id % 5 === 1` keeps it at the base height. `GridSample`'s
  `date` and `active` widen to `string | null` and `boolean | null`, which the `date` and
  `boolean` types already draw blank; `category`'s `format` returns `''` for an empty value
  instead of building an i18n key; `notes` is `''`. The actions template shows no buttons for
  it: pinned samples have negative ids.
- **A toggle for a top row of targets,** labelled `patterns.gridTargets`, built the same way
  (`name` shows "Target", `patterns.gridTarget`; `amount` a fixed 1000; `id` −2).

So both blocks can be tried with sorting, pinned columns, wrapped columns and a column window.
The `gridMeasure` section gets a toggle, `patterns.gridMeasure.pinned`, that binds one top
and one bottom row to the measure grid's `pinnedTopRows` and `pinnedBottomRows`, for the run
with pinned rows; off, the run is the gate's. Its data-row selector becomes
`.sizer > [role=row]`, so pinned rows are not counted as data rows. The four keys get English
and Italian texts in `client/projects/rota/public/i18n/en.json` and `it.json` ("Total" /
"Totale", "Target" / "Obiettivo", "Show targets" / "Mostra obiettivi", "With pinned rows" /
"Con righe fisse"). CUJ 3's
widget in a totals row is not in the demo: `pinned-rows.spec.ts` tests it with a test-host
template. If PR 1 keeps the data cells inline (Risks, the shared cell template), the demo is
the same.

## Risks

- **Stuck blocks take the body on small screens.** D11 lets the bottom rows give way before the
  data disappear; CUJ 4 is part of the quality-bar checks. A host shorter than the top block
  and one row is a Non-Goal.
- **`scrollIntoView` and sticky elements.** Browsers differ on a sticky element inside the
  scroll padding; D9 never relies on it for the block axis. Behaviour specs check that
  `scrollTop` does not move when the grid moves focus into a stuck row.
- **Focus the browser moves.** Tab into the grid, a click or the app's own `.focus()` on a cell of a
  stuck row is left to the browser, helped by the stuck blocks' negative `scroll-margin` (D9).
  Specs check Tab into the grid and clicks in Chromium only. Find in page and screen-reader
  browse cursors scroll ranges or accessibility nodes, which generally ignore `scroll-margin`:
  a match or a cursor stop in a stuck row may still move the data by up to a block's height,
  until the next key. A known limit, checked by hand (Manual checks).
- **The margins reach app content.** `.stuck-top *` and `.pinned-rows.bottom *` include what an
  app renders in a cell, so a scrolling widget inside a total that calls `scrollIntoView` in its
  own scroll box would read the margin too. A cell or widget lower than its block's height gets
  a margin box turned inside out, which browsers handle without a common rule; Chromium reveals
  such a box where it stands, the case the specs check. If a browser or an app shows a problem,
  the rule narrows to the grid's cells (`[data-wj-grid-cell]`, group cells) and the widgets
  `focusWidget` focuses already hold the scroll themselves.
- **The shared cell template.** `ngTemplateOutlet` adds a comment node per row and one view per
  row. If PR 1's benchmark shows the data rows slower than the Goals allow, PR 1 keeps the data
  cells inline instead, and PR 2 gives the pinned rows a copy of them, with a spec that a data
  cell and a cell of a pinned row in the same column carry the same attributes and classes.
- **The `.stuck-top` wrapper.** If PR 2's benchmark shows the wrapper slower than G6 allows,
  PR 2 first profiles the run to find the cost. If the wrapper itself is the cost, it falls back
  to two sticky elements: `.header-rows` as today, and `.pinned-rows.top` sticky with `top`
  bound to `headerBlockHeight` (the alternative rejected for D3), accepting its one frame of
  overlap after a header resize.
- **A wrapper between `grid` and its rowgroups.** `.stuck-top` is a generic element, which the
  ARIA ownership rules pass through, as they pass through the host's other wrappers. A spec
  that walks the role tree (wj-grid has no axe dependency) and the screen-reader checks of the
  quality bars cover it.
- **The `CellFocus` change.** Internal only, but many specs build `CellFocus`: PR 1 makes the
  change, with `cellFocusAt` as the one builder, before any rendering change.
- **Security.** None expected: pinned rows are values the app gives, drawn with the columns'
  existing formatting and templates, and the grid stays read-only.

## Alternatives Considered

- **Pinned rows inside the sizer, placed by `RowLayout`.** One rowgroup and one layout, but
  every offset, range and anchor would skip them, and a sticky element in an absolutely placed,
  virtualised list does not stick. Rejected by author.
- **A `pinned` flag per data row.** It pins a row the app already has, without a second list,
  but the grid would filter every data change and sort the pinned rows out of the data. Two
  lists say what they are and cost nothing when empty. Rejected by author.
- **A separate footer component below the grid.** Simple to place, but it would mirror the
  widths, order, pins and horizontal scroll, outside the `grid` role (The Problem, 2 and 3).
  Rejected by author.
- **Data rows kept at `1…n`, pinned rows outside the numbering.** It keeps `row - 1`
  everywhere, but the arrows, Ctrl+End and `aria-rowindex` would need special cases, and DOM
  order would not be keyboard order. Rejected by author for D4.
- **Tagged keys for pinned rows in one list.** It keeps `recoverFocus`'s signature, but needs
  interning to keep the tags' identity, and still loses the old index. Rejected by author for
  D5.
- **Separate sticky elements for the header and the top rows,** with `top` set to the header's
  measured height. Each block stays independent, but one frame of overlap follows every header
  resize. Rejected by author for D3.
- **`MeasuredRow` or the host observer for the blocks.** `MeasuredRow` registers each row with
  `RowMeasure`, whose observer keeps per-row heights for the offsets; the host observer runs
  `onResize`, which cancels a column drag. The pinned rowgroups come and go with `@if` and need
  one height each, outside both. A small directive per block is simpler than bending either.
  Rejected by author for § 6.
- **Bottom rows always at the grid's bottom edge.** The footer never moves, but with few data
  rows it leaves a gap that reads as missing rows. Rejected by author for D3.
- **D11 unsticking both pinned blocks.** It keeps one more data row in view on short grids, but
  top rows in the flow shift the body by their height: `RowLayout` and `RowMeasure` would read
  and write an offset scroll, and the header would need its sticky rules back through
  `display: contents`. Rejected by author for D11;
  #605 does it, in a second stage, for grids where the top block alone leaves no room.
- **D11 in two stages** (the bottom block first, then the top rows). The same offset cost as
  above, plus a third layout. Rejected by author, then taken up by #605 with the whole top block.
- **Old keys from `linkedSignal`'s previous value instead of `CellFocus.place`.** It keeps
  `CellFocus` as it is, but recovery would depend on the previous keys as well as the active
  cell. Rejected by author for D5: recovery stays a pure function of the active cell and the
  current keys.
- **`scroll-margin` on the stuck blocks for the grid's own reveal too**, instead of writing
  `scrollTop` back. A negative margin as tall as the block makes `scrollIntoView` see the cell
  in view in the host, but the same margin shrinks the box a scrolling page reveals, so a total
  below the fold stays out of view. Rejected by author for the grid's own reveal, which turns
  the margins off and writes `scrollTop` back (D9, § 7); taken for focus the browser moves.
- **A `pointerdown` handler on cells of stuck rows** that cancels the default, focuses with
  `preventScroll` and reveals sideways. It stops a click's scroll at its source without touching
  the page or app content, but cancelling `pointerdown` also cancels text selection and drag
  starts in totals, changes touch behaviour, and leaves Tab into the grid and the app's
  `.focus()` uncovered, which still need the margins. Rejected by author.
- **A section argument on `rowClass`, `cellClass` and the cell context.** Convenient for
  styling a total, but the app already knows its pinned objects, and phase 8 may need a richer
  discriminator. Rejected by author for now (Non-Goals).
- **Restoring `scrollTop` in `onFocusIn`** for focus the browser moves. The browser scrolls
  after `focusin`, so the restore would need a later `scroll` handler that cannot tell the
  browser's scroll from the user's. Rejected by author (Risks).

## Open Questions

None.

## Detailed Implementation Plan

### PR 0: design

- This document; `docs/analysis/10-wj-grid.md` phase 3 (column virtualisation done, pinned
  rows with this design) and phase 8 (sticky section headers as group rows).

### PR 1: logic, plumbing and the shared cell template

- `core/logic/row-sections.ts` and `row-sections.spec.ts` (new): `RowSection`, `RowCounts`,
  `RowPlace`, `lastRow`, `placeOf`, `rowOf`, `sectionPageTarget`.
- `core/logic/grid-navigation.ts` and its spec (change): `CellFocus.place`, `RowKeys`,
  `cellFocusAt`, section-aware `recoverFocus`, the TSDoc of `GridDims.rowCount`.
- `core/logic/row-offsets.spec.ts` (change): `offsetOf(count)` is the total height, for both
  offset kinds.
- `grid/grid-view.ts` and `grid-view.spec.ts` (change): `counts` input, `sectionPageTarget`,
  `bodyInView`, `RenderedRow.logicalRow`, the page floor of § 2 (a case with a host shorter
  than the header and one base row).
- (change) `core/contracts/focus-port.ts`,
  `features/focus/grid-focus.ts`, `grid/row-model.ts`, `grid/wj-grid.ts` (`RowMeasure.bodyHeight`
  from `bodyInView`), `grid/wj-grid.html` (the shared cell template of § 5),
  `core/logic/group-navigation.ts` (comment), `grid/row-measure.ts` (TSDoc),
  `core/logic/row-anchor.ts` and `core/logic/row-offsets.ts` (comments): the sites and
  comments of § 7, with empty pinned lists.
- `grid/wj-grid.scss` (change): `isolation: isolate` on `.sizer` (§ 5), with its
  `elementFromPoint` spec in `grid/wj-grid.spec.ts`.
- The specs listed in § 7; with the new specs above and the cases below, this is PR 1's whole
  spec list.
- Quality bars: no intended visible change (the stacking fix shows only where `develop` painted a
  pinned data cell over the header); every spec passes with the expectations it has on
  `develop`, so `aria-rowindex`, `data-row` and `tabindex` are unchanged; a new spec in
  `grid-view.spec.ts` checks `RenderedRow.logicalRow` and `bodyInView`. Benchmark gate numbers
  in the PR description.

### PR 2: pinned rows

Every file not marked "(new)" changes.

- `grid/row-model.ts`, `grid/pinned-row-entry.ts` (new), `grid/wj-grid.ts`: inputs, entries,
  `sectionKeys`, `counts`, the `sync` effect (§ 4, § 7). `grid/row-model.spec.ts` gains unit
  cases: an unchanged count gives no new `counts` value; in the empty state (D2) both pinned
  lists give way; `logicalRow` runs on across the top, data and bottom sections.
- `grid/row-layout.ts` and its spec: `RowLayoutInputs.pinnedItems`, `pinnedMinHeights` (§ 4).
- `grid/wj-grid.html`, `grid/wj-grid.scss`, `core/styles/_tokens.scss`: blocks, styles,
  striping scoped to `.sizer`, tokens (§ 5). The rules of `.pinned-rows` and `.pinned-row` live
  in `grid/wj-grid-pinned-rows.scss` (new, same `@layer wj-grid`, listed after `wj-grid.scss`
  in `styleUrls`), which keeps `wj-grid.scss` under the 8 kB component style budget, as
  `wj-grid-sort.scss` and `wj-grid-groups.scss` do.
- `grid/block-height.ts` and `block-height.spec.ts` (new); `grid/grid-view.ts` and its spec
  (`measuredTopRows`, `measuredBottomRows`, the heights of § 6); `grid/wj-grid.ts` (`topRowsPx`,
  `bottomRowsPx`, `scroll-padding-top`, `scroll-padding-bottom`).
- `grid/dev-warnings.ts` and its spec: duplicate keys per list (§ 4).
- `grid/wj-grid.ts` (class TSDoc, `rowClass`, `cellClass`), `core/model/wj-grid-column.ts`
  (`cell`), `etc/wj-grid.api.md`: TSDoc and API report (§ 8).
- `client/projects/rota/src/app/dev/patterns/`: `patterns.html`, `patterns.ts`,
  `grid-measure.ts` and `grid-measure.spec.ts`; `client/projects/rota/public/i18n/en.json` and
  `it.json` (§ 10).
- `grid/pinned-rows.spec.ts` (new), with a test-host component for the CUJ 3 widget: the
  behaviour specs marked PR 2 below.
- `src/README.md`: keyboard contract (Page keys, Ctrl+End, pinned rows), Global Invariants
  (logical rows in visual order; the header block passage, now the top block, which sets the
  scroll padding and the page distance with the pinned rows; the host observer passage, next
  to `wjBlockHeight`), glossary (section, pinned row); `grid/README.md`: the Overview file
  list (`block-height.ts`, `pinned-row-entry.ts`), Side Effects (one `ResizeObserver` per
  pinned rowgroup next to the host's) and the custom `equal` list (the `counts` equality).
- Quality bars: 360, 840 and 1280 px, keyboard only, screen reader, light and dark, 200 % font size
  on the demo, with CUJ 4 at 200 % in portrait (landscape in PR 3); D8 with pinned rows and rows
  sized by their content; benchmark gate and the run with pinned rows in the PR description.

### PR 3: reveal and short grids

No file is new.

- `core/contracts/view-metrics.ts`, `core/contracts/focus-port.ts`,
  `core/contracts/focus-commands.ts`, `features/focus/grid-focus.ts` and its spec: `inStuckRow`,
  the `'bottom'` reveal asked by Ctrl+End in the key handler, `revealCell` in
  place of `revealTarget`, widget focus through `focusWidget`, the `revealing` host class around
  the reveal (§ 7).
- `grid/grid-view.ts` and its spec (the `growWithRows` input, `bottomUnstuck`,
  `bottomBlockHeight`, `inStuckRow`); `grid/wj-grid.ts` (the view's `growWithRows` input, host
  class `bottom-unstuck`, the focus
  port's `inStuckRow`, the `pinnedBottomRows` TSDoc on `bottom-unstuck`, the block heights as
  custom properties, 0 under `growWithRows`); `grid/wj-grid-pinned-rows.scss` (§ 5,
  `bottom-unstuck`, the stuck blocks' `scroll-margin` and its reset under `revealing`).
- `core/styles/_a11y.scss`: `visually-hidden` sits at the top of its box, so the hidden texts
  after the table no longer add a pixel to the end of the scroll, which Ctrl+End in a short grid
  showed. The mixin's other users, the column chooser's live region and the hidden text of a
  header cell, sit in boxes that do not scroll, so the change does not move them.
- `grid/pinned-rows.spec.ts`: the behaviour specs marked PR 3 below.
- `src/README.md` (the reveal of stuck rows, the host class `bottom-unstuck`) and
  `features/focus/README.md` (`revealCell` in place of `revealTarget` in the `sync` steps).
- Analysis phase 3: pinned rows done.
- Quality bars: the full checklist of the Manual checks, CUJ 4 included.

## Verification Plan

### `placeOf` and `rowOf` cases (PR 1)

Counts `{top: 2, data: 5, bottom: 1}`, unless stated:

| Row                                         | Place                |
| :------------------------------------------ | :------------------- |
| 0                                           | header               |
| 1, 2                                        | top 0, top 1         |
| 3, 7                                        | data 0, data 4       |
| 8                                           | bottom 0             |
| 0, counts `{top: 0, data: 0, bottom: 0}`    | header               |
| 1, 5, counts `{top: 0, data: 4, bottom: 1}` | data 0, bottom 0     |
| 1, counts `{top: 1, data: 0, bottom: 1}`    | top 0; 2 is bottom 0 |

`rowOf` inverts each place; with counts `{top: 0, data: 5, bottom: 0}`, data `i` is row
`i + 1`, as today.

### `sectionPageTarget` cases (PR 1)

Counts `{top: 2, data: 50, bottom: 1}` (data 0 (3) to data 49 (52), bottom 0 (53)), with the
stub `dataTarget = (p, d) => d > 0 ? Math.min(50, p + 10) : Math.max(1, p - 10)` (positions
from 1, as in § 2):

| From                                           | Key      | Expected                                      |
| :--------------------------------------------- | :------- | :-------------------------------------------- |
| header (0)                                     | PageDown | 12, data 9                                    |
| top 0 (1)                                      | PageDown | 12                                            |
| top 1 (2)                                      | PageUp   | 2: stays                                      |
| data 17 (20)                                   | PageDown | 30                                            |
| data 17 (20)                                   | PageUp   | 10                                            |
| data 0 (3)                                     | PageUp   | 3: never into the top rows                    |
| data 49 (52)                                   | PageDown | 52: never into the bottom rows                |
| bottom 0 (53)                                  | PageUp   | 43: a page distance above the end of the data |
| bottom 0 (53)                                  | PageDown | 53: stays                                     |
| any row, counts `{top: 0, data: 0, bottom: 0}` | either   | stays                                         |

### `recoverFocus` cases (PR 1)

Before, unless the row says otherwise: counts `{top: 2, data: 50, bottom: 1}` with top keys
`['t0', 't1']`, data keys `[0, 1, …, 49]` and bottom key `'total'`, column `'name'`, mode
`'interaction'`, `moved` true. "After" names only what changed. Expected cells are written as
row, place, mode, and identity or column where it matters; "the same object" means that
`recoverFocus` returns the `CellFocus` it was given (`toBe`).

| Case                       | Before                                                   | After                                                | Expected                                               |
| :------------------------- | :------------------------------------------------------- | :--------------------------------------------------- | :----------------------------------------------------- |
| Same totals                | bottom 0 (53), key `'total'`                             | bottom `['total']`, a new object                     | 53, bottom 0, interaction, the same object             |
| Data grew                  | bottom 0 (53)                                            | data `[0, …, 59]`, bottom keys equal                 | 63, bottom 0, interaction                              |
| Bottom key gone, data grew | bottom 0, key `'a'`                                      | bottom `['b']`, data `[0, …, 59]`                    | 63, bottom 0, navigation                               |
| Shared key                 | bottom 0 (53), key 0                                     | bottom `[0]`                                         | 53, bottom 0, interaction                              |
| Top removed, shared key    | top 0 (1), key 0                                         | top `[]`, data `[5, 0, …]`                           | 1, data 0, navigation (following the key would give 2) |
| Bottom removed             | bottom 0                                                 | bottom `[]`                                          | 52, data 49, navigation                                |
| Top key gone               | top 1 (2), key `'b'`                                     | top `['a', 'c']`                                     | 2, top 1, navigation                                   |
| Row moves                  | data 0 (3), key `'x'`                                    | top `['p', 'q', 'r']`, data `['y', …]` without `'x'` | 4, data 0, navigation, a new object                    |
| Same row, new place        | no top rows; data 1 (2), key `'x'`, data `['w', 'x', …]` | top `['p']`, data `['x', …]`                         | 2, data 0, interaction, a new object                   |
| Same row, same place       | data 0 (3), key `'x'`                                    | a new data array, equal keys                         | the same object                                        |
| Column removed             | data 0, column `'name'`                                  | `'name'` gone                                        | as `recoveredColumn` today, navigation                 |
| Data emptied, from top     | top 0                                                    | all sections empty                                   | 0, header, navigation                                  |
| Data emptied, from bottom  | bottom 0                                                 | all sections empty                                   | 0, header, navigation                                  |
| Rows arrive, not moved     | header, no rows, `moved` false, navigation               | top `['t']`, data `[0, 1, 2]`                        | 1, top 0, navigation                                   |
| Rows arrive, moved         | header, no rows                                          | top `['t']`, data `[0, 1, 2]`                        | the same object: 0, header, interaction                |
| No active cell             | null, no rows                                            | top `['t']`, data `[0, 1, 2]`                        | 1, top 0, navigation, column 0                         |
| No pinned rows             | every case of today's spec                               | `{top: [], data: keys, bottom: []}`                  | today's expectations                                   |

### Behaviour specs (`grid/pinned-rows.spec.ts`)

**PR 2:**

- **Rendering (D2, D4, G3):** pinned rows render in their rowgroups, in order, unsorted after a
  sort; none while empty, loading with no data rows, or in error; `aria-rowcount` and every
  `aria-rowindex` follow D4; with data, pinned rows and `error` set, `aria-rowcount` counts the
  header rows only, and focus on a total moves to the header cell of its column and stays
  there when `error` clears, as it does from a data row; when the data
  rows are emptied, focus on a total goes to the header.
  `fixture.debugElement.queryAll(By.directive(MeasuredRow))` finds one per rendered data row
  and none inside `.pinned-rows` (G6).
- **Accessibility:** a structural check of what axe's `aria-required-children` and
  `aria-required-parent` rules test (every `row` in a `rowgroup` of the `grid`, every cell in a
  `row`, generic wrappers only in between) passes with and without pinned rows.
- **Columns (D10, CUJ 1, G2):** a pinned row's cells follow a resize, a move, a hide, `hideBelow`,
  a group collapse, a pin and the column window; fit to content measures a wider total.
- **Stuck (D3):** in fixed, given and content row layouts, with the data scrolled to the
  middle, the top rows' top is the header block's bottom, and the bottom rows' bottom the
  host's content bottom; with three data rows the bottom row follows the third; with
  `growWithRows` neither block is sticky (G1).
- **Padding (D8, G4):** `scroll-padding-top` is the header block's height plus the measured
  height of the top rows' rowgroup, and `scroll-padding-bottom` the bottom block's measured height; with no
  pinned rows, `scroll-padding-top` is the header block's height and `scroll-padding-bottom` is 0. ArrowUp from the bottom row leaves the last data row's bottom at or above the bottom
  block's top; ArrowDown from the last top row leaves the first data row below the top block.
- **Stacking (§ 5):** with a pinned column and the data scrolled behind the top block,
  `elementFromPoint` at a cell of a top row returns that cell, in fixed and in variable rows;
  during a column drag, the drop line is painted over a top and a bottom row (hit-tested with
  its `pointer-events` turned on, since it lets the pointer through).
- **Styles (D10):** with `striped`, pinned rows are not striped; they take the hover and focus
  tint; `rowClass` receives 0 for top 0 and bottom 0 and the data index for data rows;
  `cellClass` applies to cells of pinned rows.
- **Keyboard (D4, D6, G3):** ArrowDown from the header goes to the first top row, from the last top
  row to the first data row, from the last data row to the first bottom row; Home and End move
  within a pinned row; Ctrl+End goes to the last cell of the last bottom row; Ctrl+Home goes
  to the first header cell (row 0, column 0), as today, with `scrollTop` 0; the Page cases of
  D6 through the real keys.
- **Focus recovery (D5, CUJ 3, G5):** CUJ 3 through the inputs, with focus in a widget of the totals
  row kept after a new totals object.
- **Heights (§ 6):** totals set after `loading` turns false are measured; a pinned row with a
  wrapped column grows, and the scroll padding and the page distance follow; removing the bottom
  rows sets the bottom padding to 0; a pinned row with `rowMinHeight` larger than the base is that
  high, and `rowMinHeight` is called once per pinned row.
- **Dev warnings (§ 4):** duplicate keys within one pinned list warn; a key shared by a data
  row and a pinned row does not.
- **No pinned rows (G6):** every existing spec passes; `.table`'s children are
  `.stuck-top`, containing `.header-rows`, then `.sizer`; a data row has `class`, `role=row`,
  `aria-rowindex` (its data index plus `headerRowCount() + 1`), `style` and the
  `MeasuredRow` directive, and each of its cells `role`, `data-row` (its data index plus 1),
  `data-col`, `aria-colindex` and `tabindex` (0 on the active cell, −1 elsewhere); comment
  nodes are ignored.

**PR 3:**

- **Reveal (D9, CUJ 2):** an arrow key, Tab between widgets and Enter into a cell of a stuck row do
  not change `scrollTop`; ArrowUp from the first top row and ArrowLeft along the header do not
  change `scrollTop`; Ctrl+End sets `scrollTop` to its maximum with and without bottom rows;
  Ctrl+End with rows sized by their content keeps the end of the data in view after `RowMeasure`
  measures, and a Ctrl+Home in the same state ends at `scrollTop` 0 (§ 7); Tab into the grid with
  the active cell on a total does not change `scrollTop`; a click on a top, a bottom and a header
  cell leaves `scrollTop` unchanged; a data cell reached by Tab into a widget is not behind a block
  (G4).
- **Column-group header (D9, G4):** with column groups, ArrowUp from a leaf header cell into
  the column-group header row, and ArrowLeft along it, leave `scrollTop` unchanged.
- **Reveal in a scrolling page (D9, G4):** in a grid partly below the fold, Ctrl+End leaves the
  totals cell fully in the page's view; under `growWithRows`, Tab into the grid with a total
  active shows the total in the page, and the stuck rows' `scroll-margin` computes to 0.
- **Stacking under `bottom-unstuck` (§ 5):** in a host lower than the three blocks, scrolled to
  the end, the bottom row is under the top row, and `elementFromPoint` at the top row's cell
  returns that cell.
- **Short grids (D11, CUJ 4):** with a 2.5 rem header block, one top and one bottom row of 2.5 rem
  and a 2.5 rem base row, the top rows' and the bottom rows' rowgroups each measure 2.5 rem plus
  their 2 px line; at a 16 px root font, a host of 10 rem + 4 px sticks both blocks, and a host
  1 px lower sets `bottom-unstuck` and does not toggle it on a second resize to the same height,
  with zero bottom padding, the top block still sticky and a page distance of 2.5625 rem (5.0625
  rem in view less one base row); `bottom-unstuck` is off before the first resize; with
  `bottom-unstuck` the bottom row follows the last data row, and Ctrl+End shows it with `scrollTop`
  at its maximum (G1, G4).

### Manual checks (PR 2 and PR 3)

The quality bars on the `/dev/patterns` demo: 360, 840 and 1280 px wide; the phone sizes of
CUJ 4 (PR 3); keyboard only, in LTR and RTL; NVDA with Firefox and VoiceOver with Safari
reading a total with its column header, in English and Italian; light and dark; 200 % font
size; forced colours for the block borders. For PR 3, in Firefox and Safari: a click on a
header, a top and a bottom cell, and Tab into the grid with a total active, leave the data
where they are; NVDA browse mode, VoiceOver's cursor and find in page on a total's text, with
what moves noted in the PR (Risks).

### Performance (PR 1 and PR 2)

The benchmark runs of the Goals, on `develop` and on the PR, with no pinned rows (the gate),
and in PR 2 also with one top and one bottom row (reported, the same four sizings, so the
cost of the blocks reads against the gate's numbers). Numbers in the PR description.
