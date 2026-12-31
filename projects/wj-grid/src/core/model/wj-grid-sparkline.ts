/** How a `wj-grid-sparkline` draws its numbers (#890). */
export type WjGridSparklineType = 'line' | 'area' | 'columns';

/** What `sparkline` of `WjGridTexts` says about a series; its numbers are already written. */
export interface WjGridSparklineSummary {
  /** How many numbers there are. */
  readonly count: number;
  /** How many places the series has: its numbers and its blanks. */
  readonly places: number;
  /** The first number. */
  readonly first: string;
  /** The last number. */
  readonly last: string;
  /** The lowest number. */
  readonly lowest: string;
  /** The highest number. */
  readonly highest: string;
}
