import { SortSpec, sortColumn, sortRows } from './sort-rows';
import { WjGridColumn } from '../model/wj-grid-column';
import { WjGridSortDirection } from '../model/wj-grid-sort';

/* Comparers, empty values and stability. */

interface Row {
  id: number;
  v: unknown;
  w?: unknown;
}

const collator = (locale: string) =>
  new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }).compare;

function spec(
  column: Partial<WjGridColumn<Row>>,
  direction: WjGridSortDirection = 'asc',
  field: 'v' | 'w' = 'v',
  locale = 'en',
): SortSpec<Row> {
  const full: WjGridColumn<Row> = { id: field, header: field, ...column };
  const value = (row: Row): unknown => row[field];
  const text = (row: Row): string =>
    full.format ? full.format(value(row), row) : String(value(row) ?? '');
  return { column: sortColumn(full, value, text, collator(locale)), direction };
}

function rows(...values: unknown[]): Row[] {
  return values.map((value, id) => ({ id, v: value }));
}

function ids(sorted: Row[]): number[] {
  return sorted.map((row) => row.id);
}

describe('sortRows', () => {
  describe('text', () => {
    it('compares with the collator: base letters, numeric, ties keep the input order', () => {
      const input = rows('Zeno', 'Ávila', 'andrea', 'avila', 'Örtel', 'item 10', 'item 2');
      const sorted = sortRows(input, [spec({}, 'asc', 'v', 'it')]);
      expect(sorted.map((row) => row.v)).toEqual([
        'andrea',
        'Ávila',
        'avila',
        'item 2',
        'item 10',
        'Örtel',
        'Zeno',
      ]);
    });

    it('sorts by the formatted text, what the reader sees', () => {
      const labels: Record<string, string> = { b: 'Apple', a: 'Pear' };
      const sorted = sortRows(rows('a', 'b'), [
        spec({ format: (value) => labels[value as string] }),
      ]);
      expect(sorted.map((row) => row.v)).toEqual(['b', 'a']);
    });
  });

  it('compares numbers, bigint included, without subtraction', () => {
    const sorted = sortRows(rows(10, 2n, -1, 3.5), [spec({ type: 'number' })]);
    expect(sorted.map((row) => row.v)).toEqual([-1, 2n, 3.5, 10]);
  });

  it('compares dates by time, date-only strings as local days', () => {
    const input = rows('2024-03-01', new Date(2023, 0, 1), Date.UTC(2025, 0, 1));
    expect(ids(sortRows(input, [spec({ type: 'date' })]))).toEqual([1, 0, 2]);
  });

  it('puts false before true', () => {
    expect(sortRows(rows(true, false), [spec({ type: 'boolean' })]).map((row) => row.v)).toEqual([
      false,
      true,
    ]);
  });

  describe('empty values come last in both directions', () => {
    const cases: [string, Partial<WjGridColumn<Row>>, unknown[], unknown[]][] = [
      ['text', {}, ['b', null, 'a', '', undefined], ['a', 'b']],
      ['number', { type: 'number' }, [2, 'x', Number.NaN, null, 1], [1, 2]],
      [
        'date',
        { type: 'date' },
        ['2020-01-02', 'nope', null, '2020-01-01'],
        ['2020-01-01', '2020-01-02'],
      ],
      ['boolean', { type: 'boolean' }, [true, 'yes', null, false], [false, true]],
    ];
    for (const [type, column, values, ascending] of cases) {
      it(type, () => {
        const up = sortRows(rows(...values), [spec(column, 'asc')]).map((row) => row.v);
        const down = sortRows(rows(...values), [spec(column, 'desc')]).map((row) => row.v);
        expect(up.slice(0, ascending.length)).toEqual(ascending);
        expect(down.slice(0, ascending.length)).toEqual([...ascending].reverse());
        expect(up.length).toBe(values.length);
      });
    }

    it('judges emptiness on the value, before the format', () => {
      const sorted = sortRows(rows(null, 'b', 'a'), [
        spec({ format: (value) => (value ?? '—') as string }),
      ]);
      expect(sorted.map((row) => row.v)).toEqual(['a', 'b', null]);
    });
  });

  it('keeps the input order of ties, in both directions', () => {
    const input = rows(1, 2, 1, 2, 1);
    expect(ids(sortRows(input, [spec({ type: 'number' }, 'asc')]))).toEqual([0, 2, 4, 1, 3]);
    expect(ids(sortRows(input, [spec({ type: 'number' }, 'desc')]))).toEqual([1, 3, 0, 2, 4]);
  });

  it('sorts by several keys, primary first', () => {
    const input: Row[] = [
      { id: 0, v: 'b', w: 2 },
      { id: 1, v: 'a', w: 2 },
      { id: 2, v: 'b', w: 1 },
      { id: 3, v: 'a', w: 1 },
    ];
    const sorted = sortRows(input, [spec({}), spec({ type: 'number' }, 'desc', 'w')]);
    expect(ids(sorted)).toEqual([1, 3, 0, 2]);
  });

  it("uses the column's compare on values, never with an empty one", () => {
    const seen: unknown[] = [];
    const compare = (a: unknown, b: unknown): number => {
      seen.push(a, b);
      return (a as string).length - (b as string).length;
    };
    const sorted = sortRows(rows('ccc', null, 'a', 'bb'), [spec({ compare }, 'desc')]);
    expect(sorted.map((row) => row.v)).toEqual(['ccc', 'bb', 'a', null]);
    expect(seen).not.toContain(null);
  });

  it('returns the input order with no key', () => {
    expect(ids(sortRows(rows(3, 1, 2), []))).toEqual([0, 1, 2]);
  });
});
