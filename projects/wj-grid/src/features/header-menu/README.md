# header-menu

## Overview

The grid's internal header menu, on a leaf header or a group cell (#449). The items come from the menu contributors
(`MenuContributor`, `../../core/contracts/menu-contributor.ts`): `GridSorting`, `GridFiltering`, `ColumnResizing`,
`ColumnPinning`, `MoveMode` and `ColumnChooserState`, each building its own group with a pure
builder next to it (`sort-menu-items.ts`, `filter-menu-items.ts`, `width-menu-items.ts`, `pin-menu-items.ts`,
`move-menu-items.ts`, `column-menu-items.ts`) and running its own items. `HeaderMenuState` is the
grid-side controller that tracks the open menu and hands a chosen item to its contributor;
`WjGridHeaderMenu` is the presentational popover with the WAI-ARIA menu pattern, placement and dismissal. Nothing here is
exported from `../../public-api.ts`; it is built by `../../grid/wj-grid.ts` with its
`HeaderMenuPort` (`../../core/contracts/header-menu-port.ts`).

## Interface

- `MenuItem` (`../../core/contracts/menu-contributor.ts`): `id` (a string the contributor
  reads back), `label`, `kind` (`'command' | 'radio' | 'caption'`), `checked?`, `disabled?`,
  `hint?` (a line under the label, read as the description), `group`
  (`'sort' | 'filter' | 'width' | 'pin' | 'column'`).
- `MenuContributor<T>` (same file): `offersItems(column)` (whether the column has a menu because
  of this contributor), `menuItems(column)`, `runMenuItem(columnId, id)`; for a group cell
  `offersGroupItems(fragment)`, `groupMenuItems(fragment)`, `runGroupMenuItem(fragment, id)`.
- `MenuFragment<T>` (same file): a group cell's `target` (`GroupTarget`), `header` and the shown
  `columns` it spans; built by `menuFragment(cell, resolved)` and
  `menuFragmentOf(key, plan, resolved)` (`menu-fragment.ts`).
- `HeaderTarget` (`../../core/logic/header-target.ts`): `{ kind: 'column', columnId }` or
  `{ kind: 'group', key, groupId, originColumnId }`, compared by `sameTarget`; `identityOf` gives
  the string the menu's `column` input takes.
- `HeaderMenuState<T>` (`header-menu-state.ts`): controller built with a `HeaderMenuPort<T>` and the
  contributor list, in menu order.
  - Signals: `menuTarget` (the open `HeaderTarget` or `null`); computed `menuItemsOf` (one item
    list per contributor), `menuColumnIds` (the columns the open menu acts on, which the column
    window keeps rendered, #267) and `menuLabel` (`menuLabel` or `groupMenuLabel` text).
  - Methods: `hasMenu(column)`, `hasGroupMenu(fragment)`, `canHide`, `openMenu(target)`
    (toggles), `openGroupMenu(key)` (the group glyph), `closeMenu()`, `close()`,
    `onMenuClosed(reason)`, `runMenuItem(target, choice)`, `menuAnchor(target)`,
    `onContextMenu(event)`, `onKey(event)` (a `KeyHandler` of the key router: the menu key on
    the active header or group cell opens its menu).
- `isMenuKey(event)` (`menu-key.ts`): Alt+ArrowDown, Shift+F10 or ContextMenu, with no other
  modifier.
- `WjGridHeaderMenu` (`wj-grid-header-menu.ts`): OnPush component, selector
  `wj-grid-header-menu`.
  - Inputs: `column` (the open target's identity), `contributions` (one `MenuItem` list per contributor), `label`,
    `idPrefix`, `anchor` (`() => HTMLElement | null`), all required; `rtl` (default `false`).
  - Outputs: `choose` (`MenuChoice`: `{ contributor, id }`), `closed` (`MenuCloseReason`).
- `MenuCloseReason` (`wj-grid-header-menu.ts`): `'escape' | 'tab' | 'outside' | 'dismiss'`.

## Invariants

- The contributor order keeps the group order sort, filter, width, pin, column:
  - sort items only on a `sortable` column: the `sort-caption` caption (the whole sort in words),
    the `sort-asc` and `sort-desc` radios (checked by the column's direction), then `sort-remove` if the column is a key, else `sort-add` if the sort
    has any key;
  - filter items: `filter-open` only on a `filterable` column, with its filter as the hint,
    `filter-remove` when it has one, `filter-clear` when another column has one (#273);
  - width items only on a `resizable` column: `resize`, `fit`, `reset-width` (disabled without
    an own `widths` entry), `reset-all-widths` (disabled unless some resizable column, hidden
    included, has an entry);
  - pin items only with `pinColumns`: the `pin-left` and `pin-right` radios, labelled
    physically (in RTL `pin-left` is the end side), the chosen side checked; an unchecked radio
    whose `canPin` side is false is disabled with the hint `pinNoSpace`; the checked radio of a
    `paused` side stays enabled with the hint `pinPaused`; then `unpin` when the side is not
    `none`;
  - `move` only with `reorderColumns` (disabled with one column shown), `hide` only when the
    column can be hidden, `columns` only when the chooser is available.
- A group cell's menu (#449): width items act on the fragment (Resize, Fit, `reset-widths`
  disabled while none of its resizable columns has an entry, Reset all widths) and only when it
  spans a resizable column; pin items with `pinColumns`, for every shown column of the group,
  all fragments included (D5): the side they all share is checked, none when they differ, and
  `unpin` is offered unless all are unpinned (D6); `move-group:<id>` (disabled while the group
  has no other legal place) only with `reorderColumns`; `hide-group` when a column of the group
  that the user can hide and its state does not hide is shown (#450, D7), then `columns` only when
  the chooser is available; no sort or Hide column items. `hasGroupMenu` is true when some contributor
  `offersGroupItems`, so pinning or moving alone gives a group cell a menu (D4).
- `HeaderMenuState.hasMenu`: a column has a menu when some contributor `offersItems`: it is
  sortable, filterable, resizable or `canHide`; the always-shown column also has one when the chooser is
  available. Pinning and moving never give a column a menu on their own; without one,
  `menuItemsOf` is empty. `canHide` is
  `hideable` and not the always-shown column, so being always shown only removes Hide column.
- `WjGrid` (`../../grid/wj-grid.ts`) closes the open menu (`closeMenu()`) when every list of
  `menuItemsOf` becomes empty, which a column no longer shown or a fragment gone from the header
  plan also gives (D10); rows, sort, widths and language changes leave it open.
- `openMenu` on the open target closes it. It does nothing while a gesture runs
  (`gestures.busy()`), while the chooser is open, for a column not shown or a fragment gone, or
  for a target with no items. It makes the header or the group cell the active cell.
- `closeMenu` moves focus to the header or group cell only when focus is inside the menu; `close` (the
  `MenuStatus` method) never moves it. Every close reason except `'outside'` uses `closeMenu`.
- `runMenuItem` closes the menu (focus back on the header or group cell) before the contributor
  runs the item, and runs nothing for a column no longer shown or a fragment gone. Move group
  from a group cell focuses the origin leaf header first, at once, so move mode starts there;
  Columns… gives the chooser the group cell to return focus to.
- Pin items: choosing the checked side writes nothing; otherwise `pinning` is written
  once with the column's entry (`'none'` for Unpin), the header stays the active cell and is
  revealed where it lands (`revealPending = 'nearest'`), and the change is announced with the
  physical side. `canPin` comes from `wouldPause` over the shown columns' pinned widths. On a
  group cell, `pinning` is written once with every shown column of the group (`pinMany`), the
  group cell over the origin column becomes the active cell, revealed, and the group texts
  (`groupPinnedLeft`, `groupPinnedRight`, `groupUnpinned`) are announced (D9).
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

- `HeaderMenuState.openMenu` writes `menuTarget`, hides the cell tooltip and makes the header
  or group cell the active cell.
- `closeMenu` focuses the header (`preventScroll`), or sets `grid.hasFocus` so a render effect
  focuses the active cell when the header is gone, before the menu is removed.
- `runMenuItem` calls the chosen contributor's `runMenuItem`, which writes the grid's `sort`,
  `widths`, `pinning`, `order` or `visibility` (Hide group in one write), enters resize or move
  mode, or opens the chooser;
  the pin items announce through `grid.announcer`.
- `onContextMenu` calls `preventDefault` while a menu or the chooser is open.
- `WjGridHeaderMenu` calls `showPopover()` (`popover="manual"`, top layer), writes inline `top`,
  `left` and `maxBlockSize`, and moves focus between items (also on pointer hover).
- It adds document `pointerdown` and `scroll` listeners (capture), and window and
  `visualViewport` `resize` listeners, removed on destroy.

## Verification

- Run (from `client/`): `ng test wj-grid`
