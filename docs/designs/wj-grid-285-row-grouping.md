# wj-grid #285: rows in groups, with totals

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-25
- **Issue:** [#285](https://github.com/wojciechjablonski96/wj-grid/issues/285)
- **Builds on:** [#258 focus](./wj-grid-258-aria-keyboard-texts.md), [#266 state](./wj-grid-266-grid-state.md), [#269 pages](./wj-grid-269-pagination.md), [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#272 values of a column](./wj-grid-272-column-filters.md), [#275 row selection](./wj-grid-275-row-selection.md), [#276 marked cells](./wj-grid-276-cell-selection.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The user groups rows by one or more columns: each value gets a row of its own, a **group row**, with how many rows it has and the totals of the columns that have one. Group rows open and close.

```html
<wj-grid [rows]="shifts()" [columns]="columns" [(groupBy)]="groupBy" [(openRowGroups)]="open" />
```

```ts
{ id: 'ward', header: 'Ward', field: 'ward', groupable: true },
{ id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum' },
```

## Goals

- Group by any number of columns, by keyboard, mouse and code; saved with the state of the grid.
- Totals: sum, count, min, max, average and the app's own, on group rows and on a footer row of each group.
- Selecting a group selects its rows; a group with some of them selected says so.
- A screen reader hears the level, whether a group is open, and its name and totals.
- 50 000 rows in 500 groups: opening or closing a group is under the budgets of a sort in #271; with no `groupBy`, no cost.

## Non-Goals

- Groups made by a server (with `remote`), children loaded when a group opens: with tree data, [#286](https://github.com/wojciechjablonski96/wj-grid/issues/286).
- Dragging a header to a bar to group by it, dragging rows between groups ([#289](https://github.com/wojciechjablonski96/wj-grid/issues/289)); pivot tables, out of the roadmap.
- A total of the whole grid: the app has it, and pinned rows (#270) show it.

## Decisions

- **D1. Inputs.**
  - `groupBy = model<readonly string[]>([])`: ids of columns, the outermost first. Unknown ids, ids twice and columns without `groupable` do nothing and are kept, as in `sort`. Hidden columns group too.
  - `openRowGroups = model<Readonly<Record<string, boolean>>>({})`: which groups the user opened or closed, by group key; the others are as `rowGroupsOpen = input(true)` says. Entries of groups that are gone are kept.
  - Columns: `groupable`, `aggregate`, `aggregateFormat` (D4).
  - `WjGridApi`: `openAllRowGroups()`, `closeAllRowGroups()` write an entry for each group there is; one that comes later is as `rowGroupsOpen` says. Both models are in `WjGridState` as `groupBy` and `openRowGroups`.
- **D2. The groups.** Rows are filtered and sorted as today, then grouped: a group holds the rows whose `valueKeyOf` (#272) is the same, so dates group by day and blanks form one group. A group key is the JSON of the column id and the value key of each group from the outermost in, as `[["ward","3"]]`, so "blank" of one column is not that of another; it does not depend on the language, so it can be saved, except for objects in a column without a `valueKey`, which count by their text.
  - Order of the groups of a level: by the first sort key that is their column, or a column with an `aggregate`, then by its total, compared as a value of its own type; else by their column, ascending, as a sort of it does. Blanks are last. The rows in a group keep the order of the sort.
  - A group that the filters leave without rows is not there. Totals and counts are of the rows that pass the filters.
- **D3. One list of rows.** `RowModel.items` becomes `readonly DataItem<T>[]`, where an item is a row of the app or a `GroupRow<T>`, a class of the package told apart with `instanceof`. Its key in `RowModel.keys` is the `GroupRow.key` object, one per group key for the life of the grid, so it never equals a `rowId`.
  - Row heights, windowing, scroll, focus and page keys work on indexes and keys, so they need no change but those of D7, D14 and of `RowLayout`, whose estimate for cards leaves group rows out. All that reads a row of the app asks `RowModel.rowAt(index)`, `null` for a group row.
  - The type of `items` makes the compiler find most readers. It does not find those of `keys` and `viewKeys` (`unknown[]`: selection, marked cells, `DrawnRows`, `CellFlash`) nor the templates: these are checked by hand, each with a spec. Group rows have templates of their own, so `cell`, `cellClass`, `cellError`, `cellChanged` and `rowClass` never get one.
  - `viewRows`, `viewKeys`, `allKeys` and `rowCount` stay of the app's rows, so `filteredRowCount` and what filters announce count these. The rows shown are `shownCount`, which the pager alone reads (D12); with `remote` it is `rowCount`.
  - Totals do not flash (#284): an edit of the user would make its group flash.
  - Without an effective `groupBy` the list is the array of today, the same object.
- **D4. Totals.** `aggregate` of a column: `'sum' | 'count' | 'min' | 'max' | 'average'` or `(values: readonly unknown[], rows: readonly T[]) => unknown`. Blanks are left out of all of them; `sum` and `average` leave out what is no number; a group with nothing to count has a blank. Each is computed when first shown or sorted by, once until the rows, or a signal that `value` or `aggregate` reads, change.
  - `min` and `max` compare as the sort does and keep the row they are from, so the column's `format` gives their text. The others are of no row: their text is `aggregateFormat(total)`, else the default one of a number, or of the column's type for a function. `aggregateFormat`, if given, is for `min` and `max` too.
- **D5. The group row** has a cell for each shown column, as other rows, so totals are under their header and columns move, resize and pin as always.
  - Its label is in the first shown column that is not the selector, the **label column**: a chevron, the value and the count, as "Ward 3 (12)", then the total of that column, if any. `ColumnWindow` keeps that column in the DOM while the grid is grouped, as a pinned one. A label that does not fit is cut, with the tooltip of #258.
  - The value is the text of the day for a date, as the group is of a day, or the `valueKey` of a date column that has one, else the column's text of the first row of the group; "Blank" for the rows without one. Never its `cell` template, which draws one row. An `ng-template wjGridRowGroupLabel` draws the label's text otherwise; its context has the column, the value, the text, the count and the rows.
  - It is indented by its level, and so is the label column in the rows below it. In cards (#328) a group row is a card with its label as the title and its totals as facts.
- **D6. Footer rows.** `rowGroupFooters = input(false)`: after the last row of an open group a row with its totals, labelled "Total of Ward 3". It is a `GroupFooter`, a class of its own with a key of its own, so nothing takes it for a group; group rows then show totals only while closed. Without a column with an `aggregate` there are no footers; one that is hidden counts, so the rows do not change with the columns shown. A footer has the level of the rows above it and counts among them for `aria-setsize`; it has no checkbox and adds nothing to a range. Enter does nothing on it, Left on its label goes to the group row, and it gives that row the focus when the group closes.
- **D7. Keyboard and mouse.** On any cell of a group row Enter opens or closes it. On its label cell, and on the whole card in cards, Right opens a closed group, else moves; Left closes an open one, else goes to the group it is in; without one it moves. Mirrored in right-to-left. A click on the label opens or closes, and selects nothing, also with `selectOnClick`; one with a modifier, or on a link or button of the app's label, does not toggle. Announced: "Ward 3 open, 12 rows", "Ward 3 closed".
  - When a row goes because its group closed, by code, by `openRowGroups` or because an edit put it in a closed group, focus goes to the innermost group row shown that holds it: `RowKeys` gets `heirOf(key)`, for keys of rows and of groups, which `recoveredRow` asks before it keeps the index; it is `null` when every group around the key is open, as nothing closed then. If that row is on another page, focus keeps its index as today; Left does nothing then.
  - `RowGrouping` is before the selection and the focus in the order of the keys, and after editing and resizing, which pass on group rows.
- **D8. Grouping by the user.** A `groupable` column has "Group by Ward" in its header menu, or "Stop grouping by Ward"; it adds to the end of `groupBy`. While the grid is grouped every header has a menu with "Stop grouping", unless that is what the item above does, so a grouped column may be hidden. Announced with the levels there are. The first page is shown, as after a sort; opening a group keeps the page. Cards have no headers: there a second `select` beside the sort control of #606, "Group by", has "Not grouped" and each groupable column, and the grouping in words while it has more levels. It is shown when a column is groupable or the grid is grouped.
- **D9. ARIA.** The grid has `role="treegrid"` while it is grouped. Rows have `aria-level`, and `aria-setsize` and `aria-posinset` in their group. The label cell is a `rowheader` and has `aria-expanded`: here cells have the focus, not rows, and the pattern allows it on either; `aria-rowcount` counts the rows shown, closed groups as one.
- **D10. Selection** (#275). `selectedKeys` holds only keys of the app's rows, never of a group. With `rowGroupSelection = input(true)` a group row has the checkbox of its rows that pass the filters: all, some (`indeterminate`) or none. Space on the row or a click on the checkbox selects them all, or none when all are. `aria-selected` is true when all are. With `false` group rows cannot be selected.
  - `selectAllRows = input<'filtered' | 'all'>('filtered')`: what the header's checkbox, Ctrl+A and `selectAll()` take, and what the header's checkbox shows the state of. `'filtered'`, as today, is the rows that pass the filters, in closed groups and on other pages too; `'all'` is every row, and is as `'filtered'` with `remote`, which does not have them. When the filters leave no row all three do nothing, as today.
  - Shift+arrows and Shift+click select the app's rows between the two ends, as the groups order them, those of closed groups in the range too, when groups can be selected. An open group row adds nothing of its own, as its rows are counted one by one, so a range never shrinks as it grows. `single` mode has no group checkboxes, and Space there does nothing.
- **D11. Marked cells** (#276) may cross group rows. Copying writes the text they show; they have no value for exact pasting, so that text is read as one from outside is. Fill, paste and Delete leave them alone, as cells that are not `editable`, and a fill never takes its values from one: the first row of the app in the range is its source, and there is no fill without two. `cellRangeChange` has the app's rows only, and is `null` without any.
- **D12. Pages** (#269) are of the rows shown, `shownCount`, group rows included, so opening a group moves what follows to the next page; its texts say "rows" of that count. A page that starts inside a group does not show the row of that group, not even stuck: a copy would lie over the first row, which cannot scroll away from under it; `aria-level` and `aria-posinset` tell where the row is.
- **D13. With `remote`** `groupBy` does nothing, and the grid warns in dev mode.
- **D14. Group rows that stick.** While rows of a group scroll, its group row and those around it stay below the header, up to three levels, pushed away by the next group. They are drawn as copies outside the list, `aria-hidden` and without tab stop, as the real row keeps its place and its focus; a click on one scrolls to the real row and toggles nothing. A closed group has none. A copy is one row of the density tall, in cards too, where it has only the label. There are as many copies as leave a row free, and none with `growWithRows` or while the top block does not stick (#605). A data row has a `scroll-margin-top` of the copies of its level, and `pageTarget` and `PointerCells` take those drawn off the view, so none covers the focus (WCAG 2.4.11); `bodyInView` and the height of the top block stay as they are, as the anchors measure from them.
- **D15. Owners.** `core/logic/group-rows.ts`: D2, pure; `core/logic/aggregates.ts`: D4, pure; `core/model/`: types; `features/row-grouping/row-grouping.ts` (`RowGrouping`, a `KeyHandler` and a `MenuContributor`): D7, D8; `RowModel`: D3; `core/logic/grid-navigation.ts`: `heirOf`; `features/selection`: D10; `core/logic/stuck-groups.ts`, pure, and `features/row-grouping/stuck-groups.ts`: D14.

## Alternatives

- **An "auto group column" added by the grid.** A second kind of column in order, widths, pinning, the chooser and the state, to hold a label that fits in a column that is there.
- **A group row of one cell across the grid.** Totals would not be under their headers, and a wide cell fights column windowing and pinned columns.
- **Groups as pages of their own (a page holds whole groups).** Pages of very different lengths, and one group of 5 000 rows on a page.
- **`selectedKeys` with group keys.** The app would have to know the groups to learn which rows are selected.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Many readers of `items` | the type of `items` finds most at compile time; those of `keys` and the templates are listed in D3; a spec for each on a group row |
| Tools and tests that look for `role="grid"` | only a grouped grid changes; the README says so |
| Support of `treegrid` differs between screen readers | the state is in the announcement too; listed for the audit of phase 10 |
| A custom `aggregate` that is slow | once per group and list of rows, and only for groups shown |

## Implementation Plan

1. **PR 1:** D1 to D5, D7 to D13; cards; a bench of grouping 50 000 rows and of opening a group; demo; README, API report, roadmap.
2. **PR 2:** D6.
3. **PR 3:** D14.

Specs, test first: grouping against a naive one on random rows; each aggregate with blanks and mixed values; order of groups for each kind of sort; every reader of `items` on a group row; keys in both directions; focus when a group closes; pages; state saved and restored; the roles of a grouped grid. By hand: 360, 840 and 1280 px, dark, forced colours, 200 % font size.
