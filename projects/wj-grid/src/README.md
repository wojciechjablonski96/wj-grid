# src

## Overview

The source of `@wojciechjablonski/grid`. `WjGrid` (`wj-grid.ts`) is the only component consumers
use: an OnPush, signal-based, virtualized WAI-ARIA data grid. It builds one `GridContext` and
hands it to feature classes (tooltip, resizing, move mode, mouse drag, header menu, column
chooser), each owning one interaction. Pure helpers hold the logic that can be tested without a
DOM (order, resize keys, navigation, sorting, virtual range, placement). `public-api.ts` is the
package entry point; everything it does not export is internal.

## Interface

Public (`public-api.ts`):

- `WjGrid<T>` (`wj-grid.ts`): selector `wj-grid`.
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
- `WjGridDensity`, `WjGridClass` (`wj-grid.ts`): the `density` values and the `rowClass` /
  `cellClass` return type.
- `WjGridApi<T>` (`wj-grid-api.ts`): `openColumnChooser()`.
- `WjGridColumn<T>`, `WjGridColumnType`, `WjGridAlign`, `WjGridPin`, `WjGridCellContext`
  (`wj-grid-column.ts`):
  the column definition (`id`, `header`, `field` / `value`, `type`, `format`, `cell`, `align`,
  `width` / `flex` / `minWidth` / `maxWidth`, `resizable`, `pinned`, `rowHeader`, `hideBelow`,
  `visible`, `hideable`, `sortable`, `compare`).
- Column presets (spread, grid-wide `map`) are an app pattern documented in the TSDoc of
  `WjGridColumn`, not package API.
- `WjGridIntl` (`wj-grid-intl.ts`): root service with computed `texts` and `locale`, and
  `use(set, overrides?)`.
- `WJ_GRID_EN`, `WJ_GRID_IT`, `WjGridTextSet`, `WjGridTexts`, `WjGridSortedKey`
  (`wj-grid-texts.ts`).
- `WjGridSortKey`, `WjGridSortDirection` (`wj-grid-sort.ts`).

Internal feature classes (each built with the `GridContext<T>` of `grid-context.ts`):

- `CellTooltip` (`cell-tooltip.ts`): the truncated-text popover.
- `ColumnResizing` (`column-resizing.ts`): handle drag, double-click fit, keyboard resize mode,
  width resets; `draft` signal.
- `MoveMode` (`move-mode.ts`): keyboard and click column move mode; `placeOf`, `confirmMove`.
- `ColumnDrag` (`column-drag.ts`): mouse drag of a header, inside its pin group; `columnDrag` and
  `dropLine` signals.
- `GridAnnouncer` (`grid-announcer.ts`): `announcement`, `announce`, `announceLater`, `cancel`.
- Header menu: [header-menu](./header-menu/README.md) (`HeaderMenuState`, `WjGridHeaderMenu`,
  `menuItems`).
- Column chooser: [column-chooser](./column-chooser/README.md) (`ColumnChooserState`,
  `WjGridColumnChooser`).

Internal pure helpers:

- `column-order.ts`: `effectiveOrder`, `move`, `shownStep`, `shownEdge`, `listStep`,
  `duplicateIds`, `applyMoveKey`, `dropTarget`, `edgeScrollStep`, `sameShown`,
  `EDGE_SCROLL_SPEED`; types `MoveTarget`, `MoveSide`, `MoveDirection`, `MoveEffect`,
  `MoveKeyResult`, `HeaderBounds`.
- `column-pinning.ts`: `chosenSides`, `pinGroups`, `pinLayout`, `samePinLayout`, `wouldPause`,
  `groupOf`, `PIN_SHARE`, `NO_PIN_LAYOUT`; types `PinSide`, `PinnedColumn`, `PinLayout`.
- `column-resize.ts`: `roundNearest`, `roundUp`, `clampWidth`, `pointerWidth`, `applyResizeKey`,
  `usableWidth`, `IGNORED`, and `measureFit` (reads the DOM); types `ResizeModeState`,
  `ResizeKey`, `ResizeEffect`, `ResizeKeyResult`.
- `gesture.ts`: `Gesture`, `Press`, `ColumnPress`, `IDLE`, `DRAG_THRESHOLD`.
- `grid-navigation.ts`: `nextCell`, `recoverFocus`, `pageRows`, `clamp`, `RESERVED`; types
  `GridMode`, `GridPosition`, `ActiveCell`, `GridDims`, `KeyMods`.
- `grid-tooltip.ts`: `isTruncated`, `placeTooltip`, `placeMenu`; types `Size`, `Box`.
- `grid-widgets.ts`: `parkWidgets`, `widgetsOf`, `unparkWidgets`, `reparkWidgets`.
- `resolve-column.ts`: `resolveColumn`, `WjGridResolvedColumn`, `WjGridBounds`,
  `DEFAULT_MIN_WIDTH`, `MAX_RESIZE_WIDTH`.
- `sort-rows.ts`: `sortColumn`, `sortRows`, `SortColumn`, `SortSpec`.
- `wj-grid-sort.ts` (internal part): `effectiveKeys`, `applySortAction`, `applySortCommand`,
  `WjGridSortCommand`.
- `to-date.ts`: `toDate`. `visible-range.ts`: `visibleRange`, `VisibleRange`.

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
- One gesture at a time (`Gesture` in `gesture.ts`): resize press, resize mode, move mode and move
  press never overlap; a pointer drag starts only past `DRAG_THRESHOLD` (4 px).
- Single Tab stop: one cell is tabbable (`active`, recovered after row or column changes by
  `recoverFocus`); widgets inside cells are parked out of the Tab order by `grid-widgets.ts`
  (original `tabindex` kept in `data-wj-grid-tabindex`, `inert` never used).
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
  columns next to their declared neighbours. Every function in `column-order.ts`,
  `grid-navigation.ts`, `sort-rows.ts`, `visible-range.ts`, `to-date.ts` and `resolve-column.ts`
  is pure.
- Widths are rem on a 1/16 rem grid, clamped to the column's `bounds` (`resolveColumn`: min
  `DEFAULT_MIN_WIDTH` 5 rem unless set, max `MAX_RESIZE_WIDTH` 100 rem unless set); a keyboard step
  is 0.5 rem, 4 rem with Shift.
- `sortRows` is stable, computes each key once per row, and puts empty values (`null`,
  `undefined`, `''`) last in both directions; a custom `compare` only sees non-empty values.
  `toDate` reads a `YYYY-MM-DD` string as a local date.
- Only header and menu sorts are announced; `aria-sort` is set on the primary key only.
- `visibleRange` renders the visible rows plus overscan (`OVERSCAN` 6 in `wj-grid.ts`) and keeps
  the active row rendered; a stale scroll position still fills the viewport.
- `GridAnnouncer.announce` appends a no-break space to repeat the same text; `announceLater`
  waits 300 ms and replaces any pending announcement.
- Nothing outside `public-api.ts` is part of the package's API.

## Side Effects

- `WjGrid` emits `apiReady` once after the first render, observes the host and header size
  (`ResizeObserver`), re-parks cell widgets when cells change (`MutationObserver`), and cleans
  up observers, listeners, timers and animation frames on destroy.
- It moves DOM focus to the active cell and scrolls it into view; it writes the polite live region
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

## Verification

- Run (from `client/`): `ng test wj-grid`
