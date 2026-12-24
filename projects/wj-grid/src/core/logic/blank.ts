/** Whether a value is empty: judged on the value, before any format. */
export function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

/** Whether a value is a number the grid can order: `NaN` is not. */
export function isOrderedNumber(value: unknown): value is number | bigint {
  return typeof value === 'bigint' || (typeof value === 'number' && !Number.isNaN(value));
}
