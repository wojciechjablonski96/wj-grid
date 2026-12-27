import type { WjGridTableCell } from '../model/wj-grid-table';

/** What a file writes in place of the text; an app may have put no real number or day there. */
export function usableValue({ value }: WjGridTableCell): number | bigint | Date | undefined {
  const isNumber = typeof value === 'bigint' || Number.isFinite(value);
  const isDay = value instanceof Date && !Number.isNaN(value.getTime());
  return isNumber || isDay ? value : undefined;
}
