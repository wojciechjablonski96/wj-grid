import { OrderedRows, orderAfter } from './sort-changes';
import { SortColumn, SortSpec, keyedRows, sortColumn, sortedOrder } from './sort-rows';
import { textOrder } from './text-order';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';

type SortType = NonNullable<WjGridColumnBase<unknown>['type']>;

interface Row {
  name: string | null;
  hours: number | null;
}

const names = ['Ada', 'ada', 'Zoë 2', 'Zoë 10', 'Åsa', null, 'Bob', 'bob 1'];
const nameColumn = sortColumn<Row>(
  { id: 'name', header: 'Name' },
  (row) => row.name,
  (row) => row.name ?? '',
  textOrder('en'),
);
const hoursColumn = sortColumn<Row>(
  { id: 'hours', header: 'Hours', type: 'number' },
  (row) => row.hours,
  String,
  textOrder('en'),
);
const byNameThenHours: SortSpec<Row>[] = [
  { column: nameColumn, direction: 'asc' },
  { column: hoursColumn, direction: 'desc' },
];

/** The same numbers on each run. */
function generator(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

function ordered(rows: readonly Row[], specs = byNameThenHours): OrderedRows<Row> {
  const source = keyedRows(rows, specs);
  return { source, order: sortedOrder(source) };
}

/** Text comparisons made while `next` is ordered after `previous`. */
function countComparisons(previousRows: readonly Row[], nextRows: readonly Row[]): number {
  let count = 0;
  const column: SortColumn<Row> = {
    keyOf: nameColumn.keyOf,
    compare: (...args) => {
      count++;
      return nameColumn.compare(...args);
    },
  };
  const specs: SortSpec<Row>[] = [{ column, direction: 'asc' }];
  const previous = ordered(previousRows, specs);
  count = 0;
  const next = keyedRows(nextRows, specs);
  const order = orderAfter(next, previous);
  const compared = count;
  expect(order).toEqual(sortedOrder(next));
  return compared;
}

describe('orderAfter', () => {
  const pick = generator(282);
  const newRow = (): Row => ({
    name: names[pick(names.length)],
    hours: pick(5) === 0 ? null : pick(4),
  });
  const many = Array.from({ length: 200 }, newRow);

  it('gives the order of a whole sort after any few changes, one after the other', () => {
    let current = ordered(many);
    for (let round = 0; round < 300; round++) {
      const rows = [...current.source.rows];
      for (let change = pick(8); change > 0; change--) {
        const index = pick(rows.length);
        const added = pick(3) === 0 ? 0 : 1;
        rows.splice(index, pick(2), ...Array.from({ length: added }, newRow));
      }
      const source = keyedRows(rows, byNameThenHours);
      const order = orderAfter(source, current);
      expect(order).toEqual(sortedOrder(source));
      current = { source, order };
    }
  });

  it.each<[string, SortType, readonly unknown[]]>([
    ['dates', 'date', ['2027-01-04', '2026-12-24', new Date(2027, 0, 1), null, 'no date']],
    ['booleans', 'boolean', [true, false, null, 'yes']],
    ['numbers of both kinds', 'number', [3n, 3, 2.5, 10n, NaN, null, -0, 0]],
  ])('gives the order of a whole sort for %s', (_, type, values) => {
    const column = sortColumn<{ readonly value: unknown }>(
      { id: 'value', header: 'Value', type },
      (row) => row.value,
      (row) => String(row.value),
      textOrder('en'),
    );
    const specs = [{ column, direction: 'desc' as const }];
    const rows = Array.from({ length: 60 }, () => ({ value: values[pick(values.length)] }));
    const source = keyedRows(rows, specs);
    const next = [...rows];
    values.slice(0, 5).forEach((value) => next.splice(pick(next.length), 1, { value }));
    const changed = keyedRows(next, specs);
    expect(orderAfter(changed, { source, order: sortedOrder(source) })).toEqual(
      sortedOrder(changed),
    );
  });

  it('compares only the rows that changed', () => {
    const next = [...many];
    next[10] = { name: 'Bob', hours: 1 };
    next.splice(50, 1);
    expect(countComparisons(many, next)).toBeLessThan(20);
  });

  it('finds a row changed in place', () => {
    const rows = many.map((row) => ({ ...row }));
    const previous = ordered(rows);
    rows[7].name = 'Zoë 99';
    const next = keyedRows([...rows], byNameThenHours);
    expect(orderAfter(next, previous)).toEqual(sortedOrder(next));
  });

  it.each([
    ['rows in another order', (rows: Row[]) => [...rows].reverse()],
    ['a row that is there twice', (rows: Row[]) => [...rows, rows[3]]],
    ['more than one row in ten changed', (rows: Row[]) => rows.map((row) => ({ ...row }))],
    ['no rows', () => []],
  ])('sorts all with %s', (_, change) => {
    const next = keyedRows(change([...many]), byNameThenHours);
    expect(orderAfter(next, ordered(many))).toEqual(sortedOrder(next));
  });

  it('sorts all when the row before was there twice', () => {
    const next = keyedRows(many, byNameThenHours);
    expect(orderAfter(next, ordered([...many, many[3]]))).toEqual(sortedOrder(next));
  });

  it('sorts all for another direction, and for a comparison of the app', () => {
    const descending: SortSpec<Row>[] = [{ column: nameColumn, direction: 'desc' }];
    const next = keyedRows(many, descending);
    expect(orderAfter(next, ordered(many))).toEqual(sortedOrder(next));

    let sign = 1;
    const column = sortColumn<Row>(
      { id: 'h', header: 'H', compare: (a, b) => sign * (Number(a) - Number(b)) },
      (row) => row.hours,
      String,
      textOrder('en'),
    );
    const custom: SortSpec<Row>[] = [{ column, direction: 'asc' }];
    const previous = ordered(many, custom);
    sign = -1;
    const after = keyedRows([...many], custom);
    expect(orderAfter(after, previous)).toEqual(sortedOrder(after));
  });
});
