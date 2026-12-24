# wj-grid #273: filter interface

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-23
- **Issue:** [#273](https://github.com/wojciechjablonski96/rota/issues/273)
- **Builds on:** [#272 column filters](./wj-grid-272-column-filters.md) (the `filters` model),
  [#265 header menu](./wj-grid-265-header-menu.md),
  [#262 column chooser](./wj-grid-262-column-reorder.md) (a modal dialog over the grid)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

With #272 the grid filters, but only the app can write a filter. This issue gives the user two
ways to do it, both on the same `filters` model:

- **a filter dialog** for one column, opened from the header menu, for everything a filter can say;
- **a filter row** under the header, off by default, for the common case typed in place.

A filtered column is marked in its header, and the grid announces how many rows are left.

| PR | Content | Decisions |
| :--- | :--- | :--- |
| 1 | the owner of the filters, the menu items, the header's mark, the dialog with conditions | D1 to D9 |
| 2 | the choice by value in the dialog | D10, D11 |
| 3 | the filter row | D12, D13, and a design of its focus first |

## Goals

- In the table, by keyboard, touch and screen reader, a user filters any `filterable` column by up
  to two conditions or by a set of values, and clears it.
- In the table a user can tell which columns are filtered, and how, without relying on colour.
- For the table an app adds `filterable: true` and nothing else.

## Non-Goals

- A filter over all columns, or a function of the app: #274. A panel with every filter: #292.
- A ready-made control for cards, which have no header: the app calls `openColumnFilter` (D5).
- Controls drawn by the app in the dialog or the row. An app with its own controls keeps the grid's
  too, as `filterable` turns both on: a visible change for it, named in the PR.

## Decisions

### The filters (PR 1)

- **D1. One owner.** `GridFiltering` (`features/filtering/grid-filtering.ts`) is the only writer of
  `filters` after a user action. `applyFilter(columnId, filter | null)` changes one entry and leaves
  the others; `clearAll()` writes `{}`, and will not touch the quick filter of #274. Each write emits
  `stateChange` once and moves a bound paginator as a sort does. An equal filter writes nothing.
- **D2. What is announced.** After a write, politely and only the last one: "Name: contains 'ann'.
  12 of 200 rows", "Name: filter removed. 35 of 200 rows", "All filters removed. 200 rows". The count
  is read once the rows are computed, by `announceLater`, as the dialog is closing.
- **D3. A filter in words.** `filterText(filter, type, texts, locale)` gives the words for the header,
  the menu, the chooser, the row and the announcement: "contains 'ann' or is blank", "from Jan 1, 2026
  to Jun 30, 2026", "3 values". A set is told by its size: it holds keys, and naming them would mean
  reading the rows for every header. An empty set is "no value chosen"; a set of a
  `boolean` column says "Yes" or "No"; reversed ends are put in order.
  `WjGridTexts` gets whole sentences to translate, not fragments: `filterCondition(operator, type,
  value, to)`, `filterJoined(conditions, join)`, `filterValues(count)`, with values already formatted.
- **D4. The mark in the header.** A column with an effective filter shows a funnel glyph after its
  text. It is a shape, not a colour, and stays in forced colours; it is hidden from assistive
  technology and is not a control: a click on it is a click on the header. The word "Filtered" does
  not fit next to a name in a narrow column, so the words ("Filtered: contains 'ann'") are:
  - in the header's description, before the key hints, and in its tooltip, joined after
    `headerDescription`;
  - under "Filter…" in the menu, as the item's `hint`, where a touch user reads them.

  A filtered column, hidden or not, has the same words as a note in the column chooser. Cards describe the
  grid by its filters, as they do by its sort (`describesSort`).
- **D5. How the dialog opens.** `filterable` gives a column a header menu, with a new group, `filter`,
  after the sort: "Filter…"; "Remove filter" when it has one; "Clear all filters", in any
  header's menu, when another column has an effective filter, hidden ones included. `WjGridApi` gains
  `openColumnFilter(columnId)`, for cards and for a button of the app. It opens for a hidden
  column too, as its filter still applies; for an unknown or not `filterable` one it does nothing,
  with a warning in development. While a dialog of the grid is open, `openColumnFilter`,
  `openColumnChooser` and the header menu do nothing.

### The dialog with conditions (PR 1)

- **D6. A modal `<dialog>`,** as the column chooser; what they share (focus return, the frame's
  styles) moves to `core/`, since features do not import each other. A popover next to the header
  would need its own focus trap and would not fit a phone. The draft is a snapshot of
  the filter that takes effect: a change underneath does not touch it, and the dialog closes without writing
  when its column goes or is no longer `filterable`.
- **D7. It applies on Apply,** not while typing: the dialog covers the grid. Apply, or Enter in a
  condition, writes and closes; Cancel or Escape writes nothing; "Remove filter" writes and
  closes. **Apply with nothing changed writes nothing,** so opening a filter never alters it.
- **D8. Conditions.** One row: an operator `select` and a native input, `text`, `number` with
  `step="any"`, or `date`. `between` has two inputs; `blank` and `notBlank` none, and are the only
  operators of a `boolean` column, after "any value", which asks nothing. "Add a condition" adds a second row, joined by "All" or
  "Any". More than two, written by the app, are all shown; only adding stops at two. Conditions
  without effect are not shown, and a changed Apply drops them.
  - An empty row is left out; with none left, Apply removes the filter.
  - A row with something entered that the browser calls invalid ("4e"), or that `conditionFit` does not
    call `fits` (half a `between`, the year 12026), stops Apply: a message under the field, tied to
    it by `aria-describedby`, `aria-invalid`, and focus there. The form is `novalidate`.
  - A set is on the other side of D10: its conditions are one empty row, and Apply without a
    condition leaves the set. (PR 1 alone said in a line that a condition replaces it.)
- **D9. Accessibility.** The dialog is named "Filter Name". Every field has a name of its own
  ("Condition 2, operator", "Condition 2, from"). Focus starts on the first value field, else on the
  operator (by value: the search, else "Select all"); "Add a condition" moves it to the new operator, and "Remove condition",
  there when the rows are two or more, to the row before, else the first. On closing it returns as the
  chooser's does.

### The choice by value (PR 2)

- **D10. Two kinds, one at a time,** as the model: by condition and by value, radio buttons
  under "Filter by": Condition, Values. The
  dialog opens on the kind of the current filter, else on "By condition" ("By value" for
  `boolean`). The kind not shown is kept until the dialog closes, but its fields are not drawn, so
  they cannot stop Apply. Changing only the kind is no change.
- **D11. The values.** A search field from 10 values (fewer are read at a glance), "Select all" (mixed when some are checked), and a checkbox for
  each value with its count.
  - They are the values of **all** rows, and so are the counts, whatever the other columns filter:
    only then does "all checked" mean no filter, and an unchecked value is one the user saw.
    `distinctValues` (`core/logic/distinct-values.ts`), pure and built on `valueKeyOf`, gives key, text
    (of the first row with it) and count, in the column's sort order, the blank one last. It runs
    once, when "By value" is first shown.
  - Keys of the current filter that no row has are listed too, first and with 0: a list cut at 200
    must not hide them. No row gives their text: a boolean shows Yes or No, a day the locale's
    date, the others their key.
  - They start as the current set says; all checked without one. All checked at Apply is no filter;
    none stops Apply: "Choose at least one value".
  - The search folds as #272 does. "Select all" acts on what it finds; "Only these", shown while
    searching, checks what it finds and nothing else. Enter in the search does not apply; on a
    checkbox it does, as in any form. The
    number found is read by a live region inside the dialog, as the modal silences the grid's.
  - At most 200 are drawn, with "200 of 4,312: search to see the others"; both actions take
    all that match. A virtual list in a dialog would need a keyboard model of its own.

### The filter row (PR 3)

- **D12. `filterRow`,** a boolean input, off by default: a row under the leaf headers, sticky with
  them, with a cell per shown column; not in cards. Each has the control of the simplest filter of
  its type: `contains` for text, `equals` for numbers and dates, a `select` (all, yes, no, blank) for
  booleans, named with its operator ("Filter Name, contains"). A filter it cannot show is a button
  with its words, which opens the dialog. A column that is not `filterable` has an empty cell.
- **D13. When it applies.** Text and numbers 300 ms after the last key; dates only on Enter or on
  leaving the field, as a date field holds the year 0002 while 2026 is typed. Clearing the field
  removes the filter; an invalid value, a half-typed date too (`badInput`), changes nothing and is marked. A write from elsewhere, or the
  cell going away, drops what is pending.
- **Focus** needs a new kind of active cell with an interaction mode, its own parking of widgets,
  recovery, the cells' role (`aria-readonly="false"`), and row indexes apart from the leaf header's. That is a design of its own, written and
  reviewed before PR 3.

## Alternatives

- **Only the row.** It cannot hold sets or two conditions, and takes 48 px of a small grid.
- **Applying in the dialog while typing.** The result is hidden behind it, and Cancel would have to
  undo.
- **Counts that follow the other filters.** They tell what is left, but need a second filter pass and a
  list where some values are missing or 0.
- **A chips bar over the grid.** It is a toolbar, which the grid does not have (#328, #606).

## Risks

| Risk | Mitigation |
| :--- | :--- |
| `distinctValues` reads and formats every row | only when "By value" is first shown; measured on 50 000 rows in the bench page |
| New texts for apps with their own set | listed in the PR; `{ ...WJ_GRID_EN.texts, … }` keeps working |

## Implementation Plan

**PR 1**

| File | Change |
| :--- | :--- |
| `features/filtering/{grid-filtering,filter-menu-items,filter-text}.ts` | D1, D2, D3, D5; a `MenuContributor` |
| `features/filtering/{filter-dialog-state,filter-draft}.ts`, `wj-grid-filter-dialog.{ts,html,scss}` | D6 to D9 |
| `core/contracts/{filtering-port,menu-contributor,header-menu-port,column-chooser-port}.ts` | the port, the group, "a dialog is open" |
| `core/logic/return-focus.ts`, a shared style partial, `features/column-chooser`, `features/header-menu` | the shared dialog parts, the note, D5's last rule |
| `grid/{row-model,grid-view,wj-grid}.ts`, `grid/wj-grid.{html,scss}`, `core/model/wj-grid-api.ts` | effective filters, D4, `openColumnFilter` |
| `core/i18n/wj-grid-texts.ts`, `core/model/wj-grid-column.ts`, READMEs, `public-api.ts`, `etc/wj-grid.api.md`, roadmap | texts, docs |
| `client/projects/rota/src/app/dev/patterns/filters-demo` | the grid's interface in place of the page's controls; the choice of roles stays until PR 2 |

**PR 2:** `core/logic/distinct-values.ts`, the dialog and its state, the texts, the bench page.
**PR 3:** `wj-grid-filter-cell`, and what its focus design lists.

Specs, test first. Pure: the words of each filter in both languages, the draft (each operator there and
back, unfinished, unchanged, more than two), distinct values. The dialog: Apply, Cancel, Enter, the
messages, focus. On a real grid: the menu items, one `stateChange`, the paginator, the announcement and
its count, the header's mark, a hidden filtered column, cards. By hand: 360 px, 200 % text, forced
colours, light and dark.
