import { WJ_GRID_IT } from '../i18n/wj-grid-texts';
import type { WjGridState } from '../model/wj-grid-state';
import { orderSchema } from './orders.testing';

const ANSWER = {
  shownColumns: ['total', 'placed', 'paid'],
  groupBy: ['status', 'customer'],
  filters: [
    { columnId: 'paid', operator: 'is', value: true },
    { columnId: 'placed', operator: 'atLeast', value: '2026-03-01' },
    { columnId: 'total', operator: 'greaterThan', value: 1000 },
    { columnId: 'status', operator: 'oneOf', values: ['open', 'late'] },
  ],
  sort: [
    { columnId: 'total', direction: 'descending' },
    { columnId: 'customer', direction: 'ascending' },
  ],
};

const REMOVED = { sort: [], filters: [], groupBy: [], shownColumns: ['status', 'total', 'paid'] };

const SET_BY_HAND: WjGridState = {
  sort: [{ columnId: 'calc-1', direction: 'asc' }],
  filters: {
    gone: { values: ['x'] },
    'calc-1': { conditions: [{ operator: 'atLeast', value: 10 }] },
    customer: { values: ['Rossi', 'Bianchi'] },
    internal: { values: ['x'] },
    total: { conditions: [{ operator: 'atMost', value: 5 }], andValues: ['5'] },
  },
  combinedFilter: {
    join: 'and',
    items: [{ columnId: 'total', operator: 'atMost', value: 5 }],
  },
  quickFilter: 'anna',
  groupBy: ['status'],
  calculatedColumns: [{ id: 'calc-1', header: 'Net', expression: '[total] / 2' }],
};

describe('what an answer changes, in words (#894, D11)', () => {
  it('has the sort, the filters by column, the groups and the columns', () => {
    expect(orderSchema().read(ANSWER, {}).changes).toEqual([
      'Sorted by Total, descending, then by Customer, ascending',
      'Status: Open or Late',
      'Total: more than 1,000',
      'Placed: on or after Mar 1, 2026',
      'Paid: Yes',
      'Grouped by Status, then by Customer',
      'Status hidden',
      'Placed shown',
    ]);
  });

  it('has them in the language of the grid', () => {
    expect(orderSchema({}, WJ_GRID_IT).read(ANSWER, {}).changes).toEqual([
      'Ordinamento per Total, decrescente, poi per Customer, crescente',
      'Status: Open o Late',
      'Total: maggiore di 1000',
      "Placed: a partire dall'1 mar 2026",
      'Paid: Sì',
      'Raggruppamento per Status, poi per Customer',
      'Status nascosta',
      'Placed mostrata',
    ]);
  });

  it('says what is removed, by header or by the id of a column that has gone', () => {
    expect(orderSchema().read(REMOVED, SET_BY_HAND).changes).toEqual([
      'Not sorted',
      'Customer: filter removed',
      'Total: filter removed',
      'Internal: filter removed',
      'Net: filter removed',
      'gone: filter removed',
      'Filter by several columns removed',
      'Search removed',
      'Not grouped',
    ]);
  });

  it('does not say what was already there', () => {
    const { state } = orderSchema().read(ANSWER, {});
    const again = orderSchema().read({ ...ANSWER, groupBy: ['status'] }, state!);
    expect(again.changes).toEqual(['Grouped by Status']);
  });
});

describe('the filters that stay beside those of an answer (#894, D9)', () => {
  const answer = { filters: [{ columnId: 'status', operator: 'oneOf', values: ['open'] }] };

  it('are named when they take effect', () => {
    expect(orderSchema().read(answer, SET_BY_HAND).kept).toEqual([
      'Customer: 2 values',
      'Total: at most 5, and 1 value',
      'Net: at least 10',
      'Filter by several columns applied',
      'Search: anna',
    ]);
  });

  it('are named also when nothing changes', () => {
    const state = { ...SET_BY_HAND, filters: { status: { values: ['open'] } } };
    const read = orderSchema().read(answer, state);
    expect(read.changes).toEqual([]);
    expect(read.kept).toEqual(['Filter by several columns applied', 'Search: anna']);
  });

  it('are not named by an answer without filters, nor when they do nothing', () => {
    expect(orderSchema().read({ sort: [] }, SET_BY_HAND).kept).toEqual([]);
    const idle: WjGridState = {
      quickFilter: ' ',
      combinedFilter: { join: 'and', items: [] },
      filters: {
        customer: { conditions: [{ operator: 'contains', value: '' }] },
        // The grid filters by no column of checkboxes, whatever the column says.
        pick: { values: ['x'] },
      },
    };
    expect(orderSchema().read(answer, idle).kept).toEqual([]);
  });
});
