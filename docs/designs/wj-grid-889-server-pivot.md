# wj-grid #889: a pivot calculated by a server

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#889](https://github.com/wojciechjablonski96/wj-grid/issues/889)
- **Builds on:** [#888 pivot](./wj-grid-888-pivot.md), [#785 rows grouped by the server](./wj-grid-785-server-row-groups.md), [#283 rows of a server](./wj-grid-283-remote-rows.md)
- **Amends:** #888: the non-goal "A pivot by a server", D2 (without a server), D12 (when there are rows), D13 (the row of a cell), D14 (which key orders the groups), D15 (boxes of groups), D17 (when the number of columns is announced), D19 (the port). #785: D7 (`aggregates` in the question), D8 (`update()`), D9 (boxes), D10 (when a file warns). All of them only for a pivot of a server.

Code paths are relative to `projects/wj-grid/src`.

## Overview

A pivot (#888) adds up the rows that the browser has. With the rows of a server the browser has one page of them, so
today `pivot` does nothing there, and development says so. This design lets the server do the sums: the grid says what
is in the rows, in the columns and in the cells, and the server answers with groups and their cells. The panel, the
made columns, the headers, the files and the keys are those of #888. Opening a group asks for the groups in it block
by block, as in #785.

```ts
readonly shifts = wjGridRemotePivot({
  load: (request) => this.api.shifts(request),
  loadGroups: (request) => this.api.groups(request),
  loadPivot: (request) => this.api.pivot(request),
});
```

```html
<wj-grid #grid [columns]="columns" [rows]="shifts.rows" [remote]="shifts" [groupBy]="['ward']" />
<wj-grid-pivot [for]="grid" />
```

## Terms

Those of #888 (row field, column field, value, made column, path), and:

- **Question:** what the server is asked, whatever the block: filters, `params`, sort, and here the fields and the
  values (#283, #785 D7).
- **Block:** one page of the groups of one group, or of the outermost ones.
- **Columns answer:** the answer that says which paths there are (D3).
- **Wanted pivot, shown pivot:** the one that the models ask for, and the one of the rows on the screen (D7).

## Goals

- All that people do with a pivot of #888 works with a server, unless "Non-Goals" or D9 say otherwise.
- The columns are the same for every row, whatever block a row came in.
- No total is made in the browser from other totals: an average of averages is wrong.
- One question is asked once: a saved view with a sort by a made column does not load twice.
- Apps that do not use it hardly pay. Three built apps are measured before PR 1 and after each PR, in gzip: a grid
  alone and one with `wjGridRemoteRows` were to grow by at most 0.3 kB, and one with a pivot of the browser by at most
  0.6 kB. Measured after PR 2: 0.37 kB, 0.6 kB and 1.34 kB, which is 0.2 % to 0.6 % of each app. The estimate was too
  low, and the difference stays: `wj-grid-pivot` cannot know at build time which rows its grid gets, so the reading of
  an answer and the question (D5, D11) are in every app with a pivot, and the two pivots of D7 are in the grid itself.

## Non-Goals

- The rows behind a group or a cell. An innermost group is closed, as in #888, D11. Opening a cell is something to add
  to both pivots alike, with an event that says which group and path it is, and not to this one alone.
- Columns loaded block by block. `maxColumns` limits them, to 200 by default, and all of them come at once.
- A pivot made partly by the server and partly by the browser.
- A pivot of a server's tree (#885).

## Decisions

### What is asked

- **D1. A source of its own, `wjGridRemotePivot`.** It takes the options of `wjGridRemoteRows`, with `loadGroups` and
  the new `loadPivot` both required, and returns the same `WjGridRemoteRows`. It is a function beside the other, as
  `wjGridRemoteTree` is, so that only its apps have the code.
  - `loadGroups` is required because people switch the pivot off in the panel, and the row fields stay in `groupBy`.
    `loadPivot` cannot take its place: groups are sorted by several columns, and have the totals of all columns.
  - While no pivot is wanted it works as `wjGridRemoteRows` does.
  - `pivot` with another source has no effect, and the warning of today names the function: `"pivot" needs
"wjGridRemotePivot" with "remote", and does nothing with "parentId".`

- **D2. One function, `loadPivot`, asks for groups with their cells.**

  ```ts
  export interface WjGridPivotRequest<P = undefined> {
    // pageIndex, pageSize, filters, combinedFilter, quickFilter and params, as in WjGridGroupsRequest.
    /** The group whose groups are wanted, from the outermost; empty for the outermost groups. */
    readonly group: readonly WjGridGroupStep[];
    /**
     * The column whose values make the groups. `null` asks for one group of all the rows: its cells
     * say which columns the grid makes, in which order and with which labels.
     */
    readonly columnId: string | null;
    /** The columns whose values become headers, the outermost first; maybe none. */
    readonly pivotColumns: readonly string[];
    /** What each cell shows; at least one. */
    readonly values: readonly WjGridPivotRequestValue[];
    /**
     * How the groups are ordered; `null` for their own values, ascending. Blank cells come last in
     * both directions. Equal groups go by their own values, ascending, so that pages do not overlap.
     */
    readonly sort: WjGridPivotSort | null;
    /**
     * How many paths the grid can show: different ones, of every length. With more in the whole
     * question, answers may leave `cells` out, and the one for all the rows says `pathCount`.
     */
    readonly maxPaths: number;
  }

  export interface WjGridPivotRequestValue {
    /** `null` for the number of rows, whose `aggregate` is `'count'`. */
    readonly columnId: string | null;
    /** `'count'` of a column counts its values that are not blank; `'custom'` is a function of the app. */
    readonly aggregate: WjGridAggregateName | 'custom';
  }

  export interface WjGridPivotSort {
    readonly direction: WjGridSortDirection;
    /** The cell that orders them; `null` for their own values. */
    readonly by: WjGridPivotSortCell | null;
  }

  export interface WjGridPivotSortCell {
    /** A path; empty for the total of the group. */
    readonly path: readonly (string | null)[];
    /** An index in `values`. */
    readonly value: number;
  }

  export interface WjGridPivotPage {
    readonly groups: readonly WjGridPivotGroup[];
    /** The groups of all the pages. A paginator needs it. */
    readonly total?: number | null;
    /**
     * How many different paths there are, of every length, when `cells` was left out because they are
     * more than `maxPaths`. Read only where `columnId` is `null`.
     */
    readonly pathCount?: number | null;
  }

  export interface WjGridPivotGroup {
    /** As in the filter by a set of values; `null` for blank, and when `columnId` is. */
    readonly key: string | null;
    readonly label?: string;
    /** The rows in it that pass the filters. */
    readonly count: number;
    /** The totals of all its rows, in the order of `values`. */
    readonly totals: readonly unknown[];
    /** One for each path that it has rows of. A path that is not there makes a blank cell. */
    readonly cells?: readonly WjGridPivotCell[];
  }

  export interface WjGridPivotCell {
    /** The keys of the pivot columns, the outermost first: of all of them, or of the first ones. */
    readonly path: readonly (string | null)[];
    /** The text of the last key, read where `columnId` is `null`. */
    readonly label?: string;
    readonly totals: readonly unknown[];
  }
  ```

  - Keys, labels and the texts of totals follow #785: keys are those of the filter by a set of values, and a total is
    written with the `aggregateFormat` of the column or by the name of the total. A key that comes as a number or a
    boolean is read as its text, since database drivers send `2025` and not `"2025"`, and the ids are made of keys.
  - `totals` are a list and not a record by column: two values may be of one column, such as its sum and its average.
  - With two pivot columns a group has cells for `["2025"]` and for `["2025", "Q1"]`: the first is the column "2025,
    Total" of #888, D9. In SQL these are the grouping sets of the pivot columns, and `GROUPING()` tells `["2025"]`
    from `["2025", null]`, whose last value is blank.
  - `path: []` and a path that is too long have no effect, and the first of two equal ones counts.
  - `values` always has one. When people chose none it is the number of rows, so a server has no second case.

- **D3. The columns come from one answer: the one of all the rows.** For it the grid asks with `columnId: null`,
  `group: []`, `pageIndex: 0`, `pageSize: 1` and `sort: null`. The cells say which paths there are. The totals are the
  last row, "Total" (#888, D12), and `count` says how many rows pass the filters.

  For shifts by ward, and by year in the columns, the answers to `columnId: null` and to `columnId: 'ward'` are:

  ```ts
  { groups: [{ key: null, count: 7, totals: [27], cells: [
      { path: ['2025'], totals: [17] }, { path: ['2026'], totals: [10] }] }] }

  { total: 2, groups: [
      { key: 'A', count: 4, totals: [19], cells: [
        { path: ['2025'], totals: [9] }, { path: ['2026'], totals: [10] }] },
      { key: 'B', count: 3, totals: [8], cells: [{ path: ['2025'], totals: [8] }] }] }
  ```

  - It is asked for together with the first block of the outermost groups, and both are waited for. If one fails, the
    question fails, as a page does today, and the other request is given up; when the first fails at once, the second
    is not sent.
  - It depends on the filters, the combined and the quick one too, `params`, the column fields, the values and
    `maxPaths`, and on neither the sort, the row fields nor the page. So a press on a header, another row field or
    another page asks only for groups. A reload asks for both.
  - Without row fields only this is asked for, and the block is `{ entries: [], total: 0 }`. When the columns are
    there already, as after the last row field is taken away or for a sort, nothing is asked and that block is placed
    at once.
  - `groups: []` means that no row passes. More than one group fails with an error that says so, and so does one with
    rows, pivot columns and neither `cells` nor `pathCount`. All the rows without a `count`, a cell without a `path`
    and a list that is not one are errors too; `cells: []` for all the rows counts as left out, and for a group it
    means that they are all blank.
  - So two answers cannot have different columns. A cell of a group with a path that is not among the columns is not
    shown: rows were added since the columns were read. The total of that group has it, so the row does not add up
    until `reload()`. Development warns once, and the guide says it.
  - A block without `cells`, while there are paths, makes development warn: every cell would be blank, which means "no
    rows".
  - The order of the paths is that of the answer, at each level by the first cell that has it: the server knows the
    order of months, the grid does not. A path whose outer path has no cell of its own still gets its header; the
    total column of that header is blank, and development warns.

- **D4. The sort says what it means, not the id of a made column.** `sort` of the grid has ids such as
  `pivot:[[["year","2025"]],"hours","sum"]` (#888, D5). The grid reads the path and the value from the id, and does
  not wait to know whether there is such a column. So a saved view is asked for once, and its sort is right from the
  first answer.
  - An id counts only if the columns in its path are the first column fields, in their order, its value is one of the
    pivot, and the source column of the value can be sorted. Else the next key is read. Without the first check,
    "2025" of the year would become "2025" of the field that took its place.
  - An empty path is the total of the group. The column of the labels gives `by: null`, and ascending, which is the
    order without a sort, is sent as `null`.
  - The key in effect is the one that the question has, also for the headers: `RowModel` takes it from the pivot and
    does not look for one itself. When the answer has no such path, no header shows a sort, and not that of the next
    key either. All cells of it are blank, so the server leaves the groups in the order of their values.
  - The order of the groups is that of the server, as in #785, D2.

- **D5. The question is made from the models only.** While the old answer is shown, the grid is not yet in the state
  that the models ask for (D7). A question made from what is shown would change when the answer comes, and be asked
  again. Today `sortKeys()` is of the columns shown, and cannot be used.
  - With a wanted pivot, the question has `groupBy`, the fields, the values, `maxPaths` and the sort of D4, and
    neither `aggregates` nor the sort keys of source columns: a change of these asks nothing. Without one, it is that
    of #785, with the sort keys of the source columns, also while a pivot is still shown.
  - `RowModel` gets the keys of the source columns apart from those of the columns shown, for the question without a
    pivot.
  - The component gives the part of the pivot as one signal, since the rules for what takes effect (#888, D3) are in
    it. `RemoteLink` only puts it in the view.
  - The grid asks after the first render, when a component beside it is bound. The guide says that the component has
    to be there from the start, hidden if need be, and the columns too: a panel that is made later makes the grid ask
    twice, first for groups and then for a pivot.

- **D6. Too many columns.** `maxPaths` is `max(0, floor(maxColumns / values) - 1)`, which is the limit of #888, D10
  said in paths. A server that finds more may leave `cells` out and give `pathCount`. If it sends them anyway, the
  grid counts them. Either way the panel shows the reason of today, with `(pathCount + 1) × values` as the number, and
  only the totals of the rows are shown. Cells of groups are then not read, and nothing warns of them.

### What is shown

- **D7. The pivot shown is that of the answer.** From the moment a new question is asked until it is answered, the old
  rows stay (#785, D7), so the old columns must stay too: the fields and values of the answered question make them,
  not the models. The rows and the columns change in one go, also when the pivot is switched on or off.
  - So there are two signals. The wanted pivot is that of the models: the panel, its lists and its switch, the
    question and the warnings read it. The shown one is that of the answer: the made columns, and all in the grid that
    asks whether it is pivoted. Before the first answer the shown one is the wanted one, with the labels and the total
    of each value as columns, no paths and no reason about too many. The component never reads the rows of the browser
    while a server makes the pivot: they are one page. Without a server both signals are the same.
  - What the panel changes is announced at once, without the number of columns. The number is announced when the
    answer is there.
  - If the first answer to a question fails, the grid shows the error of today, under the columns that it has before
    an answer.
  - When the component is destroyed, nothing can draw the pivot that is still shown. `RemoteLink` knows it as "the
    answer is of a pivot, and no component is bound". The grid then has no rows and is in its first load, until the
    question without a pivot is answered.
  - The header of a path has the `label` of the answer. Without one it has the text that the source column gives for
    the key, or the key when the app has taken that column away. A value whose source column is gone is not drawn.

- **D8. Groups open as in #785.** Gap rows, their keys and announcements, the queue, the paginator over the outermost
  groups, `aria-rowcount` and reload are the same code. What differs:
  - What was sent says that it is of a pivot. An innermost group then counts as complete (`isComplete`), keeps the
    `count` of the server and is never left out for having no rows, so the groups around it do too once their blocks
    are there; it has no toggle, and nothing is ever asked for it. Whether a group can open follows from its level and
    not from its inner groups, which may not be there yet.
  - The number of rows of the grid, and whether it has any, is the `count` of the columns answer for every block.
  - After a reload, open groups keep the groups inside them, with their old cells, until their block comes. Under a
    column that is new those are blank until then.
  - No row of the app is loaded, so `update()` changes no entry and no group while a pivot is shown, and development
    says to call `reload()`. While a question is under way it asks again, as today: the answer may be from before the
    change.

- **D9. What is off, beyond #888, D15.** The boxes of groups and the one of the header are not there, since no group
  has a row to mark; the rows marked before stay marked. `getTable({ rows: 'selected' })` gives those that are marked
  and loaded, and there are none.
  - Export, print and copy give the groups that are loaded. Development warns when some are not (#785, D10), and here
    that is only when a list of groups goes on: the number of rows says nothing of it, and `rows` is no way out.

### How it is built

- **D10. The columns answer is kept beside the store.** `PivotAnswers` holds the last columns answer that was shown,
  with what it was asked for (D3). `wjGridRemotePivot` makes one, and gives it to `RemoteStore`, for which it is
  optional, and to the reader.
  - What is held is the paths, their number, the group of all the rows, and the key: all that D3 names, the values
    with both their totals (D11). What is published in `place(view)` is that with the pivot and the row fields of
    `view`, since a new sort or row field uses the held answer again. It is published also for a page that was kept.
  - The members: `needs(view)` says whether the columns have to be asked for, `place(view, columns)` keeps an answer
    and publishes it, or publishes the held one for `view` when no other came, `hide()` takes away only what is
    published, and `forget()` all. A request to the reader has `columns`, which is `'ask'`, or the columns that came
    with the block before in the same run, or nothing for the held ones; its block has them too.
  - The store asks for the columns with a block of the outermost groups when a reload is due or `needs` says so. In a
    run of several blocks only the first asks. The answer goes with the run, and is held in `place()`, in the same
    step as the entries, also when the view does not change, as in a reload. A run that fails, is given up or ends
    after the last page drops it, and the next one asks again.
  - When a page fails, what is held stays. So going back to a page that is kept shows it with its columns.
  - It is forgotten when an answer without a pivot is placed, and when the grid goes: a `reload()` or an `update()` in
    between would leave it old, and nothing would renew it.
  - The reader looks up the held paths for the warnings of D3, which can come from any block, and keeps nothing
    itself.
  - A spec has each of these: a reload; one question, another, and the first again before the answer; a reload and
    then the next page; a page that fails and then the one before; a list of several blocks; a page after the last;
    the pivot off, a reload or an update, and on again; the last row field taken away; another grid.

- **D11. Cells are totals under made ids.** The reader writes each cell into the `totals` of its group, under the id
  of the made column, and `GroupTexts` reads them there today. So a group needs no new member, and the row of a cell
  is that of the group itself, or `null` when the id is not among its totals.
  - The id of a made column has the total as people chose it, `null` for that of the column (#888, D5), and the
    request has its name. The view carries both, else the widths and the sorts that were saved without a server would
    be lost.
  - The server's side makes the paths, the group of all the rows and the number of paths, and gives them to the
    component through the port. So the code goes with `wjGridRemotePivot`, and the panel only chooses between what the
    port has and its own rows. The layout and the plan get the fields and the values as arguments, those of the wanted
    or of the shown pivot, and do not read the models.

- **D12. The ports.**

  ```ts
  /** In core/contracts/remote-port.ts: what is asked of a pivot; a part of `RemoteView`, or `null`. */
  export interface PivotQuestion {
    readonly columns: readonly string[];
    /** `chosen` is in the ids, `aggregate` is what the server is asked for. */
    readonly values: readonly PivotQuestionValue[];
    readonly sort: WjGridPivotSort | null;
    readonly maxPaths: number;
  }

  /** What the server said of the columns, with the question it answers; `RemotePort.pivot`. */
  export interface SentPivot {
    readonly question: PivotQuestion;
    readonly groupBy: readonly string[];
    /** The outermost paths, with the others in them. */
    readonly roots: readonly GroupRow<unknown>[];
    /** How many paths there are. */
    readonly pathCount: number;
    /** All the rows. */
    readonly total: GroupRow<unknown>;
  }
  ```

  - `RemotePort` gets `canPivot` and `pivot: Signal<SentPivot | null>`. `Pivot` gets a signal `question` with a
    `PivotQuestion`. `PivotPort` gets the raw `sort`, `sent`, and `isRemote`, since `sent` is `null` also when the
    server has not answered yet. It gets both signals of D7: `isWanted` and `isShown` take the place of `isOn`.
    `isRefused` is true for a tree, and for a server that cannot pivot.

| PR  | File                                                                                                                                                    | What changes                                                                        |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------- |
| 1   | `core/model/wj-grid-remote-pivot.ts`                                                                                                                    | new: the types of D2 and the options                                                |
| 1   | `core/remote/wj-grid-remote-pivot.ts`, `pivot-reader.ts`, `pivot-answers.ts`, `pivot-cells.ts`, `pivot-columns.ts`, `pivot-warnings.ts`, `load-both.ts` | new: D1, D3, D10, D11                                                               |
| 1   | `core/logic/pivot-ids.ts`                                                                                                                               | new: writes and reads ids; only the reader and `features/pivot/` import it          |
| 1   | `core/contracts/remote-port.ts`, `core/remote/remote-store.ts`, `remote-reader.ts`                                                                      | D10, D12                                                                            |
| 1   | `core/logic/place-in-groups.ts`, `core/remote/read-groups.ts`, `group-contents.ts`                                                                      | D8: what was sent says that it is of a pivot, and its innermost groups are complete |
| 1   | `features/pivot/pivot-layout.ts`, `grid/remote-link.ts`                                                                                                 | the ids come from `pivot-ids.ts`; the view has `pivot: null`                        |
| 2   | `core/contracts/pivot-port.ts`, `grid/pivot-places.ts`, `grid/wj-grid.ts`                                                                               | D7, D9 (boxes), D12                                                                 |
| 2   | `grid/remote-link.ts`                                                                                                                                   | D5, the first load of D7, and no warning of a missing `total` without row fields    |
| 2   | `grid/row-model.ts`, `grid/row-groups.ts`, `grid/view-table.ts`                                                                                         | D4, D5, D8, D9: keys, rows, what can open, the warning of a file                    |
| 2   | `features/pivot/`                                                                                                                                       | D4, D5, D7, D11: the plan, the columns, the panel, the problems, its README         |
| 2   | `grid/dev-warnings.ts`, `core/remote/README.md`                                                                                                         | the names of the sources                                                            |

## API

| Where    | New                                                                                                                                                                             |
| :------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function | `wjGridRemotePivot`                                                                                                                                                             |
| types    | `WjGridRemotePivotOptions`, `WjGridPivotRequest`, `WjGridPivotRequestValue`, `WjGridPivotSort`, `WjGridPivotSortCell`, `WjGridPivotPage`, `WjGridPivotGroup`, `WjGridPivotCell` |

No new texts: those of #888 and #785 are enough.

## Alternatives

- **`loadPivot` as one more option of `wjGridRemoteRows`.** One function less to learn, but its code would be in every
  app that reads rows from a server.
- **The answer lists its columns in each block.** Two blocks can then disagree, and the grid would have to join lists
  whose order it does not know. Columns would appear while people scroll down.
- **One request at the start, whose answer has the groups and the columns.** One round trip less, but the server would
  have two shapes of answer, and each new sort would add up all the rows again for columns that did not change.
- **The server names the columns with ids of its own, and rows are records by id.** This is less for the grid to do,
  but the state, the widths and the sort of #888 are kept by ids made of the path and the value. They would be lost
  when an app moves its pivot from the browser to the server.
- **Two functions, one for the columns and one for the groups.** The server runs the same query for both, without the
  row field in the first. One function is one endpoint.
- **The grid makes the outer totals from the inner ones.** Wrong for an average, a count of different values and a
  total of the app.

## Risks

- **The server has more to write than for groups.** The docs page has a complete example with grouping sets in SQL,
  and the live example has a server in memory that does the same.
- **An answer is large:** 50 groups with the 65 paths that 3 values allow are about 10,000 numbers. Blank cells are
  left out, `maxPaths` is a limit, and `pageSize` makes blocks smaller.
- **Groups may be read long after the columns.** D3 says what is shown then, and `reload()` reads both.

## Implementation Plan

1. **PR 1, `feat`:** the server's side, with specs of the logic and those of D10. The grid does not use it yet, so the
   function is not exported. Sizes measured before and after.
2. **PR 2, `feat`:** the grid and the panel, the export of the function and the API report. Specs of the grid: the
   first answer, a new question, on and off, a component that goes, sort and a saved sort, opening with gaps,
   failures, no row fields, too many columns, keyboard, files. Sizes measured.
3. **PR 3, `docs`, closes the issue:** the page `data/server-pivot.mdx`, the live example `server-pivot`, the links
   from the pages about a pivot and a server, the roadmap. Checked at 360, 840 and 1280 px, by keyboard only, in light
   and dark, right to left, and at a font of 200 %.
