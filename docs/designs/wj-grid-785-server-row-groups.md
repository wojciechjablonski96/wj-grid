# wj-grid #785: rows grouped by the server, with totals

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-28
- **Issue:** [#785](https://github.com/wojciechjablonski96/wj-grid/issues/785)
- **Builds on:** [#283 remote rows](./wj-grid-283-remote-rows.md), [#285 row grouping](./wj-grid-285-row-grouping.md), [#269 pages](./wj-grid-269-pagination.md), [#275 row selection](./wj-grid-275-row-selection.md), [#282 changes of rows](./wj-grid-282-row-changes.md), [#290 export](./wj-grid-290-export.md), [#788 public API](./wj-grid-788-public-api-review.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A grid with `remote` has only some of the rows, so it cannot group them: `groupBy` does nothing there (#285, D13). With this design the server makes the groups. The app adds one function, `loadGroups`, beside `load`:

```ts
readonly orders = wjGridRemoteRows<Order>({
  load: (request) => this.http.post<WjGridRowsPage<Order>>('/orders/rows', request),
  loadGroups: (request) => this.http.post<WjGridGroupsPage>('/orders/groups', request),
});
```

```html
<wj-grid [rows]="orders.rows" [remote]="orders" [columns]="columns" [(groupBy)]="groupBy"
  [rowGroupsOpenByDefault]="false" />
```

The rows are grouped by country, then by status, and the groups start closed. The grid asks, in this order:

| When                          | Function     | `group` of the request                                                      | Answer                                             |
| :---------------------------- | :----------- | :-------------------------------------------------------------------------- | :------------------------------------------------- |
| The grid is shown             | `loadGroups` | `[]`, with `columnId: 'country'`                                            | `{ key: 'IT', label: 'Italy', count: 1200, … }`, … |
| The user opens "Italy"        | `loadGroups` | `[{ columnId: 'country', key: 'IT' }]`, with `columnId: 'status'`           | `{ key: 'open', count: 300, … }`, …                |
| The user opens "open"         | `load`       | `[{ columnId: 'country', key: 'IT' }, { columnId: 'status', key: 'open' }]` | the first 50 rows of the 300                       |
| The user scrolls to their end | `load`       | the same, with `pageIndex: 1`                                               | the next 50 rows                                   |

Three words are used below:

- The **content** of a group is what is directly in it: groups, or rows in an innermost group. The outermost groups are the content of the grid.
- A group is **complete** when its content and that of every group in it has been read to the end. A closed group that was never opened is not complete.
- A **gap row** is the row that an open group shows after its content while there is more to read.

## Goals

- `groupBy`, `openRowGroups`, `rowGroupFooters`, the label template and the menus work as with rows in the browser.
- An app that does not group changes no code: its `load` gets one more field, which is empty. An app that posts the whole request to a server that refuses unknown fields has to leave it out; the guide and the text of the PR say so.
- Only what the user looks at is asked for, however many groups are open.
- The grid never shows a number, or the checkbox of a group, as if it knew rows that it has not. The checkbox of the header is about the loaded rows, as in the flat list (#283, D11).

## Non-Goals

- A tree paged or filtered by a server. `lazyChildren` (#286, D6) stays as it is, and `parentId` with `remote` too.
- Selecting rows that are not loaded, as "all of Italy but these two". It needs a selection that is not a list of keys, for the flat list too.
- Reading totals again by itself after a change of a row (D8).
- A total of the whole grid, as in #285.

## Decisions

- **D1. The contract.** `WjGridRemoteOptions` gets an optional `loadGroups(request, abortSignal)`, which answers as `load` does, with a `Promise` or something to subscribe to.

  ```ts
  /** One group around what is asked for. */
  export interface WjGridGroupStep {
    readonly columnId: string;
    /** As in the filter by a set of values; `null` for blank. */
    readonly key: string | null;
  }

  export interface WjGridGroupsRequest<P = undefined> {
    // pageIndex, pageSize, filters, quickFilter and params, as in WjGridRowsRequest.
    /** The keys that order these groups: of `columnId`, or of a column in `aggregates`. */
    readonly sort: readonly WjGridSortKey[];
    /** The group whose groups are wanted, from the outermost; empty for the outermost groups. */
    readonly group: readonly WjGridGroupStep[];
    /** The column whose values make the groups. */
    readonly columnId: string;
    /** The totals wanted, by column id; `'custom'` for a column whose `aggregate` is a function. */
    readonly aggregates: Readonly<Record<string, WjGridAggregateName | 'custom'>>;
  }

  export interface WjGridServerGroup {
    readonly key: string | null;
    /** What the user reads; without it the grid makes a text from `key`. */
    readonly label?: string;
    /** The rows in it with the filters, those of inner groups too. */
    readonly count: number;
    readonly totals?: Readonly<Record<string, unknown>>;
  }

  export interface WjGridGroupsPage {
    readonly groups: readonly WjGridServerGroup[];
    /** The groups of all the pages. A paginator needs it. */
    readonly total?: number | null;
    /** The rows in all these groups; read for the outermost ones only. */
    readonly rowCount?: number | null;
  }
  ```

  - `WjGridRowsRequest` gets `group: readonly WjGridGroupStep[]`: the innermost group whose rows are wanted, `[]` when the rows are not grouped. #788, D7 allows a new field there. In a group, `total` of the answer is the number of its rows.
  - `WjGridAggregateName` is a new name for `'sum' | 'count' | 'min' | 'max' | 'average'`, the names `WjGridAggregate` has today.
  - `key` is what `valueKeyOf` (#272) gives for the rows of the group, the same text that `filters` and `filterValues` use: `YYYY-MM-DD` for a date, `valueKey` of the column when it has one, else the value as text. So the path of a group (#285, D2) is the same with and without a server, and a saved `openRowGroups` holds for both.
  - `loadGroups` is there or not for the life of the object. Without it `groupBy` does nothing, no menu offers grouping, and the dev warning says what to add: `"groupBy" with "remote" needs "loadGroups", as the grid has only some of the rows.`
- **D2. What the server decides.** Which groups there are, their order, counts, labels and totals. The grid computes none of them, but for the counts after a change (D3). Amended by #989: a `key` that is a number or a boolean is read as its text, as in a pivot (#889, D2).
  - `sort` of `loadGroups` holds only the keys that can order groups, after `maxSortKeys`. The server orders by the first one, else by the value of `columnId`, ascending, blanks last, which is what #285, D2 does. `load` gets every key.
  - `aggregates` has every column with an `aggregate`, hidden ones too, so showing a column asks for nothing. A function as `aggregate` is not called. A total that the answer leaves out is blank.
  - A total has no row it comes from, so its text is `aggregateFormat(total)`, else a default text: that of a number for `sum`, `count` and `average`, that of the column's type for `min`, `max` and a function. The name of the aggregate decides, not whether the total has a row, in `totalText` and in `totalCell`. `format` needs a row and is not called.
  - The label is `label`, else the one that `filterValues` of the column has for the key, else the text of the day for a date column without a `valueKey`, else yes or no for a `boolean` column, else `key`; "Blank" for `null`. A label that depends on the language comes from `loadGroups` with the language in `params`, or from a `wjGridRowGroupLabel` template.
  - A group whose key is there already in the same parent is left out, as a repeated row is (#283, D6).
- **D3. Which rows are in which group, and how many.** The server's answers say it, until the user or the app changes a row.
  - **The group of a row.** When a row comes, the grid keeps two paths for its key: the one it was asked for, and the one its own values give. While its values give the same path as when it came, it is in the group it was asked for. So a server whose keys differ from the grid's (a day in UTC, upper case) still shows every row where it put it; in dev mode the grid warns once that the two differ.
  - **A row that changes.** When its values give another path, it goes to that innermost group if it is there, after the rows that are loaded in it. While that group is not there, the row is shown where it was, as an edited row of the flat list keeps its place; it goes when the group comes, or with `reload()`. Only the place waits: for the counts and the next block (D8) the row has left its old group at once. So a row with a draft or an error never vanishes because its group is not loaded.
  - **A row that the app adds** with `update()` has only its own path. Its place in the group is the one it has in the list. If the group is not there the row is not shown, cannot be selected, and a dev warning says to call `reload()`. The grid makes no group by itself: it cannot know whether the server has one with more rows.
  - **One key is in one content only**, and the latest answer wins: a row that comes again for another group leaves the first one. Except when its values give the first one: then it stays there, and a warning in dev mode says that `load` answered with rows of another group. Else a server that ignores `group` would send the same rows to and fro for ever. A row that moved belongs to the content of its new group, and stays when the old one is dropped.
  - **The count** is the server's number, plus the rows that a change has brought into the group since the number was read, less those it has taken out. This is so for every group that is there around the old and the new path of the row. Rows that come with an answer change nothing. A newer number replaces it and starts again from no changes: that of `loadGroups`, or the `total` that `load` gives for the group.
    - Two exceptions: the count is never less than the rows there, and in an innermost group whose content has ended it is the number of rows there. Neither holds for old content (D4): there the server's number is the newer one.
    - Changes come in two layers. `update()` changes the rows of the store, which keeps the number with those changes. A draft (#281, D4) changes only the rows that the grid is given, so `placeInGroups` adds the difference between the paths of the store's rows and those of the grid's, each time anew: a draft that is discarded takes its change back, and a newer number of the server does not lose it.

    | One level: country                                        | Italy | France |
    | :-------------------------------------------------------- | ----: | -----: |
    | The groups come                                           |  1200 |    300 |
    | Italy is opened, 50 rows come                             |  1200 |    300 |
    | One of them is changed to France and saved                |  1199 |    301 |
    | France is opened; its answer has that row too, no `total` |  1199 |    301 |
    | `reload()`; the server says 1199 and 301                  |  1199 |    301 |

  - A group goes when its content has ended and nothing is left in it, not when a number comes to 0.
  - `GroupRow` gets `count`, `label`, `totals` and `isComplete` as fields of its own. For rows in the browser they are derived from `rows`, as today. With a server `rows` may be empty. D13 lists who reads `rows` for them today.
- **D4. When content is asked for.** Each content, that of the grid too, is in one of these states:

  | State      | What it is                     | What asks for it                           | It shows                                     | Read to the end |
  | :--------- | :----------------------------- | :----------------------------------------- | :------------------------------------------- | :-------------- |
  | not loaded | nothing has come               | opening the group; the queue               | a gap row                                    | no              |
  | loading    | a block is on its way          | nothing                                    | what is there, a gap row                     | no              |
  | part       | some blocks are there          | the queue; the gap row                     | what is there, a gap row                     | no              |
  | ended      | all is there                   | nothing                                    | what is there                                | yes             |
  | old        | it is from before a `reload()` | opening the group; the queue; the gap row  | what is there, a gap row if it had not ended | no              |
  | failed     | the last request failed        | "Try again"; opening the group; `reload()` | what is there, a gap row                     | no              |

  - **A group that the user opens** asks at once, beside the queue. Three groups opened quickly are three requests.
  - **The queue** asks for the rest, one request at a time, the topmost first, an outer content before those in it. It asks for a content when its gap row, or any row of an old one, is in view or less than one height of the grid below: the rule of the flat list (#283, D6). Nothing above the view is asked for. After each answer the grid looks again. This covers groups open by `rowGroupsOpenByDefault`, a restored `openRowGroups`, `openAllRowGroups()`, the next rows of a long group and the end of the outermost groups. With 500 open groups the first answers fill the view and the rest is not asked for. Amended by #989: the one request is for the content of the page shown; one for a page that the user left does not make the queue wait.
  - **A block** has `pageSize` entries, that of the options, also when a paginator has another size. The content has ended after a block with fewer entries, when the `total` of the answers is reached, or when the server repeats itself (#283, D6). `count` never ends it, as it may be out of date; without `total` this costs at most one empty answer per group.
  - **Closing a group** gives up every request in it. What was loaded stays, so opening it again asks only for what was given up, failed or is old.
  - **A failure** pauses the queue until a request succeeds: one after "Try again", an opened group, a new question or `reload()`. So a server that is down gives one failure, not one for each gap in view. The other gap rows can still be pressed.
  - **A grid as tall as its rows**, with `growWithRows` or without a height of its own, has every gap in view. There the queue asks only for the first block of each open group, and the gap row has a button for the rest. The outermost groups keep the rules and the warning of the flat list. The guide advises `[rowGroupsOpenByDefault]="false"` there.
  - `openAllRowGroups()` opens the groups that are there, as today; groups that come later follow `rowGroupsOpenByDefault`. Its documentation says so.
- **D5. The gap row.** It comes after the content of the group and before its footer, with one cell over all the columns, and is a card in cards. Its class `GroupGap` and `GroupFooter` get one base class, `GroupEnd`: a row that the grid adds at the end of a group. What asks for a footer today to know where a group ends asks for the base class (D13).

  | It is                            | It shows                                                             | Enter or a click |
  | :------------------------------- | :------------------------------------------------------------------- | :--------------- |
  | waiting, the rest is known       | `showMore(n)`, "Show 50 more"; `n` is a block, or the rest when less | asks             |
  | waiting, the rest is not known   | `showMoreOfGroup`, "Show more"                                       | asks             |
  | loading, or a new question waits | `moreRowsLoading`, or `moreGroupsLoading` where groups come          | nothing          |
  | failed                           | `moreRowsFailed` or `moreGroupsFailed`, and `retry`, "Try again"     | asks again       |

  - The rest is known from `total`, or from `count` for rows. When `count` leaves nothing, the rest is not known.
  - It is indented as the content is, is as tall as a row of the density, and has no checkbox. A range, marked cells and a fill pass over it as over a footer. Left on it goes to the group row.
  - Its key is another one for each block. When rows take its place its key is gone, so focus keeps its index (#258) and is on the first row that came. `heirOf` gives the group row when the group closes.
  - The group row stays where it is when its rows come, though it is made again. This amends #282, D4: the anchor is the first row in view that is still in its place. A group row counts as the same by its key; another row that is a new object does when the same row follows it and no row in view is the same object as before: rows edited together and sorted elsewhere do not take the view along. For the same reason a changed row after a group row does not say that the group stayed.
  - The first load is announced after 500 ms, as in a tree (#286, D6). `rowGroupOpened` says the count at once, as the server gave it. A failure is announced. Rows that come are announced with `rowsLoaded(loaded, count)` of their group, or `groupsLoaded(loaded, total)` when it has groups in it, only when a key or a click asked for them; those that scrolling asked for are not.
  - What `loadGroups` or `load` threw for a group goes to the `ErrorHandler`, once for each failure.
  - `status`, `error` and `retry()` of `WjGridRemoteRows` are about the outermost groups, as they are about the flat list today, with its error state and its strip. `status` is `ready` while the content of a group loads or is old.
- **D6. Pages.** With `remote` a paginator pages the outermost groups, not the rows shown: the server cannot know which groups are open. An open group is on its page in full, with its gaps. This differs from #285, D12, where a group may go on over the next page.
  - `pageSize` of the paginator is a number of groups, and `total` is that of the groups. The texts that say "rows" get a twin that says "groups": `groupsPerPage`, `groupPageRangeSpoken`, `allGroupsShown`, `groupsShown`.
  - So the port says two numbers, of rows and of outermost groups. The last page is computed from the groups; everything that says "rows" reads the rows.
  - In `loadMore` mode, and without a paginator, the outermost groups are one list that grows at its end.
  - The last 10 pages are kept (#283, D7) with the content of their groups. A page that goes takes that content with it.
  - `filteredRowCount`, `WjGridRemoteRows.total` and what a filter announces stay numbers of rows: `rowCount` of the answer. Without it `total` is `undefined`, and the grid counts the rows of the groups that came.
- **D7. A new question.** `groupBy` in effect and `aggregates` become part of the question, beside the sort, filters, quick filter and `params`. A new question gives up every request, of groups too, and drops all content when its first answer comes. Until then the old groups stay, as in #283, D4, and their levels, labels, totals and roles are those of the `groupBy` that was answered, not of the model: going from country to status, or from groups to none, never shows old rows under new levels. Only the menus and the texts about grouping read the model. The old groups open and close, but ask for nothing; their gap rows show that they load. After the answer open groups ask by D4. Grouping by another column shows the first page.
- **D8. After a change.**
  - `update(change)` gets the loaded rows of every group in one list, in the order shown, and D3 puts the result in the groups. Counts follow; totals and the order of groups stay as the server gave them until `reload()`. The guide says so: the grid cannot compute a sum of rows it has not. Requests under way are given up and asked again, and kept pages are dropped, as in #283, D8. The grid reloads by itself only when no outermost group is left while the server has more, not when no row is loaded.
  - The next block of a content is `floor((entries read − entries that left) / pageSize)`: the entries after one that left have moved up on the server. This holds for rows, for inner groups and for the outermost ones. A row has left when `update()` removed it or gave it another path, also while it is still shown there (D3); a group has left when it went because nothing was left in it. A draft does not count, as the server knows nothing of it. Entries read twice are left out by their key.
  - `reload()` asks for the outermost groups, at least as many as are shown, and puts them in place when all are there, with their new counts. The content of a group that is gone goes with it. The rest stays and is old, in open and closed groups. D4 says when it is read again: at least as many entries as it has, replaced in one step. If that fails the old rows stay, with a gap row that has failed.
  - Undo and redo work on the loaded rows, as in #283, D11: a step whose rows are gone is dropped.
  - Rows are dragged (#289) into groups that have rows loaded. The announcement gives the position among the rows loaded and `count` as the total. A closed group is dragged only when it is complete.
- **D9. Selection.** `SelectableGroup` gets `isComplete`, and there is one also for a group without loaded rows, which is `null` today.

  | Group                                   | Checkbox                                      | It is pressed                                     |
  | :-------------------------------------- | :-------------------------------------------- | :------------------------------------------------ |
  | complete                                | as today                                      | as today                                          |
  | not complete, some loaded rows selected | `indeterminate`, also when all of them are    | unselects them                                    |
  | not complete, none selected             | `aria-disabled="true"`, empty, with a tooltip | selects nothing and announces `rowGroupNotLoaded` |

  - `rowGroupNotLoaded` is "Not all the rows of this group are loaded", the text of the tooltip too. So "Italy (1,200)" is never ticked for the 50 rows that are here.
  - "Pressed" is every way there is: the checkbox, Space, and with `selectOnClick` a click or Ctrl+click on the group row. `aria-selected` is `true` only for a complete group. A range takes the rows of a closed group only when it is complete.
  - Ctrl+A, the checkbox of the header and `selectAll()` take the loaded rows that are in a group shown, open or closed (#283, D11), and the announcement says how many.
  - After `reload()` a group that was ticked is `indeterminate` until its content is read again, and the user can unselect it at once, closed too. Keys of rows that went with their page or with the question stay in `selectedKeys`, as those of another page of the flat list do today.
- **D10. Export and print.** `getTable()` gives the loaded groups with the label, count and totals of the server, as if each were open, and the loaded rows in them. Gap rows are left out, and pinned rows are there also when no group has rows. It warns in dev mode, with the text of today, when a group is not complete or the list goes on. An app that needs every row reads them itself and gives them in `rows`, as today.
- **D11. ARIA.** `treegrid`, `aria-level` and `aria-expanded` are as in #285, D9. `aria-rowcount` is `-1` while a gap row is shown or the list goes on, and `aria-rowindex` counts the rows shown. Closed groups that are not loaded do not matter to it, as their rows are not shown. The gap row has a `gridcell` with `aria-colspan`. Among the rows of one content:

  | Row              | `aria-posinset`           | `aria-setsize`                                                 |
  | :--------------- | :------------------------ | :------------------------------------------------------------- |
  | a group          | its place                 | the groups when the content has ended, else `total`, else `-1` |
  | a row of the app | its place                 | `count`                                                        |
  | the gap row      | the one after the content | as the entries before it                                       |
  | the footer       | the last one              | as the entries before it                                       |

  When the rows there have reached `count` and the content has not ended, the size is `-1`, as the server has more than it said, or an empty answer is to come. In old content it is never less than the rows there. As today, a footer counts as one more in the set. The gap row does not: it stands for the entries to come. While the size is `-1` the footer has no `aria-posinset`. Amended by #988: on a page of a paginator both numbers of an outermost group count all the pages: its place goes on from the pages before, and the size is `total`, or `-1` without one or when it is less than the groups up to there.
- **D12. Public types that change.** `rows` of `WjGridRowGroupLabelContext` says "at least one" today. It becomes "those that are loaded: with `remote` maybe none"; `count` is all of them. Only a grid that uses `loadGroups` sees the difference. New texts, in English and Italian: the four of D6, `groupsLoaded` and `showMoreOfGroup`, `moreGroupsLoading` and `moreGroupsFailed` of D5, and `rowGroupNotLoaded` of D9.
- **D13. Owners.**
  - `core/remote/loaded-list.ts`: one list that grows by blocks: what is next, repeated entries, the end, reading again. Taken out of `RemoteStore`, which has it for rows today, and used for the outermost groups and for each content.
  - `core/remote/group-contents.ts`: the content of each group by its path, its request and its state: the table of D4 without the view, D7, D8, the paths of each row, and the counts with the changes of `update()`.
  - `core/contracts/remote-port.ts`: `connect` also gets the path of a row; the port gives the groups, `ask(path)`, `giveUp(path)` and the state of each gap. No type of it names Angular but `Signal`, as today.
  - `core/remote/remote-reader.ts`: what the two functions of the app are asked for, and what is taken of their answers. `core/remote/row-places.ts`: which loaded row is in which group, for `group-contents.ts`.
  - `core/logic/place-in-groups.ts`: D3, pure: `placeInGroups(contents, rows, pathOf)`, with the changes of drafts. `core/logic/group-end.ts` and `core/logic/group-gap.ts`: the classes of D5.
  - `grid/group-queue.ts`: the queue of D4, held by `grid/remote-link.ts`, which knows the view. `grid/row-groups.ts`: picks `groupRows` or, through `grid/server-groups.ts`, `placeInGroups`; `RowModel.canGroup` asks the port.
  - `features/row-grouping/`: the keys, announcements and component of the gap row. `features/selection/`: D9.
  - These read loaded rows, or a footer, where they need something else; each gets a spec:

    | Where                                                                                           | Today                                                                | It needs                                                |
    | :---------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- | :------------------------------------------------------ |
    | `labelOf`, `totalText`, `totalCell`, `groupOrder` in `row-groups.ts`                            | `rows[0]`, or all the rows                                           | the fields of D3; no order by the grid                  |
    | `countIn`, `placeAt` in `row-groups.ts`                                                         | loaded entries; the last group row above                             | D11; the group of a `GroupEnd`                          |
    | `groupsByRow` in `row-groups.ts`                                                                | rows and footers                                                     | every `GroupEnd`                                        |
    | `footerKeys`, `isFooter` in `row-groups.ts`, read by `selectsNothing` in `wj-grid.ts`           | the keys of footers: a gap row would be selected as a row of the app | the keys of every `GroupEnd`                            |
    | `groupLabel`, `groupLabelContext` in `wj-grid.ts`                                               | the number of loaded rows                                            | `count`                                                 |
    | `viewKeys` in `row-model.ts`, read by `selectableKeys` in `wj-grid.ts`                          | every row given                                                      | the rows that are in a group (D3)                       |
    | `shownCount` in `row-model.ts`, read by the pager                                               | the rows shown                                                       | the number of outermost groups with `remote`            |
    | `isOpenEnded`, `isCountUnknown` and the `noTotal` warning in `remote-link.ts`                   | the one `total`                                                      | the number of groups; for `isCountUnknown` that of rows |
    | `rowsText` in `grid-status.ts`                                                                  | rows shown, group rows too                                           | the rows of the app that are loaded                     |
    | `isAppRow` in `group-rows.ts`                                                                   | not a `GroupRow` and not a `GroupFooter`                             | not a `GroupRow` and not a `GroupEnd`                   |
    | `groupSpansOf` in `stuck-groups.ts`                                                             | inner groups end at a footer                                         | they end at any `GroupEnd`                              |
    | `rowCount`, `areAllFilteredOut` in `row-model.ts`                                               | loaded rows once the list has ended                                  | `rowCount` of the answer; the groups                    |
    | `placeInLevel` in `row-model.ts`                                                                | adds the start of the paginator's range                              | nothing with `remote`; the pages before since #988      |
    | `rowsNotHere`, `listedRows`, `isAtLastRows`, `rowsLoadedText`, `lastPageOf` in `remote-link.ts` | rows shown, group rows too; one total                                | the outermost groups, and their number                  |
    | `view` in `view-table.ts`                                                                       | no pinned rows when no row is loaded                                 | no pinned rows when there is no group                   |
    | `selectableGroup`, `isRowSelected` in `wj-grid.ts`; `partOf` in `row-selection.ts`              | `null` without rows; an empty list is "all"                          | D9                                                      |
    | `toggle` in `row-grouping.ts`; `positionOf`, `rowsOf` in `movable-rows.ts`                      | loaded rows                                                          | `count`; D8                                             |

## Alternatives

- **`load` answers groups or rows.** One function, but every app would have to tell two answers apart, and the type of `rows` would be a union for those that never group.
- **An input on the grid for the groups, filled by the app.** The app would write the queue, giving up and retrying of D4 to D8 by itself.
- **The whole tree of groups in one answer.** Fewer requests, but two columns with 1,000 values each may make a million groups.
- **Groups start closed with a server.** Simple, but `rowGroupsOpenByDefault` and a restored state would mean another thing with `remote`. The queue makes open groups cheap.
- **Rows placed by their own values only**, as in the browser. When a key of the server differs from the grid's, its rows are nowhere, and the queue reads the whole group to show nothing.
- **A new group made by the grid for a changed row.** "France (1)" would stand there while the server has 500 rows of France on a page that is not loaded.
- **Old content of closed groups dropped by `reload()`.** Less to keep, but the rows that were selected in it could not be unselected any more.
- **Every open group loads at once.** 50 open groups are 50 requests, most of them for rows out of view.
- **Loading shown on the group row, as in a tree** (#286, D6). It has no place for the next block of a long group, whose group row is far above. One row for loading, failure and "more" is one thing to learn and to reach by keyboard.
- **A paginator over the rows shown**, as #285, D12. Opening a group would change which groups the next page starts with, and the server would have to be told every open group.
- **A checkbox that selects the loaded rows of a group.** The user reads "Italy (1,200)", ticks it, and acts on 50.
- **A checkbox that loads the rest of the group first.** One click could ask for thousands of rows.
- **Totals changed by the grid after `update()`.** Possible for a sum, not for `min`, `max`, `average` or the app's own; some right and some old is worse than all old.

## Risks

| Risk                                                                        | Mitigation                                                                                             |
| :-------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| Keys of the server differ from the grid's: time zones, decimals, upper case | D3 keeps rows where the server put them, and warns; the guide lists the key of each column type        |
| Taking the list out of `RemoteStore` breaks the flat list                   | first PR, without other changes, under the specs there are                                             |
| Readers of `group.rows` that expect a row                                   | listed in D13; a spec for each on a group without rows                                                 |
| Rows that come above the view move it                                       | gaps above the view are never asked for; `RowAnchoring` (#282, D4) keeps the rest in place             |
| The server changes between two blocks of a group                            | as in the flat list (#283, D6): repeated rows are left out, and `reload()` gives those missed          |
| `reload()` with a group of 1,200 loaded rows is 24 requests in a row        | as in the flat list; only what is in view is read again, and a group that the user opens does not wait |
| A bigger package for apps that do not group                                 | the size of the built package before and after is written in PR 2                                      |

## Implementation Plan

1. **PR 1, `refactor`:** `loaded-list.ts` out of `RemoteStore`.
2. **PR 2, `feat`:** D1 to D5, D7, D11, D12, and the table of D13: contract, contents, queue, gap row.
3. **PR 3, `feat`:** D6, D8, D9, D10.
4. **PR 4, `docs`:** a guide page and a live example with a simulated server that is slow and can fail; the "Limits" of `data/server.mdx` and `rows/group.mdx`; roadmap.

No release between PR 2 and PR 3: pages, `update()`, `reload()`, selection and export of groups are not right before PR 3. The release PR waits for it.

Specs, test first:

- Logic: rows placed in groups against `groupRows` on random rows cut in random blocks: with everything loaded both are equal. Rows whose keys differ from the server's; a row that comes again for another group; the table of counts in D3, and counts after rows are added and removed. A draft that moves a row: changed, group opened, saved, discarded.
- Queue: with 500 open groups, the requests made are those that fill the view; one at a time; a group the user opens does not wait; a server that is down gives one failure; a grid as tall as its rows asks for first blocks only; answers of an old question are dropped, in any order of arrival.
- Gap row: each state, its keys in both directions, focus when rows take its place, when the group closes and after a failure.
- Each state of the table in D4, with what asks for it.
- A new `groupBy` while the old groups are shown: levels, labels and roles, from groups to none and back.
- `reload()` with long groups, and with a group that is gone; `update()` that moves a row to a group that is loaded, partly loaded, closed, or not there, with the next block after it, for groups that went too.
- Selection of a group before and after its last block and after `reload()`, by each way of D9; a range over closed groups; `getTable()` with gaps.
- An app without `loadGroups`: the requests and the rows are as before.

By hand: 360, 840 and 1280 px, keyboard only, light and dark, forced colours, 200 % font size, English and Italian.
