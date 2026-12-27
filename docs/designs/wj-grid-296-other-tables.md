# wj-grid #296: every table of Rota on the grid

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#296](https://github.com/wojciechjablonski96/wj-grid/issues/296)
- **Builds on:** the members list (#295) and its `GridLanguage`, the theme (#257), the focus model (#258), pinned rows (#270), wrapped rows (#328)

Code paths are relative to `client/projects/rota/src/app`, unless they start with `wj-grid`.

## Overview

Three hand-written `<table>`s are left in the pages of Rota. Each solves by itself its borders, its sideways scroll and its headings. They go on `wj-grid`, so every table of the app looks and is used the same way.

| Table | Where | What it holds |
| :-- | :-- | :-- |
| Coverage of a unit | `manage/shifts/shift-types.html` | one row per active shift type, 8 columns of numbers, a button to change the row (UC-064, UC-065) |
| Coverage of a shift type | `manage/shifts/shift-type.html` | the same, one row, the button below |
| Week by shifts | `schedules/unit-schedule.html`, `.week-grid` | one row per shift type, 7 days, the people of each shift in a cell |

## Goals

- No `<table>` is left in the pages of the app, but for the roster.
- Each table keeps what it shows, and what each role can do.
- At 360 px the coverage of a unit still fits without scrolling sideways.

## Non-Goals

- The roster (`schedules/roster-grid`) and the month: they stay in the app, by ADR-0007.
- Numbers changed in the cells. The dialog stays, with its Undo.
- Sorting, filters, selection, column choice: the rows are few and their order means something.
- Changes to the API.

## Decisions

- **D1. The grid gets a short header.** `WjGridColumn.shortHeader?: string` is what the header shows when its text is too long for the column. Both week days "martedì" and "mercoledì" are an "M" in Italian, so a letter cannot be the name of a column.
  - The header cell holds `header`, visually hidden, and `shortHeader`, hidden from screen readers. Column groups do the same with a `label`.
  - `''` shows nothing: a column of buttons keeps its name without a text over it.
  - The tooltip of the header says `header`, as when a header is cut off, then its description.
  - Menus, the column chooser, messages, copies and files keep `header`.
- **D2. One component for both coverage tables.** `manage/shifts/coverage-grid/` has `CoverageGrid` (`app-coverage-grid`), which draws the grid.
  - Inputs: `rows` (`{ type: ShiftType; weekly: WeeklyCoverage }[]`), `label`, `canChange` (false by default). Output: `changeRequested`, with the row.
  - The unit's page gives a row for each active type, with `coverage.caption` as the label.
  - The shift type's page gives one row, with `coverage.weekly`, and keeps its own button below. The row starts with the code of the type, which is new there: a row needs a heading.
- **D3. The columns of the coverage.**

  | Id | Header | What | Width |
  | :-- | :-- | :-- | :-- |
  | `type` | `shiftTypes.name`, `shortHeader: ''` | `app-shift-code`, with the name for screen readers; `rowHeader`, `pinned: 'start'` | `width: 3.25` |
  | `monday` … `sunday`, `holiday` | the day, with its letter as `shortHeader` | the number, centred | `minWidth: 1.75` |
  | `change` | `coverage.change`, `shortHeader: ''` | the edit button, only with `canChange`; `pinned: 'end'` | `width: 3.25` |

  - The sum of the narrowest widths is 20.5 rem, what the page at 360 px leaves. `--wj-grid-cell-padding` is `0.125rem`, so the circle of the button is whole, and all but one of the 48 px to press.
  - From 840 to 1199 px the list is 16 to 19 rem wide, and the days scroll sideways, as today. The code and the button now stay in view.
  - `density="spacious"`, for the height of the button; `growWithRows`; `rowId` is the id of the type, so the row, and the focus on its button, outlive a save.
- **D4. The week by shifts.** It leaves `unit-schedule`, with almost 600 lines of template, for `schedules/week-grid/`, `WeekGrid` (`app-week-grid`).
  - Inputs: `days` (ISO dates), `rows` (`{ type: ShiftType; shifts: ReadonlyMap<string, readonly ShiftView[]> }[]`, by date, one `computed` of the page), `today`, `label`.
  - Columns: the shift type (code, name and start, `rowHeader`, `pinned: 'start'`, `width: 7.5`), then one per day, `minWidth: 5`. All `wrap`, as a cell that does not counts as one line. `rowId` is the id of the type.
  - `--wj-grid-cell-padding` is `0.5rem` and the font `body-small`, as in the cells of the table of today (the name of the type in medium weight): at 840 px a day has about 5.3 rem.
  - The page makes it only from 840 px, by a `BreakpointObserver` on `(width >= 52.5em)`, next to the note that names `$expanded`. The same signal removes the list of days, so a print never has both or neither; with the roster the list is still hidden by its style. No `@defer`: it adds 6 kB to the first load of everybody, and the service worker fetches every script anyway.
- **D5. The day still opens with a link.** The headers of the grid are text, and today the heading of a day is a link to it. The first row holds the links: the header says the day of the week, the cell under it the date, as a link named with both. Its heading is "Day". Nothing sorts the rows, so it needs no pinning, and a week without shifts still has its links.
  - An item in the menu of the header would lose what a link gives: a new tab, the address, the list of links of a screen reader. It would also be hard to find.
- **D6. Classes for cells live in `styles.scss`.** The cells belong to the grid, so the styles of a component do not reach them. Two classes: `rota-today`, the container of the tertiary colour with an inset shadow at its sides, a border where colours are forced, and `rota-holiday`, the line before the holidays, with `border-inline-start`. What a `cell` template draws keeps the styles of its component.
  - Today's column also has `schedules.today` as `headerDescription`, so the colour is not the only sign.
- **D7. Language.** Both components inject `GridLanguage`. Their `columns` is a `computed` that reads `selectTranslation()`, as on the members page.

The tables become one Tab stop each. The arrows move between cells, and Enter goes to the button or the link of a cell.

## Alternatives

- **Leave the three tables as they are.** They are small and only read, and the grid gives them little beyond one look and one way to move. The author chose one component for every table.
- **The whole name of the day as `headerDescription`.** No change to the grid, but the column would be called "M" while the cells are read.
- **A template for the headers of the grid.** It would keep the link in the heading. It opens the focus model, the menus and the drag of headers to widgets of the app, for one link.
- **Cards at 360 px for the coverage.** Eight numbers in a line compare better between shift types than eight lines in a card.

## Risks

| Risk | Mitigation |
| :-- | :-- |
| At 360 px the coverage fits with no room to spare | checked in a browser; with less room it scrolls inside itself |
| A long code of a shift type is cut | checked with the longest code the server accepts |
| Two more pages load the grid | both are lazy; the initial bundle is compared in the PR |

## Checks

- Specs of the grid: the name and the text of a short header, an empty one, its tooltip, axe.
- Specs of the pages: the numbers of each type and the names of the headings; the button for who may change, its dialog and Undo; one row on the shift type's page, without a button in it for an archived type; the week with its people, their tasks, the user marked, two shifts of a type on a day, an empty day, a shift short of people, today marked; the link of a day; the week not made below 840 px.
- In a browser: 360, 600, 840 and 1280 px, light and dark, 200 % font size, only the keyboard, long Italian names, axe.

## Implementation Plan

1. **PR 1:** D1, with a header on `/dev/patterns`.
2. **PR 2:** D2, D3, D6 (`rota-holiday`), README of `manage/shifts`, `08-ux.md`.
3. **PR 3:** D4, D5, D6 (`rota-today`), README of `schedules`, `08-ux.md`, `10-wj-grid.md`. #296 closes with it.
