import type { WjGridAggregate } from '../model/wj-grid-aggregate';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type Total, totalOf } from './aggregates';
import { formulaColumn } from './formula-column.testing';
import { sortColumn } from './sort-rows';
import { textOrder } from './text-order';

interface Row {
  readonly value: unknown;
}

function total(
  aggregate: WjGridAggregate<Row>,
  values: readonly unknown[],
  column: Partial<WjGridColumnBase<Row>> = { type: 'number' },
): ReturnType<typeof totalOf<Row>> {
  const value = (row: Row): unknown => row.value;
  const declared = { id: 'value', header: 'Value', ...column };
  const order = sortColumn(declared, value, (row) => String(row.value), textOrder('en'));
  return totalOf(
    { aggregate, value, isWrong: () => false, order },
    values.map((one) => ({ value: one })),
  );
}

describe('totalOf', () => {
  const MIXED = [4, null, 2, undefined, '', 'n/a', NaN, 3];

  it('leaves out blanks, and what is no number where numbers are needed', () => {
    expect(total('sum', MIXED).value).toBe(9);
    expect(total('average', MIXED).value).toBe(3);
    expect(total('min', MIXED).value).toBe(2);
    expect(total('max', MIXED).value).toBe(4);
    expect(total('count', MIXED).value).toBe(5);
  });

  it('is blank when there is nothing to count, but a count is 0', () => {
    for (const aggregate of ['sum', 'average', 'min', 'max', (): string => ''] as const) {
      expect(total(aggregate, [null, '']).value).toBeNull();
    }
    expect(total('count', [null, '']).value).toBe(0);
  });

  it('keeps big integers exact, and mixes them with numbers', () => {
    expect(total('sum', [9007199254740993n, 1n]).value).toBe(9007199254740994n);
    expect(total('sum', [2n, 0.5]).value).toBe(2.5);
    expect(total('average', [1n, 2n]).value).toBe(1.5);
  });

  it('compares `min` and `max` as the column sorts, and says the row', () => {
    expect(total('min', ['b', 'Ä', 'c'], { type: 'text' })).toEqual({
      value: 'Ä',
      row: { value: 'Ä' },
    });
    const byLength = (a: unknown, b: unknown): number => String(a).length - String(b).length;
    expect(total('max', ['ccc', 'z', 'ddd'], { compare: byLength }).value).toBe('ccc');
  });

  it('gives a function the values that are not blank, and all the rows', () => {
    const share = (values: readonly unknown[], rows: readonly Row[]): string =>
      `${values.length}/${rows.length}`;
    expect(total(share, [1, null, 2]).value).toBe('2/3');
  });
});

describe('totalOf, with formulas (#887, D13)', () => {
  const column = formulaColumn({ '=1 + 1': 2 });
  const order = sortColumn(column.source, column.value, column.text, textOrder('en'));
  const totalWith = (aggregate: WjGridAggregate<Row>, values: readonly unknown[]): unknown =>
    totalOf(
      { aggregate, value: column.value, isWrong: column.isWrong, order },
      values.map((value) => ({ value })),
    ).value;

  it('counts the results', () => {
    expect(totalWith('sum', [3, '=1 + 1'])).toBe(5);
    expect(totalWith('min', [3, '=1 + 1'])).toBe(2);
  });

  it('is a blank with a wrong one, and does not ask the app', () => {
    const own = vi.fn(() => 7);
    const all: readonly WjGridAggregate<Row>[] = ['sum', 'average', 'min', 'max', 'count', own];
    expect(all.map((aggregate) => totalWith(aggregate, [3, '=1 +']))).toEqual(all.map(() => null));
    expect(own).not.toHaveBeenCalled();
  });

  it('says that it is a blank because of a wrong one, not for want of values (#891, D7)', () => {
    const total = (values: readonly unknown[]): Total<{ value: unknown }> =>
      totalOf(
        { aggregate: 'sum', value: column.value, isWrong: column.isWrong, order },
        values.map((value) => ({ value })),
      );

    expect(total([3, '=1 +']).isWrong).toBe(true);
    expect(total([null]).isWrong).toBeFalsy();
    expect(total([3]).isWrong).toBeFalsy();
  });
});
