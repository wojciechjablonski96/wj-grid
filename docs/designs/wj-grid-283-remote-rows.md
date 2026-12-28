# wj-grid #283: rows read from a server

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#283](https://github.com/wojciechjablonski96/wj-grid/issues/283)
- **Builds on:** [#260 sorting](./wj-grid-260-sorting.md), [#269 pagination](./wj-grid-269-pagination.md), [#272 filters](./wj-grid-272-column-filters.md), [#273 filter interface](./wj-grid-273-filter-interface.md), [#281 drafts](./wj-grid-281-row-batch-undo.md), [#282 row changes](./wj-grid-282-row-changes.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

Until now the app gives the grid every row, and the grid sorts, filters and pages them. With this issue a server may do that. The app says how to read one page of rows; the grid says which page, in which
order and with which filters, and shows what is under way or went wrong.

```ts
protected readonly shifts = wjGridRemoteRows({
  params: () => ({ unitId: this.unitId() }),
  maxSortKeys: 1,
  load: ({ page, size, sort: [key], quickFilter, params }) =>
    this.api
      .shifts({ ...params, page, size, q: quickFilter, sort: key?.columnId, direction: key?.direction })
      .pipe(map(({ content, totalElements }) => ({ rows: content, total: totalElements }))),
});
```

```html
<wj-grid #grid [rows]="shifts.rows" [remote]="shifts" [rowId]="shiftId" ... />
<wj-grid-paginator [for]="grid" />
```

With a paginator one page is shown at a time. Without one, or with one in `load-more` mode, the next page is added below.

Two words are used with one meaning. The **question** is the sort, the filters, the quick filter and `params`. The **view** is the question with a page and a size.

## Goals

- `load` is all an app writes; `RowModel`, the sort, the filters and the paginator keep their API.
- `rows` stays what the grid shows, so a draft (#281), `withRowChanges` (#282), selection, editing and copying work as they do now.
- An answer that comes late, or to a question no longer asked, never shows.

## Non-Goals

- Rows that are not loaded yet inside the list, as grey lines the user can jump to. See Alternatives.
- Acting on rows that are not loaded ("select all 40 000"): the page of the app offers that, with its own words.
- Writing to the server, live updates ([#284](https://github.com/wojciechjablonski96/wj-grid/issues/284)), groups made by a server (#285).

## Decisions

- **D1. `wjGridRemoteRows<T, P>({ load, params?, pageSize?, maxSortKeys? }): WjGridRemoteRows<T>`,** called in an injection context: destroyed with it, it gives up what is under way. One serves one grid; a second one is refused with a dev warning.
  - `load(request, abortSignal)` returns a `Promise`, or an object with `subscribe` such as an `Observable`: the package needs no RxJS. The first value counts; giving up unsubscribes, and aborts the signal. It runs untracked. What it throws is a failure too.
  - `WjGridRowsRequest` is `{ page, size, sort, filters, quickFilter, params }`: `page` from 0, as `Page` in `05-api.md`; `sort` has the keys that take effect; `filters` has those that take effect, by column id, as typed, not folded; `quickFilter` is trimmed.
  - `params` is what else the server is asked: the function is tracked, and its value is compared by value.
  - The answer is `{ rows, total? }`; `total: null` is as leaving it out (#715). A paginator needs `total`; without it the grid warns in dev mode and counts the rows it knows.
  - It has the signals `rows`, `total` (`undefined` when not known; the latest answer's), `status` (`'loading' | 'ready' | 'error'`), `failure` (what `load` threw), and the methods `retry()`, `reload()` and `update(change)`.
- **D2. The input `remote`.** With it, `RowModel` neither sorts, filters nor cuts `rows`: the server did. The headers show the sort and the filters as ever. `rowFilter` does nothing, with a dev warning, as a function cannot be sent.
  - The grid writes the view to the remote from an `afterRenderEffect`, so a paginator is bound by then, and compared by value. Changes in one step make one request.
  - `BoundPager` also gives the page and the size asked for, which `range` clamps. A total clamps only the pages of the question it answered: for a new question the page is not clamped until its answer. The last total survives a failure. So a saved page 4 is asked for once, whatever comes of it.
  - `RowModel.rowCount`, which the paginator and `filteredRowCount` read, is the `total`, else the rows loaded. An empty answer while a filter takes effect says `noMatchingRows`.
- **D3. When it asks.** Each new view asks at once: the fields of the filters wait for the typing already (#273, #274). What is under way for another view is given up. A new question shows the first page: the user's sort or filter as #269 does, `params` in the same way. A
  sort or filter that the app writes keeps the page, as today.
- **D4. While it waits.** The rows shown stay until the answer, so the user can go on reading and focus is not lost. The grid is `aria-busy` and draws a line that moves along the bottom of the header; with reduced motion the line stands still. Nothing is
  announced at the start. With no answer yet, it is the `loading` state of today; after an answer without rows the `empty` state stays.
  - The answer to another view starts at the top: the grid scrolls to its start, and focus, when it is on a data row, stays by key or goes as #258 says. `RowAnchoring` compares the view that the shown rows answer, not the one asked for, so it does not run then.
  - The announcements of the paginator and of the filters (#273), and the paginator's scroll, wait for the answer, and are dropped when it fails. That of the filters gives only the rows left: how many there are without filters is not known.
- **D5. When it fails.**
  - A view whose rows are not shown yet: the rows go, as they would contradict the header, and the grid is in its `error` state, with a button "Try again" after the app's `wjGridError` content. The button is a normal Tab stop, outside `role="grid"` as that content is. The headers and the cells of the filter
    row stay Tab stops, as another sort or filter is a way out. `retry()` asks the same view again. Pressing the button moves focus to the active header cell, in cards to the state cell; when the rows are there it goes to the first row, unless the user moved it.
  - A `reload()` or a next page (D6): the rows stay and there is no `error` state, but `status` is `'error'`, and `retry()` does the same again. For a page with a paginator the grid shows a strip below the rows, that of D6, with `rowsFailed` and the button. In any strip, pressing the button moves focus to the active cell without scrolling, as the button goes.
  - Both are announced with `rowsFailed`.
- **D6. The list (no paginator, or one in `load-more` mode).** The rows are the pages 0 to n of the question, joined. A failed page takes nothing away, and none is dropped.
  - Without a paginator the grid asks for the next page of `pageSize` (50) when the last rendered row is less than one height of the grid from the end; it checks after every answer too. In `load-more` mode the button asks, one request for each batch it shows and has not, and after `update()` maybe more, one after the other; it counts the rows that are there, and the total is at least one more while the list goes on (#739). While one is under way it does nothing, and after a failure it asks that one again. A new question resets `pageIndex`, and so does another source, as it would be asked for every page of the old list (#748, #776); in `pages` mode the page is one request, and stays the application's.
  - The next page is the one after the last answered; after `update()` it is the one that holds the first row of the server the list may not have, as the rows after a removed one move up (#739). That needs `rowId`: a row without an id is a new one when it is read again, so taking it out goes back to no page. The end is an answer with fewer rows than `size`, counted before any is left out, or pages × size that reach `total`.
  - Rows with a key that is there already are left out; the grid gives its `rowId`, so the app says it once. A page with the same rows as the one before ends the list, as the server may send it for ever; what was sent before an `update()` does not count. It ends too early when others add exactly one page of rows between two answers: the two look the same, and `reload()` gives the rest. After another page with nothing new the next one is asked for, until such pages in a row had more rows than the list: the server started over (#739). The reason: with pages by number, a row added on the server meanwhile comes twice. When a row is removed there without `update()`, or a saved change moves one in the order of the server, another may be missed until `reload()`; the documentation says so.
  - Below the rows, outside `role="grid"`, a strip says "Loading more rows", or "More rows could not be loaded" with "Try again". It is in the Tab order after the grid. A failure is announced, and "100 of 312 rows loaded" too when it follows a key; a scroll
    announces nothing. A failure stops the asking until "Try again" or a new question.
  - `aria-rowcount` is the total with the header and pinned rows, `-1` when it is not known. Ctrl+End and Page Down go where they go today, in the loaded rows, which loads more.
  - With `growWithRows` every row is drawn, so the end is always near: without a paginator the grid adds nothing by itself and warns in dev mode. The same when it has no height of its own and is taller than the window.
- **D7. Pages are kept.** With a paginator in `pages` mode, the last 10 pages of the question and size are kept, so going back is at once. They go with a new question, a new size, an answer with another `total`, `reload()` and `update()`.
- **D8. After a change.** `update((rows) => withRowChanges(rows, …))` changes the rows shown, for what the app knows without asking; `total` changes by the difference in rows. When it leaves no rows but `total` is more than 0, it reloads. `reload()` asks again for what is shown, in a list page by page from the first, at least as many rows as are shown (#739), and
  puts it in place when all is there: rows, focus and view stay by #282. A page that is now after the last one shows the last one (#269), which is asked for. Both give up what is under way and ask it again: an answer read before the change would undo it.
- **D9. Sort keys.** `maxSortKeys` limits the keys that take effect to the first ones, also in a bound or restored sort, and what the user can add: with 1, Shift sorts by the column alone, and "Add to sort" is not offered; with more, a full sort takes no other key. Without any
  key `sort` is `[]`: the server answers in its own order, and no header has an arrow.
- **D10. Values of a filter.** The list of values of a column (#273) is made from all rows, which the grid has not. With a remote it is offered for a column with `filterValues`, a list or signal of `{ key, label }` on `WjGridColumn`, with keys as in `filters` and `null` for blank, and for `boolean` columns: yes, no, blank. It has no counts, and an
  open dialog follows the signal. Other columns filter by condition only.
- **D11. Selection and undo.** `selectedKeys` holds keys of any page, and the announcement counts them all. Ctrl+A and the checkbox of the header are about the loaded rows. Undo works on the loaded rows and drops a step whose rows are not there, as in #281; the README advises `clearHistory()` on a page change.
- **D12. Owners.** `core/remote/wj-grid-remote-rows.ts`: the object, with `core/remote/kept-pages.ts` (the pages kept) and `load-once.ts` (one request). `core/contracts/remote-port.ts`: what the grid needs of it, `show(view)`, whose view says whether it is a list up to a page, reached through a `WeakMap` as the grid's own ports are, and not in the public type. `grid/remote-link.ts`: what D2 to D6 ask of the grid, in one place.
  `grid/row-model.ts`: D2, D10. The strip is a component in `features/pagination/`, where the pager's texts are.

## Alternatives

- **All rows in the list at once, the missing ones as grey lines** (a block cache over the whole list). The user could drag the scroll bar to row 20 000; but every feature that reads a row (values, selection, ranges, copying, editing, cards, heights) would have to deal with one that
  is not there, and in a list sorted and filtered by a server nobody looks for "row 20 000". A paginator jumps. Rejected; the `load` contract would allow it later.
- **One input, `[rows]="shifts"`.** Shorter, but a draft between the remote and the grid would hide it.
- **`resource()` of Angular.** It holds one value for one request: joined pages, kept pages and an error beside the rows would be built around it.
- **Events only (`queryChange`), and the app does the rest.** That is what every app would write again, with its races.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Offset pages shift when rows change on the server | keys are not doubled (D6); `reload()`; stated in the README |
| A long list keeps every loaded row in memory | as with rows in memory today, 50 000 are fine; a paginator for more |
| `reload()` of a long list asks many pages, one after the other | the old rows stay meanwhile; the README advises `update()` after an edit |

## Implementation Plan

1. **PR 1:** all but D6 (so without `pageSize`) and the lists of D8, but with the strip for a failed `reload()`, with a paginator in `pages` mode, and a dev warning without one; texts; a demo with a made-up server that is slow and can fail; README, analysis, API report.
2. **PR 2:** D6, D8 for a list.

Specs, test first: the pure pages; the remote with a `load` under the test's control (late, out of order, failed, given up, destroyed, a Promise, an Observable-like that answers at once); the grid with sort, filter, quick filter, page, size, saved state, no doubled request; states, retry, focus and announcements;
a draft and a selection over pages; the end of the list by keyboard and scroll. By hand: 360, 840 and 1280 px, dark, forced colours, reduced motion.
