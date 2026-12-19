# wj-grid-bench

## Overview

The performance benchmark of the data grid (#271): a small Angular app, built in production
mode, that shows one `<wj-grid>` on 50,000 generated rows below a toolbar of measurements. It
replaces the measure section that lived on `/dev/patterns` until #271. Design:
[`docs/designs/wj-grid-271-performance-benchmark.md`](../../../docs/designs/wj-grid-271-performance-benchmark.md).

## Running

From `client/`:

- `npm run bench:grid:serve`: builds the app in production mode and serves it on a free local
  port (`scripts/bench-grid.mjs --serve`); open the address it prints. Measure here.
- `ng serve wj-grid-bench`: a development build, for debugging the page only: it overstates
  costs.
- `ng test wj-grid-bench`: the specs, in headless Chromium.

## Interface

- `Bench` (`src/app/bench.ts`): `<bench-root>`. The toolbar picks the column set (fixed widths,
  flexible widths, wrapped text, or 100 columns with one stuck at each end), pinned rows (one at
  the top, one at the bottom) and tall rows (every fifth row 4.5 rem). Each button runs one
  measurement, shows its result on the page and logs it to the console:
  - **Measure**: time to the first frame, and the frames while scrolling down for 4 s;
  - **Measure sorting**: time from a sort to the next frame, on text, number and accented columns, median of 5;
  - **Measure dragging**: the frames while dragging a column's resize handle;
  - **Measure move and hide**: time to the next frame after moving and hiding a column, through
    `columns` and through `order` and `visibility`, median of 5;
  - **Measure column geometry**: each header cell's offset and width, and the largest gap to the
    first body row;
  - **Measure sideways**: the frames while scrolling sideways at 50 and 200 px per frame, the
    frames in which the band between the stuck columns showed no cell, and the cells rendered.
- `BENCH_ROW_COUNT`: the rows of every data set, 50,000; specs provide fewer.
- `GridMeasure` (`src/app/grid-measure.ts`): the harness. `generate`, `firstPaint`,
  `scrollFrames` (down or sideways), `bandCoverage`, `cellOffsets`, `dataCellCount` (the rows of
  `.sizer` only, never pinned rows), `dragFrames`, `frameStats`; with `MeasureRow`,
  `MeasureSizing`, `ScrollOptions` and `FrameStats`.

## Invariants

- The grid is imported only through `@wojciechjablonski/grid`, its public API, as a product
  would; lint refuses a path into `projects/wj-grid/src`.
- The data is generated deterministically, so every run measures the same rows.
- A frame delta above 1.5 × the median of the run counts as dropped, so the rule holds at 60
  and at 120 Hz.
- Medians skip the first run, which warms up.

## Protocol

The manual protocol (window, runs, what to record) and its pass rule are in the #258
requirement: [`docs/designs/wj-grid-258-aria-keyboard-texts.md`](../../../docs/designs/wj-grid-258-aria-keyboard-texts.md),
Non-Functional Requirements, Performance.

## Verification

- Run (from `client/`): `ng test wj-grid-bench`, `ng lint wj-grid-bench`, `npm run build:bench`.
