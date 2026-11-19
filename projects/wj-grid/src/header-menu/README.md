# header-menu

## Overview

The grid's internal per-column header menu. `menuItems` is a pure function that builds the
ordered item list from a column and a state snapshot; `HeaderMenuState` is the grid-side
controller that tracks the open menu and turns a chosen item into a grid command;
`WjGridHeaderMenu` is the presentational popover with the WAI-ARIA menu pattern, placement and
dismissal. Nothing here is exported from `../public-api.ts`; it is used by `../wj-grid.ts`
through `GridContext` (`../grid-context.ts`).

## Interface

- `menuItems<T>(column, state, texts)` (`menu-item.ts`): returns `MenuItem[]` (sort, then width,
  then column items); an empty array means no menu.
- `MenuItemId` (`menu-item.ts`): `'sort-asc' | 'sort-desc' | 'sort-add' | 'sort-remove' |
  'resize' | 'fit' | 'reset-width' | 'reset-all-widths' | 'move' | 'hide' | 'columns'`.
- `MenuItem` (`menu-item.ts`): `id`, `label`, `kind` (`'command' | 'radio'`), `checked?`,
  `disabled?`, `group` (`'sort' | 'width' | 'column'`).
- `MenuState<T>` (`menu-item.ts`): `columns`, `widths`, `sort` (by column id), `chooser`,
  `hideable`, `reorder`, `shownCount`.
- `HeaderMenuState<T>` (`header-menu-state.ts`): controller built with a `GridContext<T>`.
  - Signals: `menuColumn` (open column id or `null`); computed `menuItemsOf`, `menuCaption`
    (the sort sentence) and `menuLabel` (`menuLabel` text).
  - Methods: `hasMenu`, `columnHasMenu`, `canHide`, `openMenu(columnId)` (toggles),
    `closeMenu(focusHeader)`, `onMenuClosed(reason)`, `runMenuCommand(columnId, item)`,
    `menuAnchor(columnId)`, `onContextMenu(event)`.
- `WjGridHeaderMenu` (`wj-grid-header-menu.ts`): OnPush component, selector
  `wj-grid-header-menu`.
  - Inputs: `column`, `items`, `label`, `idPrefix`, `anchor` (`() => HTMLElement | null`), all
    required; `caption` (default `''`), `rtl` (default `false`).
  - Outputs: `choose` (`MenuItemId`), `closed` (`MenuCloseReason`).
- `MenuCloseReason` (`wj-grid-header-menu.ts`): `'escape' | 'tab' | 'outside' | 'dismiss'`.

## Invariants

- `menuItems` keeps the group order sort, width, column:
  - sort items only on a `sortable` column: the `sort-asc` and `sort-desc` radios (checked by the
    column's direction), then `sort-remove` if the column is a key, else `sort-add` if the sort
    has any key;
  - width items only on a `resizable` column: `resize`, `fit`, `reset-width` (disabled without
    an own `widths` entry), `reset-all-widths` (disabled unless some resizable column, hidden
    included, has an entry);
  - `move` only with `reorder` (disabled when `shownCount < 2`), `hide` only when `hideable`,
    `columns` only when `chooser`.
- `HeaderMenuState.columnHasMenu`: a column has a menu when it is sortable, resizable or
  `canHide`; the always-shown column also has one when the chooser is available. `canHide` is
  `hideable` and not the always-shown column, so being always shown only removes Hide column.
- `WjGrid` (`../wj-grid.ts`) closes the open menu (`closeMenu(true)`) when its column is no longer
  shown or `menuItemsOf` becomes empty; rows, sort, widths and language changes leave it open.
- `openMenu` on the open column closes it. It does nothing while a gesture is not idle, while
  the chooser is open, for a column not shown, or for a column with no items.
- `closeMenu` moves focus to the header only when `focusHeader` is true and focus is inside the
  menu; every close reason except `'outside'` asks for it.
- `runMenuCommand` closes the menu (focus back on the header) before the command runs, and runs
  nothing for a column no longer shown.
- `WjGridHeaderMenu` keys (Ctrl, Meta and IME composition ignored): Down/Up move through every
  item, disabled included, wrapping; Home/End go to the first/last; Enter/Space choose, not on
  key repeat; Escape and Alt+Up close (`'escape'`, propagation stopped); Tab closes (`'tab'`)
  and lets the browser move on.
- Disabled items (`aria-disabled="true"`, still focusable) never emit `choose`. Each time
  `column` changes, the first enabled item gets focus.
- A press outside the menu closes it (`'outside'`), except on the anchor's `.menu-glyph`, which
  toggles it itself; a scroll outside the menu or a window/visual-viewport resize closes it
  (`'dismiss'`).
- The menu is placed under the header, aligned to its start edge (RTL aware), or above it when
  there is more room there (`placeMenu`, 4 px gap); its `maxBlockSize` is capped to the room.

## Side Effects

- `HeaderMenuState.openMenu` writes `menuColumn`, hides the cell tooltip and makes the header
  cell the active cell.
- `closeMenu` focuses the header (`preventScroll`), or sets `grid.hasFocus` so a render effect
  focuses the active cell when the header is gone, before the menu is removed.
- `runMenuCommand` calls `grid.sortFromMenu`, `grid.resizing.enterResizeMode` / `fitColumn` /
  `resetWidth` / `resetAllWidths`, `grid.moving.enterMoveMode`, `grid.chooser.hideFromMenu` or
  `grid.chooser.openChooser`, which write the grid's `sort`, `widths`, `order` or `visibility`.
- `onContextMenu` calls `preventDefault` while a menu or the chooser is open.
- `WjGridHeaderMenu` calls `showPopover()` (`popover="manual"`, top layer), writes inline `top`,
  `left` and `maxBlockSize`, and moves focus between items (also on pointer hover).
- It adds document `pointerdown` and `scroll` listeners (capture), and window and
  `visualViewport` `resize` listeners, removed on destroy.

## Verification

- Run (from `client/`): `ng test wj-grid`
