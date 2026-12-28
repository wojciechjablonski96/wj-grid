# sorting

## Overview

`GridSorting` (`grid-sorting.ts`) sorts from a header and from the sort items of the header
menu, and gives the whole sort in words. It owns the `sort` model and is its only writer.
`RowModel` reads `sort` to order the rows. `sortMenuItems` (`sort-menu-items.ts`) builds the
sort items of a column's menu. `WjGridSortControl` (`wj-grid-sort-control.ts`, #606) is the public
`select` that sorts the cards, which have no header.

## Interface

- Built with the `sort` model and `SortingPort<T>` (`../../core/contracts/sorting-port.ts`):
  - the texts and the announcer;
  - the resolved columns, the sortable ids and `headerOf`;
  - the effective sort keys and the sort state, both from `RowModel`, and `maxSortKeys`;
  - `written`, called after the user sorts;
  - the active cell.
- `sortFromHeader(columnId, additive)`: from Enter or a click. `additive` is Shift.
- `sortFromMenu(columnId, command)`: from a sort item.
- `sortBy(key | null)`: from the sort control, one key only or none.
- `sortSentence()`: the whole sort in words.
- Implements `KeyHandler`: `onKey` takes Enter on a sortable header (Shift adds a key), when
  there is no Ctrl, Cmd or Alt and the key is not a repeat.
- Implements `MenuContributor`, the first in menu order: the caption with the sort in words, the
  Sort ascending and Sort descending radios, then Remove from sort for a key, or Add to sort when
  the sort has a key.

`WjGridSortControl` finds the grid's `SortControlPort` (`../../core/contracts/sort-control-port.ts`)
with `gridPortsOf`, from the grid its `for` input names, as the paginator does.

## Invariants

- The state tables are pure, in `../../core/model/wj-grid-sort.ts`. `applySortAction` handles a
  header sort, `applySortCommand` a menu item and `applySortChoice` the sort control.
- A header sort without Shift makes the column the only key, and reverses it when it was
  already sorted.
- A header sort with Shift appends the column ascending, turns ascending into descending in
  place, and removes a descending key.
- Keys of missing or non-sortable columns are kept after the effective ones, so a saved sort
  survives a column that comes back.
- A header sort announces at once. A menu sort announces after focus is back on the header. A
  checked radio changes nothing and announces nothing.
- The sort control holds no sort of its own: it shows the grid's effective keys. A sort by several
  keys, or by a column it does not offer, is a disabled option with the sort in words.
- The sort control shows only while the grid draws cards and a card shows a sortable column. Its
  `display: none` is inline, so no rule of the app shows it over a table. When it goes away with
  the focus, focus moves to the grid's active cell.
- `aria-sort` is set on the primary key only (`GridView`).

## Side Effects

- Writes `sort`, which reaches the consumer through two-way binding.
- Announces through `GridAnnouncer`.

## Verification

- `grid-sorting.spec.ts`, `sort-menu-items.spec.ts`
- `../../core/model/wj-grid-sort.spec.ts` and `../../core/logic/sort-rows.spec.ts`
- The DOM specs `../../grid/wj-grid-sorting.spec.ts` and `../../grid/sort-control.spec.ts`
- Run: `ng test wj-grid --include='**/features/sorting/**/*.spec.ts'`
