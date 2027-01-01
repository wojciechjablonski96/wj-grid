# grid

## Overview

The top layer of `@wojciechjablonski/grid-angular` (ADR-0007): the `WjGrid` component (`wj-grid.ts`,
`.html`, `.scss`), which builds every owner in dependency order and hands each feature its
port, `GridView` (`grid-view.ts`: what the template renders, and `pageTarget`), `LateBound`
(`late-bound.ts`: the holders of `MenuStatus`, `ViewMetrics` and `HeaderTexts`, built after their readers),
`GridState` (`grid-state.ts`: the twelve models as one `WjGridState`, restored and emitted, #266),
`ClickGate`
(`click-gate.ts`: whether the click that ends a press may sort), `GestureList` (`gestures.ts`:
which gesture owner runs, and the one exit), `KeyRouter` (`key-router.ts`: where a key goes),
`ColumnModel` (`column-model.ts`: the columns as shown, and the only writer of the five
column models), `ColumnArrangement` (`column-arrangement.ts`: the order of the columns and the
move preview, built and forwarded by `ColumnModel`), `column-layout.ts` (where the columns sit), `RowModel` (`row-model.ts`: the rows as
shown, cut to a bound paginator's range, and the sort state), `GridPager` (`grid-pager.ts`: the
`PagerPort` the grid registers, one bound paginator at a time, #269), `GridSortControl`
(`grid-sort-control.ts`: the `SortControlPort` the grid registers, covered by
`sort-control.spec.ts`, #606), `GridPanel` (`grid-panel.ts`: the `PanelPort` the grid registers,
covered by `side-panel.spec.ts`, #292), `GridStatus` (`grid-status.ts`: the `StatusPort` the grid registers,
covered by `status-bar.spec.ts`, #292), `FindPlaces` (`find-places.ts`: the `FindPort` the grid registers, tested by
`find-places.spec.ts`; the marks are in `wj-grid-find-marks.scss`, #882), `NotePlaces`
(`note-places.ts`: the `NotesPort` the grid registers, and the menu of a cell and Shift+F2 passed on to the component
that took it, tested by `note-places.spec.ts` and the four `cell-notes*.spec.ts`; the look of the marks is that component's, #892), `CalculatedPlaces`
(`calculated-places.ts`: the `CalculatedColumnsPort` the grid registers, the columns the component made, and its items in the menu of a header,
tested by `calculated-places.spec.ts`, `calculated-columns.spec.ts` and `calculated-writing.spec.ts`, #886), `FormulaPlaces`
(`formula-places.ts`: the `CellFormulasPort` the grid registers, the columns with results and the addresses that the row numbers show,
tested by `formulas.spec.ts`, `formula-parts.spec.ts`, `formula-addresses.spec.ts`, `formula-copying.spec.ts` and `formula-field.spec.ts`; `component-warnings.ts` says in dev mode that this component, or the one of a pivot, is missing, #887), `PivotPlaces`
(`pivot-places.ts`: the `PivotPort` the grid registers, and the pivot that is shown, tested by `pivot-places.spec.ts` and the `grid-pivot*.spec.ts`: `-off` what a pivot turns off, `-files` what is copied, written and printed, `-cards` its cards, #888), `GridChart`
(`grid-chart.ts`: the `ChartPort` the grid registers, with `chart-reads.ts`, what a chart reads of the rows and columns, tested by `grid-chart.spec.ts`, #891), `GridColumns`
(`grid-columns.ts`: the columns of the app and those shown, which differ in a pivot, #888; what is about the rows of the app, such as the filters, the quick filter and the file of the selected rows, reads those of the app), `ColumnWindow` (`column-window.ts`: the columns a data row renders,
the kept ones and the gaps, #267), `RowLayout` (`row-layout.ts`: where each row sits, #268) and
`RowMeasure` (`row-measure.ts`: the observer of rows sized by their content, with the
`MeasuredRow` directive in `measured-row.ts`, #268) and `DataScroll` (`data-scroll.ts`: the scroll
position in the data rows, #605, with the fraction of a pixel that the browser drops, #789), each with its unit spec; `LayoutSwitch`
(`layout-switch.ts`: keeps the user's place when the table turns into cards or back, #328, covered
by `wj-grid-cards-switch.spec.ts`); `RowAnchoring` (`row-anchoring.ts`: keeps the rows in view in
place when the app changes its rows, #282, covered by `row-changes.spec.ts`); `RemoteLink`
(`remote-link.ts`: asks a server for the view the grid shows, and does what waits for the answer, #283, covered
by `remote-rows.spec.ts`, `remote-list.spec.ts` and `remote-warnings.spec.ts`); `TreeRows` (`tree-rows.ts`: the rows in a tree, what the filters leave of it and which are open, #286; tested by `tree-rows.spec.ts`); `ServerTree` (`server-tree.ts`: what a server says of a tree and the gap rows in it, #885, used by `TreeRows`; tested by `server-tree.spec.ts`); `TreeContents` (`tree-contents.ts`: which contents of that tree to ask for now, for `ContentQueue`; tested by `tree-contents.spec.ts` and, on a grid, by `remote-tree.spec.ts`, `remote-tree-view.spec.ts` and `remote-tree-rows.spec.ts`); `RowDetails` (`row-details.ts`: which rows show more under them, #287; tested by `row-details.spec.ts` and, on a grid,
`row-detail.spec.ts`); `DetailScroll` (`detail-scroll.ts`: scrolls to and in what they show); `RowNumbers` (`row-numbers.ts`: the text and the width of the numbers of the rows, read only when a column shows them, #883; tested by `row-numbers.spec.ts` and `remote-row-numbers.spec.ts`); `RowRuns` (`row-runs.ts`: which cells look like one with those above and below, #288; tested by `row-runs.spec.ts`); `ColumnSpans` (`column-spans.ts`: which cells cover the columns after them, #288, by the rules of `core/logic/column-spans.ts`; tested by `column-spans.spec.ts`); `FullWidthRows` (`full-width-rows.ts`: which data rows are one cell, #288; tested by `full-width-rows.spec.ts`); `ViewTable` (`view-table.ts`, with `TableCells`: the view as plain data for a file, #290; tested by `view-table.spec.ts`); `RowGroups` (`row-groups.ts`: the groups of the rows, which are open, their labels and
totals, #285, used by `RowModel` alone); `ServerGroups` (`server-groups.ts`: the groups that a server sent with the rows in them, #785, used by `RowGroups`; tested on a grid by
`remote-row-groups.spec.ts` and `remote-group-gap.spec.ts`); `GroupTexts` (`group-texts.ts`: the labels and totals of both kinds of groups); `ContentQueue` (`content-queue.ts`: asks for the contents in view that are not all here, of the groups or the tree, whichever is the `ServerContents`, #785, #885); `CellFlash` (`cell-flash.ts`: shows which values changed, #284; what
differs is told by `core/logic/changed-cells.ts`); `outsideAction` (`outside-action.ts`: what a control
next to the grid does to it, #787); `BlockHeight`
(`block-height.ts`: the `wjBlockHeight` directive, the height of a pinned rowgroup, #270) and
`PinnedRowEntry` (`pinned-row-entry.ts`: a pinned row as the template renders it, #270); `warnInDevMode` (`dev-warnings.ts`); and the DOM specs of the whole grid
with their helpers (`testing/grid-dom.ts` reads the grid, `testing/people.ts` builds rows,
`testing/mouse.ts` drags, `testing/real-mouse.ts` is the mouse and the finger of the browser and `testing/input-method.ts` its input method (Chromium only),
`testing/clipboard.ts` makes the events of copy and paste,
`testing/column-dragging.ts` is a grid whose columns are dragged, and the mouse that drags them, `testing/row-dragging.ts` the same for rows, `testing/list-dragging.ts` drags the rows of a list of columns,
`testing/cards-host.ts` is a grid of cards, `testing/pivot-host.ts` is a pivoted one, `testing/pivot-readers-host.ts` a pivoted one with all that reads its columns, `testing/group-server.ts` is a grid with a server that groups, `testing/tree-server.ts` one with a server that sends a tree, and `testing/tree-selecting.ts` selects in it;
spec-only).

## Interface

- `WjGrid` is exported from `../public-api.ts`; its inputs, models and outputs are in
  `etc/wj-grid.api.md`, and [src](../README.md) says what the types do not.

## Invariants

- A file here may import from `core/` and from `features/`; the layer import rule has no block
  for `grid/`.
- The DOM specs import the grid only through `@wojciechjablonski/grid-angular`, so moving a file never
  changes them.
- `testing/` is excluded from the library build (`tsconfig.lib.json`).
- No port holds a `WritableSignal`, at any depth: `ports.spec.ts` checks each of them at
  compile time, so only an owner writes its state (ADR-0007).

Behaviour that must not move:

- A header row renders every shown column; a data row renders the column window, plus the kept
  columns (stuck, active, `wrap`, row header, fit subject) and a hidden gap for each run of
  columns left out, so every rendered cell stays at its place (#267, D1 to D5).
- Class fields are created in declaration order, so in `WjGrid` the construction block comes
  after every field it reads.
- The resize handle's `pointerdown` runs before the host's, as the handle is a child of the
  header cell.
- The effect that ends the gesture of a column no longer shown is registered before the effect
  that closes the menu of such a column, so a gesture ends before the menu closes. A comment
  above the `WjGrid` constructor points here, and `registration-order.spec.ts` fails if the two
  are swapped. The layout-switch effect comes after both (#328, D12).
- The layout-switch effect runs before the render, and reads where the rows were from the offsets
  of the last render: when the grid changes width its old cards have already reflowed in the DOM.
- The effect that calls `DataScroll.bodyStartChanges` comes after the layout-switch effect, which
  reads the scroll position as drawn and may set a target; the later one keeps that target (#605).
- Only `DataScroll` turns the host's scroll into the scroll of the data rows and back; `RowLayout`,
  `RowMeasure` and `LayoutSwitch` work in the latter.
- After a measure, `RowMeasure` scrolls in the `write` phase and reports the new scroll position in
  the `read` phase, after `GridFocus.sync`. Reported earlier, `sync` would read the rows of the next
  render and not run after it, and focus on a row that render moves would be lost.
- The custom `equal` functions stay as they are: `sameLayout`, `samePinLayout`, `sameWidths` and
  `sameHeaderPlan` in
  `column-model.ts`, the sort signature, the section counts and the visible range in
  `row-model.ts`, and the
  scrolling run, the column range, the kept ids and `sameBodyColumns` in `column-window.ts`. They stop
  a change that gives the same result from rendering again.

## Side Effects

- `WjGrid` registers the host listeners (keys, pointer, focus, scroll, context menu), a
  `ResizeObserver` on the host and the `afterRenderEffect` that syncs focus. The header rows, the
  `.rem-probe` and each pinned rowgroup have a `ResizeObserver` of their own, through
  `wjBlockHeight` (#270; #328, D13).
- `LayoutSwitch` scrolls the grid, or the box or page around a grid that grows with its rows.
- `ColumnModel` writes `widths`, `order`, `visibility`, `pinning` and `openColumnGroups`.
  `GridSorting`, built here, writes `sort`, `GridFiltering` `filters`, and `RowGrouping` `groupBy` and
  `openRowGroups`. After each write for a
  user action they call
  `written()`, which queues one `stateChange` per microtask: a new writer of a model must call it too,
  or `stateChange` misses the action. Only `GridState` writes the models without it, to restore
  a state.
- `ngOnInit` restores `initialState` before the first render.
- `warnInDevMode` logs to the console in dev mode only. The `growWithRows` warning reads the
  rows in an `afterRenderEffect`, after a sibling paginator has bound (#269).
- The grid registers its ports (`core/services/grid-ports.ts`) on creation, and `GridPager` sets
  `pageIndex` of the bound paginator to 0 after a user sort (`viewChanged`, D5); `pagination.spec.ts`
  covers the grid with a paginator.

## Verification

- Run: `ng test wj-grid --include='**/grid/**/*.spec.ts'`
