# tooltip

## Overview

`CellTooltip` (`cell-tooltip.ts`) shows the full text of a truncated cell or header, and a
header's description (#451). The text appears when the pointer rests on it or when the cell
takes focus. `CellTooltip` owns the
tooltip popover and its timers.

## Interface

- Built with `TooltipPort<T>` (`../../core/contracts/tooltip-port.ts`):
  - the host and the tooltip element;
  - the resolved columns;
  - whether a gesture suppresses the tooltip;
  - `MenuStatus.isOpen`, which is late-bound to the header menu;
  - `isRtl` and `ownFocusTarget`;
  - `headerText`, late-bound to `GridView.tooltipTextOf`: a header's text and description.
- Implements `TooltipCommands` (`../../core/contracts/tooltip-commands.ts`): `tooltipTarget`,
  `showTooltip(cell, source)` (`TooltipSource`: `focus` or `pointer`), `isOpenElsewhere(cell)`,
  `hideTooltip`, `hideIfOpen`.
- `hideOf(cell)`: closes the tooltip of that cell only, for a filter cell whose value was corrected.
- `onPointerOver`, `onPointerOut` and `onScroll` are called from the host listeners, `onRender` after each render.

## Invariants

- A tooltip shows for text that is truncated (`isTruncated`), for a header with a `shortHeader` (#296),
  or for a header or group header with a description.
- A header's tooltip text comes from the model (`headerText`), never from the DOM: the
  description, the full header when it is cut off or stands behind a `shortHeader`, or both on two
  lines, header first. A data cell's comes from its text.
- On a cell of the filter row only while its value cannot be read, with the message (#273, D13).
- On a data cell with an error (#280), from its `data-wj-grid-problem`, also with a template; under the text when that is
  cut off. Never on a cell that is edited.
- On a cell with a `wj-grid-sparkline` (#890): its words, from the `aria-label` of the first one that has them, in the
  place of the text, before the error and the note.
- On a data cell with a note (#892), from its `data-wj-grid-note`, also with a template: after the text that is cut off
  and the error, with its line breaks, and cut after six lines by `features/notes/wj-grid-notes.scss`.
- Never on a card (`data-wj-grid-card`, #328): its text wraps. But for a group that cannot be selected as its rows are not
  all here (#785): the reason, from its `data-wj-grid-problem`, on the card or on the cell of the checkbox.
- One popover: at most one tooltip at a time.
- A tooltip never shows while a gesture suppresses it (resize, move, column drag) or while the
  header menu is open.
- Pointer rest shows it after 500 ms. After the pointer leaves it stays for 300 ms, so the
  pointer can reach it.
- Focus shows it at once: `GridFocus.onFocusIn` calls `showTooltip` synchronously.
- On scroll, of the grid or of any box around it (a grid that grows with its rows scrolls with
  the page, #268), a tooltip opened by focus moves with its cell while the cell stays in view.
  Any other tooltip hides.
- After each render (`onRender`) a tooltip opened by focus moves with its cell too: rows that come, go or
  change height above it may move it without a scroll (#991).
- Escape closes an open tooltip before the grid sees the key.

## Side Effects

- `showPopover` and `hidePopover` on the tooltip element. The tooltip is placed with
  `placeTooltip` (`../../core/logic/placement.ts`).
- While a tooltip is open, a capture `keydown` listener on the document takes Escape, and a
  capture, passive `scroll` listener on the document sees the boxes around the grid scroll.
- `setTimeout` for the show and hide delays. The component's destroy hook hides the tooltip.

## Verification

- `cell-tooltip.spec.ts`; with a note `../../grid/cell-notes-tooltip.spec.ts`, with a small chart
  `../../grid/cell-sparkline.spec.ts`
- The "truncated text" block of `../../grid/wj-grid-focus.spec.ts`
- Run: `ng test wj-grid --include='**/features/tooltip/**/*.spec.ts'`
