# wj-grid #882: find in the grid

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-30
- **Issue:** [#882](https://github.com/wojciechjablonski96/wj-grid/issues/882)
- **Builds on:** [#274 quick filter](./wj-grid-274-quick-filter.md) (the text of a cell, the control),
  [#272 column filters](./wj-grid-272-column-filters.md) (D5: folded texts),
  [#269 pagination](./wj-grid-269-pagination.md) (a sibling bound with `for`),
  [#285 row grouping](./wj-grid-285-row-grouping.md), [#286 tree data](./wj-grid-286-tree-data.md),
  [#288 joined cells](./wj-grid-288-spanning.md), [#328 cards](./wj-grid-328-card-layout.md),
  [#281 undo](./wj-grid-281-row-batch-undo.md) (going to a cell), [#283 server rows](./wj-grid-283-remote-rows.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The quick filter hides the rows that do not match. A person who wants to see a row among its neighbours has
only the search of the browser, which does not know the rows and the columns that are not drawn, the other
pages and the closed groups.

`wj-grid-find` is a field next to the grid. It marks the text in the cells, says "3 of 12", and goes from
one match to the next, wherever it is.

```html
<wj-grid-find [for]="grid" /> <wj-grid #grid [columns]="columns" [rows]="rows()" />
```

## Terms

- **Needle:** the text to find, folded by `textFold` (#272, D5), without white space at its ends and with
  one space for each run of it inside.
- **Match:** a cell whose text holds the needle; in cards see D4.
- **Current match:** the match the user went to last; there may be none.
- **Occurrence:** a place of the needle in the text drawn in a cell.
- **Row name:** what the grid calls a row in what it says, `rowLabel` in `grid/wj-grid.ts`.

## Goals

- Every match in the rows of D3 is counted and reached, on another page and in a closed group too.
- 100,000 rows with 8 columns: each further key press finds in under 200 ms; the first one may take 1 s, as
  in #274. Targets on the machine of #268, recorded in the PR and not enforced in CI.
- An app that does not place the component gets only the port of the grid, the texts and a few styles.

## Non-Goals

- Find and replace.
- Whole words, regular expressions, "match case".
- Asking a server for the matches in rows that did not come (D3).
- Text that is not of a cell: headers, labels and totals of groups, details, full-width rows.
- A field of the app's own in place of the component. The app can bind the text (D12); the count and the two
  steps can be opened up when somebody needs them.

## Decisions

### What is found

- **D1. A match is a cell, and its text is the one `format` gives,** as for the quick filter (#274, D3), for
  a cell with a template too. The count comes from the data, so scrolling does not change it. It is of cells
  and not of occurrences, as the grid cannot know how often a template not drawn shows a text.
- **D2. The needle is one phrase.** "anna r" finds "Anna Rossi". The quick filter splits it into words, to
  ask more of a row; here the user looks for what they see. Case and accents do not count.
- **D3. Where it looks:** the rows as they are on the screen, in that order, as if every page, group and row
  of a tree were open. The rows pinned at the top come first, and those at the bottom last.
  - In a tree with a filter, the dimmed rows above a match are on the screen, so they are looked at. Under a
    row that has still to load its own, only what is shown now is.
  - With a server, the rows the grid shows now, and those that came in its closed groups; not the pages it
    keeps. The quick filter is what asks the server.
  - When some rows are not here, with a server or under a row of a tree still to load, every form of the
    count says so, seen and spoken (a load not asked for, going on or failed; not one that came): "3 of 12
    in the loaded rows", "No matches in the loaded rows".
  - The columns are those shown, in their order. A column that the user hid, or that has no room, cannot be
    scrolled to. This is not the rule of the quick filter, whose result must not depend on the width: here
    the user looks for what is on the screen. For the same reason `quickFilter: false` has no part in it.
  - A cell under another one that spans columns (#288, D4) is no match, nor are those of a full-width row.
    `spanColumns` and `isFullWidthRow` are called only for rows that hold the needle.
  - Cells joined over rows are one match each, since each row keeps its cell (#288, D2). Where another row
    shows the value for it, the mark is seen once the user goes there (D10).
  - Without data rows, and in the error state, there are no matches, not even in pinned rows.
- **D4. In cards** (#328) the columns are those of a card, the title first, as drawn. In the default card a
  match is one value, and only that value is marked. In a card with the app's template the grid does not
  know where a column is: the whole card is one match, if one of its columns holds the needle.

### Going to a match

- **D5. Typing marks and counts; it moves nothing.** Going to a match may turn the page and open a group,
  and must not do so at each letter. The count is "12 matches" until the user goes to one, then "3 of 12".
- **D6. Enter goes to the next match and Shift+Enter to the previous one,** and so do two buttons. After the
  last comes the first.
  - Without a current match, the next one is the first from the first row in view, and the previous one the
    last before it. That row is the first one, in the order of D3, at or after the first item not hidden
    under what is stuck at the top. It may be in a closed group, when only group rows are in view. With none
    after it, the next match is the first of all.
  - When nothing is scrolled past, on the first page, it is the very first match, pinned rows included.
- **D7. The steps of going there,** all in one turn:
  1. End a gesture and close the menu and the tooltip, as every action from outside the grid (#292, D8).
  2. Open every closed group, or row of the tree, around the row, in one write.
  3. Find the place of the row among all those shown, group rows included, and have the pager show it.
  4. Make its cell active with `{ reveal: 'nearest', moved: true }`. The scroll, the pinned columns and the
     virtual rows are those of the focus (#281, D2 does the same). A card may be taller than the grid, so a
     new option of `activate` names the column whose value is to be revealed in it.

  A pinned row needs only 1 and 4, and a row of a server no pager, as its page is the one shown. If the row
  is not there after step 2 or 3, or the grid is destroyed, going ends: the current match does not change
  and nothing is said.

  - Focus stays in the field or on the button. Tab into the grid then arrives at the match.
  - Opening is silent, and `openAround` asks for no rows: they are here. The grid may still read again a
    group that is old or not complete, as it does for any open one. It stays open. Groups give one
    `stateChange`; the open rows of a tree are not in the state, so they give none. In a tree with a filter
    they stay open until the filter changes, as those the user opens. `RowGrouping` and `TreeToggle` stay
    the only writers, with a new `openAround`.
  - The pager gets `showRow(index)`: in `pages` mode the page of the row, in `loadMore` mode as many batches
    as it needs, never fewer than there are. It writes nothing when the row is already in its range, and
    neither scrolls nor announces, unlike its buttons.
  - An app may write another page or another opening back. The active cell then follows the usual recovery
    of the grid. The current match stays, so the next one still works.
  - An editor made by the app's template stays open while focus is outside the grid. If its row goes away
    with the page, it ends as it does with the buttons of the paginator.

- **D8. The current match is kept as section, key of the row and column.** A pinned row may have the key of
  a data row. After a sort or a change of the data its number is looked up again. When it is no longer a
  match there is none, and D6 starts from the view. A new needle starts without one too. Without `rowId` the
  key is the row itself, so a row that is replaced ends it. A card that the app draws has no column: when
  the grid becomes a table, the current match is the first one of its row, and a current cell becomes its card.

### Marking

- **D9. The CSS Custom Highlight API paints the occurrences.** The browser colours ranges of text without a
  change of the DOM, so it works in the templates of the app, which the grid must not touch. It is in Chrome
  and Edge 105, Safari 17.2 and Firefox 140.
  - A document has one registry, so the grids of a page share the name `wj-grid-find`. Each one adds and
    removes its own ranges.
  - An occurrence is found in the text of the whole value, so "Ro**ss**i" is found; it gets one range for
    each text node, as Firefox needs. White space is made one, across text nodes too. Nothing is put between
    two elements: a phrase that goes from one block to the next is not painted, and the cell gets `whole`.
  - Folding can drop a character, or make two of one ("ß"). `foldWithPlaces` folds one grapheme at a time
    (`Intl.Segmenter`) and notes where each came from; a spec holds it to the result of `textFold`.
  - What the grid adds to a value is skipped: icons, "changed", errors, hidden texts. What has no attribute
    to know it by gets one in `grid/wj-grid.html`. A cell being edited gets neither ranges nor `whole`
    (D10).
  - Only cells that are matches are marked, so what is marked is what is counted.
  - Tried in the three engines: they paint with `::highlight()` under `:host ::ng-deep`, which is what
    reaches the elements of a template.
- **D10. A cell attribute does the rest,** `data-wj-grid-find`, a list of words on the cell, or on the value
  in a default card:
  - `current` on the current match: a border inside it, so it is told from the others without colour, and
    when the text is cut off. A joined cell shows its value too, as it does with the focus. The border is an
    `outline` with a negative offset. Forced colours keep it. In a table the current match is the active
    cell, and the ring of the focus takes the place of the border when the user goes into the grid: the rule
    of the border has the lower weight, with `:where()`.
  - `whole` on a match in which nothing can be painted: its background, as a layer over the one of the row,
    and its text are those of a mark. What a template colours by itself keeps its colour, and its contrast
    is the app's to check. This is so for a template that shows an icon or another text, for the app's
    cards, and for every match in an older browser.
  - WebKit paints nothing where `user-select` is `none`. The grid sets it on cells and movable cards after a
    touch, when a held finger opens the menu (#278). The port says so, and matches then get `whole` in every
    browser. During a drag the whole grid has it, and Safari shows no marks until the drag ends.
- **D11. When it paints:** after a render, when the matches, the current one or the touch state change; and
  when a `MutationObserver` on the grid sees nodes or texts change, while there is a needle. Only this one
  tells that a template changed by itself. It runs before the browser paints, so the marks do not blink on
  scroll. It does not look at attributes, which the painter writes.
  - Only drawn values of its own grid are marked, not those of a grid in a detail.
  - The ranges, the attributes and the observer go away when the needle is emptied, `for` changes, or the
    component or the grid is destroyed.
- **D12. Colours** are tokens with a light and a dark value: `--wj-grid-find-background`,
  `--wj-grid-find-color` and `--wj-grid-find-current-border-color`. The text has its colour too, as the one
  of the app may not be readable on the mark: 4.5:1 between them. The border has 3:1 on every background of
  a row and on the mark. In forced colours they are `Mark`, `MarkText` and `Highlight`.

### The component

- **D13. `WjGridFind`,** `wj-grid-find`, bound with `for`, looks and works like `WjGridQuickFilter` (#274,
  D8): a seen label "Find" that the input `label` replaces, a search field, a button that clears it, 300 ms
  before what is typed applies. Enter never submits a form; while an input method composes a text, it
  belongs to that.
  - After the field come the count and the buttons "Previous match" and "Next match", of 40 px, and 48 px on
    touch. Without matches they have `aria-disabled` and stay in the Tab order, as those of the paginator.
  - Enter and the two buttons first apply what is typed, then go. The buttons are not disabled while a text
    waits to be applied.
  - `text` is a two-way model, `''` by default. What the app writes applies at once, moves nothing and is
    not announced. It is not in `WjGridState`: a search is of the moment.
  - One for each grid, as the paginator; a second one is refused with a warning in development.
- **D14. No key of the grid opens it.** Ctrl+F and F3 belong to the browser. A method `focus()` lets an app
  give it a key of its own.
- **D15. What is said,** through the announcer of the grid, as the marks say nothing to assistive technology
  and focus is not on the cell. The count that is seen is not a live region.
  - After typing, with the delay of the announcer: "12 matches" or "No matches". Enter without matches says
    "No matches" again.
  - After going, at once: "3 of 12: Anna Rossi, Ward: Ward 3", which is the row name, the column and the
    text. In the column that names the row, "3 of 12: Name: Anna Rossi"; in a card of the app, the row name
    only.
  - A count that changes with live data is not said.

### How it is built

- **D16. The component does the work, the grid gives a port.** The needle, the matches, the current one and
  the painter are in `features/find/`, which only the component imports, so they are out of the bundle
  without it. `grid/find-places.ts` implements the port. Its signals are read only by the component, so they
  cost nothing without one.

  ```ts
  export interface FindPort {
    /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
    bind(onGone: () => void): (() => void) | null;
    /** Every row to look in, in the order of D3: `{ section, key, row }`. */
    readonly rows: Signal<readonly FindRow[]>;
    /**
     * Those shown, or those of a card: `{ id, header, namesRow, place, text(row) }`, with `place` the one
     * among the columns of the app (D18).
     */
    readonly columns: Signal<readonly FindColumn[]>;
    /** Whether a card is one match (D4). */
    readonly isCardWhole: Signal<boolean>;
    /** Whether some rows are not here (D3): `RowModel.hasMoreRows`, or a row of a tree still to load. */
    readonly hasMoreRows: Signal<boolean>;
    /** Whether the text of a cell can be painted (D10). */
    readonly canPaintText: Signal<boolean>;
    /** Which cells of a row are not there: under one that spans columns, or in a full-width row. */
    coverOf(row: FindRow): (columnId: string) => boolean;
    /** The place in `rows` where D6 starts. */
    firstInView(): number;
    /** The values drawn now: `{ row, columnId, element() }`, `row` a place in `rows`. */
    drawn(): readonly DrawnValue[];
    /** Goes there (D7); `false` when the row is not there. */
    show(row: FindRow, columnId: string | null): boolean;
    nameOf(row: FindRow): string;
    readonly host: HTMLElement;
    readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
    readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
  }
  ```

  With `isCardWhole` a row has at most one match. Its column is `null` in `drawn()`, in `show()` and in what
  D8 keeps, and 0 in the number of D18.

- **D17. The rows of D3 come from what is there.** Groups have `RowGroups.allItems()`. The walk over a whole
  tree is in `grid/view-table.ts`; it moves to `TreeRows`, which knows what is still to load, and both use
  it. `RowModel.hasMoreRows` stays about a server, as `getTable()` warns by it.
- **D18. The texts are kept, one for each row,** by `searchTexts` of the quick filter (#274, D4), and are
  read only while there is a needle. It gets one line for each column shown, in the order of `columns` as
  the app gave them, blank ones too, with the white space inside a text made one space. A blank value is
  found by what is drawn for it ("—"). The line on which the needle is found says the column, and a map its
  place as shown.
  - A match is one number, `row × columns + column`, with the places in `rows` and `columns`. They are in
    order, so the next one from a place is a binary search. The numbers are of one computed list (D8 says
    what is kept).
  - So a column that is moved, or dragged over the others, folds nothing again. One that is hidden or shown
    changes the lines and folds every row, only while there is a needle; lines for the hidden columns too
    would avoid it, and would read them all.

## Alternatives

- **Wrapping the text in `<mark>`.** The grid can do it only in the cells it draws, not in templates, and it
  would change the DOM that Angular owns.
- **Marking each match as a whole cell only.** Simple and the same everywhere, but in a long text the user
  has to search again. It is what is left where nothing can be painted (D10).
- **Another colour for the text of the current match.** Its border says it already, and a second name in the
  registry needs priorities, two more tokens and one more pair of forced colours.
- **A model and methods of the grid,** as `quickFilter`. Every app would have the logic in its bundle.
- **A mode of the quick filter,** "hide the others" or not. Its text is in the saved state, splits into
  words and goes to the server: three rules that would depend on a switch.
- **Going to the first match while typing,** as browsers do. See D5.
- **Starting always from the first match.** Simpler, but who scrolled to row 5,000 and sees a mark there
  would be taken back to the top.
- **Counting occurrences.** See D1.
- **Marking after each render only.** It would miss the changes of the app's templates (D11).

## Risks

| Risk                                                                          | Mitigation                                                              |
| :---------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| The first key press reads and folds every text                                | D18 keeps them; measured on the bench page                              |
| Live rows with a needle: every `format` runs again at each change             | as with the quick filter; only changed texts are folded again           |
| With the quick filter on too, the texts are held twice                        | they differ in columns and blanks; the docs say so                      |
| A needle of one letter is in nearly every row, and asks for the spans of each | measured on the bench page                                              |
| The painter runs at each step of a scroll                                     | only drawn values that are matches are read; measured on the bench page |
| In `loadMore` mode, or with `growWithRows`, the last match may draw every row | the docs advise pages for long lists                                    |
| With `growWithRows` the page scrolls, and the field may leave the view        | the docs advise a sticky bar around the field                           |
| A template shows another text than `format`                                   | the cell is marked as a whole; the docs ask for a `format`              |
| `::ng-deep` is deprecated in Angular, without a replacement                   | it is in one rule; a spec checks that a template is marked              |

## Implementation Plan

One PR: `openAround` and `showRow` have no other user.

| File                                                                                                         | Change                                                             |
| :----------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| `core/logic/find-matches.ts`                                                                                 | pure: the needle, the matches, the next from a place (D2, D6, D18) |
| `core/contracts/focus-commands.ts`, `features/focus/grid-focus.ts`                                           | the value to reveal in a card (D7)                                 |
| `core/logic/text-fold.ts`                                                                                    | `foldWithPlaces` (D9)                                              |
| `core/contracts/{find-port,pager-port,row-grouping-port}.ts`, `core/services/grid-ports.ts`                  | the port; `showRow`; the groups around a row                       |
| `grid/find-places.ts`, `grid/{grid-pager,row-model,tree-rows,view-table,dev-warnings}.ts`, `grid/wj-grid.ts` | the port on the grid (D3, D4, D7, D17)                             |
| `grid/wj-grid.html`                                                                                          | the attribute on what the grid adds to a value (D9)                |
| `features/row-grouping/row-grouping.ts`, `features/tree/tree-toggle.ts`                                      | `openAround` (D7)                                                  |
| `features/pagination/wj-grid-paginator.ts`                                                                   | `showRow`                                                          |
| `features/find/find-session.ts`                                                                              | the matches, the current one, going, what is said (D5 to D8, D15)  |
| `features/find/find-painter.ts`                                                                              | ranges, the attribute, the observer (D9 to D11)                    |
| `features/find/wj-grid-find.{ts,html,scss}`, `public-api.ts`                                                 | the component (D13, D14)                                           |
| `grid/wj-grid-find-marks.scss`, `core/styles/_tokens.scss`, `projects/wj-grid/theme/material.scss`           | the marks (D10, D12)                                               |
| `core/i18n/`, READMEs, API report, roadmap                                                                   | texts in English and Italian, documentation                        |
| `wj-grid-docs`: `rows/find.mdx`; `wj-grid-examples`: `find`; the bench page                                  | docs, example, numbers                                             |

Specs, test first.

- **Pure:** the needle, white space, accents, "ß", composed and decomposed letters, Turkish;
  `foldWithPlaces` equal to `textFold`; never across two columns; next and previous with the wrap.
- **What is found, on a real grid:** each rule of D3 and D4: pages, closed groups, a filtered tree with
  dimmed rows and with rows to load, pinned rows with the key of a data row, hidden and covered columns,
  full-width rows, cards with and without a template, rows and groups of a server.
- **Going:** to each of them; both modes of the paginator, to a match before and after what is shown; a
  column out of view; one `stateChange` with groups and none with a tree; no load of a group that is
  complete; all groups closed and the grid scrolled; a value low in a tall card; a column dragged with a
  needle; an app that writes the page back; an open template editor; focus kept in the field; a sort, a
  removed row and a replaced row under the current match.
- **The painter:** a plain cell, a template, an occurrence over two elements, what is skipped; a template
  that changes by itself; a scroll; rows, then none, then rows; a grid in a detail; two grids; each end of
  D11; a touch with a cell menu and with movable cards; no Highlight API.
- **The component:** the specs of the quick filter's control, the buttons while a text waits, the texts
  said; accessibility; the contrast of the tokens.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, the three engines,
and WebKit with touch.
