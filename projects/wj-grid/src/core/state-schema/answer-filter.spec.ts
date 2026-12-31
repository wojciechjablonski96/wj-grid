import { filterTest } from '../logic/filter-rows';
import { textFold } from '../logic/text-fold';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import { ORDER_COLUMNS, type Order, orderSchema } from './orders.testing';

const ORDERS: readonly Order[] = [
  { customer: 'Rossi', status: 'open', total: 1200, placed: '2026-03-02', paid: true },
  { customer: 'Bianchi', status: 'late', total: 800, placed: '2026-03-31', paid: false },
  { customer: 'Città Nuova', status: 'closed', total: 1000, placed: '2026-04-01', paid: true },
  { customer: null, status: 'open', total: 50, placed: '2025-12-24', paid: false },
];

/** The filter of the only column that an item names. */
function filterOf(item: { columnId: string }): WjGridColumnFilter {
  const { state, problems } = orderSchema().read({ filters: [item] }, {});
  expect(problems).toBeUndefined();
  return state!.filters![item.columnId];
}

/** Which orders pass, by their place. */
function passing(columnId: string, filter: WjGridColumnFilter): number[] {
  const column = ORDER_COLUMNS.find((each) => each.id === columnId)!;
  const value = (row: Order): unknown => row[column.field!];
  const text = (row: Order): string => String(value(row));
  const test = filterTest(filter, { column, value, text, fold: textFold('en') });
  return ORDERS.flatMap((order, index) => (test(order) ? [index] : []));
}

const contains = (value: string) => ({ operator: 'contains', value }) as const;
const notEquals = (value: string) => ({ operator: 'notEquals', value }) as const;

describe('an item of the filters as a filter of the grid (#894, D5)', () => {
  it.each<[string, { columnId: string } & Record<string, unknown>, WjGridColumnFilter, number[]]>([
    [
      'one text',
      { columnId: 'customer', operator: 'contains', values: ['citta'] },
      { conditions: [contains('citta')] },
      [2],
    ],
    [
      'any of several texts',
      { columnId: 'customer', operator: 'contains', values: ['ross', 'bian', 'ross'] },
      { conditions: [contains('ross'), contains('bian')], join: 'or' },
      [0, 1],
    ],
    [
      'none of several texts',
      { columnId: 'customer', operator: 'notEquals', values: ['rossi', 'bianchi'] },
      { conditions: [notEquals('rossi'), notEquals('bianchi')], join: 'and' },
      [2, 3],
    ],
    [
      'a number',
      { columnId: 'total', operator: 'greaterThan', value: 1000 },
      { conditions: [{ operator: 'greaterThan', value: 1000 }] },
      [0],
    ],
    [
      'numbers between',
      { columnId: 'total', operator: 'between', value: 800, to: 1000 },
      { conditions: [{ operator: 'between', value: 800, to: 1000 }] },
      [1, 2],
    ],
    [
      'a day',
      { columnId: 'placed', operator: 'atLeast', value: '2026-03-31' },
      { conditions: [{ operator: 'atLeast', value: '2026-03-31' }] },
      [1, 2],
    ],
    [
      'days between',
      { columnId: 'placed', operator: 'between', value: '2026-03-01', to: '2026-03-31' },
      { conditions: [{ operator: 'between', value: '2026-03-01', to: '2026-03-31' }] },
      [0, 1],
    ],
    ['yes', { columnId: 'paid', operator: 'is', value: true }, { values: ['true'] }, [0, 2]],
    ['no', { columnId: 'paid', operator: 'is', value: false }, { values: ['false'] }, [1, 3]],
    [
      'values of a list',
      { columnId: 'status', operator: 'oneOf', values: ['open', 'late', 'open'] },
      { values: ['open', 'late'] },
      [0, 1, 3],
    ],
    [
      'no value',
      { columnId: 'customer', operator: 'blank' },
      { conditions: [{ operator: 'blank' }] },
      [3],
    ],
    [
      'a value, of a column with a list',
      { columnId: 'status', operator: 'notBlank' },
      { conditions: [{ operator: 'notBlank' }] },
      [0, 1, 2, 3],
    ],
  ])('reads %s', (_, item, filter, rows) => {
    expect(filterOf(item)).toEqual(filter);
    expect(passing(item.columnId, filterOf(item))).toEqual(rows);
  });

  it.each<[string, string, WjGridColumnFilter]>([
    ['one text', 'customer', { conditions: [contains('Ross')] }],
    ['any text', 'customer', { conditions: [contains('a'), contains('b')], join: 'or' }],
    ['no text', 'customer', { conditions: [notEquals('a'), notEquals('b')] }],
    ['a join of one condition', 'customer', { conditions: [contains('a')], join: 'or' }],
    ['a number', 'total', { conditions: [{ operator: 'atMost', value: 5 }] }],
    [
      'days',
      'placed',
      { conditions: [{ operator: 'between', value: '2026-01-01', to: '2026-01-02' }] },
    ],
    ['yes', 'paid', { values: ['true'] }],
    ['values', 'status', { values: ['late', 'open'] }],
    ['blank', 'total', { conditions: [{ operator: 'blank' }] }],
  ])('writes %s as an item that is read as the same (D10)', (_, columnId, filter) => {
    const state = { filters: { [columnId]: filter } };
    const written = orderSchema().write(state);
    expect(written['filters']).toEqual([expect.objectContaining({ columnId })]);
    const { state: read } = orderSchema().read({ filters: written['filters'] }, {});
    expect(read!.filters![columnId]).toEqual(
      columnId === 'customer' && filter.conditions!.length === 1
        ? { conditions: filter.conditions }
        : expect.objectContaining(filter),
    );
  });

  it.each<[string, string, WjGridColumnFilter]>([
    ['another join', 'customer', { conditions: [contains('a'), contains('b')] }],
    ['two operators', 'customer', { conditions: [contains('a'), notEquals('b')] }],
    ['the same text twice', 'customer', { conditions: [contains('a'), contains('a')], join: 'or' }],
    ['ticked texts', 'customer', { values: ['Rossi'] }],
    [
      'conditions and a set',
      'total',
      { conditions: [{ operator: 'atMost', value: 5 }], andValues: ['5'] },
    ],
    [
      'two numbers',
      'total',
      { conditions: [{ operator: 'atMost', value: 5 }, { operator: 'blank' }] },
    ],
    ['an unfinished condition', 'customer', { conditions: [contains('')] }],
    ['a condition for another type', 'total', { conditions: [contains('a')] }],
    ['no condition', 'total', { conditions: [] }],
    ['a set of nothing', 'status', { values: [] }],
    ['a key that is not known', 'status', { values: ['open', 'lost'] }],
    ['a blank among the keys', 'status', { values: ['open', null] }],
    ['yes and no', 'paid', { values: ['true', 'false'] }],
    ['no yes nor no', 'paid', { values: [] }],
  ])('is silent on %s (D10)', (_, columnId, filter) => {
    expect(orderSchema().write({ filters: { [columnId]: filter } })['filters']).toBeNull();
  });
});
