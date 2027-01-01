# wj-grid-bench

## Overview

The performance benchmark of the data grid (#271): a small Angular app, built in production
mode, that shows one `<wj-grid>` on 50,000 generated rows below a toolbar of measurements. It
replaces the measure section that lived on `/dev/patterns` until #271. Design:
[`docs/designs/wj-grid-271-performance-benchmark.md`](../../docs/designs/wj-grid-271-performance-benchmark.md).

## Running

From the root:

- `npm run bench:grid`: builds the app in production mode, runs every measurement in headless
  Chromium (`scripts/bench-grid.mjs`), prints a table against the bars and budgets of
  `budgets.json`, and writes `bench-results/wj-grid-bench.json`. Exit code 0 when every gated
  measurement passes, 1 when one misses twice, 2 on a run error; `-- --report-only` never
  exits 1. CI runs it on every PR that changes the grid.
- `npm run bench:grid:serve`: builds the app in production mode and serves it on a free local
  port (`scripts/bench-grid.mjs --serve`); open the address it prints. Measure here.
- `ng serve wj-grid-bench`: a development build, for debugging the page only: it overstates
  costs.
- `ng test wj-grid-bench`: the specs, in headless Chromium.

## Interface

- `Bench` (`src/app/bench.ts`): `<bench-root>`. The toolbar picks the column set (fixed widths,
  flexible widths, wrapped text, 100 columns with one stuck at each end, or 8 columns at phone
  width), pinned rows (one at the top, one at the bottom), tall rows (every fifth row 4.5 rem) and
  cards instead of a table (#328), which disable what needs a header. Each button runs one
  measurement, shows its result on the page and logs it to the console:
  - **Measure**: time to the settled render of the rows, and the frames while scrolling down for 4 s;
  - **Measure sorting**: time from a sort to the settled render, on text, number and accented columns, median of 5;
  - **Measure calculated columns** (#886): time from a sort by a calculated number, by a calculated text and by
    the number they read to the settled render, median of 5;
  - **Measure formulas** (#887): each row has the total of the rows above it. Time from one changed number, in the
    first row and so in every total, and from a sort by the totals, to the next frame, median of 5;
  - **Measure changed rows** (#282): time from 100 changed rows, sorted by a text and by a number
    column, to the settled render; then with every row a new object. Target of the first two: 50 ms.
  - **Measure filtering**: time from a condition on a text column to the settled render, on unsorted
    and sorted rows, median of 5 (#272), and from asking the filter dialog for the values of
    that column, all different (#273); then the quick filter over all the columns, its first word
    and the next ones (#274), and selecting every row, then one less (#275), and
    taking a row out of a range of every cell (#276);
  - **Measure finding** (#882): time from the first letter of a find, one more and one less to the settled
    render, median of 5, and the frames while scrolling down with the marks;
  - **Measure groups** (#285): time to the settled render after grouping the rows, closing one group and opening
    all, median of 5; the last two again with a column of row numbers (#883);
  - **Measure a pivot** (#888): time to the settled render after making 48 columns, 12 values with four totals
    each, next to 500 groups of rows, and after sorting by one of them, median of 5. Target of the first, for
    100,000 rows: 500 ms;
  - **Measure a chart** (#891): time from the opening of a chart to the settled render, with every cell of three
    columns marked, a name and two numbers, median of 5. Target for 100,000 rows: 100 ms;
  - **Measure a tree** (#286): time to the settled render after opening one row and all of them, selecting a row
    with all those under it, and the next word of the quick filter, median of 5;
  - **Measure the tree of a server** (#885): time from the arrival of one more block to the settled render, with
    10,000 rows here under 200 open rows, median of 5. Target: 300 ms;
  - **Measure dragging**: the frames while dragging a column's resize handle;
  - **Measure move and hide**: time to the settled render after moving and hiding a column, through
    `columns` and through `order` and `visibility`, median of 5;
  - **Measure column geometry**: each header cell's offset and width, and the largest gap to the
    first body row;
  - **Measure sideways**: the frames while scrolling sideways at 50 and 200 px per frame, the
    frames in which the band between the stuck columns showed no cell, and the cells rendered;
  - **Measure switching layout**: time from a switch to cards, and back, to the settled render,
    halfway down the rows, median of 5. Pick "Phone width" for the driver's data set.
- `BENCH_ROW_COUNT`: the rows of every data set, 50,000; specs provide fewer. "Rows" on the page
  changes them to 100,000, the size of #294.
- `window.wjGridBench` (`BenchApi` in `src/app/bench-api.ts`, implemented by
  `BenchWindowApi`): what the driver calls, one call at a time: `load`, `firstPaint`, `sort`,
  `switchLayout`, `quickFilter`, `pivot`, `chart`, `serverTree`, `prepareScroll`, `scroll`. `sampleSwitch`
  (`src/app/switch-sample.ts`) is the switch sample both it and the page take;
  `src/app/pivot-sample.ts` has the pivot of both, `chart-sample.ts` the chart and
  `server-tree-sample.ts` the tree, whose rows come from `TreeServer` (`tree-server.ts`);
  `forgetSearchedTexts` (`src/app/forget-searched-texts.ts`) is what both do before the first word
  of a quick filter, or the grid would reuse the texts it folded for the last one (#294).
- `budgets.json`: the bar and the budget of each measurement the driver checks; a `null` budget
  reports without gating. A value over its budget fails the `bench` job; how they are calibrated, and
  when again, is D6 of `docs/designs/wj-grid-271-performance-benchmark.md`.
- `GridMeasure` (`src/app/grid-measure.ts`): the harness. `generate`, `timeToRender` (from a
  write to the settled end point: the paint after the last render), `scrollCost` (long
  animation frames while scrolling), `scrollFrames` (down or sideways), `bandCoverage`, `cellOffsets`, `dataCellCount` (the rows of
  `.sizer` only, never pinned rows), `dragFrames`, `frameStats`; with `MeasureRow`,
  `MeasureSizing`, `ScrollOptions` and `FrameStats`.

## Invariants

- The grid is imported only through `@wojciechjablonski/grid-angular`, its public API, as a product
  would; lint refuses a path into `projects/wj-grid/src`.
- The data is generated deterministically and shuffled with seed 271, so every run measures the
  same rows and a sort has work to do.
- A frame delta above 1.5 × the median of the run counts as dropped, so the rule holds at 60
  and at 120 Hz.
- Medians skip the first run, which warms up.

## Protocol

The manual protocol (window, runs, what to record) and its pass rule are in the #258
requirement: [`docs/designs/wj-grid-258-aria-keyboard-texts.md`](../../docs/designs/wj-grid-258-aria-keyboard-texts.md),
Non-Functional Requirements, Performance.

## Verification

- Run: `ng test wj-grid-bench`, `ng lint wj-grid-bench`, `npm run build:bench`.
