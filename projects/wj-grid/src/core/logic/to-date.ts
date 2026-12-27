const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;
/** The length of a day written as `yyyy-mm-dd`. */
export const ISO_DAY_LENGTH = 10;

/**
 * A `Date`, a timestamp or an ISO string as a valid date, else `undefined`; a date-only string
 * is that day here, not in UTC, and a day that does not exist is no date. Shared by the date
 * format and the date sort.
 */
export function toDate(value: unknown): Date | undefined {
  let date: Date | undefined;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    date = parseDate(value);
  }
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

function parseDate(value: string): Date | undefined {
  const parts = ISO_DAY.exec(value);
  if (!parts) {
    return new Date(value);
  }
  const day = localDay(+parts[1], +parts[2] - 1, +parts[3]);
  return day && value.length > ISO_DAY_LENGTH ? new Date(value) : day;
}

/** Midnight here of a day of the calendar, or `undefined`: `Date` rolls 31 February over. */
function localDay(year: number, month: number, day: number): Date | undefined {
  // Not `new Date(year, …)`, which reads the years 0 to 99 as 1900 to 1999.
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month, day);
  return date.getMonth() === month && date.getDate() === day ? date : undefined;
}
