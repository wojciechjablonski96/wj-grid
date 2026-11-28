# header-menu

## Overview

The grid's internal per-column header menu. The items come from the menu contributors
(`MenuContributor`, `../../core/contracts/menu-contributor.ts`): `GridSorting`, `ColumnResizing`,
`ColumnPinning`, `MoveMode` and `ColumnChooserState`, each building its own group with a pure
builder next to it (`sort-menu-items.ts`, `width-menu-items.ts`, `pin-menu-items.ts`,
`move-menu-items.ts`, `column-menu-items.ts`) and running its own items. `HeaderMenuState` is the
grid-side controller that tracks the open menu and hands a chosen item to its contributor;
`WjGridHeaderMenu` is the presentational popover with the WAI-ARIA menu pattern, placement and dismissal. Nothing here is
exported from `../../public-api.ts`; it is built by `../../grid/wj-grid.ts` with its
`HeaderMenuPort` (`../../core/contracts/header-menu-port.ts`).

## Interface

- `MenuItem` (`../../core/contracts/menu-contributor.ts`): `id` (a string the contributor
  reads back), `label`, `kind` (`'command' | 'radio' | 'caption'`), `checked?`, `disabled?`,
  `hint?` (a line under the label, read as the description), `group`
  (`'sort' | 'width' | 'pin' | 'column'`).
- `MenuContributor<T>` (same file): `offersItems(column)` (whether the column has a menu because
  of this contributor), `menuItems(column)`, `runMenuItem(columnId, id)`.
- `HeaderMenuState<T>` (`header-menu-state.ts`): controller built with a `HeaderMenuPort<T>` and the
  contributor list, in menu order.
  - Signals: `menuColumn` (open column id or `null`); computed `menuItemsOf` (one item list per
    contributor) and `menuLabel` (`menuLabel` text).
  - Methods: `hasMenu(column)`, `canHide`, `openMenu(columnId)` (toggles),
    `closeMenu(focusHeader)`, `onMenuClosed(reason)`, `runMenuItem(columnId, choice)`,
    `menuAnchor(columnId)`, `onContextMenu(event)`, `onKey(event)` (a `KeyHandler` of the key
    router: the menu key on the active header opens its menu).
- `isMenuKey(event)` (`menu-key.ts`): Alt+ArrowDown, Shift+F10 or ContextMenu, with no other
  modifier.
- `WjGridHeaderMenu` (`wj-grid-header-menu.ts`): OnPush component, selector
  `wj-grid-header-menu`.
  - Inputs: `column`, `contributions` (one `MenuItem` list per contributor), `label`,
    `idPrefix`, `anchor` (`() => HTMLElement | null`), all required; `rtl` (default `false`).
  - Outputs: `choose` (`MenuChoice`: `{ contributor, id }`), `closed` (`MenuCloseReason`).
- `MenuCloseReason` (`wj-grid-header-menu.ts`): `'escape' | 'tab' | 'outside' | 'dismiss'`.

## Invariants

- The contributor order keeps the group order sort, width, pin, column:
  - sort items only on a `sortable` column: the `sort-caption` caption (the whole sort in words,
    D14), the `sort-asc` and `sort-desc` radios (checked by the column's direction), then `sort-remove` if the column is a key, else `sort-add` if the sort
    has any key;
  - width items only on a `resizable` column: `resize`, `fit`, `reset-width` (disabled without
    an own `widths` entry), `reset-all-widths` (disabled unless some resizable column, hidden
    included, has an entry);
  - pin items only with `pinColumns` (#263 D7, D8): the `pin-left` and `pin-right` radios, labelled
    physically (in RTL `pin-left` is the end side), the chosen side checked; an unchecked radio
    whose `canPin` side is false is disabled with the hint `pinNoSpace`; the checked radio of a
    `paused` side stays enabled with the hint `pinPaused`; then `unpin` when the side is not
    `none`;
  - `move` only with `reorderColumns` (disabled with one column shown), `hide` only when the
    column can be hidden, `columns` only when the chooser is available.
- `HeaderMenuState.hasMenu`: a column has a menu when some contributor `offersItems`: it is
  sortable, resizable or `canHide`; the always-shown column also has one when the chooser is
  available. Pinning and moving never give a column a menu on their own; without one,
  `menuItemsOf` is empty. `canHide` is
  `hideable` and not the always-shown column, so being always shown only removes Hide column.
- `WjGrid` (`../../grid/wj-grid.ts`) closes the open menu (`closeMenu(true)`) when its column is no
  longer shown or every list of `menuItemsOf` becomes empty; rows, sort, widths and language changes leave it
  open.
- `openMenu` on the open column closes it. It does nothing while a gesture runs (`gestures.busy()`), while
  the chooser is open, for a column not shown, or for a column with no items.
- `closeMenu` moves focus to the header only when `focusHeader` is true and focus is inside the
  menu; every close reason except `'outside'` asks for it.
- `runMenuItem` closes the menu (focus back on the header) before the contributor runs the item,
  and runs nothing for a column no longer shown.
- Pin items (#263 D14): choosing the checked side writes nothing; otherwise `pinning` is written
  once with the column's entry (`'none'` for Unpin), the header stays the active cell and is
  revealed where it lands (`revealPending = 'nearest'`), and the change is announced with the
  physical side. `canPin` comes from `wouldPause` over the shown columns' pinned widths.
- An item with a `hint` is named by its label (`aria-labelledby`) and described by its hint
  (`aria-describedby`); the radios of a contributor with a caption are also described by it.
- A caption is text, not an item: no role, not focusable, skipped by the keys and never chosen.
  Item ids are `<idPrefix>-<contributor index>-<item id>`.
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
- `runMenuItem` calls the chosen contributor's `runMenuItem`, which writes the grid's `sort`,
  `widths`, `pinning`, `order` or `visibility`, enters resize or move mode, or opens the chooser;
  the pin items announce through `grid.announcer`.
- `onContextMenu` calls `preventDefault` while a menu or the chooser is open.
- `WjGridHeaderMenu` calls `showPopover()` (`popover="manual"`, top layer), writes inline `top`,
  `left` and `maxBlockSize`, and moves focus between items (also on pointer hover).
- It adds document `pointerdown` and `scroll` listeners (capture), and window and
  `visualViewport` `resize` listeners, removed on destroy.

## Verification

- Run (from `client/`): `ng test wj-grid`
