# wj-grid #888: pivot

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#888](https://github.com/wojciechjablonski96/wj-grid/issues/888)
- **Builds on:** [#285 rows in groups](./wj-grid-285-row-grouping.md), [#264 column groups](./wj-grid-264-column-groups.md), [#266 state](./wj-grid-266-grid-state.md), [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#292 side panel](./wj-grid-292-side-panel.md), [#886 calculated columns](./wj-grid-886-calculated-columns.md) (a sibling bound with `for`, and its port)
- **Used by:** #889, a pivot calculated by a server

Code paths are relative to `projects/wj-grid/src`.

## Overview

Groups with totals answer "how many hours did each ward work". The next question is "and in each month", and today
people take the rows to a spreadsheet for it. With a pivot the months become columns: one group of rows for each ward,
one column for each month, and in each cell the total of the rows that are of both.

`wj-grid-pivot` is a component next to the grid. It is the panel in which people choose what is in rows, in columns
and in the cells, and it makes the columns. What they chose is a model of the grid, `pivot`, and a part of its state.
The rows of a pivot are the groups that the grid has today, by `groupBy`, so opening, keys, totals and files are the
code that is there.

```html
<wj-grid #grid [columns]="columns" [rows]="rows()" [groupBy]="['ward']" />
<wj-grid-pivot [for]="grid" />
```

## Terms

- **Source column, source row:** a column of the app or a calculated one, and a row of the app that passes the
  filters.
- **Row field, column field:** a source column whose values make the groups of rows, or the columns.
- **Value:** what the cells show: a source column with a way to total it.
- **Made column:** a column that the pivot makes. It is for one path and one value.
- **Path:** the values of the column fields, the outermost first: `2025`, then `Q1`.
- **Pivoted:** said of a grid whose pivot takes effect (D2).

## Goals

- People choose rows, columns and values, and open and close both, with the pointer, the keyboard and a finger.
- Totals of rows and of columns, each calculated from the source rows: an average is never one of averages.
- Sort by any made column, export, print, copy and the state work with the code that does them today.
- 100,000 rows with 12 × 4 made columns: under 500 ms from the choice to the paint on the bench machine, and a budget
  in the bench. An open or a scroll costs what it costs with groups. Measured: about 120 ms.
- An app without the component pays at most 2 kB gzip, for the port and what is off (D15), measured on a built app.
  Measured after PR 3: 1.6 kB, and 0.6 kB for groups of columns that close with the one around them, which any app can
  use. The way back to the first choice of the app is one switch.

## Non-Goals

- A pivot by a server (#889). With `remote` it has no effect, and development says so.
- The source rows behind a cell. The app has them: it knows the fields and the path (D5).
- Totals that are not of a cell's own rows: a share of the total, a difference from the month before.
- Dragging fields between lists. The buttons do it for everybody; a drag can come later, over the same lists.
- Pivoting a tree (`parentId`): its rows are in each other, not in groups.

## Decisions

### What a pivot is

- **D1. A model of the grid, and a field of its state.**

  ```ts
  /** What people put in the columns and in the cells of a pivot. */
  export interface WjGridPivot {
    /** The ids of the column fields, the outermost first. */
    readonly columns: readonly string[];
    /** What the cells show; none: how many rows there are. */
    readonly values: readonly WjGridPivotValue[];
  }

  export interface WjGridPivotValue {
    readonly columnId: string;
    /** That of the column when it is not here. */
    readonly aggregate?: WjGridAggregateName;
  }
  ```

  - `pivot` is a two-way model of `wj-grid`, `null` by default, and `WjGridState.pivot` has its name and type. `null`
    is no pivot. The row fields are not in it: they are `groupBy`, which stays when the pivot is switched off.
  - What the app gives is cleaned, bound or restored. What is no object is `null`; what is no text is left out of
    `columns`, and so is a repeated id; a value without `columnId`, or that came before with the same `aggregate`, is
    left out; a wrong `aggregate` is dropped alone. An id that the grid does not have stays, as in the other fields,
    and has no effect. Of `{hours}` and `{hours, sum}`, when the total of `hours` is `sum`, the second has no effect.
  - `null` is a right value, as for `combinedFilter`: it is not reported as dropped, and it is what `setState` writes
    when the field is absent. So a view saved before the feature is a view without a pivot, and nothing that people
    wrote is lost, as it would be with calculated columns (#886, D1).

- **D2. When it takes effect.** When `pivot` is not `null`, a `wj-grid-pivot` is bound to the grid, the rows are not
  those of a server and they are no tree. Else the grid is as without a pivot. Development warns, once, of a `pivot`
  that waits for a component, a server's rows or a tree.

- **D3. Which columns can be what.** No new option of a column: those that exist say it already.
  - Row and column fields: the `groupable` columns. An id both in `groupBy` and in `pivot.columns` is a row field
    only.
  - Values: the columns with an `aggregate`. People choose among the total of the column and those that suit its type,
    as in the dialog of #886: all five for a number; `min`, `max` and `count` for a date; `count` for the rest. The
    same column may be there with two totals.
  - A bound value whose column has no `aggregate` has no effect, even if it names one: the app decides what may be
    added up.

- **D4. The filters say which rows count.** The filters, the quick filter and `rowFilter` read the source rows and the
  source columns, as before the pivot; the quick filter leaves out the columns that people hid, as today. A made
  column has no filter. A value that no row has after the filters makes no column.

### The columns

- **D5. The made columns take the place of the source columns** while the grid is pivoted: one with the labels of the
  row groups, those of the paths, then the totals of the rows. The boxes of the selection stay before them, pinned
  with the labels.
  - Each is an ordinary `WjGridColumn`, so header, widths, keys, windowing and cards read it as any other. It has the
    `type` and the alignment of its source column, and `sortable` and `resizable` when that has them. It is
    as wide as the source column or wider: the larger of its `width` and `minWidth` is the least width. The first has
    `rowHeader`, and the width of the widest column its labels are of, `width` or `minWidth`, 8 rem or more: with no wider column it stays
    pinned on a phone. None has a `cell` template, `cellClass`, a span, a note, an editor, a check or a filter: those
    are for a value of a row.
  - `aggregateFormat` is used for the column's own total. It is also used for a chosen `sum`, `average`, `min` or
    `max` when the column's own total is one of these four. A `count` is a number in the default text. The text, value
    and type of every cell come from `GroupTexts`, which asks `format` only with a source row.
  - The id is `pivot:` and the JSON of `[path, columnId, aggregate]`, with `null` for what is not there:
    `pivot:[[["year","2025"],["quarter","Q1"]],"hours","sum"]`. The first column is `pivot:rows`. The keys are those
    of the groups (#285, D2). So widths, sort and open groups of a saved view find their column again, and an app that
    needs the rows behind a cell can read the path.
  - A file takes a made column as one with data, though it has no `field`, `value` or `format`, and asks the pivot for
    its cell (D13) before it looks for an `aggregate`.
  - Development warns of a column of the app whose id begins with `pivot:`.

- **D6. Values become headers as groups become labels.** The paths are the groups of `groupRows` by the column fields,
  over the source rows. So a date by month, a blank and the order of the values are those that people see when they
  group rows by that column: by value, blanks last.

- **D7. Header groups, open at first.** Each path that is not a whole one is a `WjGridColumnGroup`.

  | 2025 ▾ |     |       | 2026 ▸ | Total |
  | :----- | :-- | :---- | :----- | :---- |
  | Q1     | Q2  | Total | Total  |       |
  - It has `openByDefault: true`. What is in it has `showWhen: 'open'`, and its Total `'always'`: a group has its
    total open or closed, as a group row keeps its total while it is open.
  - With two values or more, the innermost header is the value, and whole paths and Totals are groups too, without a
    toggle. With one value there is no such line, which would say the same word in each column. Without column fields
    only the totals of the rows are made.
  - The id of a group is `pivot:` and the JSON of its path; that of a Total has `/total` after it.
  - Made groups take the place of the app's `columnGroups`. `openColumnGroups` holds what people open and close, and
    keeps the entries of both.

- **D8. A group inside a group can close with it.** Today only the innermost group of a column can hide it (#264,
  Non-Goals), so closing 2025 would leave its months, which are in groups of quarters. `WjGridColumnGroup` gets the
  `showWhen` that a column has: `'open'`, `'closed'` or `'always'`, about the group that is its `parent`. An app can
  use it without a pivot, so it is a PR of its own.
  - It is `'always'` when it is not there, without a known parent, or in a circle of parents.
  - The members of a group are its own columns. Its child groups are members too, but only when at least one of those
    child groups has another `showWhen` than `'always'`. So a grid without the option gives what it gave. A child
    group counts as shown when a column in it, at any depth, is the always-shown one or is not hidden by the user.
  - A group collapses when a member other than the always-shown column has another `showWhen` than `'always'`, and
    each state keeps a member shown. It is today's rule, with more members.
  - A column is hidden when any group around it hides it or the group that it is in; the always-shown column never is.
  - Showing a column in the chooser sets every group around it that hides it. The number announced when a group opens
    or closes is of the shown columns with that group anywhere around them.
  - The group also gets the `shortHeader` that a column has, drawn in place of `header`, which stays its name (D9).

- **D9. Two names.** `header` is the whole name, for screen readers, files, cards, menus and announcements, which show
  one column without those around it. `shortHeader` is what is drawn under the groups. The value is in the whole name
  even when it is the only one, since no header line says it.

  | Drawn                   | Whole name           |
  | :---------------------- | :------------------- |
  | "2025", a group         | "2025"               |
  | "Q1", one value         | "2025, Q1, Hours"    |
  | "Q1", a group of values | "2025, Q1"           |
  | "Hours" in it           | "2025, Q1, Hours"    |
  | "Total" of 2025         | "2025, Total, Hours" |
  | "Total" of all          | "Total, Hours"       |
  - A value is called "Sum of Hours" with a named total, by the texts of the component, and as its column with a total
    of the app. Without values the name is "Rows", and the cell is the number of rows of the path, blank or not.
  - The first column is called by the row fields, "Ward, Role", and "Total" without them.

- **D10. At most 200 made columns,** by an input `maxColumns` of the component. A field with a value for each row,
  such as a name, would make thousands: the window of columns lets the browser draw them, but nobody reads them, and
  each header and total costs. What counts is (whole paths + paths that are not whole + 1) × values, where no values
  count as one, open or closed.
  - Beyond the limit the columns of the paths are not made at all, only the totals of the rows. The panel says "1,240
    columns are too many: at most 200 are shown. Choose another field, or filter the rows." It is also announced. A
    table cut at the 200th column would look whole and be wrong.
  - An app that hides the panel gets the number by an output, `tooManyColumns`, and development warns.

### The rows

- **D11. The rows are the groups of `groupBy`,** in the first column, which is pinned at the start. "Open all" and the
  models of the open groups work as before. `rowGroupLabel` of the app and the number of rows after the label stay.
  - An innermost group is closed for every reader, whatever the models say, and no source row is in `items` nor in
    `allItems`, which files and Find read. Its row has no toggle, and `aria-expanded` is absent, not false.
  - On an innermost group Enter does nothing, Right goes to the next cell, Left to the group around it, and a click on
    the label is one on the row. "Open all" and "Close all" write only the groups that can open, so the innermost ones
    are as they were when the pivot is switched off.
  - `rowGroupFooters` has no effect: a footer would take the totals away from its open group, and here they are the
    cells.
  - Without row fields the list of items is empty, a paginator counts 0, the role is `grid`, and only the row of D12
    is there.
  - Nothing that draws a row asks the app about one: not `rowClass`, `cellClass`, `isFullWidthRow` nor `cellMenu`, and
    there are no details, notes or editors.

- **D12. A last row, "Total",** pinned at the bottom, with the total of each column over all the source rows. It takes
  the place of the rows that the app pinned: those have values for source columns.
  - It is an item of a class of the grid, which `isAppRow` knows, and holds a `GroupRow` of all the source rows. The
    pinned block draws it with the templates of the group rows, without a toggle or a box. Its label is the text
    "Total" of the component, and `rowGroupLabel` is not asked for it. The column of the labels is the first made one,
    also without row fields. Its key is its own. So no function and no template of the app gets it, and a spec has
    functions that throw, and a card template, to prove it.
  - It stays in view while people scroll and turn pages. As the app's pinned rows, it cannot be marked or copied; it
    is in the files and on paper. It does not flash.
  - While pivoted, "has rows" means that a source row passes the filters, not that there is an item. The state of the
    grid, the pinned block, `aria-rowcount`, cards and files read that. With no rows the grid shows what it shows
    today.

- **D13. A cell is a total of a group with fewer rows.** For a group row and a made column, the pivot gives a
  `GroupRow` that holds only the rows of the path, and the source column with the total chosen. The code that makes,
  formats and exports totals (`GroupTexts`) then works on these two, and does not know of the pivot. So a formula that
  gave an error (#887, D13), a `min` that keeps the format of its row and the total of the app behave as in groups.
  - The pivot keeps one `GroupRow` for each group and path, as long as the group lives. The column it gives with it
    has the id of the made column, since `GroupTexts` keeps totals by group and id: with the id of the source, the
    average of the hours would be their sum.
  - No row of the group has the path: the cell is blank, not 0, and nothing is asked. Nothing was worked that month,
    which is not the same as zero hours.
  - The rows of a group are put in their paths once, the first time a cell of it is asked for: one pass for all its
    columns. Each row's path is found once for the whole grid. Groups that nobody scrolls to cost nothing, unless a
    sort needs them.

- **D14. Sort.** A press on a made column orders the groups of every level by that total: `RowGroups` asks the pivot
  for the row and the column of D13. Groups with a blank cell are last. The first column is sortable too, and orders
  every level by its own value in that direction, which is new to `RowGroups`.
  - One key takes effect, as with a server that sorts by one (`maxSortKeys` is 1): Shift sorts by the column alone,
    and headers and announcements name that key only. A second one would have no rows inside the groups to sort. Equal
    groups go by value, ascending.
  - Keys of source columns stay in `sort` and have no effect while pivoted, since their column is not there to show
    it. A key of a made column has none when the pivot is off, or when no row has its path.
  - The source rows are not sorted while pivoted. No total of the grid changes with it; a function of the app gets the
    rows in the order of the data.

### What is off

- **D15. While pivoted** the made columns cannot be moved, hidden or pinned, and the columns of handles and of row
  numbers are gone. The menus of the headers keep the sort, the width and opening and closing. "Stop grouping" and
  "Add calculated column…" are not in them, nor is the part of the sort control that groups in cards: the panel has
  the row fields.
  - `order`, `visibility` and `pinning` are kept, untouched, for when the pivot is off. So are `widths`: each made
    column has its own.
  - The side panel (#292) shows its filters, for the source columns in the order of people, and not the list of the
    columns. An open column chooser closes, `openColumnChooser()` does nothing, and development says so. The filter
    row is not drawn, as no made column has a filter.
  - The selection of rows stays, by the boxes of the groups. The selection of cells and copy work on the totals. The
    status bar shows the number of rows; marked totals are not added up, as with groups today.
  - Undo and redo do nothing, and their steps are kept. Rows dropped from another grid are not accepted.
  - `getTable({ rows })` with rows of the app, or `'selected'`, gives those rows under the source columns: those of
    `columnIds`, else all that have data and that people did not hide, in the order in which the app declares them.
    `'selected'` reads the source rows, not the items of the groups. Without `rows` it gives the pivot, and
    `columnIds` are of made columns, and the table says `isPivoted`: a CSV file, which has only rows of the app
    otherwise, then has every row.
  - Find looks in the cells of rows, and there are none. The quick filter does. It counts nothing in "Total".

- **D16. Cards.** A group is a card with its totals, as today, each with the whole name of D9; blank ones are left
  out. "Total" is the grid's own card, also when the app has a card template. Every card is then one of a group, so
  the measured ones give the estimate of the height, which today leaves them out.

### The panel

- **D17. The component is the panel.** A switch, "Pivot", and three lists: "Rows", "Columns" and "Values". Each has
  its fields in their order, with buttons to move one up or down and to remove it, then a `<select>` with the fields
  to add and a button "Add", as in #886: a `<select>` that adds at once would add at an arrow key. A value has a
  second `<select>`, with the ways to total it, which writes at once.
  - "Rows" and "Columns" offer the groupable columns that are in neither. "Values" offers each column with an
    `aggregate` that has a total not chosen yet. An id in both `groupBy` and `pivot.columns` is shown in "Rows" only.
  - Native controls, in a `<section>` with a heading, one `<ul>` for each list. After "Remove" the focus goes to the
    next field, else to the one before, else to the `<select>` of the fields. After a move it stays on the button, or
    goes to the other one at the end of the list. After "Add" it goes to the `<select>`.
  - What changed is announced, with the number of columns, in a live region of its own by `speakThrough`, as in the
    side panel: that of the grid is silent behind a modal dialog.
  - A new total announces nothing, as the native control says it. Switched on, only the number of columns is
    announced, and switched off nothing.
  - It writes `groupBy` and `pivot` as the person's doing, with one `stateChange`. "Remove" in "Rows" also takes the
    id out of `pivot.columns`, in the same write: else the field would come back in "Columns".
  - Switched on for the first time it writes `{ columns: [], values: [] }`: the groups there are, and how many rows
    each has. Later it brings back what the switch itself turned off, and forgets it when anything else changes
    `pivot`. A saved view without a pivot, loaded while it is off, changes nothing.
  - With the switch off the lists are not shown.
  - The app puts it where it likes: over the grid, beside it, or in a dialog that hides it and does not destroy it,
    since a pivot is on as long as its component is (D2). It is one column when narrow, and three when it has the
    room, by a container query.
  - An app that has its own controls writes the models and hides it: `<wj-grid-pivot [for]="grid" hidden />`. The
    styles have `:host([hidden]) { display: none }`, which `display: block` would undo.

- **D18. The texts come with the component,** as those of calculated columns do: `texts`, with `WJ_GRID_PIVOT_EN` by
  default, and `WJ_GRID_PIVOT_IT`. The grid's own texts are in the bundle of every app.

### How it is built

- **D19. The grid gives a port.** `PivotPlaces` in `grid/` holds the bound component, and
  `core/contracts/pivot-port.ts` says what each side has.
  - The grid gives: the source columns, the source rows, the row fields, `pivot` cleaned, `isRemote` and `isTree`; the
    label, the order and the totals of a group, by a `GroupTexts` over the source columns; one writer that sets both
    models and tells once that the view changed; the announcer. The component says the sentence: that of `RowGrouping`
    would take its place.
  - The component gives: the columns, their groups, and the row and the column of a cell (D13).
  - Today one list, `gridColumns`, serves rows and drawing. It becomes two, the same object without a pivot: the
    source columns, and the shown ones. `ColumnModel` stays on the shown ones, and those who go through it to a source
    row change.

    | Reader                                                                               | Reads                             |
    | :----------------------------------------------------------------------------------- | :-------------------------------- |
    | Filters, combined filter and its bar, filters of the side panel, `openColumnFilter`  | source                            |
    | Quick filter                                                                         | source, with their own visibility |
    | Row fields, source rows, errors, notes, history                                      | source                            |
    | Calculated columns: where one goes, which is always shown                            | source                            |
    | `getTable` with `rows`                                                               | source, with their own visibility |
    | `ColumnModel`, header, widths, windowing, cards, files of the view, group collapsing | shown                             |
    | `columnGroups`                                                                       | those of the shown                |

  - There are two lists of effective sort keys. That of the source columns sorts the source rows, and is empty while
    pivoted. That of the shown columns orders the groups, and is what headers, menus, the sort control and
    announcements read.
  - So nothing goes in a circle: whether the grid is pivoted (D2) reads no rows; the source rows read source columns;
    the made columns read the source rows; the order of the groups comes last.

- **D20. The columns are the same objects while they mean the same.** A change of a filter makes the paths again; a
  made column whose id and source did not change is the one from before, and the list is compared by value. So the
  header and the widths are not drawn again when only totals changed.

## API

| Where               | New                                                                                           |
| :------------------ | :-------------------------------------------------------------------------------------------- |
| `wj-grid`           | the model `pivot`                                                                             |
| `WjGridState`       | `pivot`                                                                                       |
| `WjGridColumnGroup` | `showWhen`, `shortHeader`                                                                     |
| `wj-grid-pivot`     | `WjGridPivotPanel`: `for`, `maxColumns`, `texts`, the output `tooManyColumns`                 |
| types               | `WjGridPivot`, `WjGridPivotValue`, `WjGridPivotTexts`, `WJ_GRID_PIVOT_EN`, `WJ_GRID_PIVOT_IT` |

## Alternatives

- **The pivot as rows of its own, shown as a tree.** The component would give rows, columns and `parentId`, and the
  grid would need no port. But the functions of the app would get rows that are not theirs, `openRowGroups` would
  become `openRows`, and the request of a server, which knows `groupBy`, would have nothing to say about it (#889).
- **A function that turns rows and columns into other rows and columns, for a second grid.** It costs nothing in the
  grid. People would lose their filters, the panel and the state at each switch, and each app would write the swap.
- **`pivot.rows` in the model,** in place of `groupBy`. The model would be whole by itself. But two models would say
  how rows are grouped, and a switch would have to carry the groups over and back.
- **The total row as the last group footer.** No item of a new class among the pinned rows. But it would be on the
  last page, under a thousand wards, and the pinned block exists for it.
- **Totals of a header group only while it is closed.** Fewer columns. But opening 2025 would take away the figure
  that people were looking at, and rows do not do that.
- **Fields in the menus of the headers,** "Use as columns". While pivoted the source columns have no header, so half
  of the commands would have no place.
- **An option `pivotable` of a column.** One more thing to declare for what `groupable` and `aggregate` say.

## Risks

| Risk                                                                                  | Mitigation                                                                         |
| :------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------- |
| A reader of the columns is missed, and gets made ones for source rows, or the reverse | the table of D19; the specs run each feature of D15 on a pivoted grid              |
| A function or a template of the app gets "Total"                                      | it is no row of the app for `isAppRow` (D12); the spec with functions that throw   |
| A circle between columns and rows                                                     | the order of D19; a spec pivots with a sort, a quick filter and a column filter on |
| A sort by a made column visits each group                                             | one pass for each group (D13); measured by the bench                               |
| Many paths with few rows make a wide, empty table                                     | the limit of D10, the window of columns                                            |
| A closed group hides a sorted column                                                  | the sort stays, as with hidden columns today; the grid says it in words            |
| People think that a hidden filter is a wrong total                                    | the filters stay in the side panel, and the status bar counts the rows             |

## Implementation Plan

Four PRs. The package is not published between them.

**1. Groups of columns that close with the one around them** (D8).

| File                                                                | Change                                                                                                  |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------ |
| `core/model/wj-grid-column-group-base.ts`                           | `showWhen`, `shortHeader`; the TSDoc that says that only columns have them                              |
| `core/logic/shown-columns.ts`                                       | groups as members of a group; a column hidden by any group around it                                    |
| `grid/column-model.ts`, `grid/grid-view.ts`, `grid/dev-warnings.ts` | the parents reach the logic; `anyCollapsible` looks at groups; a warning of `showWhen` without `parent` |
| `features/column-chooser/column-chooser-state.ts`                   | opens every group that hides the column                                                                 |
| `features/collapsing/group-collapsing.ts`                           | the number announced                                                                                    |
| `grid/wj-grid.html`                                                 | the short header of a group                                                                             |

Specs: three levels, each open or closed; a group left empty by it; a circle of parents; the always-shown column; the
chooser, the header and the keys of a closed group; a parent with a `showWhen` column and a child group without one,
which does what it did.

**2. The pivot is drawn** (D1 to D7, D9 to D14, D18 to D20), with the component without its panel, not public yet.

| File                                                                                      | Change                                                                                                             |
| :---------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- |
| `core/model/wj-grid-pivot.ts`, `core/model/wj-grid-state.ts`, `core/logic/pivot-model.ts` | the types, the field of the state, the cleaning                                                                    |
| `core/logic/grid-state.ts`, `grid/grid-state.ts`                                          | `null` as a right value                                                                                            |
| `core/contracts/pivot-port.ts`, `core/services/grid-ports.ts`, `grid/pivot-places.ts`     | the port                                                                                                           |
| `features/pivot/pivot-columns.ts`                                                         | paths, made columns and their groups, the limit                                                                    |
| `features/pivot/pivot-cells.ts`                                                           | the rows of a group by path, the cell of D13                                                                       |
| `features/pivot/wj-grid-pivot.ts`, `core/i18n/pivot-texts.ts`                             | the component, the texts                                                                                           |
| `core/logic/group-rows.ts`                                                                | the item "Total", which is no row of the app                                                                       |
| `grid/wj-grid.ts`, `grid/row-model.ts`, `grid/row-groups.ts`, `grid/group-texts.ts`       | the two lists of columns and of keys; closed innermost groups; the cell and the order by a made column; "has rows" |
| `features/row-grouping/row-grouping.ts`                                                   | keys, click and "Open all" on groups that do not open                                                              |
| `grid/wj-grid.html`                                                                       | "Total" in the pinned block, drawn as a group                                                                      |

Specs on a real grid, with every total also calculated by hand: no fields, only rows, only columns, both, two values,
two totals of one column, no values; blanks, dates by month, a total of the app, `min` with a format, a wrong formula;
filters, sort, state and restore before the first render, a view without the field; opening and closing both ways by
pointer and keys; a page of groups; the functions that throw; the limit; `remote` and a tree; the component that goes,
comes late or is there twice.

**3. What else reads the columns** (D15, D16).

| File                                                                      | Change                                                                                                                         |
| :------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------- |
| `grid/view-table.ts`, `grid/find-places.ts`                               | files with "Total" and without a column for each row field, and rows of the app under the source columns; Find without "Total" |
| `grid/grid-panel.ts`, `grid/grid-sort-control.ts`, `grid/dev-warnings.ts` | the filters of the source columns, no list of columns, no grouping in cards, warnings                                          |
| `features/history/cell-history.ts`, `features/row-moving/row-exchange.ts` | off while pivoted                                                                                                              |
| `grid/row-layout.ts`                                                      | the estimate of the cards                                                                                                      |

Specs: each line of D15 on a pivoted grid, and again after the pivot is off; copy, CSV, XLSX and print; cards, with a
card template of the app too; selection of groups, with a range by Shift.

**4. The panel** (D17), the exports, the bench, which can import the component only now, the page "Pivot" of the site
and the example `pivot`.

| File                                                                         | Change                        |
| :--------------------------------------------------------------------------- | :---------------------------- |
| `features/pivot/wj-grid-pivot.{html,scss}`, `features/pivot/pivot-fields.ts` | the lists and what they write |
| `theme/material.scss`                                                        | the component                 |
| `wj-grid-docs`, `wj-grid-examples`                                           | the page and the example      |
| `wj-grid-bench`                                                              | the pivot of the goals        |

Specs: each control by pointer and keys, the focus after each, what is announced, what each list offers, the switch
and what it brings back, `hidden`, accessibility.

Each PR updates the READMEs, and the API report when it changes; the fourth the roadmap.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, touch, the three engines;
the size of a built app without the component.
