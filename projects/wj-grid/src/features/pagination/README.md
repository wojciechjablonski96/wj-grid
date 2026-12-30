# pagination

## Overview

`WjGridPaginator` (`wj-grid-paginator.ts`) pages the rows of a `wj-grid` (#269). It is a sibling
of the grid, bound with `[for]="grid"`, and owns `pageIndex` and `pageSize`. The grid cuts its
sorted rows to the range the paginator gives, so sorting and the row keys still see every row.
Two modes: `pages` shows one page at a time with first, previous, next, last and a page size
`select`; `loadMore` shows the first `pageIndex + 1` batches of `pageSize` rows and one button
that adds the next batch. `pager-math.ts` holds the pure arithmetic: page count, the clamped page,
the range of either mode, the next batch and the page after a size change.

## Interface

- Finds the grid's `PagerPort` (`../../core/contracts/pager-port.ts`) with `gridPortsOf`
  (`../../core/services/grid-ports.ts`), a `WeakMap` from grid to ports: no DOM lookup and no
  injection, so it works wherever the grid is, before or after it in the template. A sibling is
  the recommended place.
- `bind(pager)` gives the grid a `BoundPager`: the `range` signal, `requested` (the page asked for, not clamped, as
  only a server knows how many there are, #283), `viewChangedByUser`, `showFirst`, for when a server is asked
  something else, and `showRow`, which brings a row into the range for the find (#882) and neither scrolls nor
  announces. It
  returns the function that unbinds, or `null` when another paginator is already bound.
- Reads `rowCount` from the port, and calls `showStart` and `announce` after each user action. With rows of a
  server both wait for the answer, so `announce` takes a function. In a list of a server `listedRows` counts the
  rows here, as `update()` adds and removes some (#739). While `isUnanswered`, the button of `loadMore` calls
  `askAgain`, so that it does not skip a page after a failure.
- When a server groups the rows (`hasGroupPages`, #785) a page is of outermost groups: the counts are of groups and the texts
  say so. What is open is on the page of its group in full.
- `WjGridLoadStrip` (`wj-grid-load-strip.ts`), which the grid draws below the rows: that a server's next rows are on
  their way, or why they did not come and "Try again" (#283). Not public.

## Invariants

- One paginator per grid: a second one is refused with a dev warning and does nothing.
- The shown page is `pageIndex` clamped to the last page (D5); `pageIndex` keeps the requested
  value until the next user action.
- In `pages` mode a user sort (header click, keys, menu) sets `pageIndex` to 0; in `loadMore`
  mode it writes nothing, as the range starts at row 0. A sort, a `setState` or a row
  change written by the app keeps it. The app resets `pageIndex` itself when its own row changes
  call for it.
- A size change keeps the first shown row on screen: `floor(start / newSize)` (D11).
- A runtime `mode` change keeps `pageIndex`; its meaning follows the new mode.
- A disabled control uses `aria-disabled`, so focus stays on it (D6, D10). Each control names
  the grid with `aria-controls`.
- Destroying the paginator, or switching `for` to another grid, unbinds it: the grid renders all
  its rows again.

## Side Effects

- Writes only `pageIndex` and `pageSize`. In `pages` mode asks the grid to show the first row of
  the page (`showStart`: scrolls a scrolling grid to the top) and announces the new range in the
  grid's live region; in `loadMore` mode nothing scrolls and it announces the rows shown.
- Styles sit in `@layer wj-grid` and read the grid's theme variables (D12): set them on a common
  ancestor of the grid and the paginator.

## Verification

- `pager-math.spec.ts`, `wj-grid-paginator.spec.ts`
- The DOM spec `../../grid/pagination.spec.ts`
- Run: `ng test wj-grid --include='**/pagination/**/*.spec.ts'`
