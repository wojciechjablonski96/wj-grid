# wj-grid #282: rows that are added, updated and removed

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#282](https://github.com/wojciechjablonski96/wj-grid/issues/282)
- **Builds on:** [#258 focus](./wj-grid-258-aria-keyboard-texts.md), [#260 sorting](./wj-grid-260-sorting.md), [#268 row heights](./wj-grid-268-row-height.md), [#276 marked cells](./wj-grid-276-cell-selection.md), [#281 undo and drafts](./wj-grid-281-row-batch-undo.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The app keeps its rows in a signal and gives the grid a new array when some change; there is no second way in. What this issue adds is that a new
array with few differences is cheap, and that the user does not notice it: what they read, where focus is and what they marked stay. A small function helps the app to
make the new array.

```ts
this.shifts.update((rows) =>
  withRowChanges(rows, { rowId: (shift) => shift.id, put: [changed, added], remove: [7] }),
);
```

Today focus and the selected rows already follow their keys. Three things do not hold: a row added above moves what is in view down by its height; one changed row sorts all of them again; and marked cells are lost when any row comes or goes.

## Goals

- A change of up to 100 rows among 50 000, sorted by a text column, costs less than 50 ms from the write to the settled frame of [#271](./wj-grid-271-performance-benchmark.md),
  without filters; a sort measured there took about 117 to 194 ms.
- What is in view does not move because of rows that come and go outside it.
- No new state in the grid, and none the app must keep in step with its rows.

## Non-Goals

- `add`, `update` and `remove` on `WjGridApi`: the rows would live in two places, and the first `rows` the app sets would undo them.
- Reading rows from a server ([#283](https://github.com/wojciechjablonski96/wj-grid/issues/283)); showing that a value changed ([#284](https://github.com/wojciechjablonski96/wj-grid/issues/284)).
- Animating rows that move.

## Decisions

- **D1. `withRowChanges<T>(rows, { rowId, put?, remove?, at? }): readonly T[]`,** a pure function of the package.
  - `put`: rows to write. One whose key is there takes its place; the others are added, in the order given, at `at`: `'end'` (the default), `'start'` or an index in `rows`.
  - `remove`: keys of rows to take out; unknown keys do nothing. A key in both is removed. Of rows to put with one key the last counts, at the place of the first. `at` counts in `rows` before anything is removed, and is kept between 0 and its length.
  - It returns `rows` itself when nothing changes, also when each row to put is the very object that is there. It goes through the rows once, whatever the number of changes.
- **D2. Sorting few changes.** `RowModel.sortedRows` keeps the last source, the sort keys of its rows and its result.
  - The sort keys of all rows are read each time, so the signals that `value` and `format` read still count, and a row that the app changed in place is found. What is saved is the sort itself, and the collation keys of texts.
  - A row is changed when its object or one of its sort keys is another. When the sorted columns, their directions and the text order (one per locale) are the same, at most 1 in 10 of the rows are changed, new or gone, no object is in an array twice, and the others are in the same order in both arrays, the old rows are taken out of the
    last result and each changed one is put at its place by a binary search, with the order of a full sort: the keys, then the place in the source. Else all is sorted. A new source always gives a new array, even with no row changed.
  - A column with its own `compare` always sorts all, as `compare` may read anything.
  - The result is that of a full sort, always; specs compare the two on random changes.
- **D3. Quick filter texts** (#274, D4): the text of every row is read each time, for the same reason; its folded form is kept while that text is the same. The filters test all rows, as today.
- **D4. The rows in view stay.** When the rows of the page change because the app changed its rows, and neither the sort, a filter, the start of the pager's range nor the layout did, the grid scrolls by as much as the anchor moved.
  - The anchor is the first row in view, all or in part, that is the same object before and after and is next to a row it was next to, so that a row changed in place and sorted elsewhere does not count; else
    the first that is the same object. When there is none, by key: the first row in view that is still directly followed by the row that followed it, or the only row in view. When there is none: nothing scrolls.
  - A grid at its start stays there, so that a row added at the top is seen, unless DOM focus is on a data row. It stays there through the measures that follow too: `RowMeasure` then anchors nothing.
  - The active row has no priority, and is an anchor only as the same object, never by its key: an edit that sorts it elsewhere does not take the view along. As today, the grid does not scroll to it by itself.
  - It runs in an effect between those of `LayoutSwitch` and `bodyStartChanges`, with the rows and offsets last drawn: it calls `DataScroll.drawAt`, so the next render draws the rows for the new position, then `DataScroll.write` in the `write` phase after it, before the
    grid syncs its focus, and `scrolled` in the `read` phase. Heights that are measured after it keep their own anchor (#268, D8).
  - Not with `growWithRows`, where the page scrolls, nor while a drag over cells runs (`RangeDrag`, `CellFill`), which scrolls by itself.
- **D5. Marked cells stay** when the rows between their corners are the same, by key and in the same order, wherever they are now, and the shown columns did not change. They end when a row came between, went or
  moved, as in [#276](./wj-grid-276-cell-selection.md) D2 when any row did. `cellRangeChange` is sent again only when the row objects are other ones, as today. A drag that marks goes on under the same rule:
  its anchor, and what Escape brings back, are found again by key. A press that is no drag yet, and a fill, end when any row comes, goes or moves, as today; `page` keeps its meaning.
- **D6. The rest is as it is.** Focus on a row that goes moves to the row that takes its index (#258). A selected row that goes keeps its key in `selectedKeys`, so it is selected again if it is back; the app takes it out where it deletes it. An open field
  of a row that goes ends with "Not changed" (#279). An unsaved change stays aside (#281, D4). Nothing is announced: only the app knows whether it matters.
- **D7. Owners.** `core/logic/row-changes.ts`: D1. `core/logic/sort-changes.ts`: D2, pure, used by a `linkedSignal` in `RowModel`. `core/logic/quick-filter.ts`: D3. `grid/row-anchoring.ts` and `core/logic/kept-row.ts`: D4, and `grid/row-measure.ts` for a grid at its start. `features/cell-selection/cell-selection.ts` and `range-drag.ts`: D5.

## Alternatives

- **A store class with `add` and `remove`.** One more object to learn for what a signal and one function do; `wjGridDraft` takes any signal too.
- **The browser's own scroll anchoring.** The rows are placed with `transform`, which it does not follow, and Safari has none.
- **Keep the sorted order until the user sorts again.** The header would say an order the rows do not have.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| An app that maps every row to a new object on each change | all rows then count as changed: a full sort, as today; keys still anchor the view (D4). The README says so |
| A `value` or `format` that reads other state | read for all rows each time (D2, D3); the bench confirms that this fits the goal |
| Scrolling while a finger or a wheel scrolls stops the inertia in some browsers | only when a row above the view came or went; measured by hand on Chromium, noted for Safari |

## Implementation Plan

One PR: D1; D2 and D3 with a bench (100 changed rows of 50 000, sorted by text; numbers in the PR); D4; D5; a demo with rows that come and go on a timer the user starts; README, API report, and the roadmap, whose "without replacing the array" becomes a new array with few differences.

Specs, test first: D1 for each option, both at once, the same array; D2 against a full sort with random changes, equal keys, empty values, two sort keys, a row twice, a reordered source; D4 with a row added and removed above, in and below the view, at the start, with focus,
content heights, cards, pinned rows, a sort at the same time, the anchor gone; D5 with a row added above, between and below, and during a drag. By hand: 360, 840 and 1280 px.
