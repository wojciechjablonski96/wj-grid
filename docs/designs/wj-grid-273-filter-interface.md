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
| 3 | the filter row | D12 to D19 |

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

- **D12. `filterRow`,** a boolean input, off by default: a row under the leaf headers, the last of
  `.header-rows`, with a cell per shown column. Not in cards, nor while no shown column is
  `filterable`.
  - Each `filterable` column has the control of the simplest filter of its type: a text field
    (`contains`), a number or date field (`equals`), or for booleans a `select`: All, Yes, No,
    (blank), written as no filter and the sets `['true']`, `['false']`, `[null]`.
  - Its name holds the operator, "Filter Name, contains", and so does the placeholder of a text or
    number field: "contains", "is". A date field has no placeholder; its operator is only in the name.
  - A filter the control cannot show (another operator, two conditions, another set) is a button with
    its words, which opens the dialog. Other columns have an empty cell.
  - The controls belong to no form (`form=""`, the button is `type="button"`) and Enter is taken: the
    app may have the grid in a form of its own.
- **D13. When it applies.** 300 ms after the last change, for every type; at once on Enter. An empty
  field, or All, removes the filter. It goes through `applyFilter` (D1), so nothing is written or
  announced when nothing changed.
  - **Leaving applies nothing at that moment,** or the rows would move between the press and the release
    of the click that left. What is pending still applies when its time comes. The field is read again
    on leaving, as some changes of a date send no `input` event: if it asks something other than the
    remembered filter and no time is running, the 300 ms start then.
  - **A date** starts its time only from the year 1000: a field holds 0002, 0020 and 0202 while 2026
    is typed. An earlier year waits for Enter or for leaving.
  - **While composing** the timer runs too: Android keyboards compose plain words, and a field is never
    rewritten after its own write. Enter is then the composition's.
  - **A value `readDraft` calls a problem** ("4e", half a date, the year 12026) writes nothing, as in the
    dialog (D8). It is a problem only on Enter or
    on leaving, as "-" is on the way to a number: the field is `aria-invalid`, with a thicker, dashed
    border, not a colour alone, and the announcer says "Filter Age: this value is not valid". The words show in the grid's
    tooltip, on Enter and then when the cell has focus or the pointer. The row keeps its height, so
    nothing moves. The next change, a rewrite, or a leave that reads a good value clears it.
  - **A write from elsewhere.** The field remembers the last effective filter of its column that it
    wrote or was given. When the column's effective filter is another one, what is pending drops and the
    field is rewritten; otherwise the field is left alone, so what the user types is not lost to an app
    that sets the same filter again. An app that sends back an old value late does win: it owns the
    model. So does one that refuses a filter at once: the field checks after each of its own writes, as
    then nothing it reads has changed. "Clear all filters" rewrites every field, as
    one with a problem has no filter that changes: `GridFiltering` counts the clears, and the cells read
    the count. A rewrite sets the element's own `value`: a binding would not write the same text again.
  - A cell that goes away drops what is pending. Its removal is not a leave: it reports no problem.

### Focus in the filter row (PR 3)

Today `ActiveCell` is a `CellFocus` (a leaf header or a body cell, by logical row and column) or a
`GroupFocus` (a group cell, by group and column). Navigation mode moves between cells; interaction
mode gives the keys to the widgets of one cell. Widgets are parked (`tabindex="-1"`) until then.

- **D14. A third kind:** `FilterFocus { kind: 'filter', columnId, column, mode }`. The leaf header stays
  logical row 0 and the first body row stays 1: row numbers feed the scroll, the sections, the page
  keys and `isSortClick`, and a filter row among them would move all of them.
  - The cell carries `data-wj-grid-filter="<columnId>"`, never `data-wj-grid-cell`: sort, drag, resize,
    move and the click gate do not see it.
  - The compiler finds the readers that take "not a group" for a cell: `recover`, `openActiveCell` and
    `moveActiveCell` of `GridFocus`. It does not find those that read the DOM, which change by hand:
    `openCellAt` and `activateFocusedCell` (both read `data-row`; one function from an element to a
    focus of any kind replaces that), `CellTooltip.tooltipTarget`, and the selectors of
    `ownFocusTarget`, `LayoutSwitch.tabStop` and `grid-widgets.ts`.
  - The readers that ask for `kind === 'cell'` or `'group'` are right as they are: header menu,
    resizing, collapsing, sorting, the column window.
- **D15. Keys in navigation mode.**

  | From | Key | To |
  | :--- | :--- | :--- |
  | leaf header | Down | the filter cell of the column |
  | first body row | Up | the filter cell of the column |
  | filter cell | Up / Down | the leaf header / the first body row; Down stays without rows |
  | filter cell | Left, Right, Home, End | the filter cells of the row, empty ones too; swapped in RTL |
  | filter cell | Enter, F2 | into its control; nothing on an empty cell |
  | filter cell | any other key | as from the leaf header |

  The rules are pure, in `core/logic/filter-navigation.ts`, asked before `nextGroupCell` and
  `nextCell`, which stay as they are; "as from the leaf header" asks those two with it. Without the row
  they are never asked. The keys of a header's features (Alt+Down, Shift+F10, Ctrl+Enter) do nothing.
- **D16. Interaction mode.** The control is parked and opened as the widgets of a cell are. A click in it
  opens its cell.
  - Every filter cell is focusable, so a click on an empty one makes it active. A control fills its
    cell: there is nothing beside it to click.
  - Escape and F2 go back to the cell, as from any widget. They change nothing about what is pending.
  - Tab and Shift+Tab go to the control of the next or previous column that has one, wrapping, as they
    do among the widgets of a cell: filling several filters is what the row is for. The header draws
    all its columns, so the target exists. Escape, then Tab, leaves the grid.
  - In a date field too: Left and Right move between its parts, Tab does not.
  - Every other key belongs to the control.
- **D17. Focus while the rows change.** Filtering is the usual case, and it must not take focus from
  the field, even with no row left: the header rows stay drawn in every state of the table, and the
  active cell is the filter cell, not a row.
  - A filter that turns the control into the button, or back, removes the focused element: `sync` gives
    focus to the cell, in navigation mode. The dialog opened from the button returns there too: a third
    `ReturnTo`, `{ filterCellOf: columnId }`, and the leaf header when the row is gone.
- **D18. Recovery.** The column is found by its id, else kept at its index, clamped.
  The same id keeps the mode, and unchanged input gives the same object, or each applied filter would
  close the cell under the typing; another column gives navigation mode. Whether the row is shown is
  part of what the active cell is computed from. A row that goes (the
  input, no `filterable` column left, cards) gives the leaf header of the column, which the rules of
  the other kinds take from there. While loading or failed it is not a Tab stop, like every cell.
- **D19. Names and indexes.**
  - A cell with a control is a `gridcell` with `aria-readonly="false"`, in a grid that is
    `aria-readonly="true"`. Its `aria-label` is "Filter Name", with the filter in words when there is
    one, as a cell read by its content would say only "ann"; with a problem, its description is the
    message. A hint describes it: "Press Enter to edit, Escape to go back". The cell of a button is
    the same: Enter goes to the button, which opens the dialog.
  - An empty cell is named "Name, no filter".
  - The row is `aria-rowindex` `headerRowCount + 1`. The body rows and `aria-rowcount` count it, through
    one new number, `rowsAboveBody`; `headerRowCount` still means the header rows.
  - The row has the header row's minimum height, so the minimum of the header block counts one more row;
    the measured one includes it already. Controls are 40 px high, 48 px on touch. A date field is cut in a column under about 9 rem: the
    README says so, and the header menu has the dialog.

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
| A third kind of active cell touches every reader of `active()` | the compiler finds some, D14 lists the others; a spec for a click, for Tab into the grid and for focus by the app; the specs of the grid without the row stay unchanged |
| A native date field or `select` differs by browser and on phones | checked by hand in Chromium; a phone and a screen reader are left to a person (#328) |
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
**PR 3**

| File | Change |
| :--- | :--- |
| `features/filtering/wj-grid-filter-cell.{ts,html,scss}`, `simple-filter.ts` | D12, D13: the control; which filters it shows, on top of `filter-draft.ts` |
| `core/logic/{grid-navigation,filter-navigation,grid-widgets,return-focus}.ts` | D14 to D18 |
| `features/filtering/{grid-filtering,filter-dialog-state}.ts`, `core/contracts/filtering-port.ts` | the count of the clears (D13), the dialog opened from the row (D17) |
| `features/tooltip/cell-tooltip.ts`, `core/contracts/tooltip-port.ts` | the message of a problem, nothing else of a filter cell |
| `features/focus/grid-focus.ts`, `core/contracts/{focus-port,focus-commands}.ts` | the kind, its keys, Tab across the row, recovery |
| `grid/{grid-view,wj-grid,layout-switch,dev-warnings}.ts`, `grid/wj-grid.{html,scss}` | the row, the indexes, the height; a warning for `filterRow` without a `filterable` column |
| texts, READMEs (keyboard contract), API report, `filters-demo` with the row on | docs |

Specs of PR 3: the timer and Enter; leaving with a value pending, with a two-digit year, with a date
emptied by keys; a write from elsewhere (the same filter, another, an old one late); a problem that
shows and clears; composition; the keys, with RTL, group cells and no rows; a control that turns into
the button; a cell removed with a value pending; the grid in a form.

Specs, test first. Pure: the words of each filter in both languages, the draft (each operator there and
back, unfinished, unchanged, more than two), distinct values. The dialog: Apply, Cancel, Enter, the
messages, focus. On a real grid: the menu items, one `stateChange`, the paginator, the announcement and
its count, the header's mark, a hidden filtered column, cards. By hand: 360 px, 200 % text, forced
colours, light and dark.
