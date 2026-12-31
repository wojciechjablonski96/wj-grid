/** The two numbers at the ends of a series, or of the scale it is drawn on. */
export interface NumberSpan {
  readonly low: number;
  readonly high: number;
}

/** Whether a place of a series has a number; else it is a blank (#890). */
export function isSeriesNumber(value: unknown): value is number {
  return Number.isFinite(value);
}

/** The lowest and the highest number; `null` without a number. */
export function spanOf(values: readonly unknown[]): NumberSpan | null {
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (isSeriesNumber(value)) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return low > high ? null : { low, high };
}
