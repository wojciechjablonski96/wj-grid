/**
 * Helpers of the tooltip that shows the full text of a cell or header cut off with an ellipsis
 * (docs/designs/wj-grid-258-aria-keyboard-texts.md, § 4).
 */

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Box {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** The text of `el` does not fit its box: CSS cut it with an ellipsis. One layout read. */
export function isTruncated(el: HTMLElement): boolean {
  return el.scrollWidth > el.clientWidth;
}

/**
 * Where the tooltip goes, in viewport pixels: below the anchor, aligned to its start edge; above
 * it when there is no room below and there is room above; always inside the viewport sideways.
 */
export function placeTooltip(
  anchor: Box,
  tip: Size,
  viewport: Size,
  gap: number,
  rtl = false,
): { top: number; left: number } {
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - tip.height;
  const top = below + tip.height > viewport.height && above >= 0 ? above : below;
  const start = rtl ? anchor.right - tip.width : anchor.left;
  const left = Math.min(Math.max(0, start), Math.max(0, viewport.width - tip.width));
  return { top, left };
}

/**
 * Where the header menu goes, in viewport pixels, and how tall it may be: below the anchor when
 * it fits there, else on the side with more room, shortened to that room so its last item is never
 * past the viewport edge (the menu scrolls inside itself). Sideways as `placeTooltip`.
 */
export function placeMenu(
  anchor: Box,
  menu: Size,
  viewport: Size,
  gap: number,
  rtl = false,
): { top: number; left: number; maxHeight: number } {
  const roomBelow = Math.max(0, viewport.height - anchor.bottom - 2 * gap);
  const roomAbove = Math.max(0, anchor.top - 2 * gap);
  const below = menu.height <= roomBelow || roomBelow >= roomAbove;
  const maxHeight = Math.min(menu.height, below ? roomBelow : roomAbove);
  const top = below ? anchor.bottom + gap : anchor.top - gap - maxHeight;
  const { left } = placeTooltip(anchor, menu, viewport, gap, rtl);
  return { top, left, maxHeight };
}
