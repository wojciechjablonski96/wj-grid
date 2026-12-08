/**
 * Which scrolling columns a data row renders for a sideways scroll position (#267, D3): pure
 * functions over column widths in rem, on the offsets rows use (`row-offsets.ts`).
 */

import { clamp } from './clamp';
import { firstAtOrPast, rowAt, runningOffsets } from './row-offsets';
import type { VisibleRange } from './visible-range';

/** What `columnRange` needs: the shown columns' widths and where the band is. */
export interface ColumnRangeInput {
  /** `solvedWidths`, rem, by position among the shown columns. */
  readonly widths: readonly number[];
  /** How many shown columns stick at the start. */
  readonly stuckStart: number;
  /** How many shown columns stick at the end. */
  readonly stuckEnd: number;
  /** Distance scrolled from the start, rem (D7). */
  readonly scroll: number;
  /** Content width less the stuck widths, rem. */
  readonly band: number;
  /** Distance rendered past each side of the band, rem. */
  readonly overscan: number;
}

/**
 * The scrolling columns to render, as positions among all shown columns (D3): those that meet
 * the band widened by `overscan` on each side. Stuck columns are never in the range.
 */
export function columnRange(input: ColumnRangeInput): VisibleRange {
  const { widths, stuckStart, stuckEnd, band, overscan } = input;
  const offsets = runningOffsets(widths.slice(stuckStart, widths.length - stuckEnd));
  if (band <= 0 || offsets.count === 0) {
    return { first: stuckStart, end: stuckStart };
  }
  const total = offsets.offsetOf(offsets.count);
  const scroll = clamp(input.scroll, 0, Math.max(0, total - band));
  const first = rowAt(offsets, Math.max(0, scroll - overscan));
  const end = firstAtOrPast(offsets, first, scroll + band + overscan);
  return { first: stuckStart + first, end: stuckStart + end };
}
