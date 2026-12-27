# wj-grid #295: the members list on the grid

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#295](https://github.com/wojciechjablonski96/wj-grid/issues/295)
- **Builds on:** rows of a server (#283), pagination (#269), card layout (#328), the sort control (#606), the theme (#257), the texts (#258)

Code paths are relative to `client/projects/rota/src/app`.

## Overview

The members list (UC-015) is a `mat-table` from 1200 px and a `mat-nav-list` below. It becomes one `wj-grid`: a table while it is wide, cards while it is narrow. It is the first page of Rota on the grid, so it also decides how every later page (#296) gets the grid's words and language.

## Goals

- The page keeps what UC-015 gives: search, unit filter, removed members, the order asked of the server, more members on request, and a member opened by a click anywhere on the row.
- One list for both widths: the two templates, the `mat-table` and its sort go.
- The code that reads the next pages and drops late answers goes: the grid does it (#283).
- The grid's words and numbers follow the language of the app, and change with it.
- The grid adds nothing to the initial bundle.

## Non-Goals

- Filters of the grid, column choice, selection, export: nobody asked for them on this page.
- Changes to the API or to what each role sees.
- The other tables (#296), and the tests with screen readers (#638).

## Decisions

- **D1. One grid for both layouts.** `cardBelow` is 26 rem of the grid's own width, `growWithRows` lets the page scroll, as today.
  - `[wideList]` and the class `wide` of the page are constant, and the `BreakpointObserver` goes. `.wide-list` has rules only from 1200 px. They cannot follow the grid's layout: the narrow track would give cards, and cards the narrow track.
  - The widths, by the styles of the page, without a scrollbar:

    | Window | Grid | Layout |
    | :-- | --: | :-- |
    | 360 px | 20 rem | cards |
    | 600 to 839 px | 29 to 44 rem | table; a list in a card today |
    | 840 to 1199 px, with or without an open member | 16 to 19 rem | cards |
    | 1200 px | about 25.6 rem | cards; a table today |
    | from about 1210 px | 26 rem and more | table |

    A phone of 450 px or more, held sideways for example, also shows a table.
  - Columns, all `sortable`:

    | Id | What | Width |
    | :-- | :-- | :-- |
    | `name` | avatar and linked name, `rowHeader`, `wrap` | `flex: 1.5`, `minWidth: 12` |
    | `units` | home unit, under "Unit", as a heading of three words broke in the middle of them; `wrap` | `minWidth: 7.5` |
    | `contract` | contract in a few words, `wrap` | `minWidth: 9`, `hideBelow: 38` |
    | `status` | in the app, invite code not used, or removed, `wrap` | `minWidth: 7` |

    Today the status goes first when the table narrows. Now it is the contract: the lists of today show that an invite code was not used, and a tablet must not lose it.
  - The card is a `wjGridCard` with the lines of today's list: avatar, linked name, home unit and employee number, then removed or invite code not used.
  - `density="spacious"`, for the avatar and a touch target of 48 px. The heading of the page names the grid.
  - Headers and texts made in code follow the language: `columns` is a `computed` that reads `selectTranslation()`.
- **D2. The rows come through `wjGridRemoteRows`.**
  - `params` has the organization, the trimmed text, the unit and the status. A change shows the first page.
  - `load` asks `MemberApi.find` and gives rows and `totalElements`. While there is a text, page 0 waits 300 ms, as today: a newer question gives up the wait. While the user types, the rows shown stay with the grid's busy line; today the skeleton came back.
  - Each row carries the organization it was read with. When another one is chosen the old rows stay for a moment, and their photos must not be asked of the new one.
  - Without an organization (signing out) `load` answers `NEVER`, and the grid is not in the page.
  - `MemberChanges.version` calls `reload()`, which reads the pages shown again. Today only the first page stays after a change. A member removed while open leaves the list the same way.
  - A `wj-grid-paginator` with `mode="load-more"` and `[pageSize]="20"` takes the place of the "More" button, and says how many are shown of how many. It is always in the page, as without it the grid would ask for one endless list. A style hides it when every row is shown, unless it has focus.
- **D3. The order starts by name.** `sort` starts as `name`, ascending, and the header shows it. A column id in upper case is the API's `sort`; `desc` is `DESC`; name and ascending are left unsaid, as today. `maxSortKeys` is 1.
  - The user can clear the order from the header menu or the sort control. `sort` is then empty, nothing is sent, and the server answers by name; no header shows an arrow.
  - With cards, a `wj-grid-sort-control` above the grid offers the order. The list had none on a phone.
- **D4. The name opens the member.** The name cell and the card have the link, stretched over the row or the card with `::after`, as today. The grid's rows are positioned and its cells are not, so it needs nothing from the grid.
  - The open member's row is marked by the same link: `ariaCurrentWhenActive="page"`, and a `::before` (`inset: 0`, `z-index: -1`) paints it.
  - Keyboard: the grid is one Tab stop. The arrows move, Enter on the name goes to the link, and Enter again opens the member. In a table, Enter on the other cells does nothing.
- **D5. The states are the grid's.** `wjGridLoading` holds the skeleton and `wjGridEmpty` the empty state, which depends on the search last answered and on the role. `wjGridError` holds a plain text: `app-error-state` has a "Try again" of its own, and the grid draws one. A next page that fails keeps the rows; the grid's words say so below them, in place of those of the API's error.
  - The grid announces sorts, more rows and failures, but not that the app asked for something else. So the page says how many people were found, with `LiveAnnouncer`, when the answer to another text, unit or status is there (WCAG 4.1.3).
- **D6. The grid's language.** `shared/grid/grid-language.ts` has `GridLanguage`, a root service whose effect calls `WjGridIntl.use` with the text set of `activeLanguage()` (`core/i18n`), which changes once the words of the app are loaded. A page with a grid injects it. `/dev/patterns` uses it too, in place of its own effect.
  - The issue names a Transloco adapter that fills `WjGridIntl` from Rota's catalogue. #258 decided against it: the Italian words would exist twice. The issue's line gives way to that decision.
  - Not an app initializer: it would bring the grid into the initial bundle.
- **D7. Look.** `styles.scss` loads the Material 3 theme already. The page adds only the avatar, the link and the open row.

## Alternatives

- **The grid only from 1200 px, the Material list below.** Less change, but two templates and two ways of reading pages stay, and the cards of #328 were made for this page.
- **Pages with numbers instead of "load more".** Better for a long list, but the search is how a person is found here, and the page worked this way.
- **A click handler on the row.** A link can be opened in a new tab, and is what a screen reader offers.
- **`cardBelow` at 24 rem,** for a table at exactly 1200 px. A phone of 430 px would get a table.

## Risks

| Risk | Mitigation |
| :-- | :-- |
| One more key press to open a member with the keyboard | the usual behaviour of a grid; Tab no longer goes through every member |
| The rows are drawn all, with `growWithRows` | 20 at a time, on request |
| The text of the open row's other cells has the colour of any row, on another background | contrast checked in light and dark |

## Checks

- Specs of the page: every case of `members.spec.ts` that still has a meaning, on the grid; the order sent to the server, cleared too; a reload after a change, and after the last member goes; the texts of each state; the number of people announced; no organization, and another one; the card, with a width given to the grid as in `cards-demo.spec.ts`. The two on late answers go: the grid has its own. `members-routing.spec.ts` clicks the new link.
- A spec of `GridLanguage`: the words follow the language.
- In a browser: 360, 600, 840, 1200 and 1280 px, light and dark, 200 % font size, only the keyboard, axe.
- The initial bundle before and after, in the PR.

## Implementation Plan

1. **PR 1:** D6, used by `/dev/patterns`, with a README.
2. **PR 2:** D1 to D5 and D7, the README of the page, `08-ux.md` and `10-wj-grid.md`; the text `members.more` goes.
