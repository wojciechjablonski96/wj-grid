/** The items to render, rows or columns: indexes `first` up to, not including, `end`. */
export interface VisibleRange {
  readonly first: number;
  readonly end: number;
}

/**
 * The window of rows to render for a scroll position: the rows in view plus `overscan` rows on
 * each side, so a fast scroll does not show blanks. All sizes are in the same unit (pixels).
 */
export function visibleRange(
  scrollTop: number,
  viewportSize: number,
  rowSize: number,
  total: number,
  overscan: number,
): VisibleRange {
  if (total <= 0 || rowSize <= 0) {
    return { first: 0, end: 0 };
  }
  // Never past the point where the last row sits at the bottom, so a stale scroll position after
  // the data shrank still fills the viewport.
  const last = Math.max(0, total - Math.ceil(viewportSize / rowSize));
  const top = Math.min(Math.max(0, Math.floor(scrollTop / rowSize)), last, total - 1);
  return {
    first: Math.max(0, top - overscan),
    end: Math.min(total, top + Math.ceil(viewportSize / rowSize) + overscan),
  };
}
