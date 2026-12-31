# wj-grid #883: a column with the numbers of the rows

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Date:** 2026-12-30
- **Issue:** [#883](https://github.com/wojciechjablonski96/wj-grid/issues/883)
- **Builds on:** [#275 row selection](./wj-grid-275-row-selection.md) (D6: a column of controls),
  [#289 row moving](./wj-grid-289-row-dragging.md) (D4: the second one),
  [#276 cell selection](./wj-grid-276-cell-selection.md), [#278 context menu](./wj-grid-278-context-menu.md),
  [#269 pagination](./wj-grid-269-pagination.md), [#283 server rows](./wj-grid-283-remote-rows.md),
  [#285 row grouping](./wj-grid-285-row-grouping.md), [#785 server groups](./wj-grid-785-server-row-groups.md),
  [#286 tree data](./wj-grid-286-tree-data.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

People say "look at row 40" and count by hand. An app cannot give the number as data: after a sort, a filter
or a change of page it does not know where a row is.

A column with `rowNumber` shows the position of each row. With `cellSelection`, a press on a number marks the
cells of the row, as in a spreadsheet.

```ts
columns = [
  { id: 'number', header: 'Row number', rowNumber: true, pinned: 'start' },
  { id: 'name', header: 'Name', field: 'name', rowHeader: true },
];
```

## Terms

- **Data row:** a row of the app, not one the grid adds: a group row, a footer, the row for what a group has
  not loaded.
- **Number column:** the column with `rowNumber`.
- **Control column:** a column without data: of checkboxes, of handles and, now, of numbers.

## Goals

- The number follows the sort, the filters and the pages, and is right with groups, trees and a server.
- The column is as wide as its largest number. While the number of rows is known, its width is the same on
  every page.
- The whole row can be marked by mouse, finger and keyboard.

## Non-Goals

- A number that stays with its row through a sort: that is data of the app.
- Numbers like 1.2.1 in a tree, or that start again in each group.
- Marking rows by dragging over the numbers: Shift+press does it.
- Numbers in copies, files and print (D6).

## Decisions

- **D1. A flag of the column, `rowNumber: true`,** beside `rowSelector` and `rowHandle`. The app says where it
  is, pins it and names it. It takes the few options of a control column (#275, D6), and needs nothing else
  of the grid to be shown. It has no data: it does not sort, filter, group, or take part in finding.
  - Of several flags on one column the first of `rowSelector`, `rowHandle` and `rowNumber` counts, also for
    whether the column is shown.
- **D2. The number is the position among the data rows that pass the filters, as if every group and every row
  of a tree were open.** So opening and closing does not number the others again, closed rows leave a jump
  (4, then 105), and the last number is the count of the rows, where that is known.
  - **No number:** group rows and footers, the row for what is not loaded, a row of a filtered tree that is
    there only for those under it, pinned rows, whose place is not in the list, and details, which are a part of
    their row.
  - **A full-width row** counts, but has no cells to show its number in.
  - Rows that a tree loads later are numbered when they come, and those below them move on.
- **D3. With a server,** the first number is `page * size + 1` of the page that the shown rows answer, not of
  the one asked for. It is right also when the server does not say the total.
  - A list that grows starts from 1.
  - In groups, the count of a group says how far the number goes on after it, loaded or not. The pages are of
    outermost groups (#785), so from the second page on nobody knows how many rows came before: the cells are
    blank rather than wrong.
  - A row that the app added to a page moves the numbers of that page only, so its last number is also the
    first of the next page. This is accepted: the server does not know of the row yet.
- **D4. The width** comes from the characters of the largest number, 0.65 rem each (0.625
  before #887), and 1.5 rem of padding, never under 3 rem. The largest number is the higher of the count of the rows and the last position of the
  pass of D10, which has the rows of closed groups in it.
  - It changes only with the number of digits. Where the count is known, that is after a filter or new rows.
    Where it is not, with a server that gives no total or a tree that loads its rows, the column widens when
    the numbers get to a new digit.
  - It is in `rem`, so it follows the font size of the user. `width` replaces it, for an app with a larger
    font or padding in its cells.
  - Only the layout reads it, never the resolved columns: the count of the rows depends on the columns, through
    sort and filters, so a width in the columns would be a cycle. A number column without a `width` keeps none
    when it is resolved, and `ColumnModel` puts the computed one in `pinnedWidth` and `fixedWidth`, from which
    the sticky places, the solved widths and the minimum width of the table come.
- **D5. How it looks.** The number is written as the language of the grid writes it ("1,234"), at the end of the
  cell, with digits of one width, in a quieter colour with its own token, `--wj-grid-row-number-color`, 4.5:1 on
  every background of a row. The header is not drawn, as in the other control columns.
  - **In a card** it is a small line above the content, also with a `cardTemplate`, unless the user hid the
    column. The name of the column comes before it, for screen readers only. The line is inside the element
    that names the card in a tree or with details, or it would not be read there.
- **D6. Copies, files and print are without it,** as without the other control columns. A spreadsheet has its
  own numbers, and a pasted block must have the shape of the marked one.
- **D7. With `cellSelection`, a press on a number marks the data cells of its row.** The range goes from the
  last data cell, its anchor, to the first, which becomes the active cell, since a range holds only while its
  end is active (#276). So Shift+ArrowDown adds rows, and Ctrl+C copies.
  - The press prevents its default, or the browser would focus the number. The new active cell gets the focus
    after the render, as it may not be drawn yet, and nothing scrolls sideways.
  - Shift+ArrowRight then takes the first column away, and Shift+press on a data cell marks from the last
    column back to it. Both follow from the anchor, and are accepted.
  - **Shift+press** on another number marks whole rows from the row where the range starts, or from the
    active cell, to that one.
  - **Enter** on a number does as a press. Space stays with the selection of rows.
  - **Group rows and footers** have an empty cell in the column, and a press there marks them, as Shift+arrows
    do. On a group row Enter still opens and closes it. A full-width row and the row for what is not loaded have
    no such cell: they are in a range only when it goes over them.
  - **Ctrl+A** on a number marks every cell, as on a data cell. Today a control column leaves the key to the
    selection of rows; this stays so for checkboxes and handles.
  - **With one data column** the row is one cell, which is no range (#276): it becomes the active cell, and
    nothing is announced.
  - Without `cellSelection`, and in cards, a press does what it does on any other cell: `selectOnClick` selects
    the row.
- **D8. The menu of the cells on a number** (#278), by right press, long press or key, is that of whole rows.
  - A row is marked when the range covers all its data columns. The menu of a marked row keeps the range, so the
    right press prevents its default there too. On any other row it marks that row first.
  - Its subject is the first data cell of the row: the commands check that cell, and the `cellMenu` of the
    app gets its `columnId`, with the `range`.
  - "Select up to here" marks whole rows, from the row of the press before to this one. It is what a finger has
    in place of Shift+press.
  - Without `cellSelection` the menu is the one that any control column has today.
- **D9. What a screen reader hears.** The cell says its number, and the header its name. `aria-rowindex` stays
  as it is: it counts the headers, the group rows, the pinned rows and the open details too, so the two
  differ, and it is not what colleagues see. After a press the size of the range is announced, as for each
  range.

### How it is built

- **D10. Numbers for each shown row, made only when read.** `core/logic/row-numbers.ts` is pure: one pass over
  the shown rows of every page gives a number or `null` for each, and the last position. A data row adds one.
  After a group, closed or with something not loaded, the count goes on from where the group starts plus its
  `count`, or plus the rows here when they are more, as while a group is read again. After a closed row of a
  tree it adds the matching rows under it (`TreeRows.countsUnder`).
  - Without groups and trees there is no list: the number is the first one plus the index.
  - `grid/row-numbers.ts` joins it to the row model, the server and the language, and gives `textAt(index)` and
    the width. Its signals are read by the cells and the layout only when there is a number column, so a grid
    without one never runs them.
- **D11. The cost in the bundle departs from the issue,** which asks that an app without numbers does not pay.
  The cells, the header, the cards and the press are branches of the grid's own template and of its cell
  selection, where the other two flags are. An entry point of its own could take out only the pass and the
  width, and would ask each app for one more import.
  - The limit is 1 kB: `fesm2022/*.mjs` minified with esbuild, then `gzip -9`, against `main` before the change,
    as in #430. The number goes in the PR.
  - Above it, the first things to give up are the menu of D8 and the line in the cards.
  - **Measured: +1,575 bytes, above the limit** (+1,426 of JavaScript in a built app, the bench: 233.2 to
    234.6 kB). The menu and the line weigh about 290 together, so giving them up does not meet the limit,
    and takes from a finger its only way to mark several whole rows. Both stay, and the limit is exceeded on
    purpose.

## Alternatives

- **An input of the grid, `showRowNumbers`.** Shorter, but the grid would then choose the place, the name and
  the side of the column, or need an input for each.
- **A value given to cell templates,** the index of the row. The app would make the column by itself, with the
  width, the copy, the marking and the groups left to it.
- **Numbering only what is shown.** Closing a group would number again everything below it, and "row 40" would
  be another row for each person.
- **Numbering again from 1 on each page.** Two pages would have the same row 7.
- **Numbers on group rows too.** The last number would no longer be the count of the rows.
- **Measuring the width in the DOM.** Right for every font, but it reads the layout after each change of the
  digits, and the first paint would jump.
- **Keeping the active cell on the number.** The range would need a second rule for when it holds, and every key that
  starts from the active cell a special case.

## Risks

| Risk                                                           | Mitigation                                               |
| :------------------------------------------------------------- | :------------------------------------------------------- |
| 100,000 rows in groups: a pass at each opening                 | one pass without objects; measured on the bench page     |
| A font wider than 0.65 rem a digit                             | `width`; the docs say so                                 |
| Shift+ArrowDown after a press scrolls back to the first column | the docs advise pinning the column that names the row    |
| The column widens while rows load and the total is not known   | only at a new digit; `width` stops it                    |
| Jumps in the numbers look like lost rows                       | the docs explain them, with closed groups in the example |
| Pages of server groups without numbers                         | the docs say so, and advise one page or a list           |

## Implementation Plan

One PR.

| File                                                                                                 | Change                                                     |
| :--------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `core/model/wj-grid-column-base.ts`, `core/logic/control-columns.ts`                                 | `rowNumber` (D1)                                           |
| `core/logic/row-numbers.ts`                                                                          | pure: the numbers and the width (D2, D4, D10)              |
| `grid/row-numbers.ts`, `grid/row-model.ts`                                                           | the numbers on the grid (D3, D10)                          |
| `grid/column-model.ts`                                                                               | the width in the layout, `numberOfCards` (D4, D5)          |
| `grid/wj-grid.{html,ts}`, `grid/wj-grid-row-numbers.scss`, `core/styles/_tokens.scss`                | cells, cards, look (D5)                                    |
| `features/cell-selection/{row-marks,cell-selection,cell-commands}.ts`                                | marking a row, "Select up to here" (D7, D8)                |
| `features/menu/cell-menu-state.ts`, the contracts of the menu and the selection                      | the menu on a number (D8)                                  |
| `grid/dev-warnings.ts`                                                                               | `spanRows` and `spanColumns` are ignored, as on checkboxes |
| READMEs, API report, roadmap                                                                         | documentation                                              |
| `wj-grid-docs`: `rows/numbers.mdx`, keyboard page; `wj-grid-examples`: `row-numbers`; the bench page | docs, example, numbers                                     |

No new text of the grid: the app gives the header, and the size of a range has its texts already.

Specs, test first.

- **Pure:** each rule of D2: closed groups in open ones, footers, what is not loaded, a group read again,
  closed rows of a tree with rows that do not match, rows there only for those under them; the last position
  with every group closed; widths for 0, 9, 999, 1,000 and 1,000,000 in English and Italian.
- **On a real grid:** sort, filter, pages, `loadMore`; pinned, full-width and moved rows, details; a server
  with and without a total, while the next page loads, a list, groups on the first and second page; the width
  that is equal on every page with a total and grows without one, pinned and not, and with `width`; the header;
  a column with two flags; cards with and without a template, in a tree, and with the column hidden.
- **Marking:** press, Shift+press from a cell and from a row, and Shift+press on a cell after a row; Enter, also on
  a group row; Shift+arrows in the four directions; Ctrl+A; a copy; one data column; a grid scrolled sideways,
  with the focus on the active cell; nothing of this without `cellSelection`.
- **The menu:** by mouse, long press and key, on a marked row, on one marked in part and on another; "Select up to
  here"; what `cellMenu` of the app gets.
- **Not there:** copies, files, print, find, the quick filter, sort and filter menus.
- Accessibility checks, and the contrast of the token.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, the three engines.
