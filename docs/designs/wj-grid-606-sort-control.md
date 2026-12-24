# wj-grid #606: a ready-made sort control for the card layout

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-23
- **Issue:** [#606](https://github.com/wojciechjablonski96/rota/issues/606)
- **Builds on:** [#328 card layout](./wj-grid-328-card-layout.md) (D7),
  [#269 pagination](./wj-grid-269-pagination.md) (a sibling bound with `for`),
  [#260 sorting](./wj-grid-260-sorting.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

A grid drawn as cards has no header, so its user cannot change the sort. Today each app must
build a control: list the sortable columns, word the directions, handle a sort by several keys,
and show it only while `layout()` is `'cards'`. The demonstration page needs about 40 lines for it.

`WjGridSortControl` is that control, ready to place:

```html
<wj-grid-sort-control [for]="grid" />
<wj-grid #grid [cardBelow]="40" [columns]="columns" [rows]="rows()" [(sort)]="sort" />
```

## Goals

- Placing one element gives the user of the cards every sort by one column, by keyboard, touch and
  screen reader, in the grid's language.
- It works on the grid's own `sort` model: the headers of the table, a saved state and the app see
  the same sort.

## Non-Goals

- Making a sort by several keys: a phone user picks one. A sort by several keys made elsewhere is
  shown, and kept until the user picks another.
- Sorting a table: its headers do it.
- Letting the app draw the control: an app that wants its own binds `sort`, as today.

## Decisions

- **D1. A component the app places,** `wj-grid-sort-control` (class `WjGridSortControl`), as the paginator (#269):
  input `for`, a template reference to the grid. The grid keeps no toolbar. More than one per grid
  is harmless, as it holds no state.
- **D2. One native `select`,** labelled "Sort by". Each sortable column gives two options, "Name,
  ascending" and "Name, descending"; the first option is "Not sorted". One choice sets both column
  and direction, a phone shows its own large picker, and the closed control says the whole sort. A
  select of columns with a direction button needs two controls and a state with no column.
- **D3. Which columns:** the sortable ones among `ColumnModel.cardColumns`, in display order: what
  the cards show, also a column that only `hideBelow` hides. A column that the user hid is not
  offered, as in the table it has no header to click.
- **D4. A sort that is not in the list,** by several keys or by a column not offered, is one more
  option, selected and disabled, with the grid's sentence (`GridSorting.sortSentence`): "Sorted by
  Name, ascending, then by Age, descending". It leaves the list when the sort does.
- **D5. What a choice does.** `GridSorting.sortBy(key | null)`, new, makes `key` the only effective
  key, or removes them all. Keys of columns that do not exist or do not sort are kept after it, as
  `applySortAction` does. Then, as after a header click: `stateChange` is emitted, a bound
  paginator goes to its first page, and the new sort is announced once in the grid's live region
  (#328, D7). Focus stays on the select.
- **D6. When it shows.** Only while the grid is drawn as cards and at least one column is offered,
  whatever the grid's state (loading, empty, error), so it does not come and go as data load.
  Otherwise its host has an inline `display: none`, so it takes no gap in the app's layout, and no
  `display` rule of the app brings it back over a table: the library's own styles sit in a layer
  that any app rule beats. What shows with the cards must not change the grid's width (#328, D2).
  - When it goes away with the focus on it, as on a rotation back to the table, focus moves to the
    grid's active cell instead of getting lost. The select stays in the DOM, as removing it would
    lose focus at once. The move runs in an `afterRenderEffect` of the control, when the table is
    drawn, if the select is still the active element. It goes to `focusTarget()`, else to the header
    cell of the active column, as `GridFocus.sync` does, and scrolls nothing. So an active row out of
    view stays there, as when the grid itself holds focus on a switch.
- **D7. The port.** `SortControlPort` (`core/contracts/sort-control-port.ts`): `isShown`, `columns`
  (id and header of each column offered), `sortKeys`, `sortSentence`, `sortBy`, `focusGrid`,
  `intl`. `GridSortControl` (`grid/grid-sort-control.ts`), a small class as `GridPager`, implements
  it. A second registry would copy `pager-registry.ts`, so the registry becomes
  `core/services/grid-ports.ts`: one `WeakMap` from a grid to its `GridPorts`, `{ pager, sort }`,
  registered once by the grid.
  - In the control the port is a `computed` over `for`, read only by the template, the host
    binding and effects. Nothing is bound, so there is no `ngOnChanges`, which could run before a
    grid later in the template has its inputs. An `effect` warns, in development, of a `for` that is
    not a grid; the control is then hidden.
- **D8. Texts.** Two new ones in `WjGridTexts`, English and Italian: `sortBy` ("Sort by", "Ordina
  per") and `sortOption(header, direction)` ("Name, ascending"). `notSorted`, `sortAscending` and
  `sortDescending` exist.
- **D9. Look.** The styles of the paginator's select, moved to a mixin in `core/styles` that both
  use: 2.5 rem high, 3 rem (48 px) for a coarse pointer, theme tokens, forced colours. The label
  sits before the select and wraps above it; the select is never wider than its container.

## Alternatives

- **Inside the grid,** above the cards. No element to place, but it is the toolbar that #328 (D7)
  and #269 kept out, and it leaves the app no say on where it goes.
- **Custom menu buttons** instead of a `select`. They can be styled freely, but need their own
  keyboard and focus code, and lose the phone's picker.
- **A row of chips,** one per column, that toggles the direction. Quick with three columns, too
  wide on a phone with eight.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| On Windows the arrow keys change a closed `select`, so each press sorts | as the paginator's size; a sort of the largest list stays within the budget of #271 |
| A screen reader says the choice twice: the select's value and the announcement | the announcement is the grid's own sentence, as after a header click; checked by a person with #328's screen reader check |

## Implementation Plan

One PR, test first.

| File | Change |
| :--- | :--- |
| `features/sorting/wj-grid-sort-control.{ts,html,scss}` | new component |
| `features/sorting/grid-sorting.ts`, `core/model/wj-grid-sort.ts` | `sortBy`, and `applySortChoice`, its pure part |
| `core/contracts/sort-control-port.ts`, `core/services/grid-ports.ts` | D7; `pager-registry.ts` goes |
| `grid/grid-sort-control.ts`, `grid/grid-pager.ts`, `grid/wj-grid.ts` | the port; one registration; the TSDoc of the class and of `sort` |
| `features/focus/grid-focus.ts` | `focusActiveCell`, D6 |
| `core/i18n/wj-grid-texts.ts`, `core/styles/_select.scss`, `theme/material.scss` | D8, D9 |
| `features/pagination/wj-grid-paginator.{ts,scss}` | the registry, the mixin |
| `public-api.ts`, `etc/wj-grid.api.md`, the READMEs, `docs/analysis/10-wj-grid.md`, #328 (D7) | the new component; an app with a text set of its own adds the two texts |
| `client/projects/rota/src/app/dev/patterns/cards-demo`, its texts and README | uses it in place of its own select |

Specs: the pure function (kept keys, none); `GridSorting.sortBy` (one announcement, `written`); the
component on a real grid: the options and their order, a hidden and a `hideBelow` column, a choice
sorts and shows page 1, a sort from outside shows, several keys, texts in Italian, a changed
`for`, `for` that is no grid (dev warning), hidden in a table, also under an
app's `display` rule, focus on a switch back to the table, also in the error state, no overflow at 320 px and at 200 % text; the demonstration. The 48 px for a coarse pointer are checked in the demonstration
with a touch screen emulated.
