import type { WjGridSortKey } from '@wojciechjablonski/grid';

import type { MeasureSizing } from './grid-measure';

/** The measurement functions the driver calls (docs/designs/wj-grid-271-performance-benchmark.md). */
export interface BenchApi {
  /** Resets the page and shows a fresh data set; resolves at the settled end point, never timed. */
  load(rows: number, columns: number, sizing: MeasureSizing): Promise<void>;
  /** One first-paint sample (D4): ms from the write to the settled end point. */
  firstPaint(): Promise<number>;
  /** One sort sample (D4): ms from the write to the settled end point. */
  sort(key: WjGridSortKey, accented?: boolean): Promise<number>;
  /** The untimed start of a scroll sample (D4): reset, settle, `gc()`, one rAF and message. */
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
