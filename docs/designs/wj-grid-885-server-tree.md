# wj-grid #885: a tree whose rows come from a server

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#885](https://github.com/wojciechjablonski96/wj-grid/issues/885)
- **Builds on:** [#283 server rows](./wj-grid-283-remote-rows.md), [#286 tree data](./wj-grid-286-tree-data.md),
  [#785 groups from a server](./wj-grid-785-server-row-groups.md) (D3 to D11)
- **Amends:** #286, D4 (`parentId` does nothing with `remote`) and D9 (what a selected row stands for, with a server)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A tree needs every row in the browser today. `lazyChildren` (#286, D6) brings the rows under a parent when the user
opens it, but the grid still sorts and filters what it has, so the answer is wrong while some rows are missing. With
`remote`, `parentId` does nothing.

With this change a server gives the rows of a tree, one parent at a time:

```ts
readonly files = wjGridRemoteTree<FileRow>({
  load: ({ parentId, pageIndex, pageSize, sort, filters }) =>
    this.api.files({ under: parentId, page: pageIndex, size: pageSize, sort, filters }),
  childCount: (file) => file.fileCount,
  matches: (file) => file.isMatch,
});
```

```html
<wj-grid
  [rows]="files.rows"
  [remote]="files"
  [columns]="columns"
  [rowId]="idOf"
  [parentId]="folderOf"
/>
```

The grid asks for the rows at the top, then for those under a row when it is open: a block at a time, with the sort,
the filters and the search of the user, which the server applies.

## Goals

- A row with 10,000 rows under it is read in blocks, as the user reaches them.
- Loading, failure and "Try again" are said for each parent, as for the groups of a server.
- `update()` adds, changes, moves and removes rows of the tree without asking again.
- What the app writes for a tree in the browser stays: `parentId`, `openRows`, `treeSelection`, the label column.
- An app that does not call `wjGridRemoteTree` does not get the code that asks for the rows and keeps them (D15).

## Non-Goals

- Rows grouped by columns in a tree: `groupBy` does nothing with `parentId` (#286).
- Answers with rows of several levels.
- An order of siblings made by the grid.
- A draft that shows its row under another parent before it is saved (D4).

## Terms

- **Content** of a row: the rows directly under it, as far as they are here.
- **Top rows:** those asked for with `parentId: null`. They are a list, or the page of a paginator, as rows without a
  tree are: their end, loading and failure are shown as in #283.
- **Gap row:** the row at the end of the content of an open row, when it is not all here (#785, D5). The top rows have
  none.
- **Context row:** one that does not match the filters, and is there for a match below it (#286, D3).

## Decisions

### The contract

- **D1. A function of its own, `wjGridRemoteTree(options)`,** which returns a `WjGridRemoteRows<T>`, as
  `wjGridRemoteRows` does.

  ```ts
  interface WjGridRemoteTreeOptions<T, P = undefined> {
    load: (
      request: WjGridTreeRequest<P>,
      abortSignal: AbortSignal,
    ) => PromiseLike<WjGridTreePage<T>> | WjGridSubscribable<WjGridTreePage<T>>;
    childCount: (row: T) => number | boolean;
    matches?: (row: T) => boolean;
    // As in WjGridRemoteOptions: params, pageSize, maxSortKeys, conditionsWithValues
  }

  interface WjGridTreePage<T> {
    rows: readonly T[];
    total?: number;
    rowCount?: number;
  }
  ```

  - `WjGridTreeRequest` has what `WjGridRowsRequest` has, with `parentId: string | number | null` in the place of
    `group`: the id of the row whose rows are wanted, `null` for the top rows. The fields that both have are in one
    base interface, `WjGridRequestBase`, and the options that both have in `WjGridRemoteOptionsBase`. Both are exported,
    as the reference of the site shows inherited fields only from exported interfaces.
  - `total` is the number of rows directly under that parent, on every page. Without it a content ends as a list does:
    with a block that has fewer rows than asked for (#785, D4).
  - `rowCount` is the number of rows of all levels that match. It is read from answers for the top only. It is what
    the grid says as the number of rows, and what `total` of `WjGridRemoteRows` gives. Without it that is `undefined`,
    and the grid counts the rows here, as with groups.
  - It is not an option of `wjGridRemoteRows`, as the requests differ and `loadGroups` never goes with it.

- **D2. `childCount` says whether a row has a button.** `0` or `false`: nothing is under it. A number: how many rows
  are directly under it. `true`: some, and the server does not know how many, as is common for files.
  - A row has a button when a row is here below it, or when its content has not ended and `childCount` is not none.
  - A content with nothing read whose `childCount` is none counts as ended: `load` never runs for it. So the first row
    that `update()` puts under an empty folder gives it a button.
  - A content that ended without rows takes the button away, whatever `childCount` says. It can be asked for again
    after an answer or `update()` gives another object for its row; a draft does not do that.
- **D3. The grid needs `rowId` and `parentId`.** `parentId(row)` gives the id as `rowId` does, of the same type.
  Warnings in dev mode, each once:

  | When                                             | It says                                                          |
  | :----------------------------------------------- | :--------------------------------------------------------------- |
  | `wjGridRemoteTree` without `rowId` or `parentId` | only the top rows are shown, as a list                           |
  | `parentId` with `wjGridRemoteRows`               | it does nothing, as today; the text now names `wjGridRemoteTree` |
  | `lazyChildren` with `remote`                     | it does nothing; use `childCount`                                |
  | an answer has a row of another parent (D4)       | the row is left out; `load` must read the rows under `parentId`  |
  | a top row names another row here as its parent   | `load` must read only the top rows for `null`                    |
  | the user filters and there is no `matches`       | every row counts as a match (D8)                                 |

### The rows

- **D4. A row is under the parent it was asked for, until `update()` changes its `parentId`.**
  - In the answer for a parent, a row whose `parentId` is not that parent is left out, with a warning. So a server
    that ignores `parentId` never puts rows under themselves. A block of which nothing is left ends the content;
    whether a block is shorter than asked for is judged on the rows as sent.
  - Top rows may say any parent, as the grid may show a part of a larger tree.
  - A key is in one place only, and the latest answer wins: a row that comes under another parent leaves the first,
    with what is below it. If it is above the parent that was asked for, it stays where it is, until `reload()`.
  - Drafts (#281) do not move rows: the row moves when the app saves it and calls `update()`.
  - This is simpler than #785, D3, where a row stays in the group that the server chose though its values name
    another. There the keys of groups are computed twice, by the server and by the grid. An id is computed once.
- **D5. What `update(change)` does.** `change` gets the rows here, each parent before those below it.
  - A row whose `parentId` is as before stays. All others, new or changed, go under the parent they name, after those
    here. `null`, `undefined` and an id that top rows came with, for this question or one before, mean the top.
  - A row that names a parent that is not here is not shown: the server has it in a place that is not read yet. This
    is so for a row that moves too, as a file leaves the list when it is put in a folder that is not on the screen.
    For a new row a warning says it.
  - A row that goes takes with it all that is below it, but for rows that the same change puts elsewhere.
  - The change is applied as a whole and then looked at, so turning "B under A" into "A under B" in one step works. If
    a circle remains, none of the moves of that change is done, and new rows in the circle are not shown. A warning of
    its own says so.
  - `total` of a content follows what is added and taken out. The next block moves back by what left, as in #785, D8;
    a row read twice is left out by its key.
  - Requests under way are given up and asked again, and undo works on the rows here, as in #785, D8.
- **D6. `reload()`** reads the top rows again, at least as many as there are, and puts them in place at once. Contents
  become old: they are shown, and read again when in view or opened, at least as many rows as they have. They go when
  their row is gone, or when its new `childCount` is none.
- **D7. When a content is asked for:** the states of #785, D4, and its queue, with one difference.
  - A row that the user opens asks at once, and is open at once, with a gap row that says it loads. `lazyChildren`
    shows the load on the button of the row instead; but a long content needs a place at its end anyway.
  - Rows open by `openRows`, `rowsOpenByDefault` or `openAllRows()` are asked for by the queue: those in view or less
    than one height below, one at a time, the topmost first. So a tree that is all open costs what fills the view.
    Amended by #989: one at a time for the page shown, as in #785, D4.
  - **The difference:** in a grid as tall as its rows, where every row is in view, the queue would read the whole
    tree, a request for each folder. There it asks only for rows that the user opened, whose ids are kept until they
    are closed, for context rows, and for old contents. The others have a gap row with "Show more".
  - `openAllRows()` opens every row here that has a button, read or not. Rows that come later follow
    `rowsOpenByDefault`.
  - Closing a row gives up what is under way for it and below it. What came stays.

### Questions

- **D8. Filters.** The server decides what is in its answers. It answers with the rows directly under `parentId` that
  match, **or that have a match somewhere below**, so that every match can be reached, as in a tree in the browser.
  - `matches(row)` is `false` for those there only for a match below: they are context rows, dimmed and never selected
    by the grid. The row must carry that, as only the server knows it. No row that was sent is left out: a folder
    whose match is not here yet must be shown to be opened.
  - While the user filters, every row with a button is open until closed (#286, D3), so the queue brings the matches
    in view. A match five levels down takes one request for each level on the way.
  - The guide says that `childCount` should count with the filters. If it does not, a folder that matches costs an
    empty answer, and then loses its button.
  - The search of the quick filter is the same. Find (#882) looks in the rows here, and says that there may be more.
- **D9. A new question** (sort, a filter, the search, `params`) drops every content when its first answer comes, as in
  #785, D7. Until then the old rows stay as they were: which are open and which are context rows follows the filters
  of the question that was **answered**, not those that the user has just set. They are compared by value, so that a
  sort or another page does not open what the user closed under a filter. `openRows` is by id and stays.
- **D10. Pages.** A paginator pages the top rows, as #785, D6 pages the outermost groups: an open row is on its page
  with all that is below it. `total` of the answer for the top is what is paged. A page that is kept keeps the
  contents of its rows.

### Showing them

- **D11. The gap row** is that of #785, D5: its look, texts and keys, and focus that goes to the first row that came.
  It is one level deeper than its parent, and Left on it goes to the parent. How many are left comes from `total`,
  else from `childCount`; when they leave nothing, it says "Show more".
  - Opening a row says `rowTreeOpened(name, count)` when the number is known, else `rowsLoaded` after the first block,
    or at once when some are here. Rows that a key or a click asked for are announced with `rowsLoaded`, an empty
    content with `rowTreeEmpty`, and focus goes to its row.
- **D12. ARIA** as #785, D11. `aria-setsize` is the number of rows of a content that has ended, else `total`, else
  `childCount`, and `-1` when neither is known or the rows here have reached it. `aria-rowcount` is `-1` while a gap
  row is shown or the top rows go on.
  Amended by #988: on a page of a paginator `aria-posinset` of a top row goes on from the pages before, as its
  `aria-setsize` counts all of them; the size is `-1` when `total` is less than the top rows up to there.
- **D13. Selection.** With `treeSelection="self"`, and with one row at a time, each row is by itself, as today. With
  `'descendants'`:
  - **A selected row stands for all that is in it,** here or not. So its key in `selectedKeys` tells the app that a
    whole folder is meant, as the app never gets the 9,950 keys that are not here. This differs from a group (#785,
    D9), which has no key to keep.
  - So a row that comes under a selected one is selected, whether an answer or `update()` brought it. The nearest row
    above that is not a context row decides.
  - This holds under a filter too: who searches "old", ticks the folder "old" and deletes it means the folder. After
    the filter is cleared, the files in it that did not match come selected, which shows it. In the browser they stay
    unselected (#286, D9), but there the app has every key.
  - **A context row does not match, so it cannot be selected as a whole.** Its checkbox acts on the matches below it.
    While something below it is not here it works as an incomplete group: it is disabled with a tooltip, or
    indeterminate and unselects. One new text, `rowTreeNotLoaded`: "Not all the rows under this one are loaded". A row
    that was selected before it became a context row keeps its key, and pressing it takes the key out.
  - Unselecting a row takes out those above it, and all that is selected below it, also rows that a new question or a
    page took away since. For this the port gives the last known parent of each row that came, here or not. Keys that
    the app wrote for rows that never came stay.
  - What is not here is not selected any more once a row above it is unselected: who unticks one file of a folder that
    is read in part keeps the others that are here. That is a limit, and the guide says it.
  - Ctrl+A, the checkbox of the header and `selectAll()` select the matching rows here, by these same rules, and say
    how many.
  - A range that passes an open row takes all that is under it, as the key of that row would mean that anyway. In the
    browser an open row adds only itself. Only an open context row is passed row by row: it is not selected.
- **D14. The rest.**
  - **Marked cells, copy, fill, spans** pass over a gap row, as with groups.
  - **Export and print** give the rows here as if every row were open, with the warning of #785, D10 when some are
    missing.
  - **Moving rows** (#289) works again with `remote` and `parentId`: the app gets the event and calls `update()`. A
    row can be put on a parent whose content is not read; the number of its rows is then not said, as with
    `lazyChildren`.
  - **Row numbers** (#883) are those of a tree, with closed rows counted by the rows here below them. After the first
    page there are none, as with groups: nobody knows how many rows the pages before have.
  - **Row details, full-width rows, `rowExchange`:** as in a tree today.

### Owners

- **D15. What is where.** `RemoteStore` keeps the top rows, as it keeps the list or the outermost groups today. What
  is inside them is behind an interface that `GroupContents` nearly has:

  ```ts
  interface RemoteContents<T> {
    readonly sent: RemotePort['groups'];
    /** `null` while the top entries are all the rows there are. */
    readonly rows: Signal<readonly T[] | null>;
    readonly pending: Signal<ReadonlyMap<ContentKey, PendingContent>>;
    isFor(view: RemoteView): boolean;
    start(view: RemoteView, top: TopEntries<T>): void;
    startAgain(view: RemoteView, top: TopEntries<T>): void;
    show(view: RemoteView, top: TopEntries<T>): void;
    clear(): void;
    forgetElsewhere(): void;
    ask(key: ContentKey): void;
    giveUp(key: ContentKey): void;
    giveUpAll(): void;
    /** The top entries that are left; `null` when nothing changed. */
    change(change: (rows: readonly T[]) => readonly T[]): readonly RemoteEntry<T>[] | null;
  }
  ```

  | Module                                                              | What it does                                                                                                                   |
  | :------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------- |
  | `core/remote/remote-store.ts`                                       | the store, out of `wj-grid-remote-rows.ts`; it adjusts `total` and `rowCount` after `change`                                   |
  | `core/remote/content-requests.ts`                                   | out of `group-contents.ts`: requests, blocks, failures and giving up, by key `K`                                               |
  | `core/remote/remote-reader.ts`                                      | what is asked for is given to it, rather than `group` chosen in it                                                             |
  | `core/remote/tree-contents.ts`, `read-tree.ts`                      | D4 to D6: which rows are where, and the links that the grid reads                                                              |
  | `core/remote/wj-grid-remote-tree.ts`                                | the public function; its types in `core/model/wj-grid-remote-tree.ts`                                                          |
  | `core/contracts/remote-port.ts`                                     | below                                                                                                                          |
  | `core/logic/row-tree.ts`, `tree-places.ts`                          | a tree from given links; `shownTree` enters an open row that has a gap, and gives the gap as an entry with a place and no node |
  | `core/logic/tree-gap.ts`                                            | `TreeGap`: key and parent; a gap of a group or of a tree has `contentKey` and `parentKey`                                      |
  | `grid/tree-rows.ts`, `grid/server-tree.ts`, `grid/tree-contents.ts` | the tree from the port, its gaps, what the queue reads (`ServerContents`)                                                      |
  | `grid/content-queue.ts`                                             | `group-queue.ts` for both: it reads `{ key, first, last, waitsForButton }`                                                     |
  | `features/content-gap/`                                             | `GroupLoads` and the component of the gap row, for both, from `features/row-grouping/`                                         |
  | `features/content-gap/gap-rows.ts`                                  | `GapRows`: the keys and the click of the gap rows of both                                                                      |
  - **The port** gets `tree: RemoteTree | null` beside `groups`; `RemoteTree` has `links`, `childCount(row)`,
    `matches(row)` and `contentOf(key)` with the rows and blocks read, whether it has ended or is old, and `total`.
    The port says `isTree` before anything came, so the grid is a `treegrid` from the start. `ask`, `giveUp` and
    `pending` take a `ContentKey`, which is `string | number`: a path or the id of a row. `parentOf(key)` of
    `RemoteTree` is the last known parent (D13). The top is never asked for by key, so `null` keeps its meaning in the
    queue. `RemoteOwner` gets `parentOf(row)`, and `rowsCame(keys)`, called after an answer and after `update()` with
    the rows that are new or have another parent. `grid/server-tree.ts` then selects what D13 says, by
    `RowSelection.addSilently`, as `ChildLoads` does.
  - **An answer can take a row out of the top** (D4), which groups never do. The contents get a callback for it,
    `leaveTop(keys)`; the store takes them out of the list and of the pages it keeps.
  - **`TreeGap` is not a `GroupEnd`,** which holds a group row that many read. `DataItem` gets it as one more kind,
    and `isAppRow` leaves it out. A check with `instanceof` would still compile and be wrong, so every reader of
    `GroupGap` and `GroupEnd` is looked at in PR 3, and those that mean "a gap" ask `isGap(item)`:
    `cell-selection.ts`, `cell-clipboard.ts`, `column-spans.ts`, `view-table.ts`, and the full-width rows in
    `wj-grid.ts`.
  - **Pages of top entries.** `RowModel.hasServerGroups` is asked in many places where the question is whether the
    pages are made of the rows shown. It gets a sister, `hasTopEntries`, true for groups and for a tree of a server,
    with `topCount`:

    | Reader                                                                                                | For a tree of a server                                                           |
    | :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
    | `RowModel.rowCount`, `hasMoreRows`, `shownCount`                                                      | `rowCount` of the answer; a gap or more top rows; the top rows                   |
    | `RowModel.viewKeys`                                                                                   | without the context rows                                                         |
    | `RemoteLink.rowsNotHere`, `isOpenEnded`, `isCountUnknown`, `loaded`, `isAtLastRows`, `rowsLoadedText` | as for groups, with the top rows                                                 |
    | `GridPager` (`hasGroupPages`)                                                                         | the pages count top rows, with the texts that say "rows"                         |
    | `RowNumbers`                                                                                          | D14                                                                              |
    | `TreeRows.isOn`, `matching`, `kept`, `isFiltering`, `closedInFilter`, `hasRowsToLoad`                 | on; from `matches`; every row; the answered filters, for the two; a gap anywhere |
    | `MovableTree.page`, `TreeRows.shownAt`                                                                | pass over gaps                                                                   |
    | `TreeToggle.hasToggle`, `setAllOpen`, the spoken count                                                | D2; every row with a button; D11                                                 |
    | `isRemoteTree` in `wj-grid.ts`                                                                        | only for the rows of `wjGridRemoteRows`, whose `parentId` is lost                |

  - **Size.** The reading (`core/remote/tree-*`) is imported by its public function only. The rest is part of the
    grid: at most 2 kB more, gzip, for an app without a tree. The PRs write the numbers. (It became 2.35 kB, 1%:
    about 1.1 kB is in `ServerTree` and `TreeContents`, which only a tree of a server uses.)

## Alternatives

- **An option `tree` of `wjGridRemoteRows`.** One function less, but `group`, `loadGroups` and `parentId` would be in
  one request where two of them never go together, and every remote grid would carry the tree.
- **`lazyChildren` with `remote`.** The app would load children into rows it does not own, without the question of the
  user, and all at once.
- **The parent row in the request, not its id.** It may be an older object than the server's, and a request should be
  plain data.
- **Rows with another `parentId` shown where they were asked for,** as groups do (#785, D3). It needs what each row
  said when it came, a rule for a server that ignores `parentId`, and an exception to that rule.
- **A row that cannot be selected until all below it is here,** as a group. A folder with 10,000 files could never be
  ticked.
- **A row selects only what is here.** The user ticks a folder, opens it, and finds its files not selected.
- **A row ticked under a filter stands only for the matches.** The app would get the same key for a whole folder and
  for a part of one, also after it saved and restored the selection, and the grid would need a record for each key.
- **While filtering, only context rows open by themselves.** Fewer requests, but a folder that matches would hide the
  matches in it.
- **Texts of the paginator that say "top rows".** More texts for words that no user uses; an app can change them.

## Risks

| Risk                                                                                    | Mitigation                                                                                               |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| A deep match takes a request for each level                                             | said in the guide; an answer with several levels can be added later as a field                           |
| A server without `matches` lets the user select, and delete, rows that do not match     | the warning of D3; the first example with filters has it                                                 |
| Names moved in PR 1 break the groups of a server                                        | no change of behaviour there, under the specs there are                                                  |
| 10,000 rows here in 200 contents: a block makes the links anew                          | measured in the bench, as for groups                                                                     |
| The user does not know that a ticked folder means files not seen, or hidden by a filter | the guide says it, with the advice to name the folder when asking to confirm; they come ticked when read |

## Implementation Plan

1. **PR 1, `refactor`:** `remote-store.ts`, `content-requests.ts`, `ContentQueue`, `features/content-gap/`. No change
   for users or in the API report.
2. **PR 2, `refactor`:** `core/remote/tree-*` and the port: D1, D2, D4 to D6, D9, with specs of the logic. Not
   exported.
3. **PR 3, `refactor`:** the grid with it: D3, D7, D8, D10 to D12, D14, without the warnings that name the function;
   `hasTopEntries`, `topCount` and `isGap`, which with groups alone would only be other names. Not exported; specs
   import it from its file.
4. **PR 4, `feat`:** D13, those warnings, and `wjGridRemoteTree` in `public-api.ts` with the API report; a page of the
   guide and a live example, a file system whose server is slow and can fail; the limits in `rows/tree.mdx` and
   `data/server.mdx`; the roadmap. `Closes #885`.

`main` can be released after each, as nobody can use a half of it.

Specs, test first:

- Links: random trees cut in random blocks, opened in random order: with everything here the result is `rowTree` of
  all the rows. Rows of another parent, alone in a block and among others; a server that ignores `parentId`, with a
  second block; a row that comes under a parent below itself, or leaves the top, also on a kept page; a part of a
  larger tree.
- `update()`: a row added under a parent open, closed, never read, with `childCount` 0, not here, at the top; a parent
  removed, with a row put elsewhere and one put nowhere; two rows that change places; a circle, with new rows in it;
  the next block after each.
- `childCount`: `0`, a number, `true`, wrong in both directions; an empty answer, then a draft, `update()` and an
  answer with another object.
- The queue: the same specs for groups and rows; all rows open asks for what fills the view; a grid as tall as its
  rows.
- `matches`: a context row with nothing read below it is shown; Ctrl+A leaves it out; the old rows while a new filter
  waits.
- `reload()` with a parent that is gone or empty now; `openRows` after a new question; a page and back.
- Totals of the paginator and texts, with and without `rowCount` and `total`; each case of `aria-setsize`.
- Selection: a parent before its rows, then its blocks; a filter set and cleared after a tick, and before; a row
  between two context rows; rows that `update()` adds or moves; restored keys; unselecting after a sort and on another
  page; one row between two blocks; a context row read in part.
- Keys on the gap row in both directions; focus when rows take its place, when nothing comes and when the parent
  closes.
- Find, export, copy and a range over a gap row; a row moved onto a parent not read; each warning of D3.
- Apps with `wjGridRemoteRows`: requests and rows as before.

By hand: 360, 840 and 1280 px, keyboard only, light and dark, forced colours, RTL, 200 % font size, English and
Italian.
