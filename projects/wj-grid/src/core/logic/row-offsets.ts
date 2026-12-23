/**
 * Where rows sit when they may differ in height (#268, D11 and D12): pure functions over the top
 * of each row, in rem. Data positions: 0 is the top of the data, data row `i` (0-based) is data
 * position `i + 1`; `row-sections.ts` maps them to logical rows.
 *
 * The offsets serve any run of items laid out one after another: columns use them too (#267),
 * with each column's width as its height and its start as its top.
 */

import type { VisibleRange } from './visible-range';

/** Below this, two offsets in rem are equal: a sum of heights converted from pixels drifts. */
const EPSILON = 1e-6;

/** The top of each row, in rem. */
export interface RowOffsets {
  /** The number of rows. */
  readonly count: number;
  /** The top of row `index`; `offsetOf(count)` is the height of all the rows. */
  offsetOf(index: number): number;
}

/** Offsets kept as a running sum of heights, which a measure updates in part (D12). */
export interface RunningOffsets extends RowOffsets {
  /**
   * New offsets with the heights of some rows replaced, by index: the sum is computed again
   * from the lowest changed index only. These offsets do not change.
   */
  withHeights(changes: ReadonlyMap<number, number>): RunningOffsets;
}

/** The offsets of rows of the given heights: a running sum, one more entry than rows. */
export function runningOffsets(heights: readonly number[]): RunningOffsets {
  const kept = Float64Array.from(heights);
  const tops = new Float64Array(kept.length + 1);
  sumFrom(kept, tops, 0);
  return offsetsOf(kept, tops);
}

function offsetsOf(heights: Float64Array, tops: Float64Array): RunningOffsets {
  return {
    count: heights.length,
    offsetOf: (index) => tops[index],
    withHeights: (changes) => {
      const nextHeights = heights.slice();
      let lowest = heights.length;
      for (const [index, height] of changes) {
        nextHeights[index] = height;
        lowest = Math.min(lowest, index);
      }
      const nextTops = tops.slice();
      sumFrom(nextHeights, nextTops, lowest);
      return offsetsOf(nextHeights, nextTops);
    },
  };
}

/** Fills `tops` with the running sum of `heights` from index `start` on. */
function sumFrom(heights: Float64Array, tops: Float64Array, start: number): void {
  for (let index = start; index < heights.length; index++) {
    tops[index + 1] = tops[index] + heights[index];
  }
}

/** The offsets of `count` rows of one height, with no array. */
export function fixedOffsets(count: number, height: number): RowOffsets {
  return { count, offsetOf: (index) => index * height };
}

/** The last row whose top is at or above `top`, found by binary search; 0 without rows. */
export function rowAt(offsets: RowOffsets, top: number): number {
  let low = 0;
  let high = offsets.count - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (offsets.offsetOf(middle) <= top + EPSILON) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return Math.max(0, low);
}

/**
 * The window of rows to render for a scroll position: the rows in view plus `overscan` rows on
 * each side. For rows of one height, one row more than `visibleRange` when the viewport starts and
 * ends inside a row.
 */
export function offsetRange(
  offsets: RowOffsets,
  scrollTop: number,
  viewportSize: number,
  overscan: number,
): VisibleRange {
  const count = offsets.count;
  if (count <= 0) {
    return { first: 0, end: 0 };
  }
  // Never past the position where the last row sits at the bottom, so a stale scroll position
  // after the data shrank still fills the viewport.
  const lastPosition = Math.max(0, offsets.offsetOf(count) - viewportSize);
  const position = Math.min(Math.max(0, scrollTop), lastPosition);
  const top = rowAt(offsets, position);
  // From the position, not from the top row's start: a tall row may be mostly scrolled off (#543).
  const end = firstAtOrPast(offsets, top, position + viewportSize);
  return { first: Math.max(0, top - overscan), end: Math.min(count, end + overscan) };
}

/** The first row from `start` whose top is at or past `limit`, else the row count. */
export function firstAtOrPast(offsets: RowOffsets, start: number, limit: number): number {
  let low = start;
  let high = offsets.count;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (offsets.offsetOf(middle) >= limit - EPSILON) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}

/**
 * The data position a Page key lands on (D11): Page Down the last row whose top is within `page`
 * below the active row's, Page Up the first row whose top is within `page` above it, at least
 * one row away. Position 0, the header when no rows are pinned, counts as a row of
 * `headerRowHeight` above the first data row; Page Up stays on it, and stops on the first data
 * row from below.
 */
export function pageTarget(
  offsets: RowOffsets,
  row: number,
  direction: 1 | -1,
  page: number,
  headerRowHeight: number,
): number {
  const count = offsets.count;
  if (direction === -1) {
    return row === 0 ? 0 : pageUpTarget(offsets, row, page);
  }
  if (count === 0) {
    return 0;
  }
  const top = row === 0 ? -headerRowHeight : offsets.offsetOf(row - 1);
  const landing = top + page < 0 ? 0 : rowAt(offsets, top + page) + 1;
  return Math.min(count, Math.max(row + 1, landing));
}

/** Page Up from data position `row`: never above the first data row, at least one row up. */
function pageUpTarget(offsets: RowOffsets, row: number, page: number): number {
  const landing = firstAtOrPast(offsets, 0, offsets.offsetOf(row - 1) - page) + 1;
  return Math.max(1, Math.min(row - 1, landing));
}
