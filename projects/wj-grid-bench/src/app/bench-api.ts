import type { WjGridLayout, WjGridSortKey } from '@wojciechjablonski/grid-angular';

import type { MeasureSizing } from './grid-measure';

/** The measurement functions the driver calls (docs/designs/wj-grid-271-performance-benchmark.md). */
export interface BenchApi {
  /**
   * Resets the page and shows a fresh data set, as a table unless `layout` says cards (#328);
   * resolves at the settled end point, never timed.
   */
  load(rows: number, columns: number, sizing: MeasureSizing, layout?: WjGridLayout): Promise<void>;
  /** One first-paint sample (D4): ms from the write to the settled end point. */
  firstPaint(): Promise<number>;
  /** One sort sample (D4): ms from the write to the settled end point. */
  sort(key: WjGridSortKey, accented?: boolean): Promise<number>;
  /** One switch sample (#328), halfway down the rows: ms from the write to the settled end point. */
  switchLayout(to: WjGridLayout): Promise<number>;
  /**
   * One sample of the first word of a quick filter (#294): ms from the write to the settled end
   * point, with none of the texts read before. The word has to leave rows out.
   */
  quickFilter(word: string): Promise<number>;
  /**
   * One sample of a pivot (#888), 12 values with four totals each: ms from the choice to the settled
   * end point.
   */
  pivot(): Promise<number>;
  /**
   * The untimed start of a scroll sample (D4): reset, settle, `gc()`, one rAF and message. Cards
   * lose their measured heights, so the scroll measures them again (#328).
   */
  prepareScroll(): Promise<void>;
  /** The timed part of a scroll sample (D4) along `axis`; call it right after `prepareScroll`. */
  scroll(axis: 'block' | 'inline', steps: number): Promise<ScrollCost>;
}

/** What one scroll sample cost. */
export interface ScrollCost {
  readonly elapsedMs: number;
  readonly steps: number;
  readonly blockingMs: number;
  readonly longestFrameMs: number;
  readonly longFrameCount: number;
}

declare global {
  interface Window {
    wjGridBench?: BenchApi;
  }
}
