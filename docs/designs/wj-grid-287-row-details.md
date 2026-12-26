# wj-grid #287: a row that opens to show its details

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-25
- **Issue:** [#287](https://github.com/wojciechjablonski96/rota/issues/287)
- **Builds on:** [#258 focus](./wj-grid-258-aria-keyboard-texts.md), [#268 row heights](./wj-grid-268-row-height.md), [#273 filter row](./wj-grid-273-filter-interface.md), [#276 marked cells](./wj-grid-276-cell-selection.md), [#282 row changes](./wj-grid-282-row-changes.md), [#285 groups](./wj-grid-285-row-grouping.md), [#286 trees](./wj-grid-286-tree-data.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

A row often has more to tell than its columns hold: the lines of an order, the history of a shift, a form. The app gives a template, and the grid shows it under a row when the user opens that row.

```html
<wj-grid [rows]="orders()" [rowId]="idOf" [columns]="columns" [(openRowDetails)]="open">
  <ng-template [wjGridRowDetail]="orders()" let-order>
    <wj-grid growWithRows [rows]="order.lines" [columns]="lineColumns" ariaLabel="Lines" />
  </ng-template>
</wj-grid>
```

A grid *has details* when it has this template and `rowId`, and is not a tree.

**Words.** The *master* is the row of the app; its *detail* is what is drawn under it while it is *open*. The user has *entered* a detail when the focus is on something in it. A *nested grid* is a `wj-grid` in a detail.

## Goals

- Any template under a row, a nested grid included, by keyboard, mouse, touch and code, in tables and cards.
- Details as tall as their content, which may change while they are open.
- Sort, filters, groups, pages, selection, marked cells, editing and `remote` work as they do without details, because they do not know of them.
- Opening a row among 50 000 stays under the 300 ms the bench allows a sort. While none is open, rows of one height keep their arithmetic.

## Non-Goals

- Details in a tree: a row would need two toggles in one cell. `parentId` wins, with a dev warning.
- Details of pinned rows, which are few and always in view.
- Keeping what a detail holds when its master leaves the page or scrolls far away: it is made again, as every cell is. What must last belongs to the app.
- Loading what a detail shows: the component in the template loads its own data when it is made.
- A limit to one open detail: the app keeps one key in `openRowDetails`.

## Decisions

- **D1. Inputs.**
  - `ng-template[wjGridRowDetail]`, a content child with the context `{ $implicit: row }`; its value gives the template its row type and is not read, as in `wjGridCard`.
  - `openRowDetails = model<Readonly<Record<string, boolean>>>({})`: the masters that are open, by `rowId`, in the shape of `openRows`. Keys of rows that are gone are kept. It is about the app's data, so it is not in `WjGridState`. No methods on `WjGridApi`: the app writes the model.
  - `hasRowDetail = input<(row: T) => boolean>()`: which rows have one; without it, all.
- **D2. A detail is not a row of the model.** `RowModel.items`, `keys` and `counts` do not change, so indexes, pages, `remote`, ranges, `rowClass`, stripes and levels stay as they are. A detail is a part of its master: it is drawn in the same step of the `@for`, right after the master's element, and its height is part of the height of that row.
  - It lives as long as the master is drawn: a sort, a live update or a new object with the same `rowId` keeps its view, and only `$implicit` changes. A master that is active out of view keeps its detail drawn beside it.
  - Its element has a class of its own, not `row` nor `cell`: it is in the flow of the body after its master, and has its own focus ring. When the master is drawn out of view, at its offset, the detail is too, at `offsetOf(index) + heightOf(index)`, which `RenderedRow` carries.
- **D3. Heights.** A detail takes the height of its content in every mode of `RowLayout`; the rows themselves keep the height they have today, so a tall cell template does not start to grow because some detail is open.
  - `RowLayout` keeps `detailHeights`, by master key, apart from `measuredHeights`. They are dropped when the detail closes or its row leaves `items`, and in a new epoch. `offsetOf` counts the two together; `heightOf(index)` is the height of the row alone, which the template binds; `extentOf(index)` is that of both, which the running offsets are made of and `measured` compares with.
  - A detail not measured yet counts `10rem`: one the user opens is measured in the same frame, so a cleverer guess helps only those opened by code far away.
  - While a detail is open the mode `'fixed'` becomes `'given'`: running offsets, and rows in the flow of the body.
  - `RowMeasure` observes details in every mode, registered apart from rows and by the same key as their master, and moves the scroll as it does for rows (#268, D8). With `growWithRows` it takes the heights and scrolls nothing, as there, and the body is as tall as its content.
  - Opening and closing by code moves the rows below without a measure. `RowAnchoring` (#282, D4) therefore also acts when only the open details changed, and then keeps the active row in place if it is in view, else the first row in view. So with one detail at a time, opening B while A closes above it leaves B where it was pressed. When the detail that closes held the top of the view, a form saved at its end for example, its master comes to the top of the rows instead.
  - `LayoutSwitch` (#328, D12) finds a row by its key and not by its place among the children of the body, takes an active detail for its master, and holds its anchor in every mode while a detail is open.
- **D4. The toggle** is a button at the start of the *label column*, the first shown column that is not the selector, as in a tree and with its styles; `labelColumn` counts a grid with details among those that have one. A row without a detail has the same room there, empty.
  - The label cell and the button have `aria-expanded`; the cell's name leaves the button out, as in a tree. Details do not change the role of the grid: `grid`, or `treegrid` while it is grouped.
  - The button is no tab stop and is named "Details of Order 12". A press on it opens or closes, focuses its cell and selects nothing.
  - On the label cell of a row that has a detail Enter opens and closes, and F2 edits or goes into its widgets. Left and Right only move, as the user must be able to cross the row. `RowDetailToggle` stands beside `TreeToggle` in the order of the keys, before editing.
  - Announced: "Details of Order 12 open", "Details of Order 12 closed", with the name the tree uses for a row (#286, D5).
  - Opening by the user scrolls the detail into view as far as its master stays in view, once it is measured.
- **D5. Focus on a detail** is a kind of its own, `DetailFocus { kind: 'detail', row, place, rowKey, column, columnId, mode }`, beside those of group and filter cells. The other features already pass on what is not `kind: 'cell'`, so nothing is marked, copied, filled, edited or cleared from a detail, and no range ends on one. Ctrl+A with `rowSelection="multiple"` does not ask where the focus is, and selects all the rows from there too.
  - `core/logic/detail-navigation.ts`, pure, is asked first of all in `nextPosition`, before the cards and the filter row, which would take Up from row 1. Down from any cell of an open master goes to its detail, and Up from the row below too; Up and Down on a detail go to its master and to the next row, in the column it was entered from: that of the last active cell, which a click keeps too, in cards as in a table. Left, Right, Home and End do nothing. Ctrl+Home, Ctrl+End and the Page keys go where they go from the master. Shift+arrows and the other keys of a range, from a cell, step from row to row and pass details by.
  - *A detail taller than the view.* While a part of it is out of view in the direction of the key, Up, Down, Page Up and Page Down scroll by nine tenths of a view, and only then leave (WCAG 2.1.1). It is revealed from the side it is entered by.
  - Focus is recovered as that of the master's cell in the same column; it stays on the detail while that is open. When the detail closes, or `hasRowDetail` turns false, focus goes to that cell; when the master goes, it is found as for any row, its closed group included.
  - What needs the row of the focus, not its cell, reads it from both kinds through `rowOfFocus(active)`: `activeRow` in `GridFocus` (reveals, stuck rows, cards), the active row drawn out of view, `ColumnWindow`, the anchors, `RemoteLink.isAtLastRows`, `cardFocusAt`, and `RowEditing`, so that a changed row stays open while the user is in its detail. Escape on a detail does not give up those changes.
  - `GridFocus` handles the new kind in `focusTarget`, `openActiveCell`, `recover`, `focusOf`, `activateFocusedCell`, `standInHeader` and `moveActiveCell`, in switches without a default, so that the compiler finds a kind left out. While rows load or failed a detail stands for its master's cell. `FocusSource` holds the open details, so closing one is a change it recovers from.
- **D6. Roles.** The detail is a `row` with one `gridcell`, `aria-colindex="1"` and in a table `aria-colspan` over all the columns. `aria-rowindex` and `aria-rowcount` count the open details above, drawn or not, and in all, on this page: the only place where they count. It has the `aria-level` of its master, without place or size, as it is none of the rows there.
  - The cell is named "Details of Order 12". When it holds no control it is also described by its content, else a screen reader in focus mode would hear only the name; this is looked at when the template is drawn and when the cell gets the focus.
  - In a table it is as wide as the grid's box and sticks to its start, so it stays while the columns scroll sideways. It has the `scroll-margin-top` of the stuck groups of its master.
- **D7. What is in it.** The grid stays one tab stop: as in any cell, the controls of a detail are out of the Tab order until it is entered, by Enter, F2 or a press on a control. A press on its text focuses the detail's cell.
  - Enter or F2 focuses the first control; without any it does nothing.
  - Once entered, Tab is the browser's, not the grid's: a detail may hold a long form, and Tab must reach what follows. It goes through the controls and leaves the grid after the last; Shift+Tab before the first goes to the detail's cell. Only Escape leaves by key; F2 stays with the control.
  - A control that appears while the detail is entered is marked but keeps its `tabindex`, so Tab reaches it.
  - `ownCell` finds nothing in a detail, as in the filter row, so no press, drag, click or cell menu there reaches a feature; `ownFocusTarget` finds the detail's cell. It has no tooltip.
- **D8. A nested grid** is one control of the detail, with cells of its own.
  - *Tab stops.* The bindings of the nested grid write its tab stop, so the outer grid cannot park it: it leaves alone every cell of a nested grid in a detail, of any kind (data, header, group, filter, state), and what is in those cells, which that grid parks. Nor does a grid in a detail take its own cells for controls of that detail. The buttons beside them, a retry or a sort control, it parks as its own.
  - `RowDetailCell`, the directive on the detail's cell, provides `ENCLOSING_DETAIL` (`core/contracts/enclosing-detail.ts`: `cell`, `isEntered: Signal<boolean>`), and gives its node injector, which lives as long as the cell, to the outlet. A grid whose nearest cell of another grid is that `cell`, looked up once after its first render, has a tab stop only while it is entered, and none before that render. A grid in an ordinary cell, of the outer or of the nested grid, stays as it is today.
  - *Going in.* A nested grid counts among the controls in document order, by its host, which passes the focus to its active cell; it counts although its own `tabindex` is -1. While its rows load or failed it has no tab stop, as today, and is passed over.
  - *Keys.* `ownFocusTarget` climbs from a nested grid to the detail around it; so the focus knows the detail is entered, and Escape leaves it. A key the nested grid takes is `defaultPrevented`, which the outer one respects today: the first Escape ends a menu or a range in it, the next one leaves it.
  - *Focus lost.* When a render removes the focused row of a nested grid, that grid finds the focus again; the outer one, which renders first, waits for the end of the render and acts only if the focus is still lost.
  - *Styles.* Rules for a state of the host use descendants, and the nested grid is the same component, so they reach into it. Those that would change its look use children instead: `.variable-rows`, `.content-rows` and `.striped`, which the body has too for this, `.grow-with-rows`, `.top-unstuck` and `.bottom-unstuck`. The others may stay: the pointer is the same in both grids (`.wj-grid-touch`), a drag or a reveal is over before the nested grid does anything, a grid with a cell menu keeps a finger from marking text in a nested grid without one, and the scroll margin of the stuck groups is right for what is under them too.
- **D9. Cards** (#328). The button is beside the title of the card, and the detail is a card under it, with the edge of its master and no gap. Enter on a card with a detail opens and closes it, and F2 goes into the card's widgets, as in a tree; without a detail Enter is as today. Down goes from the card to its detail.
- **D10. Dev warnings:** a template without `rowId`; with `parentId`.
- **D11. Texts** (en, it): `rowDetail(name)`, for the button and the cell, `rowDetailOpened(name)`, `rowDetailClosed(name)`.
- **D12. Owners.** `features/row-detail/`: the template directive, `RowDetailCell` and `RowDetailToggle`, a `KeyHandler`. `grid/row-details.ts`: `RowDetails<T>`, the signals: whether the grid has details, which rows have one, which are open, how many are above an index. `core/logic/detail-navigation.ts`: D5. `RowLayout`, `RowMeasure`, `RowAnchoring`, `LayoutSwitch`: D3. `features/focus`: D5, D7, D8.

## Alternatives

- **A detail as an item of `items`,** as group footers are. Tried first in this design. Every reader of an index, a key or a count must then learn to pass details by: selection would write their keys to `selectedKeys`, copying would read them as groups, `remote` would count them as rows of the server, and stripes and levels would need a second index.
- **The detail inside its master's `row` element.** A cell outside every column, and row styles, hover and heights that would have to tell the two lines apart.
- **Every row sized by its content while a detail is open.** Opening a detail would change the height of rows with tall templates.
- **Details in the Tab order at all times.** Ten open forms put all their fields between the grid and what follows it, and only for the rows that happen to be drawn.
- **`inert` on a detail that is not entered.** It parks a nested grid too, but hides the content from a screen reader that browses.
- **A column of its own for the toggle.** One more kind of column in order, widths, pins, the chooser and the state.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Code that reads the height of a row where it needs that of both | `heightOf` and `extentOf` are named apart; a spec for pages, reveals and anchors with an open detail |
| A reader of `active` that takes a detail for no focus at all | the readers of `kind` are listed in PR 1, each with what it does on a detail |
| Child selectors miss an element of the grid | pictures before and after at 360, 840 and 1280 px, and specs that measure rows in each mode |
| Screen readers differ on `aria-colspan` over all columns | the cell has a name; listed for the audit of phase 10 |

## Implementation Plan

Nothing is released between the two.

1. **PR 1:** D1 to D7, D9 to D12; demo with a text and a form; a bench of opening one row among 50 000; README, API report, roadmap.
2. **PR 2:** D8; demo and README with a nested grid.

Specs, test first: heights in each mode with details that grow, above and in the view, in `extentOf`, Page keys and anchors, one at a time included; `detail-navigation` in both directions; focus when a detail closes, is filtered out, changes page or its group closes; Tab, Shift+Tab, Escape and a control that comes late, with real keys; a text typed in a detail that survives new row objects and a sort; a tall text scrolled by keys; selecting, dragging, copying and pasting across an open detail give what they give without it; `remote` with a list that grows; a form closed from its end; a switch to cards from a detail; the first detail with a filter row; a changed row while its detail is entered; `aria-rowindex` on every row; a nested grid with a range, a menu, an edit and a removed row of its own, in fixed, given and content heights; cards. By hand: 360, 840 and 1280 px, dark, forced colours, 200 % font size.
