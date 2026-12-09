import type { RowRange } from '../../core/contracts/pager-port';

/** The page size used when the app's is not a whole number of at least 1 (#269). */
export const DEFAULT_PAGE_SIZE = 25;

/** `floor(size)` when that is at least 1, else {@link DEFAULT_PAGE_SIZE}; `NaN` too. */
export function effectivePageSize(size: number): number {
  const whole = Math.floor(size);
  return whole >= 1 ? whole : DEFAULT_PAGE_SIZE;
}

/** `max(1, ceil(rowCount / size))`: an empty list still has one page. */
export function pageCount(rowCount: number, size: number): number {
  return Math.max(1, Math.ceil(rowCount / size));
}

/** The requested index, floored and clamped to the pages there are (D5); `NaN` counts as 0. */
export function shownPageIndex(requested: number, count: number): number {
  const whole = Math.floor(requested);
  return Number.isNaN(whole) ? 0 : Math.min(Math.max(whole, 0), count - 1);
}

/** Page `index` of `size` rows, cut at the row count: `[index × size, (index + 1) × size)`. */
export function pageRange(index: number, size: number, rowCount: number): RowRange {
  const start = Math.min(index * size, rowCount);
  return { start, end: Math.min(start + size, rowCount) };
}

/** The page that holds the row at `start` after a size change (D11). */
export function pageIndexAfterSizeChange(start: number, newSize: number): number {
  return Math.floor(start / newSize);
}

/** The sizes a `select` offers: whole, at least 1, without duplicates, with `size`, sorted. */
export function offeredPageSizes(options: readonly number[], size: number): number[] {
  const sizes = new Set([size]);
  for (const option of options) {
    const whole = Math.floor(option);
    if (whole >= 1) sizes.add(whole);
  }
  return [...sizes].sort((a, b) => a - b);
}
