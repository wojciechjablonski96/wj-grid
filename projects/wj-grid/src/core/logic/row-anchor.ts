/**
 * The row a measure keeps in place (#268, D8 and D13): pure functions over where rows sit, in rem
 * and in body coordinates, where 0 is the top of the first row. The body in view runs from
 * `scrollTop`, negative above the first row, for `page` rem: the height of the box that scrolls,
 * less the blocks that stick above and below the data rows.
 */

/** Below this, two offsets in rem are equal: a sum of heights converted from pixels drifts. */
const EPSILON = 1e-6;

/** Where rows sit, as the anchor reads it. */
export interface AnchorPlacement {
  /** The top of row `index`; `offsetOf(index + 1)` is its bottom. */
  offsetOf(index: number): number;
  /** The height of row `index` without its open detail, which may be taller than the view (#287). */
  heightOf(index: number): number;
  /** The row at height `top`. */
  indexAt(top: number): number;
}

/** The row kept in place, as it sat before a measure. */
export interface RowAnchor {
  readonly index: number;
  /** Its top before the measure. */
  readonly top: number;
  /** The active row, in view but for its detail: it stays all in view where it fits (D13). */
  readonly whole: boolean;
}

/**
 * The row a measure keeps in place (D8): the active row while any part of it is in view, else
 * the row at the top of the body. `active` is the active row's index, negative when no data row
 * is active.
 */
export function anchorOf(
  placement: AnchorPlacement,
  scrollTop: number,
  page: number,
  active: number,
): RowAnchor {
  if (active >= 0) {
    const top = placement.offsetOf(active);
    const bottom = placement.offsetOf(active + 1);
    if (bottom > scrollTop + EPSILON && top < scrollTop + page - EPSILON) {
      const rowBottom = top + placement.heightOf(active);
      const whole = top >= scrollTop - EPSILON && rowBottom <= scrollTop + page + EPSILON;
      return { index: active, top, whole };
    }
  }
  const index = placement.indexAt(scrollTop);
  return { index, top: placement.offsetOf(index), whole: false };
}

/**
 * The scroll position after a measure: moved by as much as the anchor moved, so it stays where
 * it was in view. The active row that was all in view shows its bottom too, but never its top
 * under the header (D13). Negative above the first row, where a top block that does not stick is
 * in view (#605).
 */
export function scrollAfter(
  placement: AnchorPlacement,
  anchor: RowAnchor,
  scrollTop: number,
  page: number,
): number {
  const top = placement.offsetOf(anchor.index);
  let next = scrollTop + top - anchor.top;
  if (anchor.whole) {
    const bottom = top + placement.heightOf(anchor.index);
    next = Math.min(Math.max(next, bottom - page), top);
  }
  return next;
}
