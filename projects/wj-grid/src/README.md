# src

## Overview

The source of `@wojciechjablonski/grid`. `WjGrid` (`grid/wj-grid.ts`) is the only component
consumers use: an OnPush, signal-based, virtualized WAI-ARIA data grid. It builds its owners in
dependency order and hands each feature class (tooltip, focus, sorting, resizing, move mode, mouse
drag, pinning, header menu, column chooser) its own port, a narrow interface in `core/contracts/`;
each feature owns one interaction. Pure helpers hold the logic that can be tested without a DOM
(order, resize keys, navigation, sorting, virtual range, placement). `public-api.ts` is the package
entry point; everything it does not export is internal.

The files sit in three layers, each with what it may import: [core](./core/README.md) (types,
texts, pure logic), [features](./features/README.md) (one folder per interaction) and
[grid](./grid/README.md) (the component and its DOM specs).

## Interface

Public (`public-api.ts`):

- `WjGrid<T>` (`grid/wj-grid.ts`): selector `wj-grid`.
  - Inputs: `columns` and `rows` (required; `rows` is an array or a `Signal`), `rowId`, `density`
    (`WjGridDensity`, default `'comfortable'`), `striped`, `loading`, `error`, `reorderColumns`,
    `pinColumns`, `rowClass` and `cellClass` (`WjGridClass`), `ariaLabel`, `ariaLabelledby`.
  - Models: `sort` (`WjGridSortKey[]`, default `[]`), `widths` (rem by column id, `{}`), `order`
    (column ids, `[]`), `visibility` (by column id, `{}`), `pinning` (`WjGridPin` by column id,
    `{}`, read only with `pinColumns`).
  - Output: `apiReady` (`WjGridApi<T>`).
  - Content slots (`ng-content`, by attribute): `[wjGridError]`, `[wjGridLoading]`,
    `[wjGridEmpty]`: `error` shows the first even with rows; without rows, `loading` shows the
    second, else the third.
- `WjGridDensity`, `WjGridClass` (`grid/wj-grid.ts`): the `density` values and the `rowClass` /
  `cellClass` return type.
- `WjGridApi<T>` (`core/model/wj-grid-api.ts`): `openColumnChooser()`.
- `WjGridColumn<T>`, `WjGridColumnType`, `WjGridAlign`, `WjGridPin`, `WjGridCellContext`
  (`core/model/wj-grid-column.ts`):
  the column definition (`id`, `header`, `field` / `value`, `type`, `format`, `cell`, `align`,
  `width` / `flex` / `minWidth` / `maxWidth`, `resizable`, `pinned`, `rowHeader`, `hideBelow`,
  `visible`, `hideable`, `sortable`, `compare`).
- Column presets (spread, grid-wide `map`) are an app pattern documented in the TSDoc of
  `WjGridColumn`, not package API.
- `WjGridIntl` (`core/i18n/wj-grid-intl.ts`): root service with computed `texts` and `locale`, and
  `use(set, overrides?)`.
- `WJ_GRID_EN`, `WJ_GRID_IT`, `WjGridTextSet`, `WjGridTexts`, `WjGridSortedKey`
  (`core/i18n/wj-grid-texts.ts`).
- `WjGridSortKey`, `WjGridSortDirection` (`core/model/wj-grid-sort.ts`).

Internal feature classes (each built with its port from `core/contracts/`, e.g. `FocusPort<T>`
for `GridFocus`; no port holds a `WritableSignal`, `grid/ports.spec.ts`):

- `GridFocus` (`features/focus/grid-focus.ts`): the active cell and DOM focus, the only writer
  of both; `active` (read only), `activate`, `reclaim`, `holds`, `openCellAt`, `closeCell`,
  `sync`, `onFocusIn`, `onFocusOut`, `onInteractionKey`, `onKey`, `observeWidgets`.
- `CellTooltip` (`features/tooltip/cell-tooltip.ts`): the truncated-text popover.
- `ColumnResizing` (`features/resizing/column-resizing.ts`): handle drag, double-click fit, keyboard
  resize mode, width resets; a `GestureOwner`. Its press is `Press`
  (`features/resizing/press.ts`).
- `MoveMode` (`features/reordering/move-mode.ts`): keyboard and click column move mode; `placeOf`,
  `confirmMove`; a `GestureOwner`.
- `ColumnDrag` (`features/reordering/column-drag.ts`): mouse drag of a header, inside its pin group;
  `columnDrag` and `dropLine` signals; a `GestureOwner`. Its press is `ColumnPress`
  (`features/reordering/column-press.ts`).
- `GestureList` (`grid/gestures.ts`): the three gesture owners; `register`, `current`, `busy`,
  `tooltipSuppressed`, `endGesture`. `ClickGate` (`grid/click-gate.ts`): `press`,
  `swallowNext`, `clear`, `consume`.
- `KeyRouter` (`grid/key-router.ts`): `route`, the keyboard contract below.
- `ColumnModel` (`grid/column-model.ts`): the columns as shown (`resolved`, `layout`,
  `pinLayout`, `displayOrder`…), the width draft and the move preview; the only writer of
  `order`, `visibility`, `pinning` and `widths` (`move`, `setVisible`, `pin`, `resize`,
  `resetWidth`, `resetAllWidths`, `resetColumns`).
- `RowModel` (`grid/row-model.ts`): the rows as shown (`items`, `keys`), the effective sort
  keys, `sortState`, `secondaryKeys` and the rendered `range`.
- `GridSorting` (`features/sorting/grid-sorting.ts`): the only writer of `sort`;
  `sortFromHeader`, `sortFromMenu`, `sortSentence`, `onKey` (Enter on a sortable header), and the
  sort items of the header menu.
- `GridView` (`grid/grid-view.ts`): what the template renders besides the models (`rendered`,
  `headers`, `anyMenu`, `headerHeight`) and `pageRows`, the `ViewMetrics` of `GridFocus`.
- `LateBound` (`grid/late-bound.ts`): a holder bound once in the constructor, for the two values
  built after their readers (`MenuStatus`, `ViewMetrics`); reading it before `bind` throws in dev
  mode.
- `warnInDevMode` (`grid/dev-warnings.ts`): the dev-mode warnings about corrected inputs.
- `GridAnnouncer` (`core/services/grid-announcer.ts`): `announcement`, `announce`, `announceLater`,
  `cancel`.
- Header menu: [header-menu](./features/header-menu/README.md) (`HeaderMenuState`,
  `WjGridHeaderMenu`); its items come from the `MenuContributor`s
  (`core/contracts/menu-contributor.ts`).
- `ColumnPinning` (`features/pinning/column-pinning.ts`): the pin items of the header menu.
- Column chooser: [column-chooser](./features/column-chooser/README.md) (`ColumnChooserState`,
  `WjGridColumnChooser`).

Internal pure helpers:

- `core/logic/column-order.ts`: `effectiveOrder`, `move`, `shownStep`, `shownEdge`, `listStep`,
  `duplicateIds`, `applyMoveKey`, `dropTarget`, `edgeScrollStep`, `sameShown`,
  `EDGE_SCROLL_SPEED`; types `MoveTarget`, `MoveSide`, `MoveDirection`, `MoveEffect`,
  `MoveKeyResult`, `HeaderBounds`.
- `core/logic/pin-layout.ts`: `chosenSides`, `pinGroups`, `pinLayout`, `samePinLayout`,
  `wouldPause`, `groupOf`, `PIN_SHARE`, `NO_PIN_LAYOUT`; types `PinSide`, `PinnedColumn`,
  `PinLayout`.
- `core/logic/resize-width.ts`: `roundNearest`, `roundUp`, `clampWidth`, `pointerWidth`,
  `applyResizeKey`, `usableWidth`, `IGNORED`, and `measureFit` (reads the DOM); types
  `ResizeModeState`, `ResizeKey`, `ResizeEffect`, `ResizeKeyResult`.
- `core/contracts/gesture-owner.ts`: `GestureOwner`, `GestureOwnerBase`, `DRAG_THRESHOLD`.
- `core/contracts/key-handler.ts`: `KeyHandler`, `KeyOutcome`.
- `core/logic/grid-navigation.ts`: `nextCell`, `recoverFocus`, `pageRows`, `RESERVED`; types
  `GridMode`, `GridPosition`, `ActiveCell`, `GridDims`, `KeyMods`.
- `core/logic/placement.ts`: `isTruncated`, `placeTooltip`, `placeMenu`; types `Size`, `Box`.
- `core/logic/grid-widgets.ts`: `parkWidgets`, `widgetsOf`, `unparkWidgets`, `reparkWidgets`.
- `core/logic/resolve-column.ts`: `resolveColumn`, `WjGridResolvedColumn`, `WjGridBounds`,
  `DEFAULT_MIN_WIDTH`, `MAX_RESIZE_WIDTH`.
- `core/logic/sort-rows.ts`: `sortColumn`, `sortRows`, `SortColumn`, `SortSpec`.
- `core/model/wj-grid-sort.ts` (internal part): `effectiveKeys`, `applySortAction`,
  `applySortCommand`, `WjGridSortCommand`.
- `core/logic/clamp.ts`: `clamp`.
- `core/logic/to-date.ts`: `toDate`. `core/logic/visible-range.ts`: `visibleRange`, `VisibleRange`.

## Invariants

- The grid never writes `order`, `visibility` or `pinning` on its own: only user actions (move,
  drag, chooser, Hide column, the pin items) do, through `MoveMode`, `ColumnDrag`,
  `ColumnChooserState` and `HeaderMenuState`. `widths`
  is written only when a resize ends with a width different from the original
  (`ColumnResizing.commit` / `fitColumn`), never during a drag (`draft`).
- Pinning (#263): the display order is `pinGroups` of the order (start, unpinned and unknown,
  end), so DOM order is visual order and `aria-colindex` follows it; `order` stays one list.
  Moves (keys, click, chooser, mouse drag) stay inside the column's pin group (`groupOf`). A drag
  of a stuck column measures its group in visible-box coordinates and never scrolls the grid; a
  drag of a scrolling column scrolls from the inner edges of the stuck areas, and its drop line
  stays out of them. A stuck column has a fixed width (`pinnedWidth`); when the stuck
  widths pass `PIN_SHARE` of the grid the end side pauses, then the start side, without writing
  `pinning`. Reset columns clears `pinning` with `order` and `visibility`. With `pinColumns`, the
  header menu's Pin left, Pin right and Unpin write `pinning` once per choice; a pin that would
  pause its side is disabled.
- One gesture at a time: each owner (`ColumnResizing`, `ColumnDrag`, `MoveMode`) keeps its own
  mode, and none starts while `GestureList.busy()`, so resize press, resize mode, move mode and
  move press never overlap (dev mode warns if two are active); a pointer drag starts only past
  `DRAG_THRESHOLD` (4 px).
- Single Tab stop: one cell is tabbable (`GridFocus.active`, recovered after row or column
  changes by `recoverFocus`; only `GridFocus` writes it); widgets inside cells are parked out of the Tab order by
  `core/logic/grid-widgets.ts` (original `tabindex` kept in `data-wj-grid-tabindex`, `inert` never
  used).
- `nextCell`: logical row 0 is the header; arrows clamp and never wrap, Left/Right swap in RTL;
  Alt+key is left to the content; PageUp never goes from a data row to the header.
- The always-shown column (`alwaysShown`: the first `rowHeader` column, else the first declared
  column) is never hidden; `hideBelow` hides a column below a grid width, then `visibility`
  applies.
- `WjGridCellContext.column` and the `cellClass` column argument are the effective column;
  identity with the declared column is not guaranteed. `WjGridResolvedColumn.source` is internal
  and not covered.
- In dev mode `WjGrid` warns (`console.warn`), each problem once, when:
  - the grid has no accessible name (neither `ariaLabel` nor `ariaLabelledby`);
  - the always-shown column sets `hideBelow`, which is ignored;
  - row keys repeat (set a unique `rowId`);
  - a resizable column's `maxWidth` is below its minimum (the maximum is raised);
  - a `widths` entry is not a positive number (ignored) or lies outside the column's bounds
    (clamped);
  - `order` repeats an id (the first wins);
  - a column has `visible: false` but the user cannot hide it (it is shown).
- `effectiveOrder` keeps saved ids (deduplicated, unknown ids in place) and slots missing declared
  columns next to their declared neighbours. Every function in `core/logic/column-order.ts`,
  `core/logic/grid-navigation.ts`, `core/logic/sort-rows.ts`, `core/logic/visible-range.ts`,
  `core/logic/to-date.ts` and `core/logic/resolve-column.ts` is pure.
- Widths are rem on a 1/16 rem grid, clamped to the column's `bounds` (`resolveColumn`: min
  `DEFAULT_MIN_WIDTH` 5 rem unless set, max `MAX_RESIZE_WIDTH` 100 rem unless set); a keyboard step
  is 0.5 rem, 4 rem with Shift.
- `sortRows` is stable, computes each key once per row, and puts empty values (`null`,
  `undefined`, `''`) last in both directions; a custom `compare` only sees non-empty values.
  `toDate` reads a `YYYY-MM-DD` string as a local date.
- Only header and menu sorts are announced; `aria-sort` is set on the primary key only.
- `visibleRange` renders the visible rows plus overscan (`OVERSCAN` 6 in `grid/row-model.ts`) and
  keeps the active row rendered; a stale scroll position still fills the viewport.
- `GridAnnouncer.announce` appends a no-break space to repeat the same text; `announceLater`
  waits 300 ms and replaces any pending announcement.
- Nothing outside `public-api.ts` is part of the package's API.

## Side Effects

- `WjGrid` emits `apiReady` once after the first render, observes the host and header size
  (`ResizeObserver`), and cleans up observers, listeners, timers and animation frames on destroy.
- `GridFocus` re-parks cell widgets when cells change (`MutationObserver`, from the first render
  to destroy), and, from the component's `afterRenderEffect`, moves DOM focus to the active cell
  and scrolls it into view.
- `WjGrid` writes the polite live region
  (`aria-live="polite"`, `aria-atomic`) from `GridAnnouncer.announcement`; the error, loading and
  empty slot sits in a second polite region, so a state change is read too.
- Feature classes add pointer listeners with pointer capture during a gesture, use
  `requestAnimationFrame` for drag frames and edge auto-scroll (`host.scrollLeft`), and
  `setTimeout` for the tooltip (500 ms show, 300 ms hide) and delayed announcements.
- `CellTooltip` shows and hides a popover (`showPopover` / `hidePopover`) and adds a capture
  `keydown` listener so Escape closes it first.
- `measureFit`, `isTruncated` and the feature classes read layout (`getBoundingClientRect`,
  `scrollWidth`, `clientWidth`, `getComputedStyle`, `Range`).
- Writes to the `sort`, `widths`, `order`, `visibility` and `pinning` models reach the consumer
  through two-way binding.

## Keyboard contract

`WjGrid.onKeydown` (host `keydown`) hands each key to `KeyRouter.route` (`grid/key-router.ts`),
which takes it in the levels below, top to bottom; the first level that applies ends it. The
guards, the widget target and the order are the router's; each row below is the `onKey` of the
handler named in brackets: a running gesture (`gestures.current()`) and interaction mode take
every key, then `HeaderMenuState`, `ColumnResizing`, `GridSorting` and `GridFocus` are asked
in turn until one returns `'stop'`. The router never calls `preventDefault()`. Before it, out of band: `CellTooltip`'s capture listener on the
document takes Escape while a tooltip is open, and `WjGridHeaderMenu` and `WjGridColumnChooser`
handle the keys inside their own popovers. The refactor of #402
(`docs/designs/wj-grid-402-internal-architecture.md`) keeps this table; the specs marked
"characterization (#403)" pin each row's `preventDefault()`.

| Level                                           | Guard                                                                                                                   | Effect                                                                                                                                                                                                                                                   | `preventDefault()`                                                                                  |
| :---------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| guards                                          | no active cell, target not one of this grid's cells (a nested grid's cell is not), `defaultPrevented`, or `isComposing` | none                                                                                                                                                                                                                                                     | no                                                                                                  |
| resize press (`ColumnResizing`)                 | a pointer is down on a resize handle                                                                                    | Escape releases the press; after a drag it also restores the width and announces the cancel. Every other key waits                                                                                                                                       | every key                                                                                           |
| column press (`ColumnDrag`)                     | a mouse is down on a header (`ColumnDrag`)                                                                              | Escape ends the press, or cancels its drag with an announcement; either way the click that follows does not sort. Every other key waits                                                                                                                  | every key                                                                                           |
| resize mode (`ColumnResizing`)                  | `ColumnResizing.resizeMode`                                                                                             | `onResizeKey`, through `applyResizeKey`: arrows step, Home goes to the minimum, End fits, Delete or Backspace reset, Enter confirms, Escape cancels, Tab confirms; `IGNORED` keys, Shift+F10 and modified arrows do nothing. Exclusive, whatever the key | as `applyResizeKey` says: every key but Tab, Alt+Enter and the keys it passes on (letters, for one) |
| move mode (`MoveMode`)                          | `MoveMode.moveMode`                                                                                                     | `onMoveKey`, through `applyMoveKey`: arrows step, Home/End go to the group's edge, Enter confirms, Escape cancels, Tab confirms; `IGNORED` keys (Space among them), Shift+F10 and modified keys do nothing. Exclusive, whatever the key                  | as `applyMoveKey` says: every key but Tab, Alt+Enter and the keys it passes on                      |
| interaction mode (`GridFocus.onInteractionKey`) | the active cell is open                                                                                                 | from the open cell only (a key from another cell is ignored): Tab and Shift+Tab cycle the cell's widgets, wrapping; Escape or F2 close the cell and focus it. Every other key is the content's                                                           | Tab when the cell has widgets, Escape, F2                                                           |
| widget target                                   | navigation mode, the target is inside the cell, not the cell                                                            | none: the key stays with the widget                                                                                                                                                                                                                      | no                                                                                                  |
| menu key (`HeaderMenuState`)                    | a header with a menu, and Alt+ArrowDown, Shift+F10 or ContextMenu                                                       | opens the header menu (not on a repeat)                                                                                                                                                                                                                  | yes                                                                                                 |
| Ctrl/Cmd+Enter (`ColumnResizing`)               | a resizable header, no Alt or Shift, not a repeat                                                                       | enters resize mode, announced at once                                                                                                                                                                                                                    | yes                                                                                                 |
| Enter (`GridSorting`)                           | a sortable header, no Ctrl, Cmd or Alt                                                                                  | sorts from the active cell (Shift adds a key; not on a repeat)                                                                                                                                                                                           | yes                                                                                                 |
| Enter or F2 (`GridFocus`)                       | no modifier                                                                                                             | opens the active cell (from `active`, which may be ahead of DOM focus) and focuses its first widget; a cell without widgets ignores the key                                                                                                              | only when the cell has widgets                                                                      |
| `nextCell` returns `null`                       | a key `nextCell` does not take (Tab, letters, Alt+key)                                                                  | none                                                                                                                                                                                                                                                     | no                                                                                                  |
| `nextCell` returns `RESERVED`                   | a key the grid reserves without moving                                                                                  | none; the active cell stays                                                                                                                                                                                                                              | yes                                                                                                 |
| a move                                          | an arrow, Home/End, Ctrl+Home/End, PageUp/PageDown; from the active cell, header only when there are no rows            | moves the active cell and reveals it (Ctrl+Home to the top)                                                                                                                                                                                              | yes                                                                                                 |

## Verification

- Run (from `client/`): `ng test wj-grid`
