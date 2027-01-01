# wj-grid #948: the first page of the documentation shows the full grid

- **Author:** Wojciech Jablonski
- **Status:** Accepted (egm, two rounds)
- **Date:** 2026-12-31
- **Issue:** [#948](https://github.com/wojciechjablonski96/wj-grid/issues/948)
- **Amends:** [#860](wj-grid-860-site-identity.md) D4 (what the first page shows, and its first link) and D6 (the picture for shared
  links); for one example only, [#297](wj-grid-297-documentation-site.md) D2 and [#861](wj-grid-861-examples-look.md) D3 (an example shows one
  feature, in at most 80 lines)

`examples/` is `projects/wj-grid-examples/src/app/`, `docs-site/` is `projects/wj-grid-docs/`. The library does not change.

## Overview

The first page of the documentation shows a list of sellers in groups, chosen before pivoting, formulas, notes, charts and the PDF
were there (#882 to #894). The pictures of the README are as old. A visitor cannot see how much the grid does at once.

This design adds one example, `full-grid`, with the features that work together in one grid of sales, and puts it on the first page. A
choice of three views and a few switches reach what does not fit at the same time. A script takes the pictures of the README from the
built examples.

## Goals

- A visitor sees groups with totals, small charts, states, the results of formulas and a note without touching anything.
- Every control does something visible. One that can do nothing now is disabled, and a line of text says why.
- It works at 360 px, light and dark, from the keyboard, and passes what `examples.spec.ts` asks of every example.
- The first grid of the page shows at most 10 % later than today. D8 says how it is measured.
- The pictures of the README are taken again with one command.

## Non-Goals

- Any change of the library. What breaks when features are combined becomes an issue and a spec of its own.
- Trees, rows of a server, pages, moving rows between two grids, and language models. They want other data or a second grid, and have
  their guides.
- The code of `full-grid` as something to copy. The guides show one feature at a time.
- Pictures compared in CI.

## Decisions

### The example

#### D1. A new example, and `overview` stays

`examples/full-grid/` is new. `overview` stays as it is, for the keyboard guide. The first page is the only one that shows `full-grid`, with
`bare`: its files are not listed there.

#### D2. One table of sales, made up from a number

`examples/data/sales.ts` gives 1,000 lines of sales, as `orders.ts` makes orders: the same each time, with no random number. They are in the order of their regions, by name as the groups are, so that the numbers of the rows count from 1 in the first view: with formulas a number is the place of the row in the data (#887).
There are six regions. The first has four lines and the others share the rest, so the first group can be open with the totals of all six in sight.

| Column     | Kind                                                         | Shows                                      |
| :--------- | :----------------------------------------------------------- | :----------------------------------------- |
| `product`  | text, the row header, pinned at the start                    | sort, filter, search                       |
| `region`   | one of a list, `groupable`, editable                         | the groups at first, the rows of the pivot |
| `category` | one of a list, `groupable`, editable, hidden at first        | a second level of groups                   |
| `quarter`  | one of a list, `groupable`, editable, hidden at first        | the columns of the pivot                   |
| `state`    | one of a list, editable, drawn as a badge                    | an editor with options                     |
| `trend`    | twelve months, a `wj-grid-sparkline`; its `format` is a text | small charts                               |
| `units`    | number, editable, `sum`                                      | editing, fill, totals                      |
| `price`    | amount, editable, with `validate` and `parse`                | an edit that is refused, a paste           |
| `revenue`  | amount, `=[units] * [price]` in each row, `sum`              | formulas, and totals over their results    |

- `revenue` has `formulas: true` and is editable, so people can write another formula in it. Its field is `number | string`, and its total has an
  `aggregateFormat`. `wj-grid-formulas` is always on the page: it is what calculates.
- The formulas name only cells of their own row, so a sort, a filter, a move or a group changes none of them. A total over formulas adds
  their results.
- `units`, `price` and `revenue` are under one column group, "Sales".
- Before them are the columns for the number and the selection of a row, and for its handle while rows can be moved.
- The widths let all the columns shown at first fit in 60 rem, the widest that the page gives them.
- Two notes are there at the start, on rows of the first group.

#### D3. Three views, of which one is chosen

A `fieldset` with three radio buttons: **Groups**, **List**, **Pivot**. Choosing one writes `groupBy` and `pivot`, and nothing else:

| View   | `groupBy`    | `pivot`                                    |
| :----- | :----------- | :----------------------------------------- |
| Groups | `['region']` | `null`                                     |
| List   | `[]`         | `null`                                     |
| Pivot  | `['region']` | `quarter` in columns, the sum of `revenue` |

The view is computed from the two models, not kept beside them: Pivot when `pivot` is not `null`, else Groups when `groupBy` has something, else List.
So the radio button follows when people group by a column of the list, or remove the last group, from the menu of a header or in cards. Choosing a view
always starts it as in the table: a second level that someone added is gone after a visit to another view.

Groups are closed unless they are in `openRowGroups` (`rowGroupsOpenByDefault` is `false`), where only the first region is.

`wj-grid-pivot` is always on the page and `hidden`: the radio buttons take the place of its own switch, and it makes the columns. Its lists are seen in the
example `pivot`, further down the same page (D7).

#### D4. What is always on, and what has a switch

In the table, always on: sort, filter from the header, resize, move, pin and hide columns, the menus of headers and cells, marking cells with fill, copy
and paste, row selection, editing, undo, formulas, notes, the search over all columns (`wj-grid-quick-filter`) and the status bar.

With cards, on a narrow grid, there is no header and no cell to mark or edit. What works there: the views, the search, `wj-grid-sort-control` to sort
and group, the filters in the side panel, selecting rows, details, moving rows, and the files.

In a pivot the grid turns off editing, notes, undo, moving, the sum of marked cells in the status bar, and what people do to columns but sort and width. A filter of a
column is changed in the side panel there.

Switches, all off at the start:

| Switch              | Turns on                                               | Disabled               |
| :------------------ | :----------------------------------------------------- | :--------------------- |
| Filters in a row    | `showFilterRow`                                        | in a pivot; with cards |
| Columns and filters | `wj-grid-side-panel` (D5)                              | never                  |
| Chart               | `wj-grid-chart` under the grid, through its `open`     | with cards             |
| Months              | a `wjGridRowDetail` with the twelve numbers of `trend` | in a pivot             |
| Move rows           | `moveRows` and the column of the handles, together     | in a pivot             |

- Each switch is a native checkbox with `role="switch"`, and a disabled one has the native `disabled`. Under the bar one line of text is always there. It
  names what is off and why, such as "Not in a pivot: Filters in a row, Months, Move rows", with one part for each reason. When nothing is off it says
  what to try, and that revenue is units × price. So the reason is text for everybody, and nothing moves when it changes.
- A disabled switch keeps its value, and what it turns on is not shown meanwhile. It is back in a view that has it.
- The switch of the chart follows when people open the chart from the menu of a cell or close it with Escape.
- "With cards" is `layout()` of the grid, so the example and the grid never disagree about it.
- **Moving rows.** The example puts the rows in their new order with `wjGridMoveRows`, then writes `changes`: a row moved to another group gets its values.
  That is why the three columns that make groups are editable. Undo does not take a move back: it knows only changes of cells. While the grid is sorted the handles are
  dimmed and say why (#289); the switch does not touch the sort.
- **Files.** Two buttons save an Excel file and a PDF through `getTable()`: the rows that the filters leave, those of closed groups too, or the pivot.

#### D5. Where things stand

The example is 46 rem high, whatever is on, and `index.mdx` gives its frame the same (`height={46}`), as a frame cannot grow. From the top:

1. The views and the search, on one line that wraps.
2. "Features": a `<details>` with the switches and the two buttons for files. It is open at first when the example is at least 48 rem wide, and closed below.
3. The line of text of D4, and with cards the control for sorting.
4. The grid, which takes what is left and never less than 16 rem, and the status bar.
5. The chart, 16 rem high: with less, its drawing, which is at least 8 rem, is cut.

The side panel stands beside the grid when the example is at least 58 rem wide, and else under it, 14 rem high, with a scroll of its own. Cards show while the
grid is narrower than 40 rem. The panel is 16 rem wide, so beside the grid it always leaves room for the table: opening it can never turn the
table into cards, which would make the two layouts alternate (`rows/cards.mdx`).

At first everything fits. When what is open leaves less than 16 rem, the grid keeps them and the example scrolls: on a phone with "Features" or the side panel open, and on a middle width with
the chart or the panel. Nothing lies over the grid, so nothing is covered. The example keeps the room of its scroll bar (`scrollbar-gutter: stable`): a bar that came and went could take the grid under 40 rem and back. 46 rem is tried on a
phone in the first PR, and changes if scrolling the page past it is a nuisance.

The shared `example-bar` styles only its direct children, so each `fieldset` of controls is an `example-bar` of its own.

#### D6. The limit of 80 lines has one exception, with its own limit

`scripts/examples.test.mjs` keeps 80 lines for every example but `full-grid`, which has 550, counted in the same way: code, template and style, without the
data. This design said 320 before the example was written: the columns alone take 130, the imports 40, and nothing of the other half could go without a feature. The columns are in `full-grid-columns.ts`. The limit exists because readers see the files on a page, and nobody sees these. A number is still there, so that
it does not grow without a decision.

### The page

#### D7. The page: the full grid, then eight features

`index.mdx` shows `full-grid` in place of `overview`, with one sentence under it: choose Pivot, search for a product, and on a wide screen write a formula or
mark some numbers with the chart on. The six features stay. Two join them, with the examples of their guides:

| Feature                      | Where         | Example         | Height | Guide               | Text                                                                                         |
| :--------------------------- | :------------ | :-------------- | :----- | :------------------ | :------------------------------------------------------------------------------------------- |
| **Rows turned into a pivot** | after filters | `pivot`         | 37     | `rows/pivot/`       | Choose what makes the rows, the columns and the totals. Your data stays as it is.            |
| **Formulas in cells**        | after editing | `cell-formulas` | 22     | `editing/formulas/` | Write = and a calculation, as in a spreadsheet. The result is sorted, added up and exported. |

#### D8. The time to the first grid

Today's page and the new one are measured on one machine, built, in Chromium with the processor slowed down four times: the time from the start of the navigation to the first
`gridcell` in the first frame, the median of five loads. The numbers go in the PR.

`full-grid` alone is measured in the first PR, against `overview`, before the page depends on it, with what each downloads. The library is one file and the examples share it,
so nothing is saved by asking for a chart or a panel later: what can be saved is work. The side panel is made only when its switch is on. If the goal is still not met:

1. fewer lines of sales, then fewer columns at first;
2. the other eight frames, which run in the same process, get their address when the first grid is there, or after five seconds without it. `check-docs.mjs` then also reads that
   address, so that a wrong name of an example is still an error.

Step 2 was needed: the frames started in any order, and the first grid was often not the first to show, on today's page too. The prop `waits` of `Example.astro` does it. In three
series of fifteen loads each, taken in turn, the medians of today's page were 1675, 2494 and 1948 ms, and those of the new one 1328, 1610 and 1207 ms.

The first frame is then loaded at once, also out of sight: after a reload further down, Firefox and WebKit would not load it, and the examples in sight would wait the five seconds.

#### D9. "Documentation" is the way in

In `Home.astro` the button "Make a first grid" becomes **"Documentation"** and leads to `start/introduction/`. GitHub and npm stay beside it. "A first
grid" is the second page of the menu, as today.

The first page has no menu, and on a phone the menu of the guides is behind a button. So the introduction gets a short section "Where to go next", after
its first paragraph, with links to: a first grid, sorting (`rows/sort`), columns (`columns/define`), templates (`cells/template`), editing
(`editing/edit`), rows of a server (`data/server`), files (`out/files`), and the keyboard (`accessibility/keyboard`).

### The pictures

#### D10. The picture for shared links is of the full grid

`share-image.mjs` takes the first frame of the page, so it draws `full-grid`. It also hides what is above the grid in the example, with a style inside the frame, as the picture is seen small.
The text of `og:image:alt` becomes "The Angular data grid you can work without a mouse, over a grid of sales in groups".

#### D11. One script takes the pictures of the README

`scripts/readme-pictures.mjs` (`npm run build:readme-pictures`) opens examples of the built site in Chromium and writes `assets/<name>-light.png` and
`-dark.png`, at twice the size. Each picture is one entry of a list: its name, its example, the size of the window and what to do before it is taken.

| Picture                                  | Example        | Window, px | Before it is taken                                                                |
| :--------------------------------------- | :------------- | :--------- | :-------------------------------------------------------------------------------- |
| `full-grid`, in place of `overview`      | `full-grid`    | 960 × 752  | two rows are selected                                                             |
| `pivot`, new                             | `pivot`        | 640 wide   | nothing: its lists are in sight                                                   |
| `chart`, new                             | `full-grid`    | 960 × 752  | the chart is on, "Features" is folded, the revenues of the first group are marked |
| `filter`, `side-panel`, `cell-templates` | the same name  | as today   | the filter of today's picture; nothing for the others                             |
| `select-cells`                           | `select-cells` | as today   | the hours of a few people are marked                                              |
| `drag`, new                              | `move-rows`    | 640 wide   | a row is held between two places                                                  |

"As today" is the size of the files now, halved. A width alone is that of the picture, without the edge of the page around the example. Such a picture is as high as its example. What the script does with the page goes through roles and names, as a user does, so it fails with a message when
the example changes.

`drag` needs [#947](https://github.com/wojciechjablonski96/wj-grid/issues/947), which lifts a dragged row or column under the pointer. Before it, a row stayed at its place, and a picture would have shown little.

Starting the built site, waiting for it and stopping it, with the checks that it is built and that no other server answers, move from
`share-image.mjs` to `scripts/built-site.mjs`, for both scripts. The files are committed, and the scripts run by hand, for the reason in #860, D6.

In the README the full grid is the first picture. "A closer look" gets the pivot, the chart and the drag. Each has an `alt` that says what it shows. The two
files of `overview` are deleted.

## Alternatives

- **One switch for each feature.** About twenty of them. What nobody would turn off, such as sort, is better seen than read in a list.
- **Hiding a switch that does nothing.** The bar would move under the pointer, and nobody would learn that the feature exists.
- **The table on a phone too, with a choice between it and cards.** The issue asks that it works on a phone; a table of nine columns there is work, and cards are a feature to
  show.
- **The panel of the pivot in sight, with its own switch, in place of the three views.** It starts with an empty pivot, and takes height that a phone does not have.
- **`overview` grows into the full grid.** The keyboard guide needs a small one, and would show 550 lines of code.
- **A sum of all rows in a pinned row.** The totals of the groups show it already, and a pivot has its own.

## Risks

| Risk                                           | What is done                                                                                            |
| :--------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| Features that work alone break together        | That is a purpose of the example. An issue and a spec each; the feature is left out until it is fixed   |
| Read in the code and not yet tried             | A row dragged while details are open, and in one step the pivot with its columns: specs of the first PR |
| Nine features in one grid make the page slower | D8                                                                                                      |
| The pictures grow old                          | One command. `docs-site/README.md` and `docs/development.md` say when to run it                         |

## Plan

| PR  | What                                                                                                                                     |
| :-- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `docs:` the example `full-grid` and its route, its data, the limit of D6, the time of D8 against `overview`, the README of the examples  |
| 2   | `docs:` the first page, the introduction, the picture for shared links, the README of the site, which names `overview`                   |
| 3   | `docs:` the script, the pictures, that of a drag too, as #947 was merged by then, the root README, `docs/development.md`. It closes #948 |

## Testing

Specs are written first.

1. `full-grid.spec.ts`:
   - each view shows its rows and headers; the radio button follows a group that is removed, and one that is added to the list;
   - each switch adds and removes its part; a disabled one keeps its value, and the line says why; in a pivot with cards it gives both reasons;
   - an edit of `units` changes `revenue` and the total of its group, and undo brings both back; a formula is written; a price below zero is refused;
   - a row moved to another group has its region, also while details are open;
   - both files are saved, also from the pivot; a note is written; the chart closes with Escape and its switch follows;
   - at 50 rem the side panel opens under the grid, the table stays a table, and the panel closes again; at 60 rem it is beside;
   - "Features" is open at 48 rem and closed below; the grid is never lower than 16 rem; at first the totals of all six regions are in sight at 60 rem;
   - at 41.5 rem, with the side panel on and a scroll bar that takes room, the layout stays the same;
   - in every view and with every switch on, at 312 px and at 60 rem: axe light and dark, nothing wider than the page, and no warning or error in the console.
2. `sales.spec.ts`: the same lines each time, unique ids, regions in order.
3. `examples.spec.ts` runs on the new route as on all.
4. `examples.test.mjs`: the two limits.
5. `npm run build:docs`: links and hosts. `npm run build:share-image`, after its code is shared.
6. By hand, in Chromium, and the specs in Firefox and WebKit in CI: light and dark, 360 and 1280 px, right to left, 200 % text, only the
   keyboard; the time of D8; the pictures, looked at one by one.
