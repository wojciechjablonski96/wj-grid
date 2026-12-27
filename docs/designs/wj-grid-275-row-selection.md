# wj-grid #275: row selection

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-24
- **Issue:** [#275](https://github.com/wojciechjablonski96/wj-grid/issues/275)
- **Builds on:** [#258 keyboard](./wj-grid-258-aria-keyboard-texts.md),
  [#269 pagination](./wj-grid-269-pagination.md) (keys, D8),
  [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#272 column filters](./wj-grid-272-column-filters.md)
  (the view rows), [#328 card layout](./wj-grid-328-card-layout.md)
- **Followed by:** [#276](https://github.com/wojciechjablonski96/wj-grid/issues/276) (cells and ranges),
  [#277](https://github.com/wojciechjablonski96/wj-grid/issues/277) (clipboard)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The user picks rows, and the app does something with them: approve, move, delete. The grid keeps which
rows are picked, shows it, and lets the user change it with the keyboard, the pointer and a checkbox.

```html
<wj-grid
  [columns]="columns" [rows]="rows()" [rowId]="rowId"
  rowSelection="multiple" [(selectedKeys)]="selected"
/>
```

```ts
const columns: WjGridColumn<Person>[] = [
  { id: 'pick', header: 'Select', rowSelector: true },
  { id: 'name', header: 'Name', field: 'name', rowHeader: true },
];
readonly selected = signal<readonly unknown[]>([]);
```

## Terms

- **Key:** a row's `rowId`, else the row itself, as everywhere in the grid.
- **View rows:** the rows after sort and filters, on every page (#269).
- **Anchor:** the row a range starts from.
- **Selector column:** a column with `rowSelector`, drawn as checkboxes (D6).

## Goals

- Every way to select has a key, and works with a screen reader and by touch.
- A selection survives sorting, filtering, another page and new row objects with the same keys.
- Selecting all of 100 000 rows, and then one more row, each show in under 200 ms on the machine of #268:
  a target, recorded in the PR (measured: 16 and 13 ms).

## Non-Goals

- Rows that cannot be selected: no caller yet; it would be a function input like `rowFilter`.
- Selecting pinned rows: they are totals, not data (#270).
- Cells and ranges of cells (#276), groups and trees (phase 8), what to do with the selection.

## Decisions

- **D1. `rowSelection`,** `'single'` or `'multiple'`, `undefined` by default: nothing below exists without it.
- **D2. `selectedKeys`,** a two-way model of keys, `[]` by default, in the order they were selected.
  - A key no row has is kept without effect, as in the other models: the row may come back.
  - A selected row that a filter hides stays selected. The app that acts on the selection sees all keys.
  - With `'single'`, only the first key with a row counts, and a write holds one key at most.
  - It is not in `WjGridState`: that is the view, the same for any rows, and a key may be an object.
- **D3. What the user does,** on a data row of the page:

  | Action | Single | Multiple |
  | :--- | :--- | :--- |
  | Space on a cell, or a click on the row's checkbox | selects the row, or unselects it | the same, keeping the others |
  | Shift+Space, Shift+click on a checkbox | as without Shift | the range from the anchor (D4) |
  | Shift+Up, Shift+Down | nothing | moves the active cell a row, and the range to it |
  | Ctrl+A (Cmd+A) | nothing, but the key is taken | every view row (D5) |

  - They work in navigation mode; in a widget the keys are the widget's. A repeated Space (a key held) is
    ignored, a repeated Shift+arrow is not.
  - Shift+arrows stay within the data rows of the page: at the edge the key is taken and nothing happens. On a
    pinned row, a header or a filter cell, Space and the Shift keys stay reserved, but for the header of the
    selector column (D6). Ctrl+A works on every cell of the grid, or the browser would mark the page.
  - **A click on a cell** selects only with the `selectOnClick` input, off by default: a click also places
    focus and starts marking text. With it, a click selects that row alone, Ctrl+click (Cmd+click) is Space
    and Shift+click is Shift+Space. A click on a widget of the cell selects nothing, nor does one without
    Shift that ends with text marked. The grid then cancels the `mousedown` of a Shift+click on a data
    cell outside its widgets, which would mark text, and focuses the cell itself.
- **D4. Ranges.** A range is the data rows between the anchor and the target as shown on the page, both
  included. The selection becomes the **base** plus the range, so going back with Shift+Up takes rows out
  again. Anchor and base are kept together:

  | What happens | Anchor | Base |
  | :--- | :--- | :--- |
  | Space, a checkbox, a click or Ctrl+click | that row | the selection after it, without that row |
  | Shift+Space, Shift+click with an anchor | stays | stays |
  | the same without an anchor | the row active before the press if the grid had focus, else the target | the selection before it |
  | Shift+arrow, when the active row is the target of the last range | stays | stays |
  | Shift+arrow, otherwise | the active row before the move | the selection before it |
  | Ctrl+A, select all, sort, filters, page, a write from elsewhere | none | none |

  While an error takes the place of the rows, no key selects.
  "Before the press" is read at `pointerdown`, as focus reaches the clicked row before the click does.
- **D5. Select all** means every view row: all pages, only those that pass the filters. When all of them are
  selected already, Ctrl+A and the header's checkbox unselect them. Selected rows the filters hide are left
  as they are, both ways. Without a view row it does nothing.
- **D6. The selector column** is a column of the app, `rowSelector: true`, not one the grid adds: it has an
  id and a translated header, and order, pins, widths, the chooser and the saved state need no new rule.
  - The grid reads its `id`, `header`, `rowSelector`, `width`, `pinned`, `hideable`, `visible`, `hideBelow`,
    `columnGroup` and `showWhen`, and drops every other key once, before any feature sees the columns: a
    default such as `sortable: true` on all columns must not reach it. It is 3 rem wide unless `width`
    says otherwise. It is never the always-shown column: the first other one is.
  - Each cell of a data row has a native checkbox, "Select Ada Rossi" from the row's `rowHeader` text, else
    "Select row". A pinned row has an empty cell. A click anywhere in the cell counts: a target of 48 px.
    The header's text is only read, never shown, and its menu, if it has one, has no
    glyph, for lack of room: the keys, a right click and a long press open it.
  - **The checkbox is a picture of the model that can be clicked,** not a widget of the cell: it is never a Tab
    stop and never opens the cell, or the arrows would stop working after each click. The grid cancels its
    `mousedown` and focuses the cell; focus that a screen reader puts on it goes to the cell. It cancels the
    `click` too, so the browser never ticks it by itself, and only the binding draws it: with Shift, or a
    click the `ClickGate` swallows, the box would else differ from the row.
  - With `'multiple'` its header has a checkbox too, "Select all rows": checked when every view row is
    selected, `indeterminate` when some are, disabled without any. Space on that header cell toggles it;
    Enter does nothing.  It carries `data-wj-grid-no-sort`, so a press on it does not start a column drag.
  - Without `rowSelection` the column is not shown, with a development warning.
- **D7. Cards.** With a selector column the user did not hide, each card of a data row starts with the same
  checkbox, by the rules of D6, beside the app's or the default content; the column is in neither the facts
  nor the template's `columns`. As it is no widget, Enter on a card still goes to the app's first one.
  Cards have no header: the API gets `selectAll()`, for a button of the app. It only selects; the app
  unselects by writing `[]`. It does nothing unless `rowSelection` is `'multiple'`.
- **D8. Shown and said.** Data rows have `aria-selected` true or false, pinned rows none, and the grid
  `aria-multiselectable` with `'multiple'`.
  - A selected row has its own tint (a token), through the variable that the stripes and hover set, so stuck
    cells match; it wins over both. A bar at its start says it without colour, in forced colours too.
  - After a change by the user the grid announces the rows selected, with the usual delay, so a run of keys
    is read once: "3 rows selected", "3 rows selected, 1 hidden by the filters", "No row selected". It counts
    the keys that have a row in `rows`.
- **D9. Owner.** `RowSelection` (`features/selection/`), the only writer of `selectedKeys` for a user action
  and a `KeyHandler` asked before `GridFocus`. The rules are pure, in `core/logic/row-selection.ts`. A
  change by the user emits `selectedKeysChange`, no `stateChange`, and the page stays. `RowModel` gives it
  the keys of the view rows and the set of the keys of all `rows`, each a `computed` that runs only when
  something reads it. The count is made inside the delayed announcement, once for a run of keys.

## Alternatives

- **A checkbox column the grid adds.** It would be a column without an id in `order`, `pinning` and the
  chooser, with exceptions in each.
- **Selected rows instead of keys.** New row objects after a reload would lose the selection, and a row on
  another page may not be loaded one day (phase 7).
- **A "select all" of the page.** Users of a filtered list mean the list; the count announced tells how many.
- **Click selects by default.** It fights with marking text and with links and buttons in cells.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Rows without `rowId` lose their selection when the app makes new objects | the TSDoc and README ask for `rowId` |
| The app deletes selected rows the user does not see | the README says that `selectedKeys` holds them, and to show the count |
| Shift+arrows are also what ranges of cells need (#276) | rows have them with `rowSelection`; #276 decides for a grid with both |

## Implementation Plan

**PR 1, the selection:** D1 to D5, D8, D9: `core/model/wj-grid-row-selection.ts`, `core/logic/row-selection.ts`,
`features/selection/row-selection.ts` with its port, `grid/{wj-grid,key-router,row-model}.ts`, template,
styles, tokens and theme, texts, READMEs, API report, a demo `selection-demo` on `/dev/patterns`.

**PR 2, the checkboxes:** D6, D7: the column's `rowSelector`, `core/logic/selector-column.ts` (what the grid
reads of it), `grid/column-model.ts`, `core/logic/grid-widgets.ts`, `grid/wj-grid.ts` (the features get the columns after
that step, the warnings the app's own), `features/focus/grid-focus.ts` (focus on a checkbox goes to its cell),
the template of cells, header and cards, `WjGridApi.selectAll`, bench page.

Specs, test first. Pure: toggle, each line of the table of D4, going back, all, both modes, keys without a row. On a real grid:
each key and click of D3, RTL, sort and filter and page after a selection, new row objects, a write from
elsewhere, pinned rows, no `rowSelection`, one change per action, the announcement, `aria-selected` on rows
drawn later. PR 2: names, a Shift+click on a selected row,
arrows right after a click, a press on the header's box with `reorderColumns`, its four states, order, pin and chooser with the column, cards. By
hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark. A person still has to check with a
screen reader that arriving on a selected row says so.
