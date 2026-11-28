# tooltip

## Overview

`CellTooltip` (`cell-tooltip.ts`) shows the full text of a truncated cell or header. The text
appears when the pointer rests on it or when the cell takes focus. `CellTooltip` owns the
tooltip popover and its timers.

## Interface

- Built with `TooltipPort<T>` (`../../core/contracts/tooltip-port.ts`):
  - the host and the tooltip element;
  - the resolved columns;
  - whether a gesture suppresses the tooltip;
  - `MenuStatus.isOpen`, which is late-bound to the header menu;
  - `isRtl` and `ownCell`.
- Implements `TooltipCommands` (`../../core/contracts/tooltip-commands.ts`): `tooltipTarget`,
  `showTooltip(cell, source)` (`TooltipSource`: `focus` or `pointer`), `hideTooltip`, `hideIfOpen`.
- `onPointerOver`, `onPointerOut` and `onScroll` are called from the host listeners.

## Invariants

- A tooltip shows only for text that is truncated (`isTruncated`).
- A tooltip never shows while a gesture suppresses it (resize, move, column drag) or while the
  header menu is open.
- Pointer rest shows it after 500 ms. After the pointer leaves it stays for 300 ms, so the
  pointer can reach it.
- Focus shows it at once: `GridFocus.onFocusIn` calls `showTooltip` synchronously.
- On scroll, a tooltip opened by focus moves with its cell while the cell stays in view. Any
  other tooltip hides.
- Escape closes an open tooltip before the grid sees the key.

## Side Effects

- `showPopover` and `hidePopover` on the tooltip element. The tooltip is placed with
  `placeTooltip` (`../../core/logic/placement.ts`).
- While a tooltip is open, a capture `keydown` listener on the document takes Escape.
- `setTimeout` for the show and hide delays. The component's destroy hook hides the tooltip.

## Verification

- `cell-tooltip.spec.ts`
- The "truncated text" block of `../../grid/wj-grid-focus.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/features/tooltip/**/*.spec.ts'`
