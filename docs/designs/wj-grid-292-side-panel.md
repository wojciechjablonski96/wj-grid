# wj-grid #292: status bar and side panel

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, one pass; changes applied)
- **Date:** 2026-12-26
- **Issue:** [#292](https://github.com/wojciechjablonski96/rota/issues/292)
- **Builds on:** [#262 column chooser](./wj-grid-262-column-reorder.md), [#269 pages](./wj-grid-269-pagination.md), [#273 filters](./wj-grid-273-filter-interface.md), [#275 selected rows](./wj-grid-275-row-selection.md), [#276 marked cells](./wj-grid-276-cell-selection.md), [#606 sort control](./wj-grid-606-sort-control.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

Two components an app may put next to a grid, bound with a template reference as `wj-grid-paginator` is:

```html
<wj-grid #grid ... />
<wj-grid-status-bar [for]="grid" />
<wj-grid-side-panel [for]="grid" />
```

The status bar says how many rows there are, how many are selected, and the sum, average, least and greatest of the marked cells. The side panel has the columns and the filters of the grid, always in view: today they are in dialogs and header menus, one at a time.

## Goals

- The user sees at a glance what is hidden, filtered, selected, without opening a menu.
- Columns and filters are changed as from the dialogs: the same owners write, the same words are said.
- An app without these components pays nothing for them but the port.
- 360, 840 and 1280 px, keys only, light, dark and forced colours, 200 % font.

## Non-Goals

- Pivot and charts, as the issue says.
- The totals of the whole grid: an app has them in a pinned row (#270).
- Opening, closing, docking or resizing the panel: it is a block, which the app shows in its layout, its drawer or not at all.
- Editing a filter inside the panel: the dialog of #273 does it.
- Parts of an app's own in the bar or the panel: the app writes them beside.
- The quick filter and the app's `rowFilter` in the panel: they are of no column. The count in the bar shows their effect.

## Decisions

### Both

- **D1. Siblings with a port.** Each has the input `for`, and an optional `label` for a page with two grids, as `wj-grid-quick-filter`. Each reads a port of its own (`core/contracts/status-port.ts`, `core/contracts/panel-port.ts`), registered with the others. When `for` is not a grid it draws nothing, and warns in development. With another grid in `for` nothing of the first one stays. The port of a destroyed grid writes nothing; what it says is what it said last, until `for` changes.

### The status bar (PR 1)

`wj-grid-status-bar` in `features/status-bar/`; the grid's side is `grid/grid-status.ts`.

```ts
interface StatusPort {
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly rows: Signal<string | null>;               // D2
  readonly selectedRows: Signal<string | null>;       // D3
  readonly markedCells: Signal<MarkedCells | null>;   // D4: what is marked, not yet added up
  bind(): () => void;                                 // D5
}
```

- **D2. Rows.**

  | The rows are | Text |
  | :-- | :-- |
  | the app's | `filteredRows(rowCount, totalCount)`: "300 rows", "42 of 300 rows" |
  | a server's, whose number is known | `filteredRows(rowCount, rowCount)`: "42 rows", also with a filter, as the grid does not know how many there are without |
  | a server's, in pages or with more to come, and it does not say how many | `rowsLoaded(count, null)`: "100 rows loaded" |
  | loading for the first time, or failed | nothing: "0 rows" would be false |

  The count is that of the announcements: rows of every page, in closed groups and under closed rows too, full-width rows, without groups, footers and pinned rows, nor parents shown only for the rows under them. `rowsLoaded` gets its singular, now that it is always in view.
- **D3. Selected rows.** The sentence the grid announces ("3 rows selected, 1 hidden by the filters"), which `RowSelection` gives as a signal; nothing when it counts none. It is read only while a key is selected.
- **D4. Marked cells,** those of `marking.range()` without the ones a span covers, as in a copy; from two cells on. "Count" is the cells that are not blank. Where at least one is a number, "Sum", "Average", "Min" and "Max" of the numbers. A number is a `bigint` or a finite `number`, whatever the type of its column; dates, texts and booleans only count. A value shown once over several rows (`spanRows`) counts for each. Totals on rows of groups do not. Columns of different meaning are added up as marked: the user chose them.

  A pure function, `core/logic/marked-totals.ts`, adds the values up: big integers stay exact unless a plain number is among them, as in #285, whose `sumOf` it uses. The average is a `number`. The numbers are written with `Intl.NumberFormat(locale)` as it is, so with three decimals at most, and without the column's `format`: money has no currency.
- **D5. What is said.** The bar is a `role="group"` with a name, not a live region: the grid already says the rows left by a filter, the rows selected and the size of the marked range. Only the numbers are new, so while a bar is bound the grid adds the sum to what it says of the range after its pause: "3 rows, 2 columns selected. Sum: 12".
- **D6. Cost.** The numbers are computed 100 ms after the last change of the marks, so a drag or a held key does not read all the cells at each step; until then the bar keeps the last ones. Unmarking takes them away at once, and so does another grid. The numbers shown follow the columns and their values, and the grid and the bar add them up once. Goal: 10 000 rows of 10 columns marked with Ctrl+A under 100 ms, measured in the PR.
- **D7. Look.** Rows, selected rows, numbers, in this order, in one line that wraps. Each number is one element with its name ("Sum: 12"), so it is read together. The line has the height of its type and never less, so the first numbers do not move the grid where they fit. Tokens are those of the paginator.

### The side panel (PR 2)

`wj-grid-side-panel` in `features/side-panel/`; the grid's side is `grid/grid-panel.ts`.

```ts
interface PanelPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly hasColumns: Signal<boolean>;
  readonly chooser: Pick<ColumnChooserState<unknown>,
    'chooserItems' | 'chooserCanReset' | 'onChooserToggle' | 'onChooserGroupToggle' |
    'onChooserMove' | 'onChooserGroupMove' | 'onChooserReset'>; // as an interface in core/contracts
  readonly canMove: Signal<boolean>;
  readonly filters: Signal<readonly { id: string; header: string; words: string | null }[]>;
  openFilter(columnId: string, from: HTMLElement): void;
  removeFilter(columnId: string): void;
  removeAllFilters(): void;
  speakIn(panel: PanelVoice): () => void; // D11
}
```

- **D8. Two parts,** each a `role="group"` named by its title, a heading of level 2: "Columns" where `columnModel.chooserAvailable()`, "Filters" where a column is `filterable`. Not a `section`: two grids would give four landmarks. Without either the panel draws nothing. Each action first does what opening the chooser does: it ends a gesture, closes the menu and hides the tooltip.
- **D9. Columns** is the list of the chooser. It moves out of the dialog into `wj-grid-column-list` (internal), which both draw, with the rows, the moves and the focus after a move, looked for in its own element. "Reset columns" stays outside: beside "Done" in the dialog, under the list in the panel. The types move to `chooser-item.ts`, and the dialog's file exports them again, so its specs stay as they are. Whoever draws the list decides what scrolls, and gives its `idPrefix`: the dialog the grid's, the panel one of its own, as both may be on the page. Targets are 48 px with `@media (pointer: coarse)` too, as a class on the grid does not reach a sibling. `ColumnChooserState` stays the only writer.
- **D10. Filters** lists the `filterable` columns in the order of the list above, hidden ones too. Each is a button (`aria-haspopup="dialog"`) with the header and, under it, the filter in words or "No filter"; it opens the dialog of #273, and focus comes back to it. A filtered column has a second button, "Remove the filter of …", after which focus is on the first one. "Clear all filters", as in the menu, is under the list while a filter takes effect; after it focus is on the first filter button.

  The dialog is drawn inside the grid, so the grid must be drawn: beside the panel or behind a drawer, never `display: none`. On a grid that is not, the port opens nothing and warns in development.
- **D11. What is said,** once for each change. The panel may be in a modal drawer, where the grid's live region is silent. So `GridAnnouncer` writes in the live region of the panel while focus is in it, and in the grid's otherwise. `ColumnChooserState` says a change through the announcer when its dialog is closed, and as today when it is open.
- **D12. Look.** One column that fills the width it is given (`min-inline-size: min(16rem, 100%)`), and scrolls inside itself when the app gives it a height. Its tokens are those of the chooser. The README says to place it after the grid: it has up to three Tab stops for each column.

### Texts

| | English | Italian |
| :-- | :-- | :-- |
| `statusBar` | Status of the grid | Stato della griglia |
| `statusCount`, `statusSum`, `statusAverage`, `statusMin`, `statusMax` (of a text) | Count: 6, Sum: 12, Average: 2, Min: 1, Max: 4 | Conteggio, Somma, Media, Min, Max |
| `sidePanel` | Columns and filters | Colonne e filtri |
| `panelFilters` | Filters | Filtri |
| `panelNoFilter` | No filter | Nessun filtro |
| `panelRemoveFilter` (of a header) | Remove the filter of Hours | Rimuovi il filtro di Ore |

The rest is there: `chooserTitle`, `chooserReset`, `menuClearFilters`, `filteredRows`, `rowsLoaded`, `rowsSelected`. An app with texts of its own adds the new ones, as with #606.

## Alternatives

- **A panel inside the grid.** The grid is its own scroll container, and would have to change its layout, its width and `hideBelow`. Beside it, the app's layout does this, as for the paginator.
- **An input of the grid for a status bar.** The grid has many already, and an app that places the paginator and the bar in one line could not.
- **A filter form for every column, always open.** It repeats the filter row (#273), which is there for that, and needs a dialog's worth of fields for each column.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| The chooser changes when its list moves out | its specs stay as they are and must pass |
| Marking a large range slows the grid | D6, measured in the PR |
| The panel follows the grid's width, and works out the moves of every column | measured in the PR with 100 columns while the width changes |
| The dialog and the panel show the same list at once | the dialog is modal: the panel is out of reach, both read one state, and their ids differ (D9) |

## Checks

- Specs for the bar: each row of the table in D2, trees and pages; big integers, `Infinity`, blanks, dates, covered cells; the wait and what ends it; what is said with a bar and without.
- Specs for the panel: the parts, the keys, focus after each action, each change said once (the panel alone, with the dialog over it, with two panels), ids with both lists on the page, a grid not drawn.
- Specs for both: a grid that goes away, or is another.
- In Chromium: 360, 840 and 1280 px, light, dark, forced colours, 200 % font, right to left.
- By a person before release: a screen reader.

## Implementation Plan

1. **PR 1:** D1 to D7, demo under the grid of marked cells.
2. **PR 2:** D8 to D12, demo beside the grid of filters. Its first commit moves the list out of the dialog, with the specs passing before there is a panel. Closes the issue.

Each with `public-api.ts`, the API report, the README of the package and of each feature folder it touches, and the roadmap.
