# wj-grid #286: rows in a tree, with children loaded when asked

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-25
- **Issue:** [#286](https://github.com/wojciechjablonski96/rota/issues/286)
- **Builds on:** [#258 focus](./wj-grid-258-aria-keyboard-texts.md), [#269 pages](./wj-grid-269-pagination.md), [#272 filters](./wj-grid-272-column-filters.md), [#275 row selection](./wj-grid-275-row-selection.md), [#282 row changes](./wj-grid-282-row-changes.md), [#285 groups](./wj-grid-285-row-grouping.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

Some rows are parts of others: departments and their units, a task and its steps. The app says which row is the parent of each, and the grid shows them as a tree whose rows open and close.

```html
<wj-grid [rows]="units()" [rowId]="idOf" [parentId]="parentOf" [columns]="columns" [(openRows)]="open" />
```

```ts
protected readonly idOf = (unit: Unit) => unit.id;
protected readonly parentOf = (unit: Unit) => unit.parentId;
```

A grid is a tree when `parentId` is set. Unlike a group of #285, a parent is a row of the app: it has its own values, templates, menu and editing.

**Words.** *Children* are the rows directly under a row, *descendants* those at every level below, *ancestors* those above. A row is *shown open* when its children are drawn under it. While a filter takes effect a row *matches* when it passes; a row that does not match and has a descendant that does is a *context row*.

## Goals

- Trees of any depth by keyboard, mouse, touch and code, in tables and cards.
- Children the app loads when their parent opens, with waiting, failure and another try.
- Sort, filters, pages, selection, marked cells and editing that work on a tree.
- A screen reader hears the level, the place and whether a row is open.
- 50 000 rows in 5 levels, 10 children each at most levels: opening a row, a key press in the quick filter and selecting a root each stay under the 300 ms the bench allows a sort. Without `parentId`, `items()` is the same array as `viewRows()`.

## Non-Goals

- Totals of the children on their parent: a parent has values of its own. The app computes them, or groups by a column (#285).
- Moving rows to another parent: [#289](https://github.com/wojciechjablonski96/rota/issues/289).
- Parents that stay in view while their children scroll, as group rows do: later, if asked.
- A tree paged or filtered by a server. `remote` loads one flat list; `lazyChildren` (D6) is for trees. Filters see only the children that are loaded.

## Decisions

- **D1. Inputs.**
  - `parentId = input<(row: T) => string | number | null | undefined>()`: the `rowId` of the parent, compared as it is (`"3"` is not `3`); `null` or `undefined` for a row at the top. It needs `rowId`: without it dev mode warns and the list is flat.
  - `rowsOpen = input(false)`: how rows start. `openRows = model<Readonly<Record<string, boolean>>>({})`: the rows that are not so, by `rowId`, in the shape of `openRowGroups`. Keys of rows that are gone are kept. It is about the app's data, so it is not in `WjGridState`: the app binds and saves it.
  - `WjGridApi`: `openAllRows()`, `closeAllRows()`, for the rows that have children now; they load nothing.
  - Siblings are in the order of `rows`, then of the sort: each set of siblings is sorted by itself.
- **D2. The structure** is made from **all** the rows, in sorted order: the children of each row and its parent. Filters and opening do not touch it.
  - A row whose parent is not in `rows` is shown at the top: right while rows arrive, so not warned of. Where parents go round in a circle, or a row is its own parent, the first of them in `rows` counts as having none, the others stay below it, and dev mode warns. This is decided in the order of `rows`, so a sort does not change it. Of rows with one `rowId`, which dev mode warns of already, the first has the children.
- **D3. Filters.** A second step marks each row as matching, context or left out, from the keys of `viewRows`, which stays what it is: the rows that pass. A key press in the quick filter runs only this step and the next.
  - A row that does not match and has no matching descendant is left out, even when its parent matches.
  - Context rows look dimmed (`--wj-grid-row-context-color`, at least 4.5:1 in the grid's themes), and the label cell says "not a match" in hidden text. They open, take focus and can be edited; they are never selected, filled, pasted on or emptied. Copying takes them, as they are on the screen, and `cellRangeChange` reports them; a pasted line that falls on one is used up, as on a cell that is not `editable`.
  - While a column filter or the quick filter takes effect every row with children to show is open, whatever `openRows` says, so no match is hidden. What the user closes then is kept in the grid until those filters change, apart from `openRows`: `closeAllRows()` closes all, `openAllRows()` opens all, and what the app writes to `openRows` shows when the filter ends. The app's `rowFilter` only leaves rows out; it opens nothing, as an app may always have one.
  - `filteredRowCount`, the announcement of the filters and `viewKeys` count matching rows.
- **D4. The rows shown.** The third step walks the structure: marks and open rows in, a list of the app's rows out. The three steps are pure (`core/logic/row-tree.ts`), and `grid/tree-rows.ts` (`TreeRows<T>`) holds them as signals.
  - `RowModel` reads groups and tree through one **row structure**: `isOn`, `items`, `placeAt(index)`, `heirOf(key)`. `RowGroups` and `TreeRows` provide it; without either `items` is `viewRows`. What asks `rowGroups.isGrouped()` for this today asks the structure: `shownCount`, the place of a row, `heirOf`, the label column (with it `ColumnWindow`) and the `treegrid` role. `RowPlace` of `row-groups.ts` moves to core as `TreePlace`.
  - The ports of selection, fill, clipboard and clearing get `isContext(key)`.
  - A tree does not group: with `parentId`, `groupBy` has no effect, and the header menu, the control of the cards and `groupable` offer nothing. With `remote`, `parentId` has no effect. Both are dev warnings.
- **D5. The label column** is the first shown one that is not the selector, as in #285, whatever its type: its cells are aligned to the start. They start with a toggle, or its room, after an indent for each level; then the cell as it is without a tree, `cell` template included. The indent takes half of the column at most, so that the toggle of a deep row stays in its cell.
  - A row has a toggle when it has children that match or are context, or some to load (D6). A matching row whose children are all left out has none.
  - The toggle is a real button, so touch and voice reach it: "Open Ward 3", "Close Ward 3", with `tabindex="-1"` and at least 24 px each way (WCAG 2.5.8). It is not one of the cell's widgets for the keys, and a press leaves the focus on the cell, as with the row checkbox; the name of the cell, or of the card, leaves the button out. A press on it starts no range, no selection and no edit, nor does a double click.
  - The name of a row is that of `rowName` (#275), else the text of its label column.
  - In cards the toggle is at the start of the first line, beside the checkbox, over the default card and the app's own; the card is indented by 3 levels at most, each at most 6 % of its width, so that a narrow one with large text stays readable.
- **D6. Children loaded when asked.** One input: `lazyChildren = input<WjGridLazyChildren<T>>()`.

  ```ts
  interface WjGridLazyChildren<T> {
    /** Whether a row has children that are not in `rows` yet. */
    readonly toLoad: (row: T) => boolean;
    /** Loads them into the app's own `rows`; what it answers says only that it is done. */
    readonly load: (row: T, abortSignal: AbortSignal) => PromiseLike<unknown> | WjGridSubscribable<unknown>;
  }
  ```

  - The app adds the children to its own `rows`, with `withRowChanges` (#282): one owner of the rows, as for edits. `toLoad` is asked of every row, also of one with children, which a live update may have brought alone.
  - `load` runs when **the user** opens a row that has some to load, by any means; never from `openRows`, `rowsOpen` or the API, which may open hundreds. A row with some to load, or whose load failed, shows closed until the user opens it, whatever `openRows` says and with children or not.
  - Under a filter such a row is open when it has matches below (D3). Its toggle then says "Load the rows of Ward 3", and the first press or key loads and keeps it open.
  - Opening it writes `openRows`, under a filter too. A failure or an empty load writes it back as closed, and closes nothing that a filter holds open. A row the user opened stays open after its load, even when `toLoad` still says there are more.
  - `loadOnce` runs it, as in #283, with one option: an end without a value counts as done too. A stream is cut after its first value, so the app answers once, at the end. So the first value, the end or the promise is the answer; a throw is a failure.

  | State of a row | Toggle | When it is left |
  | :--- | :--- | :--- |
  | to load | closed | the user opens it: *loading*, and open |
  | loading | a sign that turns, or a still one with reduced motion | done: *loaded*; failure: *failed*, and closed. Closing it does not stop it; opening it again does not ask twice |
  | failed | an error sign; hidden text and the tooltip say "Could not load the rows of Ward 3"; in cards the text shows | the user opens it: *loading*; `toLoad` turns false: no state |
  | loaded | as `toLoad` and its children say | - |

  - Children show as soon as `rows` has them, before the end too.
  - Done is judged after the next render, when the app's signals have arrived: "Ward 3 open, 4 rows"; without a child in `rows`, "Ward 3 has no rows", and its toggle goes, whatever `toLoad` says, until a child comes or its row object changes; with children that all miss the filter, "Ward 3 has 4 rows, none matches the filters".
  - "Loading the rows of Ward 3" is announced after half a second, on a timer of `ChildLoads` that ends with the load.
  - A failure goes to Angular's `ErrorHandler`. Its row keeps the children that did come, and stays *failed* and closed.
  - A load is dropped, and its signal aborted, when its row leaves `rows` or the grid is destroyed. A late answer of a dropped load does nothing.
- **D7. Keyboard.** `features/tree/row-tree.ts` is asked before editing in the key router.
  - On the label cell of a row with a toggle, and on its card: Enter opens or closes it, as on a group row. Editing starts there with F2, a character or a double click, and F2 goes into the widgets of the cell.
  - On the label cell and the card of any row: Right opens a closed row, else moves; Left closes an open one, else goes to the parent. A parent on another page: focus stays, as in #285. At the top, Left moves. Mirrored in right-to-left.
  - "Ward 3 open, 4 rows", "Ward 3 closed": the count is of the children shown, that of `aria-setsize`. Focus in a row that closes over goes to the row that closed, with `heirOf`.
- **D8. ARIA.** `role="treegrid"`; rows have `aria-level`, and `aria-posinset` and `aria-setsize` among their siblings shown; the label cell has `aria-expanded` when the row has a toggle. Waiting is said by the announcement and hidden text, not by `aria-busy`, which may hide the cell's name. `aria-rowcount` counts the rows shown.
- **D9. Selection.** `treeSelection = input<'descendants' | 'self'>('descendants')`, for `rowSelection="multiple"`; in `single` mode each row is by itself. A context row is never selected by the grid in either.
  - The **targets** of a row are itself, if it matches, and its matching descendants, shown or not. The checkbox, Space and a click act on them: if all are selected they are unselected, and else all are selected.
  - Unselecting also takes out the ancestors: they are no longer selected as a whole. Selecting never adds one: a row is selected when the user selected it, or something above it. So an app that deletes `selectedKeys` never deletes a row the user did not point at.
  - The checkbox shows what is in `selectedKeys`, whoever wrote it:

  | The row itself | Its matching descendants | Checkbox | `aria-selected` |
  | :--- | :--- | :--- | :--- |
  | selected | all selected, or none there | checked | `true` |
  | selected, a context row too | some or none selected | indeterminate | `true` |
  | not selected | one or more selected | indeterminate | `false` |
  | not selected | none selected, or none there | unchecked | `false` |

  - A context row shows checked never, indeterminate when a descendant is selected; its checkbox is there for its targets. With `'self'` and in `single` mode it has none: the checkbox is disabled, and Space does nothing.
  - A range selects its matching rows, and the descendants of those closed in it. The row it starts at, when it was picked, always adds all its targets, open or closed; any other open row adds itself only. So a range never shrinks as it grows, and back at its start it is what picking that row gave. The base is the selection without those targets; a range that starts by Shift and an arrow without a pick keeps the whole selection, as today.
  - A plain click with `selectOnClick` selects the targets alone and drops everything else, hidden rows too, as today.
  - Ctrl+A and the header's checkbox have the matching rows as their targets, by the same rule: unselecting takes out the ancestors too. With `selectAllRows="all"` the targets are every row, the one exception for context rows.
  - "3 of them hidden by the filters" counts selected rows that are left out; context rows are on the screen.
  - The counts of parents are made in one pass over the structure, for the rows of `selectedKeys`.
  - A change of `rows` never writes the selection, but for one case: with `rowSelection="multiple"` and `'descendants'`, all the descendants new to `rows` that come under a row (not those moved there) while its `load` runs, or at its end, are selected if that row is selected at that moment, matching or not, as the user meant what is in it. `ChildLoads` tells the grid, which calls `RowSelection.addSilently(keys)`.
- **D10. The rest.** Marked cells, copying, editing, undo, the menus, `rowClass`, flashes and drafts see rows as in a flat grid, except for context rows (D3); what is closed is not among the rows of the page. Pages count the rows shown, as in #285, and the user stays on the page when a row opens. Pinned rows are not in the tree.
- **D11. Texts** (en, it): `rowTreeOpen`, `rowTreeClose` (the button), `rowTreeOpened`, `rowTreeClosed`, `rowTreeNoMatch`; with D6 `rowTreeLoad` (the button of a row that a filter holds open), `rowTreeLoading`, `rowTreeFailed`, `rowTreeEmpty`, `rowTreeNoneMatch`. Those of #285 say "group".
- **D12. Owners.** `core/logic/row-tree.ts`: D2 to D4, pure; `core/logic/tree-selection.ts`: D9, pure; `grid/tree-rows.ts`: signals; `features/tree/row-tree.ts` (`RowTree`, a `KeyHandler`): D5, D7; `features/tree/child-loads.ts` (`ChildLoads`): D6; `features/selection`: D9 through its port. The direction of an arrow, shared with `RowGrouping`, moves to `core/logic`.

## Alternatives

- **Nested rows, `children: (row) => T[]`.** The app would have to rebuild a chain of parents at each change of a leaf; `rows`, `rowId`, `withRowChanges`, drafts and undo all work on a flat list. A nested source is flattened in a line.
- **A path for each row (`['Hospital', 'Ward 3']`).** Names in paths are not unique and change; a level without a row would need a made-up one. A parent key says the same with what the app has.
- **The grid keeps the loaded children.** Two owners of rows: an edit or a reload would have to reach both.
- **A row "Loading…" under the parent.** One more kind of row, that moves what is below twice.
- **Selecting a parent when all its children are.** Under a filter it contradicts "context rows are not selected", and an app that deletes the selection would delete a parent nobody picked.
- **A matching parent opens to all its children.** Rows that match nothing would fill the answer to a search; without the filter they are one step away.
- **Pages of top-level rows.** Pages of any length, for one open row with thousands below it.
- **Loading every open row as it is drawn.** It would restore a saved tree, but scrolling would send requests, and `growWithRows` one for each row.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Grouping and trees grow two copies of the same code | one row structure (D4); the label column, the places and the styles of the indent are shared |
| Selecting a root with 50 000 rows below | one pass over the structure, one write; measured in the bench |
| Users do not understand dimmed rows | "not a match" in words for a screen reader; checked by eye in both colour schemes |
| Enter no longer edits a parent's label cell | F2, typing and a double click do; said in the README |

## Implementation Plan

1. **PR 1:** D1 to D5, D7, D8, D10, and their texts. Each row is selected by itself, as `'self'` says (`treeSelection` is not there yet). Bench (open, quick filter) and demo.
2. **PR 2:** D9 without its last point. Nothing is released between the two, so no app sees the default change. Bench: select a root.
3. **PR 3:** D6 with its texts, and the last point of D9; a demo with a slow, failing load.

Specs, test first:

- The tree against a naive one on random parents, with orphans, circles (also under a sort), a row that is its own parent, keys `0` and `''`, `parentId` switched on and off.
- Filters: a match under parents that do not match, a matching parent without a matching child, a `rowFilter` whose signal changes, closing under a filter and after it.
- Keys in both directions, focus when a row closes, pages, a parent that is edited, removed, moved by the app; the grouping items gone.
- Selection against a naive check of the table on random actions; keys the app writes; a row that comes under a selected parent; a range that grows and shrinks over open and closed rows, also back to an open parent that was picked; Ctrl+A twice under a filter, with a selected context row.
- Loads: children before the end, in steps, at the end; a failure with some children there; a close and an unselect while loading; an empty load, then an edit elsewhere; a synchronous throw; a destroy; a row to load that code or a filter opened; two levels in one load, also with `'self'`.

By hand: 360, 840 and 1280 px, dark, forced colours, 200 % font size.
