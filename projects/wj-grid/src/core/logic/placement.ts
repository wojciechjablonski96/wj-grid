/**
 * Helpers of the tooltip that shows the full text of a cell or header cut off with an ellipsis.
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

/** The nearest box inside `area`: empty, at its edge, when `box` is out of it. */
export function boxInside(box: Box, area: Box): Box {
  const inside = (value: number, min: number, max: number): number =>
    Math.min(Math.max(value, min), max);
  return {
    top: inside(box.top, area.top, area.bottom),
    bottom: inside(box.bottom, area.top, area.bottom),
    left: inside(box.left, area.left, area.right),
    right: inside(box.right, area.left, area.right),
  };
}

/**
 * The text of `element` does not fit its box: CSS cut it with an ellipsis. An inline element has no
 * box of its own, and cuts nothing; a box squeezed to nothing cuts all its text.
 */
export function isTruncated(element: HTMLElement): boolean {
  const { clientWidth, scrollWidth } = element;
  if (clientWidth === 0 && getComputedStyle(element).display === 'inline') {
    return false;
  }
  return scrollWidth > clientWidth || isTextWider(element);
}

/**
 * Firefox leaves out of `scrollWidth` what is cut at the start of the box, as a Hebrew text in a
 * page that reads left to right: the text itself is measured (#789, D4).
 */
function isTextWider(element: HTMLElement): boolean {
  const { paddingLeft, paddingRight } = getComputedStyle(element);
  const room =
    element.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
  // A box without width does not tell the scale.
  const scale = element.getBoundingClientRect().width / element.offsetWidth || 1;
  // Widths in a layout are rounded to the pixel, those of a text are not.
  return ownTextWidth(element) / scale > Math.max(0, room) + 1;
}

/** The width in the viewport of the text right inside `element`, without that of its children. */
function ownTextWidth(element: HTMLElement): number {
  const range = document.createRange();
  const boxes = [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => {
      range.selectNodeContents(node);
      return range.getBoundingClientRect();
    })
    // Spaces that are not drawn have an empty box, at the corner of the viewport.
    .filter((box) => box.width > 0);
  const left = Math.min(...boxes.map((box) => box.left));
  const right = Math.max(...boxes.map((box) => box.right));
  return boxes.length > 0 ? right - left : 0;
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
