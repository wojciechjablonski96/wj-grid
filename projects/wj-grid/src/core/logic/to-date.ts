const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A `Date`, a timestamp or an ISO string as a valid date, else `undefined`; a date-only string
 * is that day here, not in UTC. Shared by the date format and the date sort.
 */
export function toDate(value: unknown): Date | undefined {
  let date: Date | undefined;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    const day = DATE_ONLY.exec(value);
    date = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(value);
  }
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}
