import { type CellFacts, withFacts } from './cell-facts';
import { resolveColumn } from './resolve-column';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WJ_GRID_EN, WJ_GRID_IT, WjGridTexts } from '../i18n/wj-grid-texts';

interface Person {
  name: string;
  age: number | null;
  born: string | Date | number;
  active: boolean;
}

const row: Person = { name: 'Ada', age: 1234.5, born: '2026-03-09', active: true };

function resolve(
  column: Partial<WjGridColumnBase<Person>>,
  locale = 'en-US',
  texts: WjGridTexts = WJ_GRID_EN.texts,
) {
  return resolveColumn<Person>({ id: 'c', header: 'C', ...column }, locale, texts);
}

/** Its `format` is a getter, which the types do not say. */
const DATES = Intl.DateTimeFormat.prototype as unknown as { readonly format: unknown };

describe('resolveColumn', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the value from a field, or from value(row) which wins', () => {
    expect(resolve({ field: 'name' }).value(row)).toBe('Ada');
    expect(resolve({ field: 'name', value: (person) => person.age }).value(row)).toBe(1234.5);
    expect(resolve({}).value(row)).toBeUndefined();
  });

  it('shows text as it is and nothing for null or undefined', () => {
    expect(resolve({ field: 'name' }).text(row)).toBe('Ada');
    expect(resolve({ field: 'age' }).text({ ...row, age: null })).toBe('');
    expect(resolve({}).text(row)).toBe('');
  });

  it('formats numbers with the locale and aligns them to the end', () => {
    const column = resolve({ field: 'age', type: 'number' });
    expect(column.text(row)).toBe('1,234.5');
    expect(column.align).toBe('end');
    // Five digits: some browsers write 1234,5 in Italian, others 1.234,5.
    const more = { ...row, age: 12345.6 };
    expect(resolve({ field: 'age', type: 'number' }, 'it-IT').text(more)).toBe('12.345,6');
  });

  it('formats a bigint as a number, and shows a value that is not a number as text', () => {
    expect(resolve({ type: 'number', value: () => 12345678901234567890n }).text(row)).toBe(
      '12,345,678,901,234,567,890',
    );
    expect(resolve({ type: 'number', value: () => 'n/a' }).text(row)).toBe('n/a');
  });

  it('formats dates from a date-only string as that day, whatever the time zone', () => {
    expect(resolve({ field: 'born', type: 'date' }).text(row)).toBe('Mar 9, 2026');
    expect(resolve({ field: 'born', type: 'date' }, 'it-IT').text(row)).toBe('9 mar 2026');
  });

  it('formats dates from a Date and from a timestamp, and leaves an invalid one as text', () => {
    const column = resolve({ field: 'born', type: 'date' });
    expect(column.text({ ...row, born: new Date(2026, 0, 31) })).toBe('Jan 31, 2026');
    expect(column.text({ ...row, born: new Date(2026, 0, 31).getTime() })).toBe('Jan 31, 2026');
    expect(column.text({ ...row, born: 'soon' })).toBe('soon');
  });

  it('writes a day once, however many rows share it, and a moment each time (#294)', () => {
    const format = vi.spyOn(DATES, 'format', 'get');
    const column = resolve({ field: 'born', type: 'date' });
    const textTwice = (born: unknown): string[] =>
      [1, 2].map(() => column.text({ ...row, born: born as string }));
    expect(textTwice('2026-01-31')).toEqual(['Jan 31, 2026', 'Jan 31, 2026']);
    expect(format).toHaveBeenCalledTimes(1);
    const moment = new Date(2026, 0, 31, 8).getTime();
    expect(textTwice(moment)).toEqual(['Jan 31, 2026', 'Jan 31, 2026']);
    expect(format).toHaveBeenCalledTimes(3);
  });

  it('shows ten characters that are no day as they are, each time', () => {
    const column = resolve({ field: 'born', type: 'date' });
    for (const born of ['2026-02-31', '2026-02-31', 'next month']) {
      expect(column.text({ ...row, born })).toBe(born);
    }
  });

  it('has the right text for more days than it remembers', () => {
    const column = resolve({ field: 'born', type: 'date' });
    const days = Array.from({ length: 10_050 }, (_, day) =>
      new Date(Date.UTC(1990, 0, 1 + day)).toISOString().slice(0, 10),
    );
    days.forEach((born) => column.text({ ...row, born }));
    const format = vi.spyOn(DATES, 'format', 'get');
    expect(column.text({ ...row, born: days[0] })).toBe('Jan 1, 1990');
    expect(format).not.toHaveBeenCalled();
    expect(column.text({ ...row, born: '2017-07-07' })).toBe('Jul 7, 2017');
    expect(format).toHaveBeenCalledTimes(1);
  });

  it('shows booleans with the words of the texts, and nothing for null', () => {
    const column = resolve({ field: 'active', type: 'boolean' });
    expect(column.text(row)).toBe('Yes');
    expect(column.text({ ...row, active: false })).toBe('No');
    expect(column.text({ ...row, active: null as unknown as boolean })).toBe('');

    const italian = resolve({ field: 'active', type: 'boolean' }, 'it', WJ_GRID_IT.texts);
    expect(italian.text(row)).toBe('Sì');
    expect(italian.text({ ...row, active: false })).toBe('No');
  });

  it('lets format replace the default, with the value and the row', () => {
    const column = resolve({
      field: 'active',
      type: 'boolean',
      format: (value, person) => `${person.name}: ${value ? 'yes' : 'no'}`,
    });
    expect(column.text(row)).toBe('Ada: yes');
  });

  it('makes a column a row header only when asked', () => {
    expect(resolve({ field: 'name' }).rowHeader).toBe(false);
    expect(resolve({ field: 'name', rowHeader: true }).rowHeader).toBe(true);
  });

  it('aligns to the start unless told otherwise', () => {
    expect(resolve({ field: 'name' }).align).toBe('start');
    expect(resolve({ field: 'age', type: 'number', align: 'center' }).align).toBe('center');
  });

  it('gives a fixed width and no limits, or a flexible column with a minimum', () => {
    const fixed = resolve({ width: 8, minWidth: 2, maxWidth: 20 });
    expect(fixed.flex).toBe('0 0 8rem');
    expect(fixed.minWidth).toBeNull();
    expect(fixed.maxWidth).toBeNull();

    const flexible = resolve({});
    expect(flexible.flex).toBe('1 1 0');
    expect(flexible.minWidth).toBe(5);
    expect(flexible.maxWidth).toBeNull();

    const custom = resolve({ flex: 2, minWidth: 3, maxWidth: 12 });
    expect(custom.flex).toBe('2 1 0');
    expect(custom.minWidth).toBe(3);
    expect(custom.maxWidth).toBe(12);
  });

  describe('what a cell holds', () => {
    interface Line {
      price: number | string | null;
    }
    const typed: Line = { price: 3 };
    const written: Line = { price: '=1 + 2' };
    const format = vi.fn((value: unknown) => (value as number).toFixed(2));

    beforeEach(() => {
      format.mockClear();
    });

    const line = (column: Partial<WjGridColumnBase<Line>>, facts?: CellFacts<Line>) => {
      const given: WjGridColumnBase<Line> = {
        id: 'price',
        header: 'Price',
        field: 'price',
        type: 'number',
        ...column,
      };
      return resolveColumn<Line>(
        facts ? withFacts(given, facts) : given,
        'en-US',
        WJ_GRID_EN.texts,
      );
    };

    it('is its value in a column without formulas, also a text like one', () => {
      const column = line({});
      expect([column.stored(written), column.value(written)]).toEqual(['=1 + 2', '=1 + 2']);
      expect(column.isWrong(written)).toBe(false);
      expect(column.text(written)).toBe('=1 + 2');
    });

    it('is a formula that nobody calculates: a wrong cell, with its text and no value', () => {
      const column = line({ formulas: true, format });
      expect(column.stored(written)).toBe('=1 + 2');
      expect(column.value(written)).toBeNull();
      expect(column.isWrong(written)).toBe(true);
      expect(column.text(written)).toBe('=1 + 2');
      expect(format).not.toHaveBeenCalled();
    });

    it('is a value like any other beside the formulas of its column', () => {
      const column = line({ formulas: true, format });
      expect([column.stored(typed), column.value(typed), column.isWrong(typed)]).toEqual([
        3,
        3,
        false,
      ]);
      expect(column.text(typed)).toBe('3.00');
    });

    it('is never a formula in a column of texts with a format', () => {
      const column = line({ type: 'text', formulas: true, format: (value) => `<${value}>` });
      expect(column.isWrong(written)).toBe(false);
      expect(column.text(written)).toBe('<=1 + 2>');
    });

    it('is what the column says of itself, when it does', () => {
      const facts = { stored: (row: Line) => row.price, isWrong: (row: Line) => row === written };
      const column = line({ formulas: true, value: () => 7 }, facts);
      expect([column.stored(written), column.value(written)]).toEqual(['=1 + 2', 7]);
      expect([column.isWrong(written), column.isWrong(typed)]).toEqual([true, false]);
      expect(column.text(written)).toBe('7');
    });

    it('is still said by a copy of the column, and is its value where only the rest is said', () => {
      const wrong = withFacts<Line>({ id: 'c', header: 'C' }, { isWrong: () => true });
      const column = resolveColumn<Line>({ ...wrong, value: () => 7 }, 'en-US', WJ_GRID_EN.texts);
      expect([column.stored(typed), column.isWrong(typed)]).toEqual([7, true]);
    });
  });

  describe('bounds of a resize', () => {
    it('are 5 and 100 rem on a flexible column', () => {
      expect(resolve({}).bounds).toEqual({ min: 5, max: 100 });
    });

    it('are minWidth and maxWidth when given, with or without width', () => {
      expect(resolve({ minWidth: 3, maxWidth: 12 }).bounds).toEqual({ min: 3, max: 12 });
      expect(resolve({ width: 8, minWidth: 2, maxWidth: 20 }).bounds).toEqual({ min: 2, max: 20 });
    });

    it('floor a fixed column at its width when narrower than 5 rem, else at 5 rem', () => {
      expect(resolve({ width: 3 }).bounds).toEqual({ min: 3, max: 100 });
      expect(resolve({ width: 8 }).bounds).toEqual({ min: 5, max: 100 });
    });

    it('raise the maximum to the minimum when maxWidth is below minWidth', () => {
      expect(resolve({ minWidth: 10, maxWidth: 6 }).bounds).toEqual({ min: 10, max: 10 });
    });

    it('round the minimum up and the maximum down to 1/16 rem', () => {
      expect(resolve({ minWidth: 5.01, maxWidth: 20.07 }).bounds).toEqual({
        min: 5.0625,
        max: 20.0625,
      });
    });
  });
});
