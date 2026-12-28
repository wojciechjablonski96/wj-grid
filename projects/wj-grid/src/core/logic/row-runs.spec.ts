import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { ResolvedColumn } from './resolve-column';
import { joinsRows, viewStartAt } from './row-runs';

interface Row {
  readonly value: unknown;
}

function joins(source: Partial<WjGridColumnBase<Row>>, row: unknown, above: unknown): boolean {
  const column = {
    source: { id: 'value', header: 'Value', ...source },
    value: (one: Row) => one.value,
    text: (one: Row) => String(one.value),
  } as unknown as ResolvedColumn<Row>;
  return joinsRows(column, { value: row }, { value: above });
}

describe('joinsRows (#288, D1)', () => {
  it('joins nothing without `spanRows`', () => {
    expect(joins({}, 'a', 'a')).toBe(false);
    expect(joins({ spanRows: false }, 'a', 'a')).toBe(false);
  });

  it('joins the same values, never two blanks', () => {
    expect(joins({ spanRows: true }, 'a', 'a')).toBe(true);
    expect(joins({ spanRows: true }, 'a', 'b')).toBe(false);
    expect(joins({ spanRows: true }, null, undefined)).toBe(false);
    expect(joins({ spanRows: true }, '', '')).toBe(false);
    expect(joins({ spanRows: true }, 0, 0)).toBe(true);
  });

  it('joins dates by their day, and values by `valueKey`', () => {
    const day = { spanRows: true, type: 'date' } as const;
    expect(joins(day, new Date(2027, 1, 3, 8), new Date(2027, 1, 3, 20))).toBe(true);
    expect(joins(day, new Date(2027, 1, 3), new Date(2027, 1, 4))).toBe(false);
    const byLetter = { spanRows: true, valueKey: (value: unknown) => String(value)[0] };
    expect(joins(byLetter, 'anna', 'ada')).toBe(true);
  });

  it('leaves it to a function, blanks too', () => {
    expect(joins({ spanRows: () => true }, null, 'b')).toBe(true);
    expect(joins({ spanRows: (row, above) => row.value === above.value }, 'a', 'b')).toBe(false);
  });
});

describe('viewStartAt (#288, D2)', () => {
  const rows = { indexAt: (top: number) => Math.floor(top / 2), offsetOf: (i: number) => i * 2 };

  it('is the row at the top when none is cut', () => {
    expect(viewStartAt(4, rows)).toEqual({ cut: 2, whole: 2 });
  });

  it('tells the row that is cut from the first whole one', () => {
    expect(viewStartAt(5, rows)).toEqual({ cut: 2, whole: 3 });
  });
});
