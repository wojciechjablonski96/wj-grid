# menu

## Overview

The grid's menus: on a leaf header or a group cell (#265, #449), and on a data cell (#278,
`docs/designs/wj-grid-278-context-menu.md`). One component draws both. A header's items come from the menu contributors
(`MenuContributor`, `../../core/contracts/menu-contributor.ts`): `GridSorting`, `GridFiltering`, `RowGrouping`, `ColumnResizing`,
`ColumnPinning`, `MoveMode`, `ColumnChooserState` and, for those of the app, `AppHeaderItems`, each building its own group with a pure
builder next to it (`sort-menu-items.ts`, `filter-menu-items.ts`, `width-menu-items.ts`, `pin-menu-items.ts`,
`move-menu-items.ts`, `column-menu-items.ts`) and running its own items. `HeaderMenuState` is the
grid-side controller that tracks the open menu and hands a chosen item to its contributor;
`WjGridMenu` is the presentational popover with the WAI-ARIA menu pattern, placement and dismissal. Nothing here is
exported from `../../public-api.ts`; it is built by `../../grid/wj-grid.ts` with its
`HeaderMenuPort` (`../../core/contracts/header-menu-port.ts`).

## Interface

- `MenuItem` (`../../core/contracts/menu-contributor.ts`): `id` (a string the contributor
  reads back), `label`, `kind` (`'command' | 'radio' | 'caption'`), `checked?`, `disabled?`,
  `icon?` (a name of the grid's set) or `iconUrl?` (the address of the app's SVG, #856),
  `hint?` (a line under the label, read as the description), `group`
  (`'sort' | 'filter' | 'rows' | 'width' | 'pin' | 'column' | 'app' | 'cells'`), `startsGroup?` (a line before it, within its group).
- `MenuContributor<T>` (same file): `offersItems(column)` (whether the column has a menu because
  of this contributor), `menuItems(column)`, `runMenuItem(columnId, id)`; for a group cell
  `offersGroupItems(fragment)`, `groupMenuItems(fragment)`, `runGroupMenuItem(fragment, id)`.
- `MenuFragment<T>` (same file): a group cell's `target` (`GroupTarget`), `header` and the shown
  `columns` it spans; built by `menuFragment(cell, resolved)` and
  `menuFragmentOf(key, plan, resolved)` (`menu-fragment.ts`).
- `HeaderTarget` (`../../core/logic/header-target.ts`): `{ kind: 'column', columnId }` or
  `{ kind: 'group', key, groupId, originColumnId }`, compared by `sameTarget`; `identityOf` gives
  the string the menu's `target` input takes.
- `HeaderMenuState<T>` (`header-menu-state.ts`): controller built with a `HeaderMenuPort<T>` and the
  contributor list, in menu order.
  - Signals: `menuTarget` (the open `HeaderTarget` or `null`); computed `openColumnId` and
    `openGroupKey` (whose glyph stays pressed), `menuItemsOf` (one item
    list per contributor), `menuColumnIds` (the columns the open menu acts on, which the column
    window keeps rendered, #267) and `menuLabel` (`menuLabel` or `groupMenuLabel` text).
  - Methods: `hasMenu(column)`, `hasGroupMenu(fragment)`, `canHide`, `openMenu(target)`
    (toggles), `openGroupMenu(key)` (the group glyph), `closeMenu()`, `close()`,
    `onMenuClosed(reason)`, `runMenuItem(target, choice)`, `menuAnchor(target)`,
    `menuIdentity` (another one per opening), `openAt(cell, point)` (for `MenuPress`), `onKey(event)` (a `KeyHandler` of the key router: the menu key on
    the active header or group cell opens its menu).
- `CellMenuState<T>` (`cell-menu-state.ts`): the menu of a data cell, built with a `CellMenuPort<T>`. `open()` holds the row key,
  the column and the items, taken once; `openAt(cell, point)` (on the number of a row the menu is that of the whole row, #883; without `cellMenu` a cell has only the items of its note, #892), `onKey`, `closeMenu()`, `runMenuItem(choice)`; `isStale()` tells an
  effect of the grid to close it.
- `MenuPress` (`menu-press.ts`): `onContextMenu(event)` and the finger held 500 ms, whichever comes first; `onPointerDown` and
  `onKeydown` tell it what came before.
- `appMenuItems(items)`, `AppHeaderItems<T>` (`app-menu-items.ts`): the app's items (`WjGridMenuItem`), the label as `id` and its `icon` as `iconUrl`.
- `isContextMenuKey(event)` (`menu-key.ts`): Shift+F10 or ContextMenu; Alt+ArrowDown is the header's only.
- `isMenuKey(event)` (`menu-key.ts`): Alt+ArrowDown, Shift+F10 or ContextMenu, with no other
  modifier.
- `WjGridMenu` (`wj-grid-menu.ts`): OnPush component, selector
  `wj-grid-menu`.
  - Inputs: `target` (the open target's identity), `contributions` (one `MenuItem` list per contributor), `label`,
    `idPrefix`, `anchor` (`() => MenuAnchor | null`: the box to be placed at, and the `toggle` whose presses it leaves alone), all required; `rtl` (default `false`).
  - Outputs: `choose` (`MenuChoice`: `{ contributor, id }`), `closed` (`MenuCloseReason`).
- `MenuCloseReason` (`wj-grid-menu.ts`): `'escape' | 'tab' | 'outside' | 'dismiss'`.

## Invariants

- The contributor order keeps the group order sort, filter, rows, width, pin, column, app:
  - sort items only on a `sortable` column: the `sort-caption` caption (the whole sort in words),
    the `sort-asc` and `sort-desc` radios (checked by the column's direction), then `sort-remove` if the column is a key, else `sort-add` if the sort
    has any key;
  - filter items: `filter-open` only on a `filterable` column, with its filter as the hint,
    `filter-remove` when it has one, `filter-clear` when another column has one (#273);
  - row group items as [row-grouping](../row-grouping/README.md) says (#285);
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
  available. So has a column in a group with `reorderColumns`, for its Move group items (#447, D7), and those
  `RowGrouping` offers items to (#285). Pin items and Move column alone never give one; without one,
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
- The icons are decoration: an item is named by its label alone. When an item of the menu has an icon, every
  item keeps the room for one, so the labels line up; when none has, there is no room. The check mark is at the end (#856, D8).
- The app's icon is a mask in the colour of the text; its address cannot get out of `url("…")` (#856, D7).
- A caption is text, not an item: no role, not focusable, skipped by the keys and never chosen.
  Item ids are `<idPrefix>-<contributor index>-<item id>`.
- `WjGridMenu` keys (Ctrl, Meta and IME composition ignored): Down/Up move through every
  item, disabled included, wrapping; Home/End go to the first/last; Enter/Space choose, not on
  key repeat; Escape and Alt+Up close (`'escape'`, propagation stopped); Tab closes (`'tab'`)
  and lets the browser move on.
- Disabled items (`aria-disabled="true"`, still focusable) never emit `choose`. Each time
  `target` changes, the first enabled item gets focus, else the first one, and marked text is dropped.
- When the item with the focus goes while the menu is open, the focus goes to the first enabled item, so the keys still
  reach the menu (#746); a focus the app moved elsewhere is left there.
- A press outside the menu closes it (`'outside'`), except on the anchor's `toggle` (the glyph), which
  toggles it itself; a scroll outside the menu or a new width of the window or visual viewport closes it
  (`'dismiss'`). A new height only, as from the on-screen keyboard, places it again.
- The menu of a cell gives focus back on a press outside too, at `pointerdown`, so Shift+press marks from that cell. It closes when
  its row key, its column or the range it was opened on is gone, and with the switch to cards; new row objects leave it.
- `MenuPress` leaves the browser its menu on widgets of a cell, on text marked before the press and where nothing opens. It cancels
  every `contextmenu` while a menu or a dialog of the grid is open.
- The menu is placed under the header, aligned to its start edge (RTL aware), or above it when
  there is more room there (`placeMenu`, 4 px gap); its `maxBlockSize` is capped to the room.

## Side Effects

- `HeaderMenuState.openMenu` writes `menuTarget`, hides the cell tooltip and makes the header
  or group cell the active cell.
- `closeMenu` focuses the header (`preventScroll`), or sets `grid.hasFocus` so a render effect
  focuses the active cell when the header is gone, before the menu is removed.
- `runMenuItem` calls the chosen contributor's `runMenuItem`, which writes the grid's `sort`,
  `filters`, `groupBy`, `widths`, `pinning`, `order` or `visibility` (Hide group in one write), enters resize or move
  mode, or opens the chooser;
  the pin items announce through `grid.announcer`.
- `MenuPress` cancels the `touchmove`s and the `touchend` of the finger that opened a menu, and swallows its click; it listens on the
  document only while a finger is down.
- `WjGridMenu` calls `showPopover()` (`popover="manual"`, top layer), writes inline `top`,
  `left` and `maxBlockSize`, and moves focus between items (also when the pointer moves over one; a pointer that rests moves nothing, #789).
- It adds document `pointerdown` and `scroll` listeners (capture), and window and
  `visualViewport` `resize` listeners, removed on destroy.

## Verification

- Run: `ng test wj-grid`
