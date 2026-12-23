import { toDate } from './to-date';

describe('toDate', () => {
  it('reads a date-only string as that day here', () => {
    expect(toDate('2026-02-28')).toEqual(new Date(2026, 1, 28));
    expect(toDate('2024-02-29')).toEqual(new Date(2024, 1, 29));
  });

  it('keeps a year below 100 (#546)', () => {
    const date = toDate('0001-01-01');

    expect(date?.getFullYear()).toBe(1);
    expect(date?.getMonth()).toBe(0);
    expect(date?.getDate()).toBe(1);
  });

  it.each(['2026-02-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31T10:00:00'])(
    'refuses %s, a day that does not exist (#546)',
    (value) => {
      expect(toDate(value)).toBeUndefined();
    },
  );

  it('reads a date, a timestamp and an ISO string with a time', () => {
    const noon = new Date(2026, 1, 28, 12);

    expect(toDate(noon)).toBe(noon);
    expect(toDate(noon.getTime())).toEqual(noon);
    expect(toDate(noon.toISOString())).toEqual(noon);
  });

  it('refuses anything else', () => {
    for (const value of ['', 'soon', Number.NaN, new Date(Number.NaN), null, undefined, {}]) {
      expect(toDate(value)).toBeUndefined();
    }
  });
});
