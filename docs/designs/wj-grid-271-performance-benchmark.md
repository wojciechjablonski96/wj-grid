# wj-grid #271: performance benchmark in CI

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-19
- **Issue:** [#271](https://github.com/wojciechjablonski96/wj-grid/issues/271)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md) (the
  measurement harness and the manual protocol), [#260 sorting](./wj-grid-260-sorting.md)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md),
  [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

Paths in code font are relative to `client/` unless they start with `client/`, `docs/` or
`.github/`. "§ n" is section n of the Technical Plan; "D n" is decision n.

---

## Overview

The quality bars of the grid (`docs/analysis/10-wj-grid.md`) ask for a first paint under 200 ms,
a sort under 300 ms and a smooth scroll on 50 000 rows × 30 columns. Today a person checks them
by hand: the #258 protocol runs `GridMeasure` on `/dev/patterns`, in a development build, and the
numbers go into the PR. "Phase 3: scale" of the roadmap in `10-wj-grid.md` asks for "benchmarks
against the quality bar in CI", and the CI plan of the same file lists a benchmark on every PR;
this design narrows "every PR" to the PRs that change the grid (D8).

This design adds:

- **A bench app**, `projects/wj-grid-bench`: a small Angular app, built in production mode, that
  shows one grid and exposes measurement functions on `window`. Everything in today's measure
  section of `/dev/patterns` moves there.
- **A driver**, `scripts/bench-grid.mjs`: a Node script that serves the built app, drives it in
  headless Chromium through the `playwright` library, compares the numbers with the budgets and
  writes a JSON report and a Markdown summary.
- **A `bench` CI job** on the CI runner, run when the grid or the bench changes. Once
  the budgets are calibrated it fails on a missed budget; it always uploads the report.

The automatic run covers what a headless browser measures reliably: script and rendering time
(first paint, sort) and main-thread cost and long frames while scrolling. Frame rate against a
baseline stays manual, on the same bench app, with the #258 protocol.

### Delivery

| PR  | Content                                                                                                                       | Visible change                                                        |
| :-- | :---------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- |
| 0   | This design; the analysis and the #258 protocol point to it                                                                   | none                                                                  |
| 1   | The bench app; the measure section and `GridMeasure` move there, behaviour unchanged; READMEs                                 | `/dev/patterns` loses its measure section; `npm run bench:grid:serve` |
| 2   | The window API, the driver, `npm run bench:grid`, the `bench` job with every budget `null`, `ci-ok`, the calibration workflow | a report on every grid PR, never a failure from a budget              |
| 3   | Calibration numbers and budgets in `budgets.json`                                                                             | a grid PR over budget fails                                           |
| 4   | Fixes to the grid, only if a budget is over its bar after calibration, or a `develop` run misses                              | budgets back under their bars                                         |

### Terms

- **Bench app:** the Angular application `wj-grid-bench`. It is never deployed.
- **Driver:** the Node script `scripts/bench-grid.mjs`. It serves `dist/wj-grid-bench/browser`,
  drives the bench app and builds nothing.
- **CI runner:** the machine a CI job runs on: the self-hosted `podman` runner.
- **Bench run:** one call of the driver.
- **Group:** one page load, one data set, and the measurements taken on it (D4). The driver opens
  a fresh page for each group.
- **Measurement:** one named number the driver checks, such as `firstPaint.fixed` (D4).
- **Sample:** one timing of a measurement. Each measurement takes one warm-up sample, reported
  but not used, and 5 kept samples; its value is the median of the 5.
- **Bar:** the quality bar of a measurement, or the ceiling D4 gives it when the quality bars
  name none.
- **Budget:** the upper limit a gated measurement's value must stay under, calibrated by D6.
  Set by PR 3. Bars and budgets live in `projects/wj-grid-bench/budgets.json`.
- **Gated:** a measurement whose budget is not `null`.
- **Verdict:** `info` (budget `null`), `pass`, `warn` (above 85 % of the budget) or `miss`.
- **`GridMeasure`:** the measurement service of #258 (`grid-measure.ts`): it generates the data
  sets and times first paint, frames, band coverage, column alignment and drags.
- **Sizing:** the column set of a data set, `MeasureSizing` in `grid-measure.ts`: `fixed`
  (columns of fixed width), `flexible` (flexible widths, #264), `wrapped` (fixed, the first
  column wrapping, #268), `wide` (100 columns of 6–12 rem with pinned sides, #267). The column
  count is a separate argument.
- **Long animation frame (LoAF):** a frame longer than 50 ms, reported by `PerformanceObserver`
  with the `long-animation-frame` entry type (Chromium 123+). Per the
  [LoAF spec](https://w3c.github.io/long-animation-frames/), its `blockingDuration` is the sum
  of the long tasks' durations above 50 ms each, with the frame's rendering time added to the
  longest task. Its `duration` is the whole frame. LoAF sees no frame of 50 ms or less.
- **Task duration:** Chromium's `TaskDuration` metric, read through the DevTools protocol
  (`Performance.getMetrics`): the cumulative time the page's main thread spent running tasks,
  short ones included, in seconds; the driver converts it to milliseconds.
- **Chromium version:** the one pinned by `playwright` 1.65.0 through `package-lock.json`.

## The Problem

1. **The manual protocol runs only on suspicion.** It takes a person, a quiet machine and about
   10 minutes, so it runs when a PR looks likely to cost frames; a regression in a PR that looked
   harmless goes unseen.
2. **The numbers come from a development build.** `/dev/patterns` is a route of the app that
   exists only in development mode, so the harness measures Angular's dev checks too. A first
   paint of 180 ms there says little about the product, and a regression of the production build
   can hide under the noise of the dev build.
3. **Sort is measured by hand on a dev build, never in CI.** `runSortMeasure` (#260) times text,
   number and accented sorts, but only when someone presses its button.
4. **The measurement code lives in the app.** It measures the library, but sits in
   `projects/app/src/app/dev/patterns/`, next to the app's UI patterns; the library cannot be
   benchmarked without the app.

## Goals

1. **G1** (Problems 1–3): every PR that changes the grid runs first paint, sort and scroll on the
   production build; once calibrated, it fails when a value is over its budget and warns when a
   value is near it.
2. **G2** (Problem 1): the report is readable from the PR: a table in the job summary, the JSON as
   an artifact, the CI runner's hardware and browser version in both.
3. **G3** (Problem 2): one harness for automatic and manual runs: the manual protocol runs on the
   same bench app and the same built files.
4. **G4**: the bench runs locally with one command, `npm run bench:grid`, and gives a report of
   the same shape.
5. **G5** (Problem 4): the app no longer carries measurement code.

## Non-Goals

- **Frame rate in CI.** Headless Chromium on a shared CI runner has no display and a timer-driven
  frame clock; dropped frames and p95 frame time there measure the machine, not the grid. They
  stay in the manual protocol.
- **Compositor scrolling.** The bench scrolls by writing `scrollTop` and `scrollLeft` from script,
  as `bouncingScroll` does; a wheel or touch scroll on the compositor thread is not measured. The
  main-thread work a scroll causes (the grid's rendering of the new band) is the same.
- **Comparison with the base branch in CI.** Running the bench twice doubles the job and still
  compares two noisy runs. Drift below the budget shows as `warn` and in the artifacts; a
  comparison with the last `develop` artifact can come later if `warn` proves too coarse.
- **Memory, bundle size, Lighthouse.** None is in the quality bars. A bundle-size budget for the
  library does not exist yet and is not added here.
- **Benchmarks of the app.** The bench measures the library only.
- **Other browsers in CI.** Chromium only; the manual protocol covers what a person checks.

## Decisions

- **D1. A production-built app, not Vitest.** The unit-test builder (`@angular/build:unit-test`)
  forces `optimization: false`
  (`node_modules/@angular/build/src/builders/unit-test/runners/vitest/build-options.js`): specs
  run in dev mode, not minified, through TestBed, so a spec can never measure the production
  build. An application project built with `@angular/build:application` in its production
  configuration is the build users get: AOT, no `ngDevMode`, minified.
- **D2. The `playwright` library from a Node script, not `@playwright/test`.** `playwright` is
  already a dev dependency. A plain script is enough for one page and a handful of calls; a test
  runner adds a config, a reporter and retries that the bench does not need. The script serves the
  built files with `node:http` (ES modules do not load from `file://`), because the manual mode
  (§ 5, `--serve`) needs a real server a person's browser can open, and one server for both
  modes keeps G3.
- **D3. The page exposes a small API on `window`; the driver only calls it.** The bench app
  publishes `window.wjGridBench` (§ 2). Timing of first paint and sort happens inside the page,
  with `performance.now()`, so the cost of the Playwright round trip never enters those numbers.
  The driver owns sampling, medians, the task-duration reading of scroll, budgets and the report.
- **D4. What is measured.** Every data set has 50 000 rows (100 000 for `wide`, #294, and `pivot`, #888), generated by `GridMeasure.generate`
  and shuffled once with a seeded generator (§ 2, `shuffle`, seed 271), so sorts do real work:
  column 1 of the generated rows has long ascending runs, which the engine's sort would exploit.

  Groups, each `load`ed once in a fresh page:

  | Group                 | `load(rows, columns, sizing)` | Measurements                                                            |
  | :-------------------- | :---------------------------- | :---------------------------------------------------------------------- |
  | `firstPaint.fixed`    | `50000, 30, 'fixed'`          | `firstPaint.fixed`                                                      |
  | `firstPaint.flexible` | `50000, 8, 'flexible'`        | `firstPaint.flexible`                                                   |
  | `firstPaint.wrapped`  | `50000, 30, 'wrapped'`        | `firstPaint.wrapped`                                                    |
  | `sort`                | `50000, 30, 'fixed'`          | `sort.text.asc`, `.desc`, `sort.number.asc`, `.desc`, `sort.accent.asc` |
  | `scroll`              | `50000, 30, 'fixed'`          | `scroll.block.*`, `scroll.inline.*`                                     |
  | `cards` (#328)        | `50000, 8, 'phone', 'cards'`  | `cards.block.*`                                                         |
  | `switch` (#328)       | `50000, 8, 'phone'`           | `switch.toCards`, `switch.toTable`                                      |
  | `pivot` (#888)        | `100000, 8, 'fixed'`          | `pivot.on`                                                              |
  | `chart` (#891)        | `100000, 8, 'fixed'`          | `chart.read`                                                            |
  | `serverTree` (#885)   | `50000, 8, 'fixed'`           | `serverTree.block`                                                      |
  | `wide` (#294)         | `100000, 100, 'wide'`         | `wide.firstPaint`, `wide.sort.text.asc`, `wide.block.*`, `wide.inline.*`, `wide.quickFilter.first` |

  Measurements:

  | Measurement                  | What is timed                                                              | Bar    |
  | :--------------------------- | :------------------------------------------------------------------------- | :----- |
  | `firstPaint.fixed`           | rows written → settled end point (below)                                   | 200 ms |
  | `firstPaint.flexible`        | same                                                                       | 200 ms |
  | `firstPaint.wrapped`         | same                                                                       | 200 ms |
  | `sort.text.asc`, `.desc`     | sort key written on column 0 → settled end point                           | 300 ms |
  | `sort.number.asc`, `.desc`   | same, on column 1                                                          | 300 ms |
  | `sort.accent.asc`            | as `sort.text.asc`, column 0 formatted `Élan …` (the collator's slow path) | 300 ms |
  | `scroll.block.taskPerStep`   | task duration of a scroll sample ÷ its steps, down the rows                | 8 ms   |
  | `scroll.block.longestFrame`  | longest LoAF `duration` of a scroll sample, 0 when there is none           | 150 ms |
  | `scroll.inline.taskPerStep`  | as `scroll.block.taskPerStep`, along the columns                           | 8 ms   |
  | `scroll.inline.longestFrame` | as `scroll.block.longestFrame`, along the columns                          | 150 ms |
  | `cards.block.*`              | as `scroll.block.*`, on cards not measured before                          | same   |
  | `switch.toCards`, `.toTable` | `cardBelow` written, halfway down the rows → settled end point             | 200 ms |
  | `pivot.on`                   | fields of 48 columns and 500 groups of rows written → settled end point    | 500 ms |
  | `chart.read`                 | chart opened on every cell of three columns → settled end point            | 100 ms |
  | `serverTree.block`           | one more block arrived, 10 000 rows in 200 contents → settled end point    | 300 ms |
  | `wide.*`                     | as the measurement of the same name, with 100 000 rows and 100 columns     | same   |
  | `wide.quickFilter.first`     | first word written, no text read before → settled end point                | 1500 ms |

  The `cards` and `switch` groups came with the card layout; their data set, samples and bars are
  in [#328](./wj-grid-328-card-layout.md), PR 3.

  The bars of first paint and sort are the quality bars. `firstPaint.wrapped` has none of its own
  and takes the first-paint bar. The scroll bars are the meaning of "smooth": a step costs at most
  half of a 60 Hz frame (8 ms) of main-thread work, and the typical scroll sample has no frame of
  150 ms or more (a visible hitch). The gate takes the median of 5, as for every measurement, so
  a hitch in one sample alone does not fail a run; the report shows the highest `longestFrame` of
  the 5 next to the median, so a rare hitch is still seen. Blocking time and the long-frame count
  of each scroll sample go into the report as information, not as measurements.

  **The settled end point.** A first paint or a sort is done when the grid has rendered, laid
  out, painted, and stopped re-rendering:

  1. After the write, wait for Angular's `afterNextRender`, then a `requestAnimationFrame`
     callback, then a `MessageChannel` message posted from it. The rAF callback runs before that
     frame's style, layout and paint; the message runs after them. Its time is the first end.
  2. Then, frame after frame, wait for the next rAF and message. When an Angular render ran
     during that frame (a counter that an `afterEveryRender` hook raises), the end moves to that
     message's time.
  3. Stop at the first frame with no render. After 10 extra frames that all rendered, reject with
     `"timeToRender: did not settle"`.

  Step 2 catches the second pass that `ResizeObserver` callbacks cause: wrapped rows are measured
  after layout by `RowMeasure` (`row-measure.ts`), and the grid observes its host
  (`wj-grid.ts`); both write signals that schedule another change detection. The time therefore
  covers change detection, the grid's measuring, layout, paint and any pass they cause. It is not
  directly comparable with #258 and #260 baselines, which stopped at the first animation frame;
  PR 2 records the old and the new end point once, on the same build, in its description.

  **Sample protocol.** No sample starts on the state the previous one left. Each sample: reset
  (not timed), wait for the settled end point (not timed), call `gc()`, wait for one rAF and
  message, start the clock, write, wait for the settled end point.

  - first paint: the reset sets the rows to `[]`; the write sets the loaded rows.
  - sort: the reset sets the sort to `[]`; the write sets `[{ columnId, direction }]`. Every
    sample, `desc` included, starts unsorted, because `RowModel` skips a sort equal to the
    current one (`row-model.ts`, `sortKeys` has `equal: sortSignature`). The old protocol
    alternated ascending and descending inside one measurement; here each direction is its own
    measurement. For `accented`, each call first replaces the columns with a copy whose column 0
    formats values as `` `Élan ${v}` `` and waits for the settled end point, then takes its
    sample, then puts the original columns back and waits again; these writes are untimed, so
    every call leaves the page as it found it. The collator takes the grid's intl locale
    (`new Intl.Collator(intl.locale(), { numeric: true, sensitivity: 'base' })`, `text-order.ts`,
    one per locale in `row-model.ts`), which the bench leaves at its default. Since PR 4 a sort
    compares run-ranked keys of the texts and calls the collator only where they cannot tell.
  - scroll: the sample is split in two calls, so the driver can read the task duration between
    them. `prepareScroll` does the untimed part: the reset sets `scrollTop` and `scrollLeft` to
    0, then the settled end point, `gc()`, one rAF and message. `scroll` is the timed part: 240
    steps of 50 px, one per animation frame, with `bouncingScroll` (reversing at either end),
    then the final frame. Down the rows it moves 12 000 px and never reaches the end; along the
    columns it reaches both ends. A fixed number of steps, not a fixed duration, so a slow runner
    does the same work, only slower.

  `gc()` is `(globalThis as { gc?: () => void }).gc?.()`: Chromium exposes it with
  `--js-flags=--expose-gc` (D7), so a collection left by the previous sample does not land in the
  next. The report records whether it was available. The bars mean a warm first paint: the app
  and the grid's code are loaded and compiled; the warm-up sample, which is the cold one, is
  reported as information.

- **D5. A miss is retried once.** When a gated measurement misses its budget, the driver takes
  it again in a fresh page after a 2 s idle pause: the group's `load`, one warm-up, 5 samples of
  that measurement. The verdict uses the retry's value; the job fails only if it also misses.
  Both values go into the report, so a flaky measurement is visible. `--report-only` retries too.
  A run error (exit 2) is never retried.
- **D6. Bars and budgets live in one file and are calibrated.** `budgets.json`:

  ```json
  {
    "calibration": { "date": null, "cpuModels": [] },
    "measurements": {
      "firstPaint.fixed": { "bar": 200, "budget": null },
      "firstPaint.flexible": { "bar": 200, "budget": null },
      "firstPaint.wrapped": { "bar": 200, "budget": null },
      "sort.text.asc": { "bar": 300, "budget": null },
      "sort.text.desc": { "bar": 300, "budget": null },
      "sort.number.asc": { "bar": 300, "budget": null },
      "sort.number.desc": { "bar": 300, "budget": null },
      "sort.accent.asc": { "bar": 300, "budget": null },
      "scroll.block.taskPerStep": { "bar": 8, "budget": null },
      "scroll.block.longestFrame": { "bar": 150, "budget": null },
      "scroll.inline.taskPerStep": { "bar": 8, "budget": null },
      "scroll.inline.longestFrame": { "bar": 150, "budget": null },
      "cards.block.taskPerStep": { "bar": 8, "budget": null },
      "cards.block.longestFrame": { "bar": 150, "budget": null },
      "switch.toCards": { "bar": 200, "budget": null },
      "switch.toTable": { "bar": 200, "budget": null }
    }
  }
  ```

  PR 2 shipped it as above: every measurement is `info`, shown against its bar. A measurement of
  D4 missing from the file, or a key in it that D4 does not name, is a run error (exit 2). Changing a budget is a reviewed change to
  that file.

  Both calibration runs must hold every measurement, so the runs start after PR 3 of #328, which
  adds the last four.

  **Calibration** (PR 3, and again whenever the CI runner's hardware changes) dispatches the
  calibration workflow (§ 6) twice, on different days: 8 single-run jobs each, 16 values per
  measurement. A measurement's **worst value** is the highest of the 16 (with `null` budgets no
  retry happens). The PR records median, p90, max and interquartile range per
  measurement, and the CPU model of each job. Then, for every measurement:

  > budget = max(floor, round up(worst value ÷ 0.7))

  rounded up to 10 ms with a floor of 50 ms for first paint, sort and switch, of 150 ms for
  `longestFrame` (its bar: a frame under 150 ms is not a hitch, and LoAF reports none under
  50 ms, so a lower floor would gate on noise), and to
  0.5 ms with a floor of 4 ms for `taskPerStep`. The worst value is then at most 70 % of the
  budget, about 43 % headroom. `calibration.date` and the CPU models seen go into the file.

  A budget above its bar is flagged **over bar** in the report: the grid misses its quality bar
  on the CI runner. PR 4 fixes the cause; meanwhile the gate stays at the calibrated budget, so
  nothing gets worse. A budget is never raised above what the rule gives.

  **Calibrated on 2026-12-24** on `develop`, runs 51408878890 (2026-12-23) and 51523973877
  (2026-12-24), 16 jobs. CPUs: AMD EPYC 7763 (6 jobs) and 9V74 (4), Intel Xeon 6973P-C (4),
  6975P-C (1) and Platinum 8573C (1). Milliseconds:

  | Measurement | Median | p90 | Worst | IQR | Bar | Budget |
  | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
  | `firstPaint.fixed` | 21.7 | 25.4 | 26.1 | 2.8 | 200 | 50 |
  | `firstPaint.flexible` | 16.4 | 20.2 | 20.9 | 4.1 | 200 | 50 |
  | `firstPaint.wrapped` | 36.0 | 44.0 | 48.3 | 6.7 | 200 | 70 |
  | `sort.text.asc` | 120.7 | 140.4 | 158.7 | 29.3 | 300 | 230 |
  | `sort.text.desc` | 117.2 | 175.0 | 194.3 | 33.2 | 300 | 280 |
  | `sort.number.asc` | 53.9 | 79.3 | 87.4 | 22.7 | 300 | 130 |
  | `sort.number.desc` | 52.2 | 78.4 | 82.1 | 20.6 | 300 | 120 |
  | `sort.accent.asc` | 127.6 | 208.5 | 231.4 | 50.8 | 300 | 340 |
  | `scroll.block.taskPerStep` | 3.1 | 3.6 | 3.7 | 0.7 | 8 | 5.5 |
  | `scroll.block.longestFrame` | 0.0 | 67.8 | 80.1 | 0.0 | 150 | 150 |
  | `scroll.inline.taskPerStep` | 2.9 | 3.5 | 3.7 | 0.7 | 8 | 5.5 |
  | `scroll.inline.longestFrame` | 64.7 | 69.8 | 77.2 | 68.6 | 150 | 150 |
  | `cards.block.taskPerStep` | 1.6 | 1.9 | 1.9 | 0.4 | 8 | 4 |
  | `cards.block.longestFrame` | 0.0 | 0.0 | 0.0 | 0.0 | 150 | 150 |
  | `switch.toCards` | 43.2 | 50.1 | 52.4 | 10.9 | 200 | 80 |
  | `switch.toTable` | 27.1 | 31.4 | 35.8 | 3.6 | 200 | 60 |

  `sort.accent.asc` is over bar: its worst value, 231 ms, meets the 300 ms bar, but the rule's
  headroom does not. PR 4 had already halved that value.

- **D7. Fixed environment.** Chromium launched with `channel: 'chromium'` and `headless: true`
  (the new headless mode of the full browser; without `channel`, `playwright` 1.65 launches the
  older `chromium-headless-shell`), with `--disable-renderer-backgrounding`,
  `--disable-background-timer-throttling`, `--disable-backgrounding-occluded-windows` and
  `--js-flags=--expose-gc`. One context, viewport 1280 × 800, device scale factor 1, no CPU
  throttling. The report records the OS, CPU model, vCPU count, memory, load average at start
  and end, the browser executable, version and launch arguments, the WebGL renderer (from
  `WEBGL_debug_renderer_info`; SwiftShader means software rendering), whether `gc()` was
  available, the Node version, the commit and the CI runner name. When the CPU model is not in
  `calibration.cpuModels` and that list is not empty, the driver prints a warning (a
  `::warning::` annotation in CI): the budgets were calibrated on other hardware.
- **D8. The CI job is separate, gated by a filter, and on the self-hosted runner.** _Amended by
  #700 on 2026-12-28: every CI job runs on GitHub-hosted runners again, and the bench on the pinned
  image `ubuntu-24.04`, one fresh VM per job, on the kind of hardware its budgets were calibrated
  on. What follows about the local runner is history._ A `bench` job
  in `.github/workflows/ci.yml`, after `changes`, with `runs-on: [self-hosted, podman]`. Until
  #655 it ran on a pinned GitHub-hosted image, one fresh VM per job; every CI job now runs
  on the local runner, which takes one job at a time, so no job of the workflow runs next to the
  bench. Other work on that PC is still noise. The budgets were calibrated on GitHub-hosted CPUs:
  until they are calibrated again on the local runner the driver prints its warning on every run,
  and a faster PC makes the gate looser than D6 intends. A new
  filter output `grid` is true when one of these changes: `projects/wj-grid/**`,
  `projects/wj-grid-bench/**`, `scripts/bench-grid.mjs`, `package.json`,
  `package-lock.json`, `angular.json`, `tsconfig.json`,
  `.github/workflows/ci.yml`. A lock-file bump runs the bench on purpose: a new Angular or
  Chromium can change the numbers. The job is separate from `frontend` so a slow or failed bench
  does not hold lint, specs and Sonar, and so its failure is named "bench" in the PR checks.

  **One required check.** A job skipped by its `if` counts as passed for a required check, but a
  job that never ran because a job it needs failed is skipped too. PR 2 therefore adds a `ci-ok`
  job that needs `changes`, `frontend`, `backend` and `bench`, runs `if: always()`, and
  fails when any of them failed or was cancelled, or when `changes` did not succeed. After PR 2
  the maintainer makes `ci-ok` the only required check of `develop` and `master`. The workflow's
  concurrency group becomes
  `${{ github.workflow }}-${{ github.event_name == 'push' && github.sha || github.ref }}`, with
  `cancel-in-progress: true` kept: a new push to a PR still cancels the PR's older run, while
  each push to `develop` has a group of its own and is measured to the end.

  A change only to Markdown under `projects/wj-grid/` also runs the bench. That is
  accepted: such changes are rare, and a narrower filter is one more rule to keep right.

- **D9. Everything in the measure section moves to the bench app.** The section of
  `/dev/patterns` moves whole: the 4 sizings, the row and column counts (constants, as today),
  the pinned-rows toggle (#270), the tall-rows toggle (`[rowMinHeight]`), the `[(sort)]`,
  `[(order)]` and `[(visibility)]` bindings, and every measurement: `runMeasure` (first paint and
  frames), `runSortMeasure` (#260), `runDragMeasure` (#261), `runColumnsMeasure` (#262),
  `runAlignmentMeasure` and `runSidewaysMeasure` (#267). The gates of those designs keep a home;
  their text still names `/dev/patterns`, as a record of where they ran. The app keeps the
  grid demonstrations and loses the section, `grid-measure.ts`, its spec and the
  `patterns.gridMeasure.*` texts. The window API and the manual controls set the same signals of
  the page, so both drive one grid in one state model.
- **D10. The bench app follows the library's rules.** Its code is measuring code read by the
  people who change the grid, so `CODING_STANDARDS.md` and the client conventions apply to it,
  through an ESLint config that spreads the wj-grid one (§ 1). It imports the grid only through
  `@wojciechjablonski/grid`, the public API, which the tsconfig path compiles from source, as for
  the app. It is in Sonar's sources, so its issues are seen; its specs cover the API with
  small data (Verification Plan).

## Critical User Journeys (CUJs)

### CUJ 1: A grid PR that costs time (PR 3)

A contributor changes the row model and opens a PR. The `bench` job runs, the summary shows
`sort.number.asc` at 260 ms against a budget of 220 ms, retried at 255 ms, and the job fails;
`ci-ok` fails with it. The contributor runs `npm run bench:grid` locally, finds the cause, pushes
a fix, and the job passes.

### CUJ 2: A PR that does not touch the grid (PR 2)

A PR changes only the app. The `grid` filter is false, the `bench` job is skipped, and
`ci-ok` passes.

### CUJ 3: A manual frame-rate run (PR 1)

Before merging a scroll change, the author runs `npm run bench:grid:serve`, opens the printed URL
in a headed browser, runs the #258 protocol on the production build, and records the numbers in
the PR as before.

### CUJ 4: Reading a past result (PR 2)

A maintainer wants the numbers of last week's merge: the run's artifact `wj-grid-bench` holds
`wj-grid-bench.json` with every sample and the environment. The artifact is uploaded even when the
job failed.

## Technical Plan (Architecture)

### 1. The bench project (`projects/wj-grid-bench/`, new, PR 1)

An application project in `angular.json`: `root` `projects/wj-grid-bench`, `sourceRoot`
`projects/wj-grid-bench/src`, `projectType` `application`, `prefix` `bench`.

- `build`: `@angular/build:application` with
  - `browser`: `projects/wj-grid-bench/src/main.ts`, `index`:
    `projects/wj-grid-bench/src/index.html`, `outputPath`: `dist/wj-grid-bench`;
  - `tsConfig`: `projects/wj-grid-bench/tsconfig.app.json`, `inlineStyleLanguage`: `scss`;
  - `styles`: `@fontsource/roboto/latin-400.css`, `@fontsource/roboto/latin-500.css`,
    `projects/wj-grid-bench/src/styles.scss`;
  - `loader`: `{ ".svg": "text" }`, as the app, in case a grid icon needs it;
  - configurations: `production` (default; `outputHashing: all`, no budgets, no service worker,
    no assets) and `development` (`optimization: false`, `extractLicenses: false`,
    `sourceMap: true`), for debugging only.
- `serve`: `@angular/build:dev-server`, default configuration `development`, for debugging only;
  measurements use the driver's `--serve` (§ 5).
- `test`: `@angular/build:unit-test`, `tsConfig` `projects/wj-grid-bench/tsconfig.spec.json`,
  `browsers: ["ChromiumHeadless"]`.
- `lint`: `@angular-eslint/builder:lint`, `lintFilePatterns`
  `projects/wj-grid-bench/**/*.ts` and `projects/wj-grid-bench/**/*.html`, `eslintConfig`
  `projects/wj-grid-bench/eslint.config.js`.

`styles.scss` sets the Material theme the grid's theme maps onto, as the app's `styles.scss` does,
so the grid's layout and fonts cost what they cost in a product. It uses Material's Sass only, no
Material component:

```scss
@use '@angular/material' as mat;
@use '../../wj-grid/theme/material';

html {
  @include mat.theme(
    (
      color: (
        primary: mat.$azure-palette,
      ),
      typography: Roboto,
      density: 0,
    )
  );
}
```

`tsconfig.app.json` extends `../../tsconfig.json`, includes `src/**/*.ts` and excludes
`src/**/*.spec.ts`. `tsconfig.spec.json` extends it too, with types `vitest/globals` and
`vitest/browser`, and includes `src/**/*.d.ts` and `src/**/*.spec.ts`. The root `tsconfig.json`
gains both in its `references`. `eslint.config.js` spreads `projects/wj-grid/eslint.config.js`,
overrides `@angular-eslint/component-selector` and `@angular-eslint/directive-selector` to the
`bench` prefix, and adds `no-restricted-imports` against `**/wj-grid/src/**` (D10).

Files, one class per file, with the PR that creates them:

```text
projects/wj-grid-bench/
  README.md                          how to run, what is measured; links the #258 protocol   PR 1
  tsconfig.app.json, tsconfig.spec.json, eslint.config.js                                    PR 1
  budgets.json                       bars and budgets per measurement (D6)                   PR 2
  src/
    main.ts, index.html, styles.scss                                                         PR 1
    app/
      bench.ts, .html, .scss, .spec.ts   the page: one grid, the manual controls            PR 1
      grid-measure.ts, .spec.ts          moved from the app; changed in PR 2 (§ 3)           PR 1
      bench-api.ts                       the window API (§ 2) and its types                  PR 2
      shuffle.ts, .spec.ts               the seeded shuffle of D4                            PR 2
```

`main.ts` bootstraps `Bench` with `bootstrapApplication` and no router; change detection is
zoneless, the Angular 22 default, as in the app.

The README covers how to run the bench and what it measures, and links the #258 NFR for the
manual protocol and its pass rule rather than copying them.

### 2. The window API (`src/app/bench-api.ts`, PR 2)

```ts
/** The measurement functions the driver calls (docs/designs/wj-grid-271-performance-benchmark.md). */
export interface BenchApi {
  /** Resets the page and shows a fresh data set; resolves at the settled end point, never timed. */
  load(rows: number, columns: number, sizing: MeasureSizing, layout?: WjGridLayout): Promise<void>;
  /** One first-paint sample (D4): ms from the write to the settled end point. */
  firstPaint(): Promise<number>;
  /** One sort sample (D4): ms from the write to the settled end point. */
  sort(key: WjGridSortKey, accented?: boolean): Promise<number>;
  /** One switch sample (#328), halfway down the rows: ms from the write to the settled end point. */
  switchLayout(to: WjGridLayout): Promise<number>;
  /** One sample of the first word of a quick filter (#294), with none of the texts read before. */
  quickFilter(word: string): Promise<number>;
  /** The untimed start of a scroll sample (D4): reset, settle, `gc()`, one rAF and message. */
  prepareScroll(): Promise<void>;
  /** The timed part of a scroll sample (D4) along `axis`; call it right after `prepareScroll`. */
  scroll(axis: 'block' | 'inline', steps: number): Promise<ScrollCost>;
}

/** What one scroll sample cost. */
export interface ScrollCost {
  readonly elapsedMs: number;
  readonly steps: number;
  readonly blockingMs: number;
  readonly longestFrameMs: number;
  readonly longFrameCount: number;
}

declare global {
  interface Window {
    wjGridBench?: BenchApi;
  }
}
```

`MeasureSizing` comes from `grid-measure.ts`, `WjGridSortKey` and `WjGridLayout` from `@wojciechjablonski/grid`.

Rules every function follows:

- `load` generates the rows with `GridMeasure.generate`, shuffles them with
  `shuffle(rows, 271)`, sets columns and rows, clears sort, quick filter, order and visibility, scrolls to the
  start, turns the pinned-rows and tall-rows toggles off, and resolves at the settled end point.
- The page starts with no rows. `firstPaint`, `sort`, `quickFilter`, `prepareScroll` and `scroll` reject with
  `"wjGridBench: no data loaded"` before `load`.
- `scroll` rejects with `"wjGridBench: not prepared"` unless the last call was `prepareScroll`.
- A call made while another is running rejects with `"wjGridBench: busy"`.
- Each function takes one sample by the protocol of D4 (a scroll sample is the pair
  `prepareScroll`, `scroll`); the driver repeats the calls.
- A first-paint sample checks that data rows are rendered at its end, and a sort sample that the
  first row's id changed from the unsorted one; otherwise it rejects with
  `"wjGridBench: no work measured"`. So does a quick filter that leaves out no row, or all.
- A sort and a quick filter are taken away at the end, untimed, so a measurement gives the same alone
  in a page and after others (#294).
- A quick filter sample first makes the grid forget the texts it folded (`forgetSearchedTexts`).

`shuffle<T>(items: readonly T[], seed: number): T[]` (`shuffle.ts`) returns a new array in
Fisher–Yates order driven by mulberry32; the input is not changed.

`Bench` sets `window.wjGridBench` in its constructor through the injected `DOCUMENT`'s
`defaultView` and deletes it on destroy.

### 3. `GridMeasure` changes (`src/app/grid-measure.ts`, PR 2)

- **`firstPaint(write, injector)` becomes `timeToRender(write, injector)`**, with the settled end
  point of D4. First paint, sort and the column measurements all call it, so "rendered" is
  defined once.
- **`scrollCost(el, axis, steps)`**, the timed part only (the page's `prepareScroll` has already
  reset and settled): starts a `PerformanceObserver` on `long-animation-frame`
  (without `buffered`), scrolls `steps` steps of 50 px with `bouncingScroll`, one per animation
  frame, and keeps every entry passed to the observer's callback; after one more rAF and message,
  so the last frames are reported, it adds `takeRecords()`, disconnects and returns
  `ScrollCost`. When `PerformanceObserver.supportedEntryTypes` lacks the type, it
  rejects with `"long-animation-frame is not supported"`: the driver treats that as a run error,
  never as zero.

In PR 1 the existing functions and their spec move with only their imports changed. The spec ran
in jsdom in the app; it now runs in Chromium and may need its geometry stubs adjusted,
without changing what it checks.

### 4. The page (`src/app/bench.ts`, `.html`, PR 1 and PR 2)

One `<wj-grid>` filling the viewport below a toolbar, with the bindings of D9 (`[rowMinHeight]`
included). The toolbar holds the manual controls of today's measure section, as plain HTML
controls (`select`, `input`, `button`) with English literals: the bench app has no Material
components and no translations. Each manual measurement shows its result on the page and logs it.
In PR 1 the data is `GridMeasure.generate`'s, unshuffled, as today; PR 2 shuffles it (D4), so
every run measures the same rows. Column 0 is text and column 1 is number, as `generate` types
them. The window API (PR 2) writes the same signals the controls do (D9).

### 5. The driver (`scripts/bench-grid.mjs`, PR 1 and PR 2)

A plain ES module, with no dependency other than `playwright` and Node's built-ins.

**Static server.** `node:http`, `listen(0, '127.0.0.1')`, rooted at
`dist/wj-grid-bench/browser`. The query string and fragment are dropped, the path is decoded,
`/` maps to `index.html`, and the path is resolved under the root; a path that resolves outside
it gets 404. A path with an extension that is not found gets 404; an extensionless path falls
back to `index.html`. MIME types for `.html`, `.js`, `.css`, `.svg`, `.woff`, `.woff2`, `.ico`;
any other is `application/octet-stream`.

**Steps** (PR 2):

1. Read `budgets.json`. Start the server.
2. Launch Chromium as D7 says, and read the environment.
3. For each group of D4: open a fresh page, `goto` with `waitUntil: 'load'`, then
   `waitForFunction(() => window.wjGridBench)`; call `load`, then per measurement one warm-up
   and 5 samples. For a scroll sample, the driver calls `prepareScroll`, reads `TaskDuration`
   through the page's CDP session (one per page, `Performance.enable` once after `goto`; the
   retry's fresh page of D5 gets its own), calls `scroll`, and
   reads it again; the difference, converted from seconds to milliseconds, ÷ `steps` is the
   sample's `taskPerStep`. A `taskPerStep` of 0.01 ms or less means the metric did not move
   (a wrong unit or a broken read), and is a run error.
4. Compute the medians, compare with the budgets, retry a miss once (D5).
5. Write `bench-results/wj-grid-bench.json` and, when `GITHUB_STEP_SUMMARY` is set, append the
   Markdown table to it. Print the same table. Print a `::warning::` annotation per `warn` and
   per unknown CPU model (D7).
6. Close the browser and the server, then exit.

**Timeouts.** Every `page.evaluate` races a timeout of max(30 s, 3 × the expected duration): a
scroll sample's expected duration is `steps` × 16.7 ms. A timeout is a run error. The CI job also
has `timeout-minutes: 20`.

**Failures.** A page error (`pageerror`) or a `console.error` from the page is a run error, its
text in the report: a broken bench must not pass silently. So is a rejection from the API, such
as `"no work measured"` or `"did not settle"`.

**Exit codes.** 0 when every gated measurement passes (after its retry); 1 when one misses its
retry too; 2 on a run error. 2 wins over 1. The report is written in every case, with what was
measured before the error.

**Options.**

- `--report-only`: verdicts are computed, retries taken and shown, and a miss exits 0. The
  calibration workflow uses it.
- `--serve` (PR 1): start the server, print `wj-grid-bench: http://127.0.0.1:<port>/ (Ctrl+C to
stop)`, and wait, for manual runs (CUJ 3).

**Report.** The JSON has a `schemaVersion` (1), the environment of D7, and per measurement its
bar, budget, warm-up, samples, median, retry samples and median, verdict and "over bar" flag;
scroll samples also carry their `ScrollCost`, and a `longestFrame` measurement its highest
sample (D4). The environment's commit is `GITHUB_PR_HEAD_SHA`
when set and not empty (the job sets it from `github.event.pull_request.head.sha`), else
`GITHUB_SHA`, else `git rev-parse HEAD`, else `null`; the CI runner name is `RUNNER_NAME` or
`os.hostname()`. The Markdown table has the columns
`Measurement | Bar | Budget | Value | Retry | Verdict`, marks a pass on retry and an over-bar
budget, and lists the environment below it.

`package.json` gets:

- `build:bench` (PR 1): `ng build wj-grid-bench`
- `bench:grid:serve` (PR 1): `npm run build:bench && node scripts/bench-grid.mjs --serve`
- `bench:grid` (PR 2): `npm run build:bench && node scripts/bench-grid.mjs`

In PR 1 the `frontend` job of `ci.yml` gains `npm run build:bench` after `npm run build:grid`, so
the bench app's production build is checked on every PR from the start.

In PR 1, `format` and `format:check` add `scripts/**/*.mjs` to their globs, `scripts/build.mjs`
is reformatted to pass, and `lint-staged.config.js` adds `mjs` to its Prettier pattern. In PR 2,
`bench-results/` is added to `client/.gitignore`.

### 6. CI (`.github/workflows/`, PR 2)

In `ci.yml`, `changes` gains the output `grid: ${{ steps.filter.outputs.grid }}` and the filter:

```yaml
grid:
  - 'projects/wj-grid/**'
  - 'projects/wj-grid-bench/**'
  - 'scripts/bench-grid.mjs'
  - 'package.json'
  - 'package-lock.json'
  - 'angular.json'
  - 'tsconfig.json'
  - '.github/workflows/ci.yml'
```

and two new jobs:

```yaml
bench:
  needs: changes
  if: needs.changes.outputs.grid == 'true'
  runs-on: [self-hosted, podman]
  timeout-minutes: 20
  defaults:
    run:
      working-directory: client
  env:
    GITHUB_PR_HEAD_SHA: ${{ github.event.pull_request.head.sha }}
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v6
      with:
        node-version: '24'
        cache: npm
        cache-dependency-path: package-lock.json
    - uses: actions/cache@v6
      with:
        path: ~/.cache/ms-playwright
        key: ${{ runner.os }}-playwright-${{ hashFiles('package-lock.json') }}
        restore-keys: ${{ runner.os }}-playwright-
    - run: npm ci
    - run: npx playwright install --with-deps chromium
    - run: npm run bench:grid
    - uses: actions/upload-artifact@v6
      if: always()
      with:
        name: wj-grid-bench
        path: client/bench-results/

ci-ok:
  needs: [changes, frontend, backend, bench]
  if: always()
  runs-on: [self-hosted, podman]
  steps:
    - name: Fail if a needed job failed or was cancelled
      if: >-
        contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') ||
        needs.changes.result != 'success'
      run: exit 1
```

The cache step is the `frontend` job's. Both jobs share its key; when both save in one run, the
second gets a "cache already exists" warning, which is harmless.

With every budget `null` (PR 2), `npm run bench:grid` cannot exit 1; it exits 2 on a run error,
which fails the job from PR 2 on: a broken bench is a broken build.

**Calibration workflow** (`.github/workflows/grid-bench-calibrate.yml`): `workflow_dispatch`
only, `permissions: contents: read`, one job with
`strategy: { fail-fast: false, matrix: { job: [1, 2, 3, 4, 5, 6, 7, 8] } }`,
`runs-on: [self-hosted, podman]`, `timeout-minutes: 30`, the steps of `bench` with
`npm run bench:grid -- --report-only`, uploading `wj-grid-bench-calibration-${{ matrix.job }}`.
GitHub dispatches a workflow from the default branch, `develop`, or from the branch picked in the
UI.

**Specs and Sonar.** The bench app's specs run in the `frontend` job with the others (`ng test`
covers every project with a test target). In PR 1, `sonar-project.properties` adds
`projects/wj-grid-bench/src` and `scripts` to `sonar.sources` (which brings `scripts/build.mjs`
in too), `projects/wj-grid-bench/src` to `sonar.tests`, `coverage/wj-grid-bench/lcov.info` to
`sonar.javascript.lcov.reportPaths`, and sets `sonar.coverage.exclusions` to
`projects/wj-grid-bench/src/main.ts,scripts/**`: the scripts are checked by the jobs that run
them.

**Required check** (after PR 2): the maintainer replaces the required checks of `develop` and
`master` with `ci-ok` (D8).

### 7. The app (`projects/app/src/app/dev/patterns/`, PR 1)

`patterns.ts`, `.html` and `.scss` lose the measure section and the `GridMeasure` import;
`grid-measure.ts` and its spec move (D9); the patterns README points to the bench app;
`projects/app/public/i18n/en.json` and `it.json` lose the `patterns.gridMeasure.*` keys.

### 8. Documentation (PR 0 to PR 3)

- PR 0: `docs/analysis/10-wj-grid.md` (quality bars, phase 3, and the CI line of the release
  checklist, which now says the benchmark runs on PRs that change the grid) and the #258 NFR
  point to this design.
- PR 1: `projects/wj-grid-bench/README.md`; the #258 NFR's environment line names the bench app;
  in `projects/wj-grid/src/README.md`, the "large-row scroll check" entry and the by-hand line
  of the testing section ("By hand, on the demo grid: …") point the scroll check to the bench
  app (the keyboard and screen reader passes stay on the demo grid of `/dev/patterns`).
- PR 2: the #258 NFR notes the settled end point; the PR description records the old and the new
  end point's medians.
- PR 3: the calibration numbers in this design (D6) and in the PR.

### Files of PR 1 and PR 2

| Action | File                                                                                                 | PR   |
| :----- | :--------------------------------------------------------------------------------------------------- | :--- |
| Create | `projects/wj-grid-bench/**` except the PR 2 files of § 1                                             | 1    |
| Move   | `projects/app/src/app/dev/patterns/grid-measure.ts`, `.spec.ts` → `projects/wj-grid-bench/src/app/` | 1    |
| Modify | `angular.json`, `tsconfig.json`, `package.json`, `lint-staged.config.js`, `scripts/build.mjs`        | 1    |
| Modify | `sonar-project.properties`, `.github/workflows/ci.yml` (`build:bench` step)                          | 1    |
| Modify | `projects/app/src/app/dev/patterns/patterns.ts`, `.html`, `.scss`, `README.md`                      | 1    |
| Modify | `projects/app/public/i18n/en.json`, `it.json`, `projects/wj-grid/src/README.md`                     | 1    |
| Modify | `docs/designs/wj-grid-258-aria-keyboard-texts.md` (environment line)                                 | 1    |
| Create | `scripts/bench-grid.mjs` (server and `--serve` in PR 1, the rest in PR 2)                            | 1, 2 |
| Create | `projects/wj-grid-bench/budgets.json`, `src/app/bench-api.ts`, `shuffle.ts`, `shuffle.spec.ts`       | 2    |
| Modify | `projects/wj-grid-bench/src/app/bench.ts`, `grid-measure.ts` and specs (§ 2, § 3)                    | 2    |
| Modify | `.github/workflows/ci.yml`, `package.json`, `.gitignore`, the #258 NFR (end point)                   | 2    |
| Create | `.github/workflows/grid-bench-calibrate.yml`                                                         | 2    |

## Risks

| Risk                                                 | Likelihood | Impact                       | Mitigation                                                                                                             |
| :--------------------------------------------------- | :--------- | :--------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| CI runner noise makes the job flaky                  | Medium     | false failures               | Medians of 5, `gc()` before each sample, one retry in a fresh page (D5), budgets over the worst of 16 runs (D6)        |
| GitHub moves the image to other hardware             | Low        | budgets suddenly loose/tight | Pinned image (D8); the report records CPU and vCPUs, and an unseen CPU model warns (D7); recalibrate                   |
| The bench holds the one local runner                 | Medium     | longer queue                 | The job runs only when the grid changes (D8), about 3 minutes; calibration is dispatched by hand                       |
| LoAF API or the `TaskDuration` metric changes        | Low        | no scroll numbers            | LoAF stable in Chromium since 123, unsupported is exit 2 (§ 3); Chromium is pinned by the lock file                    |
| Loose budgets miss regressions                       | Medium     | slow drift merged            | `warn` above 85 %; a budget over its bar is flagged and fixed (PR 4); the manual protocol still runs on scroll changes |
| A grid PR waits longer for checks                    | Medium     | slower merges                | A separate job on its own VM, in parallel with `frontend`                                                              |
| Moving the measure section loses a manual capability | Low        | a gate of #260–#270 lost     | Everything moves (D9); PR 1 checks each control by hand                                                                |
| The local server is reachable                        | Low        | none in practice             | Bound to 127.0.0.1, alive only during a run, paths contained in the built files (§ 5)                                  |

## Alternatives Considered

- **Vitest browser mode with a production build.** Not possible: the unit-test builder forces
  `optimization: false` (D1).
- **`@playwright/test` with a `webServer`.** Works, but adds a test runner, a config and a
  reporter for a few calls; retries per test would also hide misses rather than report them (D2).
- **Playwright's `context.route` in place of a server.** Removes the server from CI, but the
  manual mode still needs one (D2).
- **Lighthouse CI or a trace analysis.** Lighthouse measures page load, not interaction on a
  loaded grid; a trace gives richer data, but the driver would have to parse the trace event
  format to get the numbers that LoAF entries and `TaskDuration` give directly.
- **Keeping the harness on `/dev/patterns` and adding a production route.** The app would
  ship measuring code, or need a build configuration of its own; the library would still depend
  on the app to be measured.
- **A data generator of the bench's own.** Duplicates `GridMeasure.generate`, which the manual
  measurements use; one generator keeps manual and automatic runs on the same rows.
- **A testing entry point of the library for the measuring code.** It would publish measuring
  code with the package; the bench app keeps it out of the library.
- **Running on the runner the `runner` job picks, with budgets per runner kind.** Doubles the
  calibration and keeps the neighbour jobs of a self-hosted machine as noise (D8).
- **Comparing head with base in CI.** Doubles the run, and two noisy runs compared tell less than
  one run against a calibrated budget (Non-Goals).
- **Frame-rate budgets in CI.** Headless frames are not display frames (Non-Goals).

## Open Questions

None blocking. Decided later, with numbers:

- The budgets: PR 3, by the rule of D6.
- Whether PR 4 is needed: after PR 3, by the over-bar flags.

## Detailed Implementation Plan

### PR 0: design

This document; `docs/analysis/10-wj-grid.md` and the #258 NFR point to it.

### PR 1: bench app and move

1. Create the project (§ 1) and move `GridMeasure` and its spec, imports only; build, lint and
   test pass.
2. Build the page with every control of the measure section (§ 4, D9), on unshuffled data.
3. Remove the measure section from `/dev/patterns` (§ 7); remove its texts.
4. Add `scripts/bench-grid.mjs` with the server and `--serve`, `build:bench` and
   `bench:grid:serve`; the format globs, `scripts/build.mjs` and lint-staged (§ 5); the
   `build:bench` step of the `frontend` job and the Sonar lines (§ 5, § 6).
5. Update the READMEs and the #258 environment line (§ 8).

### PR 2: API, driver and report-only job

1. `timeToRender`, `scrollCost` and `shuffle`, with specs (§ 2, § 3).
2. The window API on the page, with its spec (§ 2).
3. `budgets.json`, the rest of the driver (§ 5) and `npm run bench:grid`; run it locally.
4. The `bench` and `ci-ok` jobs, the `grid` filter, the concurrency group (D8) and the
   calibration workflow (§ 6).
5. Record the old and the new end point's medians in the description; the #258 note (§ 8).

### PR 3: calibration and gate

1. Dispatch the calibration workflow twice, on different days; apply the rule of D6 per
   measurement.
2. Set the budgets, `calibration.date` and `calibration.cpuModels` in `budgets.json`.
3. Record the numbers here and in the PR.

### PR 4: fixes

Only if a budget is over its bar after calibration, or a `develop` run misses: one fix per cause,
then the budget recalibrated by D6.

Calibration run 1 put the text and accent sorts over the bar (worst 443 and 468 ms). The first
fix: in numeric mode the collator dominated those sorts, about 714 000 comparisons for 50 000
rows. `text-order.ts` splits each text into ASCII digit runs, kept as numbers, and other runs,
ranked once by sorting the distinct runs with the collator. Two texts compare run by run with
plain numbers. The collator compares them where the runs cannot tell: a number against other
characters, a text that ends first, a non-ASCII digit, a digit run over 15 digits, or a run that
the other run extends while either text goes on. The order is the collator's (specs over 8
locales, every pair). On the calibration workflow run from the PR branch the worst sorts fell to
210 ms (text) and 205 ms (accent), under the bar, so the D6 rule needs no change for the spread
between runner CPUs. The bench app also declares an empty icon: a job failed on the 404 of the
browser's favicon request, which the driver counts as a run error.

## Verification Plan

### Specs (PR 1 and PR 2)

- `grid-measure.spec.ts`: the moved cases pass in Chromium (PR 1). `timeToRender` resolves after
  the written rows are rendered; with a test component whose `ResizeObserver` callback writes a
  signal that renders again, the time includes the second pass; a component that re-renders on
  every frame makes it reject with `"did not settle"` (PR 2). `scrollCost`, with
  `PerformanceObserver` stubbed: sums `blockingDuration`, takes the longest `duration`, counts
  the long frames, and rejects when the entry type is unsupported.
- `bench.spec.ts`: the page renders the grid and the controls with small data (PR 1). With 200
  rows and 20-step scrolls (PR 2): every function rejects before `load` and while another call
  runs; `scroll` rejects unless `prepareScroll` came just before, and `prepareScroll` leaves both
  scroll offsets at 0; two `sort` calls with the same key both re-sort (the first row changes
  each time); an `accented` call leaves the original columns in place; `firstPaint`, `sort` and
  every field of `ScrollCost` are finite and non-negative; the API is deleted on destroy.
- `shuffle.spec.ts`: the same seed gives the same order, another seed another order; every item
  is kept; the input is unchanged.

### Driver (PR 2)

- A local run gives the report and summary table, with every measurement and the environment.
- With a budget set by hand and a deliberate slowdown (a busy loop in a local, uncommitted build
  of the sort), the driver exits 1, and the table shows the miss and its retry; with
  `--report-only` it exits 0.
- A thrown error in the page, and a call that never resolves (both local only), make it exit 2,
  with the report written.
- A request for `/../package.json` to the server gets 404.
- On the PR: the summary table shows in the job, the artifact is uploaded, and `ci-ok` passes;
  on a PR touching only `projects/app`, `bench` is skipped and `ci-ok` passes.

### Calibration (PR 3)

- 2 × 8 runs from the calibration workflow; median, p90, max and interquartile range per
  measurement and the CPU models in the PR and in D6.

### Fixes (PR 4)

- Before and after medians of the measurement, from the calibration workflow, in the PR.

### Manual checks (PR 1)

- `npm run bench:grid:serve`: every control of the old measure section works on the bench page
  (sizings, counts, pinned and tall rows, first paint and frames, sort, drag, columns, alignment,
  sideways band coverage).
- `/dev/patterns` still shows every grid demonstration, without the measure section.
