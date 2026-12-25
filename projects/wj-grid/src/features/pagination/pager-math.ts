import type { RowRange } from '../../core/contracts/pager-port';
import type { WjGridPaginatorMode } from '../../core/model/wj-grid-paginator-mode';

/** The page size used when the app's is not a whole number of at least 1 (#269). */
export const DEFAULT_PAGE_SIZE = 25;

/** `floor(size)` when that is finite and at least 1, else {@link DEFAULT_PAGE_SIZE}. */
export function effectivePageSize(size: number): number {
  const whole = Math.floor(size);
  return isPageSize(whole) ? whole : DEFAULT_PAGE_SIZE;
}

/** Whether a whole number is a page size: `NaN` and `Infinity` are not. */
export function isPageSize(whole: number): boolean {
  return Number.isFinite(whole) && whole >= 1;
}

/** `max(1, ceil(rowCount / size))`: an empty list still has one page. */
export function pageCount(rowCount: number, size: number): number {
  return Math.max(1, Math.ceil(rowCount / size));
}

/** The page to ask a server for, whose last page is not known: whole, from 0. */
export function requestedPage(index: number): number {
  return Number.isFinite(index) ? Math.max(Math.floor(index), 0) : 0;
}

/** The requested index, floored and clamped to the pages there are (D5); `NaN` counts as 0. */
export function shownPageIndex(requested: number, count: number): number {
  const whole = Math.floor(requested);
  return Number.isNaN(whole) ? 0 : Math.min(Math.max(whole, 0), count - 1);
}

/**
 * The rows shown, cut at the row count: page `index` of `size` rows,
 * `[index × size, (index + 1) × size)`, or in `load-more` mode its first `index + 1` batches,
 * `[0, (index + 1) × size)`.
 */
export function pageRange(
  mode: WjGridPaginatorMode,
  index: number,
  size: number,
  rowCount: number,
): RowRange {
  const end = Math.min((index + 1) * size, rowCount);
  return mode === 'pages' ? { start: Math.min(index * size, rowCount), end } : { start: 0, end };
}

/** The rows the next batch adds in `load-more` mode: `min(size, rowCount − end)`. */
export function nextBatch(end: number, size: number, rowCount: number): number {
  return Math.min(size, rowCount - end);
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
    if (isPageSize(whole)) sizes.add(whole);
  }
  return [...sizes].sort((a, b) => a - b);
}
