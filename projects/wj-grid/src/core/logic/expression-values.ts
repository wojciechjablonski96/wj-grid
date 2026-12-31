import { isBlank, isOrderedNumber } from './blank';
import { toDate } from './to-date';
import { dayOf } from './value-key';

/** What a part of an expression gives: the `type` of a column. */
export type ExpressionKind = 'number' | 'text' | 'date' | 'boolean';

/** The value of a part; a date is its day, as `yyyy-mm-dd`, and `null` is the only blank. */
export type ExpressionValue = number | string | boolean | null;

const MS_IN_DAY = 86_400_000;
const LAST_YEAR = 9999;

/**
 * Reads the cells of a column as the sort does: a value that is not of the kind of the column is
 * blank. A text is the one shown, but whether it is blank is told by the value.
 */
export function cellReader<T>(
  kind: ExpressionKind,
  value: (row: T) => unknown,
  text: (row: T) => string,
): (row: T) => ExpressionValue {
  switch (kind) {
    case 'number':
      return (row) => {
        const cell = value(row);
        return isOrderedNumber(cell) ? finite(Number(cell)) : null;
      };
    case 'date':
      return (row) => {
        const date = toDate(value(row));
        return date && isYear(date.getFullYear()) ? dayOf(date) : null;
      };
    case 'boolean':
      return (row) => {
        const cell = value(row);
        return typeof cell === 'boolean' ? cell : null;
      };
    default:
      return (row) => (isBlank(value(row)) ? null : text(row) || null);
  }
}

/** A number that can be shown and added up, else a blank; never a negative zero. */
export function finite(value: number): number | null {
  return Number.isFinite(value) ? value + 0 : null;
}

/** The place of a day in the calendar: a day later is 1 more, whatever the clock did. */
export function dayNumber(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return timeOf(year, month, date) / MS_IN_DAY;
}

/** The day at a place in the calendar; a blank out of the years 1 to 9999. */
export function dayAt(dayNumberOfIt: number): string | null {
  return dayOfTime(dayNumberOfIt * MS_IN_DAY);
}

/** A day by its numbers, which can go over the end of a month and of a year. */
export function dayFrom(year: number, month: number, date: number): string | null {
  return dayOfTime(timeOf(Math.trunc(year), Math.trunc(month), Math.trunc(date)));
}

function timeOf(year: number, month: number, date: number): number {
  // Not `Date.UTC`, which reads the years 0 to 99 as 1900 to 1999.
  return new Date(0).setUTCFullYear(year, month - 1, date);
}

function dayOfTime(time: number): string | null {
  const date = new Date(time);
  return isYear(date.getUTCFullYear()) ? date.toISOString().slice(0, 10) : null;
}

/** Four digits write it; `NaN` is none. */
function isYear(year: number): boolean {
  return year >= 1 && year <= LAST_YEAR;
}
