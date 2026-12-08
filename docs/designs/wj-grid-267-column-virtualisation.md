# wj-grid #267: column virtualisation

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-07
- **Issue:** [#267](https://github.com/wojciechjablonski96/rota/issues/267)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#259 phone layout](./wj-grid-259-phone-layout.md), [#261 resizing](./wj-grid-261-resizing.md),
  [#262 moving](./wj-grid-262-column-reorder.md), [#263 pinning](./wj-grid-263-column-pinning.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  [#265 header menu](./wj-grid-265-header-menu.md),
  [#447 move mode](./wj-grid-447-keep-together-group-moves.md),
  [#448 group resize and fit](./wj-grid-448-column-group-resizing.md),
  [#268 row height](./wj-grid-268-row-height.md) (§ 8 asks this design to render every wrapped
  column; D8 adds a rule for the other cells)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
  (layering of `core`, `features` and `grid`)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

The grid renders only the data rows in view (#258, #268), but every rendered row holds a cell
for every shown column. A grid of 100 columns of 8 rem at 1280 px shows about 10 of them; the
other 90 cells of each of the 30 or so rendered rows are created, checked on every change
detection and laid out for nothing. The analysis
([`10-wj-grid.md`](../analysis/10-wj-grid.md), phase 3) asks for column virtualisation for wide
grids, with benchmarks against the quality bar; phase 10 has a later performance pass on
100 000 rows and 100 columns.

This design renders, in each data row, only the columns in view plus an overscan on each side,
together with the columns that must always be there (the kept columns, D4). The header rows
keep every shown column. There is no new input: the grid virtualises columns whenever their
widths are known (D2).

It adds:

- **`columnRange`**, a pure function: the window of scrolling columns for a horizontal scroll
  position, from their widths;
- **`bodyColumns`**, a pure function: the cells and gaps a data row renders;
- **`ColumnWindow`**, the internal owner of what a data row renders: the column counterpart of
  `RowLayout`.

The behaviour follows the column virtualisation of AG Grid, used as a reference for behaviour
only. No code, text or option names come from another grid.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | This design | none |
| 1 | `columnRange`, `bodyColumns` and `sameBodyColumns` with specs; `firstAtOrPast` exported; `row-offsets.ts` and `VisibleRange` worded for any item | none |
| 2 | Wide-grid demo and measures (horizontal scroll, band coverage, cell count); baseline numbers on `develop` | a new demo |
| 3 | `ColumnWindow`, windowed data rows, kept columns (D4), specs, numbers against the baseline, quality-bar checklist | fewer cells per row; a non-wrapped cell no longer grows a content-sized row (D8) |

The measures land before the change, so PR 3 compares against a baseline taken with the same
tools on the same machine.

### Terms

- **Shown column:** a column in the view: not hidden by the user, not under `hideBelow` at the
  current width (#259), not in a collapsed group (#264, D5).
- **Position:** a shown column's index in the display order, from 0, which `resolved` and
  `solvedWidths` use. A cell's `data-col` is its column's position, and its `aria-colindex` the
  position plus 1.
- **Stuck column:** a pinned column that sticks at the grid's current width (#263): a key of
  `pinLayout().side`.
- **Paused side:** a pinned side whose columns do not fit at the current width (#263): absent
  from `pinLayout().side`, its columns scroll with the others.
- **Scrolling column:** a shown column that is not stuck. Stuck start columns come first in
  the display order and stuck end columns last (#263), so the scrolling columns are one run.
- **Band:** the part of the grid's content box not covered by stuck columns, where scrolling
  columns are seen: `contentWidthRem − pinLayout().start − pinLayout().end`. A paused side
  counts 0 in `pinLayout()`.
- **Overscan:** `OVERSCAN_REM`, the distance rendered past each side of the band (D3).
- **Range:** a `VisibleRange` `{first, end}` of positions, `end` exclusive: `{3, 7}` is
  positions 3 to 6.
- **Window:** the scrolling columns that meet the band widened by `OVERSCAN_REM` on each side
  (D3).
- **Active column:** the column of the active cell (#258), when the active cell is a leaf
  header or a data cell.
- **Wrapped column:** a shown column with `wrap` set (#268).
- **Row-header column:** a shown column with `rowHeader` set: its data cells have
  `role="rowheader"` and name the row (#258).
- **Kept column:** a column rendered whether or not it is in the window (D4).
- **Rendered column:** a column in the window or kept.
- **Gap:** an empty element in a data row that stands for a run of columns that are not
  rendered, as wide as their sum.
- **Interaction mode:** the mode in which a cell's own widget has focus (#258).
- **Open cell:** the active cell in interaction mode.
- **Gap before the window:** the gap between the last kept cell before the window and the
  window's first cell (D5).
- **Fit:** fit to content (#448), from the header menu, resize mode's End or a double-click on a
  resize handle.
- **Fit subject:** the columns a fit to content may measure next (#448): those of the target of
  the open header menu, and of the resize press or resize mode.
- **Units:** widths and offsets are in rem, as `solvedWidths`. Scroll positions are stored in
  pixels and divided by the root font size in a computed, as `scrollTop` is today (#268, Terms).
- **Quality bars:** the checks of
  [`10-wj-grid.md`](../analysis/10-wj-grid.md#quality-bars-every-phase).
- **The measure:** `GridMeasure`, the performance harness of `/dev/patterns` (#258).
- **The sizer:** the element inside the grid's scroll container that holds the data rows (#268).
- **The 8-column flexible set:** the `'flexible'` sizing of the measure, 8 columns: the first
  pinned at the start with a fixed width, the others cycling through `flex`, auto, `minWidth`,
  `maxWidth` and fixed widths; they fit at 1280 px.
- **`/dev/patterns`:** the app's demonstration page for the UI library and the grid.

## The Problem

- **Cost grows with the column count.** Each rendered data row creates, checks and lays out a
  cell per shown column, seen or not. With 100 columns, each new row of a vertical scroll (one
  or two per frame at 50 px per frame) creates 100 cells; with 10 columns in view, the window
  and the stuck columns need about 14 to 16.
- **Every check visits every cell.** The grid's `(scroll)` and `(pointerover)` listeners mark it
  for check, so each scroll or pointer event checks the whole template: with 100 columns, about
  3 000 data cells per event. Windowing does not reduce the number of checks; it reduces the
  cells each one visits.
- **The first paint after a data change on a wide grid** creates rows × columns cells before
  anything shows. The first paint at mount is unchanged (D3): rows usually arrive after the
  mount, so the data change is the paint users wait for.
- **Several features find cells in the DOM by position** (`cellAt`, the fit, the test helpers,
  the measure): they must keep working, or say what they expect, when only part of a row is
  rendered.

These are reasoned costs; PR 2 measures them on `develop` before any change.

## Goals

- A data row renders the cells of the window and of the kept columns, and nothing else.
- Keyboard, focus, ARIA, pinning, groups, resizing, moving, fit, the tooltip and the header menu
  work as today.
- **Targets**, on the wide-grid demo (50 000 rows, 100 columns, 1280 px), against the PR 2
  baseline on the same machine. Each number is the median of 5 runs; "within noise" means
  within 10 % of the baseline's median, or 1 ms, whichever is larger:
  - `GridMeasure.firstPaint` on a mounted grid (a data change, not the mount, which renders
    every column, D3): at least twice as fast, and within the 200 ms quality bar;
  - vertical scroll: p95 frame time and share of dropped frames lower, or both already at the
    floor (p95 within 16.7 ms, no dropped frame);
  - horizontal scroll: p95 and dropped frames within noise, or within the **cap**: p95 within
    16.7 ms and under 2 % dropped frames at 50 px per frame;
  - band coverage: no uncovered frame at 50 px per frame;
  - the 30-column `'fixed'` and `'wrapped'` sets of #258 (240 rem, so they are windowed too; the
    wrapped column is kept, D4): first paint and vertical scroll within noise; the 8-column
    flexible set, whose columns fit: within noise on every number (D2);
  - data cells in the DOM (`dataCellCount`): at most a fifth of the baseline's.
- **Decision rule:** every target above blocks PR 3's merge; none is only reported. For the
  horizontal scroll: if the cap is missed, PR 3 applies the fallback of Risks; if it is still
  missed, PR 3 does not merge and this design is revised (the threshold on the column count of
  Alternatives Considered is its first candidate). For any other missed target, PR 3 does not
  merge until the cause is found and fixed, or this design is revised. PR 2 records the
  baseline even if it already meets the quality bars: PR 3 still lands for the cells per row.
- A grid whose scrolling columns all lie within the band plus the overscan renders the same DOM
  as today: no gap, and the only added work is the `ColumnWindow` computeds.

## Non-Goals

- **Windowed header rows.** The header rows render every shown column (D1).
- **An input to switch column virtualisation off.** No case needs every cell of a row in the
  DOM; rows are virtualised with no switch either (D2).
- **Finding text with the browser's search** in columns not rendered. Rows not rendered have
  the same limit today.
- **Printing every column.** The grid has no print layout yet; the print layout of phase 9 must
  render every column (and every row), with no window.
- **Column spanning** (phase 8): a spanning cell will need spans in `bodyColumns`, its extension
  point; not designed here.
- **Virtualising columns before the first measure.** Until the grid is measured the browser's
  flex sizes the columns and no offset is known: the first frame renders every shown column, as
  today (D3).
- **The performance pass of phase 10** (100 000 rows and 100 columns, all features on).

## Decisions

- **D1. Only data rows are windowed; header rows render every shown column.** One header row,
  or a few with groups, is a small share of the cells: 100 header cells against 3 000 data cells
  on 30 rows. Keeping them all keeps everything that reads the header as it is:
  - the header block's height is its tallest wrapped label (#268, D10); a windowed header would
    change height, and move the data rows, while scrolling sideways;
  - a column drag and move mode read each header's box to place the drop line (#262, #447);
  - group cells and their spacers span columns, so they would need gaps of their own (#264);
  - the header menu is anchored to a header cell, and the tooltip reads the header's text.
- **D2. Automatic, with no input.** The grid always computes a window once the widths are known.
  When every scrolling column lies within the band plus the overscan, the window is all of them
  and the rows are as today (Goals). A threshold on the column count was rejected (see
  Alternatives Considered); it stays only as a candidate of the decision rule (Goals).
- **D3. The window comes from the scrolling columns' offsets.** A scrolling column at offset `o`
  from the first one is in the window when `[o, o + width)` meets
  `[scroll − OVERSCAN_REM, scroll + band + OVERSCAN_REM)`, where `scroll` is the distance
  scrolled from the start in rem. The overscan is a distance, not a column count, so it covers
  the same scroll whatever the widths. `OVERSCAN_REM` starts at 16 (256 px at the default font
  size) and PR 3 sets it to the smallest value that passes the band-coverage measure. A scroll
  position past the end (after columns were hidden or narrowed) is clamped so the window still
  fills the band. Until the widths are solved (`contentWidthRem` not finite) the window is every
  column; a band of 0 or less gives an empty window, so only the kept columns render.
- **D4. Kept columns.** These columns are rendered in every data row, wherever the scroll is.
  They are kept by column id, and mapped to positions against the current `resolved()`, so a
  move (#262) or a `hideBelow` change that shifts positions keeps the same columns:
  - **stuck columns**, which are always seen;
  - **the active column**, so the active cell is in the DOM to hold focus and the Tab stop, an
    open cell keeps its widget and its state while the user scrolls sideways, and a key that
    moves to a column out of the window has a cell to focus and reveal from the next render on.
    Until that render the cell may be missing: a key that acts on the active cell's element
    (Enter or F2) then does nothing, rather than act on the previously focused cell (§ 7). A
    leaf-header active cell keeps its column too, so Down lands on a rendered cell. A group
    active cell keeps nothing: the header rows are whole (D1). It is the column counterpart of
    the active row
    kept while out of view (#268, D5);
  - **wrapped columns**, since a content-sized row's height can be measured only from rendered
    cells (#268, § 8). A grid with many wrapped columns gains less; the TSDoc of `wrap` says so;
  - **row-header columns**, so every data row keeps the cell that names it: a screen reader
    announces the row header as focus moves across the row, and only a rendered `rowheader` can
    be announced;
  - **the fit subject**, so that when the user picks Fit, presses End in resize mode or
    double-clicks a handle, every column the fit measures already has its cells rendered.
    `fitWidths` stays synchronous and unchanged. Each path:
    - *Menu Fit:* the menu has rendered since it opened; `runMenuItem` closes it and fits in the
      same task, before the next render, while the cells are still there.
    - *End in resize mode:* the mode has held the subject since it started; End fits
      synchronously inside its keydown, at least one render after Ctrl+Enter or the press that
      entered the mode.
    - *Double-click on a handle:* it is two presses with resize mode between them (the press
      ends on pointerup and hands over to the mode, the second pointerdown confirms the mode
      and starts a press, the second pointerup enters the mode again). Each press builds a
      subject of the same column or group fragment, so the kept ids do not change. A render
      falls between the two clicks; the dblclick, in the same task as the second pointerup,
      fits a subject with the same ids, which the mode's subject keeps rendered.

    The render the last two paths need comes from the time between a person's two actions, not
    from a structural guarantee: synthetic events in one task get none (§ 5).
- **D5. Gaps keep every rendered cell at its place.** A data row lists, in display order, the
  rendered columns' cells, with gaps between them:
  - **Gaps:** each run of columns not rendered between two rendered cells becomes one gap, an
    `aria-hidden` element with `flex: 0 0 <sum>rem`. No gap follows the last rendered cell.
  - **Row width:** a data row's width does not come from its cells. An absolute row has
    `inset-inline: 0` in the sizer, a row in normal flow (variable heights) is as wide as the
    sizer, and the sizer is a block as wide as `.table`, whose `min-width` is
    `tableMinWidth()`. After the measure every cell is `flex: 0 0 <solved>rem`, so no cell
    grows into the space a missing one leaves. The header row, which renders every cell (D1),
    holds the same scroll width too. The cells keep the widths `layout()` gives them, so a cell
    and its header line up exactly as today.
  - **Stuck cells:** the DOM order stays the display order, so stuck cells keep their sticky
    insets. A stuck end column is always kept (D4) and is the last rendered cell, so the run
    before it becomes a gap and its sticky position is as today.
  - **Keys:** `bodyColumns` builds the list once per window and kept set, for every row. A cell
    is keyed `col:<column id>`, a gap `gap:<id of the cell after it>` (every gap has one, since
    no gap trails).
  - **Window changes** (a scroll, a resize, `hideBelow`, a collapse, a pin side that pauses):
    the rendered cells keep their relative order. Angular's `@for` reconciler moves a view only
    when the order of its keys changes, so the diff only adds and removes cells and gaps and
    never moves a cell: a focused cell, or an open cell's widget, is never detached. A
    one-column scroll adds or removes cells at the window's ends; a gap before a kept cell
    updates its width in place, and the gap before the window is replaced, since its key
    follows the window's first cell. This rests on the reconciler's current behaviour; the D5
    identity specs guard it.
  - **Order changes** (a move, a pin or unpin, the app's `order`): cells move as today, and
    `focus.sync()` gives focus back to the open cell's last focused widget, whose view and
    state are moved, not re-created.
- **D6. ARIA and positions do not depend on what is rendered.** `aria-colcount` stays the
  number of shown columns. Each data cell's `data-col`, `aria-colindex` and Tab stop come from
  its item's position, not from the template's `$index`. Positions rise in DOM order, which the
  ARIA grid pattern requires when some columns are absent, just as `aria-rowindex` does for
  rows. `cellAt` and `headerCellOf` find the active cell and any header cell, which are always
  rendered (D1, D4). Their callers are the focus paths, the column chooser's focus return
  (`column-chooser-state.ts`), the header menu, the column drag, move mode and
  `resize-widths.ts`: all target row 0 (D1) or the active cell (D4). The fit finds its data
  cells because its subject is kept (D4). The measure, and the test helper `findCell`, return
  nothing for a column not rendered; the helper `cell()` throws, as it does for any missing
  cell.
- **D7. The scroll position is stored where `scrollTop` is.** `onScroll` also stores
  `host.scrollLeft` in pixels; it is reached from `(scroll)`, from `measure()` and from
  `RowMeasure`'s `scrolled`, as for `scrollTop`. A computed gives the distance from
  the start in rem: `|scrollLeft| / rootFontSize`. In RTL `scrollLeft` is 0 at the start and
  negative towards the end, so its absolute value is that distance in both directions; a change
  of root font size with no scroll gives the right value. A vertical scroll does not change the
  window's inputs, and the window is compared by `{first, end}`, so a scroll that keeps them
  emits no new `columns()`.

- **D8. A non-wrapped cell does not set a content-sized row's height.** In a content-sized row
  (#268, D6) only wrapped cells and `rowMinHeight` set the row's height. A data cell without
  `wrap` (`:host(.content-rows) .sizer > .row .cell:not(.wrap)`) gets `contain: size` and
  a `contain-intrinsic-block-size` of one line of text (`tokens.$line-height`; with the cell's
  `padding-block` of `:host(.variable-rows)` it is the density's row height less the bottom
  border), and keeps `overflow: hidden`:
  - its content no longer adds to the row's height, but the cell still stretches to the row
    (a flex item with an auto block size), so a stuck cell's background, the pin edge, the
    focus ring and the click target cover the whole row;
  - its inline size already comes from the `flex`, `min-width` and `max-width` bindings, not
    from its content, so containment does not change it;
  - no element is added; the fit (`measureFit`) measures the text with a `Range`, which
    containment does not affect.

  Without the containment, a taller app template would change its row's height as it is
  windowed in and out, and the anchor correction (#268, D6 and D8) would move rows during a
  sideways scroll. A `max-block-size` is not used: it would cap the stretch too.
  This changes the #268 contract for app templates: today a non-wrapped cell taller
  than one line grows its row. The TSDoc of `wrap` and `cell` says so, and the PR 3
  description lists it as a behaviour change. An app that needs a taller cell sets `wrap`, which
  keeps the column (D4).

## Critical User Journeys (CUJs)

### CUJ 1: Scroll a wide grid sideways (PR 3)

A planner opens a grid of 60 members × 62 day columns at 1280 px, with the member's name pinned
at the start. They scroll sideways with a trackpad: the days slide under the stuck names with
no blank band, and scrolling down meets the vertical-scroll target of the Goals.

### CUJ 2: Move with the keyboard past the window (PR 3)

A keyboard user is on the first day of a row and presses End, then Home, then holds Right
Arrow. Each key focuses the target cell and reveals it; a screen reader announces the cell
with its column header and its column number out of 63.

### CUJ 3: Edit a cell, then scroll away and back (PR 3)

A user opens a cell's widget (interaction mode), scrolls sideways to read another column and
scrolls back. The widget keeps its state, since its column is kept (D4).

### CUJ 4: Fit a wide group (PR 3)

A user opens the menu of a "Week 3" group whose seven days are only half in view and picks
Fit to content. Every day of the group gets the width that shows its header and its cells in
the rendered rows, those out of view included (D4). As today, rows not rendered are not
measured.

## Technical Plan (Architecture)

### 1. `columnRange` (`core/logic/column-range.ts`, PR 1)

```ts
export interface ColumnRangeInput {
  /** `solvedWidths`, rem, by position. */
  readonly widths: readonly number[];
  /** How many shown columns stick at the start, and at the end. */
  readonly stuckStart: number;
  readonly stuckEnd: number;
  /** Distance scrolled from the start, rem (D7). */
  readonly scroll: number;
  /** Content width less the stuck widths, rem. */
  readonly band: number;
  /** Distance rendered past each side of the band, rem. */
  readonly overscan: number;
}

/** The scrolling columns to render, as positions among all shown columns (D3). */
export function columnRange(input: ColumnRangeInput): VisibleRange;
```

It takes the scrolling run `widths.slice(stuckStart, widths.length − stuckEnd)` and builds its
`runningOffsets`. It clamps `scroll` to `[0, max(0, total − band)]`. `first` is the column that
holds `max(0, scroll − overscan)` (`rowAt`); `end` is the first column whose offset is at or
past `scroll + band + overscan`: `firstAtOrPast(offsets, first, limit)`, the search
`offsetRange` and `pageUpTarget` use today as the private `firstRowFrom`, exported under the new
name with `first` as its `start`; it returns the run's length when no column qualifies. The
result is shifted by `stuckStart`. A band of 0 or
less, or no scrolling column, gives `{first: stuckStart, end: stuckStart}`. `offsetRange` does
not change.

`row-offsets.ts` gains a header note that its offsets serve rows and columns alike, and the
JSDoc of `VisibleRange` (`core/logic/visible-range.ts`) says the same. Apart from exporting
`firstRowFrom` as `firstAtOrPast`, names and behaviour do not change.

### 2. `bodyColumns` (`core/logic/body-columns.ts`, PR 1)

```ts
export type BodyColumn =
  | { readonly kind: 'cell'; readonly key: string; readonly position: number }
  | { readonly kind: 'gap'; readonly key: string; readonly width: number };

/** The cells and gaps of a data row, in display order (D5). */
export function bodyColumns(
  ids: readonly string[],      // column id by position
  widths: readonly number[],   // rem, by position
  range: VisibleRange,
  kept: ReadonlySet<string>,   // column ids (D4)
): readonly BodyColumn[];
```

A position is rendered when it is in `range` or its id is in `kept`. Each run of positions not
rendered that ends before a rendered one becomes one gap of their summed width; a trailing run gives
no gap, and neither does a run of summed width 0. Keys: `col:<id>` for a cell, `gap:<id>` for a gap,
with the id of the cell that follows it (D5). A kept id that is not shown is ignored.

### 3. `ColumnWindow` (`grid/column-window.ts`, PR 3)

```ts
// ActiveCell: core/logic/grid-navigation.ts; PinLayout: core/logic/pin-layout.ts;
// WjGridResolvedColumn: core/logic/resolve-column.ts; BodyColumn: core/logic/body-columns.ts.
export interface ColumnWindowInputs<T> {
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly solvedWidths: Signal<readonly number[]>;
  readonly pinLayout: Signal<PinLayout>;
  readonly contentWidthRem: Signal<number>;     // Infinity until measured
  readonly scroll: Signal<number>;              // rem from the start (D7)
  readonly active: Signal<ActiveCell | null>;
  readonly fitSubject: Signal<readonly string[]>; // column ids
}

export class ColumnWindow<T> {
  constructor(inputs: ColumnWindowInputs<T>);
  /** What a data row renders, compared with `sameBodyColumns`. */
  readonly columns: Signal<readonly BodyColumn[]>;
}
```

Inside, three private computeds, so a scroll rebuilds only what depends on it:

- **the run** (`{ stuckStart: number; stuckEnd: number; band: number }`, compared field by
  field): `stuckStart` and `stuckEnd`, counted over the shown ids as the columns whose id
  is in `pinLayout().side` with side `start` or `end` (a paused side is absent from it), and
  the band, `contentWidthRem − pinLayout().start − pinLayout().end`; it does not read the
  scroll;
- **the range:** `columnRange` from the run, `solvedWidths`, the scroll and `OVERSCAN_REM`,
  compared by `{first, end}`; every column (`{0, n}`) while `contentWidthRem` is not finite;
- **the kept ids:** a `ReadonlySet<string>`, compared as a set: the stuck ids; the active id,
  `active?.kind === 'cell' ? [active.columnId] : []`; the ids whose `column.source.wrap` is set;
  the ids whose `column.rowHeader` is set; and the fit subject ids (D4).

`columns` is `bodyColumns` over the three, compared with `sameBodyColumns`, exported from
`core/logic/body-columns.ts` and tested in PR 1: two lists are the same when every entry has
the same kind and key, and the same position (a cell) or width (a gap), since a gap whose width
changes must re-render:

```ts
export function sameBodyColumns(a: readonly BodyColumn[], b: readonly BodyColumn[]): boolean;
```

Its PR 1 cases are in the Verification Plan. `OVERSCAN_REM` is an exported
constant of `grid/column-window.ts`, internal to the library (not in the public API), so the
specs can read it.

Wiring in `WjGrid`, as a `protected readonly columnWindow` field:

- `resolved`, `solvedWidths` and `pinLayout` are the `columnModel` signals of the same name;
  `active` is `focus.active`.

- `contentWidthRem` is `columnModel.contentWidthRem` (not `WjGrid`'s private `contentWidth`,
  which is in px and 0 until measured).
- `scroll`: `WjGrid` adds `scrollLeft = signal(0)`, declared next to `scrollTop` and written in
  `onScroll` (D7), and passes
  `computed(() => Math.abs(scrollLeft()) / rootFontSize())`.
- `fitSubject`: `ColumnResizing.fitSubjectIds()` merged with `HeaderMenuState.menuColumnIds()`.
  - `ColumnResizing.fitSubjectIds` is a new public computed:
    `computed(() => (drag.subject() ?? mode.subject())?.children.map((c) => c.id) ?? [])`. It
    must fall back to the mode: at dblclick time the press is over and only the mode holds the
    subject (D4). A subject holds only resizable children; only they are fitted, so that is enough.
  - `HeaderMenuState.menuColumnIds` is a new public computed: `[]` with no menu open,
    `[columnId]` for a column target, and for a group target
    `menuFragmentOf(target.key, columnModel.headerPlan(), columnModel.resolved())?.columns.map((c) => c.id) ?? []`
    (`features/header-menu/menu-fragment.ts`): every column the fragment spans, a superset of
    the resizable ones, harmless since the extra columns are only kept, not fitted.
  - Both are feature members the grid layer reads, so no contract in `core/contracts/` is
    needed (#402).
- **Construction order:** built in `WjGrid` after `HeaderMenuState` (the last owner it reads)
  and before `GridView`. It writes nothing; `WjGrid` is the only writer of `scrollLeft`, as it is
  of `scrollTop`.
- **Focus:** the `afterRenderEffect` that runs `focus.sync()` does not read
  `columnWindow.columns()`: the active column is kept (D4), so a window change never removes or
  adds the active cell, and the effect already runs on the changes that do (`resolved()`,
  `rendered()`, `state()`).
- **`GridView`:** unchanged. The template reads `columnWindow.columns()` as it reads
  `columnModel.resolved()` today.

### 4. Data rows (`grid/wj-grid.html`, `grid/wj-grid.scss`, PR 3)

The data row's `@for (column of columnModel.resolved(); track column.id)` becomes:

```html
@for (item of columnWindow.columns(); track item.key) {
  @if (item.kind === 'cell') {
    @let column = columnModel.resolved()[item.position];
    @let layout = columnModel.layout().get(column.id)!;
    <!-- the cell as today, with item.position where $index was (D6):
         [attr.data-col]="item.position"
         [attr.aria-colindex]="item.position + 1"
         [tabindex]="tabIndexOf(entry.index + 1, item.position)"
         (entry is the item of the outer row @for) -->
  } @else {
    <!-- a gap (D5) -->
    <div class="gap" aria-hidden="true" [style.flex-basis.rem]="item.width"></div>
  }
}
```

`.gap` sets `flex: 0 0 auto` in `wj-grid.scss`, so the template binds only the width, as the
cells' `layout` bindings do. The gap has no
`data-wj-grid-cell`, role, border or background: the row's background and bottom border show
through, as in a row today, and forced colours paint nothing in it. The header rows do not
change (D1).

### 5. Fit (`features/resizing/`, PR 3)

`fitWidths` and its callers do not change: the subject's cells are rendered when they run (D4).
`ColumnResizing` gains `fitSubjectIds` (§ 3).

If a column of the subject is still not rendered when the fit runs (a dblclick with no
accepted press, which `HandleDrag.accepts()` refuses, for example a non-primary button, or
synthetic events in one task),
its fit measures the header alone, as it measures nothing of rows not rendered today. No spec
relies on this.

### 6. Inputs and API (PR 3)

- No new input or option. The TSDoc of `WjGridColumn.wrap` (`core/model/wj-grid-column.ts`)
  gains two sentences: a wrapped column is rendered in every row, so many wrapped columns reduce
  the gain of column virtualisation; in a content-sized row, only wrapped cells set the row's
  height, and a cell without `wrap` does not grow its row (D8). The TSDoc of `cell` points to it.
- No change to `WjGridApi` or `WjGridState`.

### 7. Interaction with other features (PR 3)

- **Keyboard (#258):** navigation works on positions, not on the DOM, and the target column is
  kept as soon as it is active (D4); `scrollIntoView` reveals it, and the scroll moves the
  window. Home, End, Ctrl+Home and Ctrl+End work the same way. `GridFocus.openActiveCell` today
  falls back to the focused cell when `cellAt(active)` finds nothing; with windowing that would
  open a cell of another column when Enter or F2 follows a jump before a render. It now ignores
  the key when `cellAt(active)` finds nothing; the user presses it again after the render.
- **Pinning (#263):** stuck cells are kept; a paused side scrolls with the other columns and
  is windowed with them. `scroll-padding-inline` keeps a revealed cell out from under the stuck
  ones, as today.
- **Groups (#264):** group rows are header rows (D1).
- **Resizing (#261, #448):** a drag changes `solvedWidths`, so the offsets and the window
  follow on the next render. Resize mode's own sideways scroll (when a column grows past the
  edge) moves the window as any scroll does. Fit: D4 and § 5.
- **Moving (#262, #447):** the drop line reads the header cells, which are all rendered (D1);
  the drag's edge scroll moves the window. Kept ids follow the moved columns (D4).
- **Row height (#268):** wrapped columns are kept (D4); given and fixed rows do not depend on
  the columns. `growWithRows` has no vertical virtualisation but keeps the horizontal scroll
  inside the grid, so its columns are windowed.
- **Tooltip and header menu:** a pointer tooltip opens on a hovered cell, which is rendered,
  and closes on scroll; a focus tooltip follows the active cell, which is kept (D4). The menu's
  anchor is a header cell (D1).
- **Phone layout (#259):** `hideBelow` changes which columns are shown and shifts positions;
  kept columns are id-keyed, so the window and the kept set follow (D4).

### 8. Measures (PR 2)

`GridMeasure` gains the horizontal scroll, the band coverage and the cell count: see the
Detailed Implementation Plan, PR 2.

## Risks

- **Horizontal scrolling may get slower.** Today it moves pixels already laid out. With windowing,
  each column boundary crossed creates and destroys a cell in each rendered row, runs one `@for`
  diff per row and fires `GridFocus`'s MutationObserver, whose `parkWidgets` queries the whole host.
  PR 3 profiles change-detection time per scroll event and the observer's time per step with the
  browser's performance panel, before and after, and reports them in its description (the measure
  has no tool for them). PR 3 scopes `parkWidgets` to the added nodes (`core/logic/grid-widgets.ts`,
  `features/focus/grid-focus.ts`) as part of its plan. Each added element is tested with the
  existing `UNPARKED` selector, both itself (`matches`) and its subtree (`querySelectorAll`).
  `UNPARKED` matches only a strict descendant of a cell, as it does today, so a cell added whole
  parks only its widgets and keeps its own `tabindex`, and a widget added alone into a rendered cell
  is parked too. An open cell re-added by `@for` keeps its widgets usable: they still carry
  `data-wj-grid-tabindex`, so they are not parked again. This removes the cost of the observer that
  the windowing itself adds, so the comparison measures the windowing. If the cap of the Goals is
  still missed, the fallback is a native passive scroll listener writing only signals
  (`grid/wj-grid.ts`); it also cuts the cost of vertical scroll, so its gain is measured apart from
  the windowing's. Past the cap after the fallback, the decision rule (Goals) applies.
- **A fling may show a blank band for a frame.** The window moves on the scroll event, and the
  new cells render on the next change detection, which the zoneless scheduler may run a frame
  later: the overscan, not the scheduling, must cover that frame. A fast trackpad fling across
  many columns can outrun it. The band-coverage measure checks 50 and 200 px per frame; only
  50 px per frame must have no uncovered frame. Accepted for flings: rows have the same limit.
- **Cell templates are created and destroyed while scrolling sideways**, as they are today while
  scrolling down. A template that keeps state of its own loses it out of the window, except in
  the active column (D4). Accepted: rows have the same rule today.
- **An app template taller than one line in a non-wrapped column** no longer grows a
  content-sized row and is cut at the row's height (D8), where today it grows its row. Accepted: the
  PR 3 description and the TSDoc name the change, and `wrap` keeps the old behaviour for such a
  column.
- **A screen reader's browse mode reads only the rendered cells of a row.** The grid is used in
  focus mode, where the arrow keys move the active cell (D6). Accepted: rows have the same
  limit today.
- **Many wrapped columns** reduce the gain (D4). Accepted: the alternative is wrong row heights.
- **A fit subject of many columns** (a group fragment of dozens of columns) renders them all
  while its menu or resize mode is open. Accepted: it lasts only while the menu or the mode is
  open, and is limited to one group fragment.
- **Sub-pixel rounding.** One gap is rounded once where the cells it replaces would be rounded
  each. `cellOffsets` checks header and cell alignment at 100 %, 125 % and 150 % zoom, within
  1 device pixel.
- **Existing specs that look cells up by position** in a host narrower than their columns will
  find fewer cells. PR 3 audits them (Detailed Implementation Plan).
- **No security impact:** no new input, and no data or DOM from outside the grid.

## Alternatives Considered

- **Window the header rows too.** Fewer cells in the header. Rejected by author: the header
  block would change height while scrolling sideways (#268, D10), and the drop line, the group
  cells and the menu anchor would need offsets of their own (D1), for one row of cells.
- **A leading and a trailing padding instead of gaps.** One element fewer in most rows.
  Rejected by author: kept columns out of the window (the active one, wrapped ones) break the
  single run, so they need gaps anyway; one rule is simpler to read and test.
- **Cells placed with `transform` or `position: absolute`.** No gaps at all. Rejected by author:
  stuck cells rely on the row's flex flow for their sticky insets, and wrapped cells for the
  row's height.
- **A margin on the cell after a run instead of a gap element.** Rejected by author: a margin
  on a sticky cell takes part in its sticky position, and a cell's own margin would be one
  more binding on every cell.
- **`content-visibility: auto` on the cells.** No code in the grid. Rejected by author: it skips
  paint and layout only; the cost here is creating and checking the cells.
- **Virtualise only above a column count.** Rejected by author: it adds a second rendering path
  to test, and the window of a grid that fits is all its columns anyway (D2). It is the first
  candidate of the decision rule (Goals) if the design must be revised.
- **A fit that holds its columns, then measures after the next render.** Rejected by author: an
  asynchronous fit needs a contract, a release on every exit, a rule for two fits at once and a
  guard against a mode that ended in between. Keeping the fit subject (D4) renders the same
  columns earlier and leaves the fit synchronous.
- **A synchronous render before a fit** (a port member calling `detectChanges()` when a subject
  cell is missing). It would turn D4's timing argument into a guarantee. Rejected by author: a
  forced render inside an event handler is a second render path, and the fit subject is
  already rendered for every human sequence of events (D4).
- **Gap keys from the column before the gap** (or a fixed key for the gap before the window).
  It would keep the gap before the window across one-column steps instead of replacing it.
  Rejected by author for now: the gap is one empty element per row; PR 3's profile shows
  whether replacing it costs anything, and the key rule is private to `bodyColumns`.
- **An overscan counted in columns.** Rejected by author: with mixed widths, two columns may be
  4 rem or 60 rem; a distance covers the same scroll whatever the widths.

## Detailed Implementation Plan

Paths are relative to `client/projects/wj-grid/src/` unless they start with `client/`. Each
path is marked **(new)** or **(change)**.

### PR 1: pure logic

- (new) `core/logic/column-range.ts`, `core/logic/column-range.spec.ts`.
- (new) `core/logic/body-columns.ts` (`bodyColumns`, `sameBodyColumns`),
  `core/logic/body-columns.spec.ts`.
- (change) `core/logic/row-offsets.ts`: `firstRowFrom` exported as `firstAtOrPast`; wording for
  any item (§ 1). (change) `core/logic/visible-range.ts`: JSDoc.
- Quality bars: specs only; nothing renders differently.

### PR 2: measures and baseline

- (change) `client/projects/rota/src/app/dev/patterns/grid-measure.ts` and its spec:
  - `scrollFrames(el: HTMLElement, options: ScrollOptions = {})`, with
    `interface ScrollOptions { axis?: 'block' | 'inline'; step?: number; durationMs?: number }`,
    default `{axis: 'block', step: 50, durationMs: 4000}`. Its only caller (`patterns.ts`)
    passes no second argument, so it stays compatible. The inline axis scrolls back and forth
    between 0 and `scrollWidth − clientWidth`, signed negative in RTL;
  - `bandCoverage(el: HTMLElement, options: ScrollOptions = {}): Promise<number>`: the same
    scroll on the inline axis; each frame it samples with `elementFromPoint` at the band's two
    inner edges, 1 px inside the band (from the stuck cells of the leaf header row, or the
    host's client box with no stuck side, avoiding the scrollbars), at two heights: just below
    the header block and just above the horizontal scrollbar. A point is covered when
    `closest('[data-wj-grid-cell]')` finds a cell. Returns the number of frames with an
    uncovered point;
  - `dataCellCount(el: HTMLElement): number`: the `[data-wj-grid-cell]` elements in data rows;
  - `cellOffsets` takes the leaf header row (`.header:not(.group-row)`, as `leafHeaderRow`
    in `grid/testing/grid-dom.ts`) and matches its cells to the first data row's by `data-col`,
    skipping data cells not rendered; the first data row is the first `[role=row]` after the
    header rows, not `[aria-rowindex="2"]`. A header or data row with no cell is an error, not
    a gap of 0; `grid-measure.spec.ts` follows;
  - a new `MeasureSizing` value `'wide'`, in its own branch of `generate`: column `j` is
    `6 + (j % 7)` rem wide, with no `hideBelow` and no `wrap`; every column is `sortable` and
    only `c0` is `resizable`, as in the other sizings; `c0` is pinned at the start, `c99` at
    the end, and `c1` is a row-header column. Wrapping is measured by the existing
    `'wrapped'` set (Goals).
- (change) `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html` and the
  transloco files (en, it):
  - `measureSizings` gains `'wide'`, labelled `patterns.gridMeasure.sizings.wide`;
    `measureData` generates 50 000 rows × 100 columns for it (a
    `Partial<Record<MeasureSizing, number>>` of `{ flexible: 8, wide: 100 }` gives the column
    count, 30 for the others), cached as the other sizings;
  - one button, "Measure sideways" (`patterns.gridMeasure.sideways`), runs
    `runSidewaysMeasure()`: it sets the current sizing's columns and rows and awaits
    `afterNextRender`, as `runAlignmentMeasure` does, then runs the inline scroll at 50 then
    200 px per frame, the band coverage at 50 then 200 px per frame, and the cell count, and
    sets `sidewaysResult`, a signal shown with `patterns.gridMeasure.sidewaysResult` (params
    `p95At50`, `droppedAt50`, `p95At200`, `droppedAt200`, `uncoveredAt50`, `uncoveredAt200`,
    `cells`), as the existing measures do;
  - each button runs once, as today; the PR author runs each measure 5 times and the tables
    hold the medians. The width is the browser window's, set to 1280 px as for #258.
- (change) `client/projects/rota/src/app/dev/patterns/README.md`: the `GridMeasure` members
  (`scrollFrames` options, `bandCoverage`, `dataCellCount`, `cellOffsets` by `data-col`) and the
  `'wide'` sizing.
- The PR description: the baseline table on `develop` (Verification Plan, Performance).

### PR 3: windowed data rows

- (new) `grid/column-window.ts` (with `OVERSCAN_REM`, exported inside the library),
  `grid/column-window.spec.ts` (through a host component), and
  `grid/wj-grid-column-window.spec.ts` (Behaviour specs).
- (change) `grid/wj-grid.ts`: `scrollLeft` stored in `onScroll` (D7); `ColumnWindow` built
  after `HeaderMenuState` (§ 3).
- (change) `grid/wj-grid.html` and `grid/wj-grid.scss`: the data rows and `.gap` (§ 4); the
  size containment of non-wrapped cells in content-sized rows (D8).
- (change) `features/focus/grid-focus.ts`: `openActiveCell` ignores Enter and F2 when
  `cellAt(active)` finds nothing (§ 7); `parkWidgets` scoped to the added nodes, with (change)
  `core/logic/grid-widgets.ts` (Risks): `parkWidgets(root: Element)` also tests `root` itself;
  `observeWidgets` keeps its first `parkWidgets(host)` for the first render and then calls
  `parkWidgets(node)` for each `Element` in each record's `addedNodes` (Text and Comment nodes, such
  as Angular's anchors, are skipped; `Element`, not `HTMLElement`, since `a[href]` also matches an
  SVG link). (change) `core/logic/grid-widgets.spec.ts`. Specs: Verification Plan, "Widgets".
- (change) `features/resizing/column-resizing.ts`: `fitSubjectIds`;
  `features/resizing/README.md`: the fit relies on its subject being kept.
- (change) `features/header-menu/header-menu-state.ts`: `menuColumnIds` (§ 3);
  `features/header-menu/README.md`: its signal list.
- (change) `features/focus/README.md`: the active column is kept (D4); the Enter and F2 rule.
- (change) `core/model/wj-grid-column.ts`: TSDoc of `wrap` and `cell` (§ 6, D8).
- (change) `grid/testing/grid-dom.ts`, next to `cell()` (which throws on a miss), as the
  existing `findItem` and `item` pair:
  - `findCell(ariaRowIndex: number, column: number): HTMLElement | undefined`;
  - `dataCells(ariaRowIndex: number): HTMLElement[]`, the row's cells in DOM order;
  - `scrollInline(distancePx: number): Promise<void>`: sets `scrollLeft` (negated in RTL),
    dispatches `scroll` and awaits `settle()`.
- Existing specs: the hosts whose scrolling columns go past the band plus `OVERSCAN_REM` at
  their scroll position were audited for this design. None looks up a data cell outside the
  window: `wj-grid-focus.spec.ts` (311–334) reads only `active()`, the wide host of
  `wj-grid-resizing.spec.ts` (1026) asserts only `scrollWidth`, its case at 1007 and the
  width-30 hosts of `wj-grid-pinning.spec.ts` (233, 382) assert only header cells, and the
  hosts of `wj-grid-dragging.spec.ts` (465, 640, 691) have 4 columns within the band plus
  `OVERSCAN_REM` at every scroll position, and they read header cells only. PR 3 runs
  the audit again with the final `OVERSCAN_REM` and fixes any new case with a wider host or
  `findCell`.
- (change, only if the cap is still missed) the passive scroll listener in `grid/wj-grid.ts`
  (Risks).
- (change) `README.md`: `ColumnWindow` in the ownership table; the stale `menuColumn` row
  renamed to `menuTarget`; `onGroupHandleDblClick` added to the Event flows; the construction
  order and the forward dependencies; the Render and Scroll flows (`scrollLeft`, the window);
  step 1's host measures; invariants: a data row's width comes from the table, its cells may be
  a subset of the shown columns, `data-col` is the column's position and not its DOM index, the
  kept columns
  and why.
- (change) `grid/README.md` and the API report
  (`client/projects/wj-grid/etc/wj-grid.api.md`), if the public TSDoc changes them.
- Specs (Verification Plan), performance table against PR 2, quality-bar checklist and the D8
  behaviour change in the PR description.

Every PR updates `README.md`, `grid/README.md`, the API report and
`client/projects/rota/src/app/dev/patterns/README.md` where its change touches them.

## Verification Plan

### `columnRange` cases (PR 1)

Ten columns of 8 rem (total 80) unless stated, band 40, overscan 16.

| Case | Input | Expected |
| :--- | :--- | :--- |
| Start | scroll 0 | `{0, 7}`: meets [0, 56) |
| Middle | scroll 20 | `{0, 10}`: meets [4, 76) |
| Clamped | scroll 70 (past `80 − 40`) | `{3, 10}`: scroll 40, meets [24, 96) |
| No overscan | scroll 20, overscan 0 | `{2, 8}`: column 7 (56–64) meets [20, 60) |
| Edge | scroll 16, overscan 0 | `{2, 7}`: column 7 starts at 56 = end, left out |
| Stuck | stuck start 2, stuck end 1, scroll 0, overscan 0, band 40 | `{2, 7}`: run of 7, shifted by 2, no stuck position |
| Mixed widths | widths 4, 30, 6, 8, 8, scroll 10, band 10, overscan 0 | `{1, 2}`: column 1 (4–34) holds the scroll and the band |
| Wide band | scroll 0, band 100 | `{0, 10}` |
| No band | scroll 0, band 0 | `{0, 0}`: without the special case it would be `{0, 2}` |
| All stuck | scroll 0, stuck start 10 | `{10, 10}` |
| No column | scroll 0, widths empty | `{0, 0}` |
| Zero width | widths 8, 8, 0, 8, scroll 0, band 16, overscan 0 | `{0, 2}`: column 2 starts at 16 = end, left out |

### `bodyColumns` cases (PR 1)

Ten columns of 8 rem, ids `a` to `j`.

| Case | Range, kept | Expected |
| :--- | :--- | :--- |
| Window only | `{3, 7}`, none | gap 24 (`gap:d`), cells `d` to `g`; no trailing gap |
| Kept at both ends | `{3, 7}`, `a`, `j` | cell `a`, gap 16 (`gap:d`), cells `d` to `g`, gap 16 (`gap:j`), cell `j` |
| Kept inside | `{3, 7}`, `e` | as "window only" |
| Adjacent | `{0, 3}`, `d` | cells `a` to `d`, no gap of 0 |
| Kept not shown | `{0, 10}`, `z` | cells `a` to `j` |
| Zero-width run | `c` 0 rem wide, `{3, 7}`, `b` | gap 8 (`gap:b`), cell `b`, no gap of 0 for `c`, cells `d` to `g` |
| Moving keys | `{3, 7}` then `{4, 8}`, `a` | cell `a`, then `gap:d` (16) becomes `gap:e` (24); cells `e` to `g` keep their keys and order |
| Leading gap removed | `{1, 5}` then `{0, 4}`, `g` | first `gap:b` (8), cells `b` to `e`, `gap:g` (8), cell `g`; then cells `a` to `d`, `gap:g` (16), cell `g`: the cells shared by both lists keep their order |

### `sameBodyColumns` cases (PR 1)

| Case | Lists | Expected |
| :--- | :--- | :--- |
| Equal | the same entries | true |
| Gap width | the same keys, one gap's width changed | false |
| Cell position | the same keys, one cell's position changed | false |

### Behaviour specs (PR 3)

In (new) `grid/wj-grid-column-window.spec.ts`, next to the other `wj-grid-*.spec.ts` files.
Prefixed with the decision or CUJ they cover, in that order, then the feature interactions.

- **D1:** with 100 columns of 8 rem, no pin and a band in (72, 80] rem (the host's width set in
  the spec, which first asserts `clientWidth / rem` is in that range), the header row has 100
  cells; a data row has the `ceil((band + OVERSCAN_REM) / 8)` cells of the window at scroll 0
  (12 for any band in that range with the starting `OVERSCAN_REM` of 16) and no gap,
  since no gap trails; `aria-colcount` is 100.
- **D2:** with every column fitting, the row has no gap and the same cells as before PR 3.
- **D3:** with `contentWidthRem` not finite, every column renders.
- **D4:**
  - a column pinned at the start, and one at the end, stay rendered after a scroll to the end
    and back;
  - a leaf-header active cell keeps its column: after a scroll that takes it out of the window,
    Down lands on a rendered, focused data cell;
  - a data active cell keeps its column after a sideways scroll, and the same element stays
    `document.activeElement`;
  - a group active cell keeps no column;
  - after a `hideBelow` change that shifts positions, the kept columns are the same ids;
  - a row-header column out of the window stays rendered with the scroll at the end, with
    `role="rowheader"`.
- **D5:**
  - a gap has `aria-hidden`, no `data-wj-grid-cell`, and the summed width;
  - `host.scrollWidth` is `max(clientWidth, Σ solvedWidths × rootFontSize)` within 1 px, with
    and without a stuck end column;
  - the sum of a data row's children's `offsetWidth` up to its last cell equals the sum of the
    rendered positions' and gaps' `solvedWidths` × root font size, within 1 px;
  - at mid-scroll, the stuck end cell's x position equals its header cell's;
  - a one-column scroll that removes a cell at the start of the window and adds one at its end,
    with the kept active cell in between, keeps the same `document.activeElement` element and
    the same element for every cell both lists share;
  - a scroll that removes the gap before the window, and one that adds it back, keep the same
    `document.activeElement` and the same open widget.
- **D6:** each data cell's `aria-colindex` is its position plus 1, rising in DOM order; after
  the window moves, `tabindex=0` is on the active cell only.
- **D7:** in RTL, a scroll to the end (negative `scrollLeft`) and one to the middle render the
  right columns; a root font size change with no scroll keeps the right window. In
  `column-window.spec.ts`, counting the emissions of an effect on `columns()`: a horizontal
  scroll that keeps `{first, end}` emits nothing new. At grid level, a vertical scroll
  re-creates no data cell of a row that stays rendered (same element identity).
- **D8:** in a content-sized row, a non-wrapped cell whose template is two lines tall does
  not grow the row, and the row's height is the same with its column in and out of the window.
  Next to a two-line wrapped cell, a stuck non-wrapped cell is as tall as its row; in a row
  taller than one line through `rowMinHeight`, the same holds. A click on the lower half of a
  non-wrapped cell in a tall row makes it the active cell. A fit of a non-wrapped column gives
  the same width as without containment.
- **CUJ 1:** covered by the band-coverage and vertical-scroll numbers (Performance).
- **CUJ 2:** Right Arrow from the last column of the window focuses the next column's cell and
  scrolls it into view; End then Home do the same at both ends; Ctrl+End reaches the last cell;
  End then Enter in one task opens no widget of the old column, and Enter after a render opens
  the end cell's widget.
- **CUJ 3:** an open cell keeps its widget, and focus, after a scroll that takes its column out
  of the window; after a host `order` change that moves its column while it is scrolled away,
  the same element is `document.activeElement` and the widget keeps its value.
- **CUJ 4:** Fit on a group with columns out of the window writes each column's fit width:
  from the menu; from resize mode's End, with a render (`settle()`) between Ctrl+Enter and End;
  from a double-click on the group's handle, with a render between the two clicks.
- **Pinning:** a paused pin side is windowed with the scrolling columns.
- **Resizing:** a drag that widens a column moves the window on the next render.
- **Moving:** the drop line and the edge scroll work on a windowed grid.
- **Tooltip and menu:** a focus tooltip follows the active cell while scrolling sideways; the
  header menu of a column in the window opens.
- **Widgets (Risks):** in `core/logic/grid-widgets.spec.ts`, a root that is a widget inside a
  cell is parked; a root that is a cell keeps its own `tabindex` and gets no mark while its
  widgets are parked; a parked root is not parked again. At grid level, a cell scrolled into the
  window keeps the `tabindex` of `tabIndexOf` and gets no `data-wj-grid-tabindex` (the single
  Tab stop is the D6 spec); a widget inserted into a rendered cell is parked.
- **Row height (#268):** a wrapped column out of the window is rendered, and its row's measured
  height is the same as with the column in view; a non-wrapped built-in cell does not grow a
  content-sized row.
- **`growWithRows`:** its data rows are windowed.

### Manual checks

- Quality bars at 360, 840 and 1280 px: keyboard only; screen reader (NVDA with Firefox and
  Chrome, JAWS with Chrome: column numbers announced out of the total, and the row header
  announced with the scroll at the end); light, dark and forced
  colours (the gaps paint nothing); 200 % font size; English and Italian switched at runtime;
  RTL.
- The alignment of each header with its data cells while scrolling sideways (`cellOffsets`) at
  100 %, 125 % and 150 % zoom.

### Performance (PR 2 baseline, PR 3 comparison)

On the wide-grid demo (`'wide'`: 50 000 rows, 100 columns, 1280 px), same machine and display:
first paint; vertical scroll at 50 px per frame; horizontal scroll at 50 and 200 px per frame (mean,
p95, max, dropped frames); band coverage at 50 and 200 px per frame; data cells in the DOM;
PR 3 adds the profiled change-detection time per scroll event and MutationObserver time per
step (Risks), and runs the 30-column `'fixed'` and `'wrapped'` sets and the 8-column flexible
set of #258 against `develop`. Each number is the median of 5 runs; the decision rule (Goals)
applies.
