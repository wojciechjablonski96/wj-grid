import type { WjGridState } from '../model/wj-grid-state';
import { orderSchema } from './orders.testing';

const TICKED = { values: ['Rossi', 'Verdi'] };
const LATE = { values: ['late'] };
const SMALL = { conditions: [{ operator: 'atMost', value: 5 }] } as const;
const ACROSS = { join: 'or', items: [{ columnId: 'status', values: ['open'] }] } as const;

/** What a grid gives with something in every field. */
const FULL: WjGridState = {
  sort: [
    { columnId: 'status', direction: 'asc' },
    { columnId: 'total', direction: 'desc' },
  ],
  filters: { customer: TICKED, status: LATE, total: SMALL },
  combinedFilter: ACROSS,
  quickFilter: 'anna',
  widths: { total: 12 },
  order: ['total', 'customer'],
  visibility: { total: false, internal: false },
  pinning: { customer: 'start' },
  openColumnGroups: { money: false },
  groupBy: ['status'],
  openRowGroups: { late: true },
  calculatedColumns: [{ id: 'calc-1', header: 'Net', expression: '[total] / 1.22' }],
  pivot: null,
};

function newState(answer: object, state: WjGridState): WjGridState | undefined {
  return orderSchema().read(answer, state).state;
}

describe('the state of an answer (#894, D9)', () => {
  it('has the parts of the answer, and the rest as it was', () => {
    const answer = {
      sort: [{ columnId: 'placed', direction: 'ascending' }],
      groupBy: ['customer'],
      shownColumns: ['total', 'placed'],
      filters: null,
    };
    expect(newState(answer, FULL)).toEqual({
      ...FULL,
      sort: [{ columnId: 'placed', direction: 'asc' }],
      groupBy: ['customer'],
      visibility: { total: true, placed: true, status: false, paid: false, internal: false },
    });
  });

  it('empties the parts that are empty lists', () => {
    expect(newState({ sort: [], groupBy: [], shownColumns: [] }, FULL)).toEqual({
      ...FULL,
      sort: [],
      groupBy: [],
      visibility: { total: false, internal: false, status: false, paid: false },
    });
  });

  it.each<[string, object, Partial<WjGridState>]>([
    [
      'the direction of a sort',
      {
        sort: [
          { columnId: 'status', direction: 'ascending' },
          { columnId: 'total', direction: 'ascending' },
        ],
      },
      {
        sort: [
          { columnId: 'status', direction: 'asc' },
          { columnId: 'total', direction: 'asc' },
        ],
      },
    ],
    [
      'the order of the sort keys',
      {
        sort: [
          { columnId: 'total', direction: 'descending' },
          { columnId: 'status', direction: 'ascending' },
        ],
      },
      {
        sort: [
          { columnId: 'total', direction: 'desc' },
          { columnId: 'status', direction: 'asc' },
        ],
      },
    ],
    [
      'the order of the groups',
      { groupBy: ['status', 'customer'] },
      { groupBy: ['status', 'customer'] },
    ],
  ])('changes when only %s does', (_, answer, changed) => {
    const state: WjGridState = { ...FULL, groupBy: ['customer', 'status'] };
    const read = orderSchema().read(answer, state);
    expect(read.state).toEqual({ ...state, ...changed });
    expect(read.changes).toHaveLength(1);
  });

  it('leaves the state it is given alone', () => {
    const before = structuredClone(FULL);
    newState({ filters: [], sort: [], shownColumns: ['placed'] }, FULL);
    expect(FULL).toEqual(before);
  });

  it('keeps the filters that it cannot say, unless the answer names their column', () => {
    const blank = { conditions: [{ operator: 'blank' }] };
    const other = { filters: [{ columnId: 'total', operator: 'blank' }] };
    expect(newState(other, FULL)).toEqual({ ...FULL, filters: { customer: TICKED, total: blank } });
    const same = { filters: [{ columnId: 'customer', operator: 'blank' }] };
    expect(newState(same, FULL)).toEqual({ ...FULL, filters: { customer: blank } });
  });

  it('removes every filter for an empty list, the combined one and the search too', () => {
    expect(newState({ filters: [] }, FULL)).toEqual({
      ...FULL,
      filters: {},
      combinedFilter: null,
      quickFilter: '',
    });
  });

  it('keeps a part that asks the same in another order', () => {
    const state: WjGridState = { filters: { status: { values: ['open', 'late'] }, total: SMALL } };
    const answer = {
      filters: [
        { columnId: 'total', operator: 'atMost', value: 5 },
        { columnId: 'status', operator: 'oneOf', values: ['late', 'open'] },
      ],
      shownColumns: ['paid', 'total', 'status'],
    };
    const read = orderSchema().read(answer, state);
    expect(read.state).toEqual(state);
    expect(read.changes).toEqual([]);
  });

  it('keeps the filter of a column that is asked the same beside a new one', () => {
    const state: WjGridState = { filters: { status: { values: ['open', 'late'] } } };
    const answer = {
      filters: [
        { columnId: 'status', operator: 'oneOf', values: ['late', 'open'] },
        { columnId: 'total', operator: 'atMost', value: 5 },
      ],
    };
    const read = orderSchema().read(answer, state);
    expect(read.state?.filters).toEqual({ ...state.filters, total: SMALL });
    expect(read.changes).toEqual(['Total: at most 5']);
  });
});

describe('a state as an answer (#894, D10)', () => {
  it('is what a model would answer to get it', () => {
    expect(orderSchema().write(FULL)).toEqual({
      sort: [
        { columnId: 'status', direction: 'ascending' },
        { columnId: 'total', direction: 'descending' },
      ],
      filters: [
        { columnId: 'status', operator: 'oneOf', values: ['late'] },
        { columnId: 'total', operator: 'atMost', value: 5 },
      ],
      groupBy: ['status'],
      shownColumns: ['status', 'paid'],
      cannot: null,
    });
  });

  it('has empty lists for a grid as it starts', () => {
    expect(orderSchema().write({})).toEqual({
      sort: [],
      filters: [],
      groupBy: [],
      shownColumns: ['status', 'total', 'paid'],
      cannot: null,
    });
  });

  it('has only the parts of the schema', () => {
    expect(orderSchema({ parts: ['groupBy'] }).write(FULL)).toEqual({
      groupBy: ['status'],
      cannot: null,
    });
  });

  it('never names a column of `without`', () => {
    const schema = orderSchema({ without: ['status', 'customer'] });
    expect(JSON.stringify(schema.write(FULL))).not.toMatch(/status|customer|late|Rossi/);
  });

  it.each<[string, WjGridState]>([
    ['nothing', {}],
    ['everything', FULL],
    ['a pivot', { ...FULL, pivot: { columns: ['status'], values: [] } }],
    ['a sort by a column that is not offered', { sort: [{ columnId: 'paid', direction: 'asc' }] }],
    ['a sort by a column that has gone', { sort: [{ columnId: 'gone', direction: 'asc' }] }],
    ['groups that are offered in part', { groupBy: ['status', 'total'] }],
    ['a search alone', { quickFilter: 'anna' }],
    ['a filter across columns alone', { combinedFilter: ACROSS }],
    ['an empty set', { filters: { status: { values: [] } } }],
    ['a blank key', { filters: { status: { values: [null] } } }],
    ['a key that is not known', { filters: { status: { values: ['open', 'lost'] } } }],
    ['conditions beside a set', { filters: { total: { ...SMALL, andValues: ['5'] } } }],
    [
      'texts joined the other way',
      {
        filters: {
          customer: {
            conditions: [
              { operator: 'contains', value: 'a' },
              { operator: 'contains', value: 'b' },
            ],
            join: 'and',
          },
        },
      },
    ],
    [
      'a join beside one condition',
      { filters: { customer: { conditions: [{ operator: 'contains', value: 'a' }], join: 'or' } } },
    ],
    [
      'an unfinished condition',
      { filters: { customer: { conditions: [{ operator: 'contains', value: '' }] } } },
    ],
    ['a filter of a column that is not offered', { filters: { internal: SMALL, gone: SMALL } }],
    ['a column nobody can hide, hidden', { visibility: { customer: false, internal: false } }],
    ['a filter of checkboxes', { filters: { pick: { values: ['x'] } } }],
  ])('is read back as the same state, with %s', (_, state) => {
    for (const options of [{}, { maxSortKeys: 1 }, { without: ['status'] }]) {
      const schema = orderSchema(options);
      const read = schema.read(schema.write(state), state);
      expect(read.problems).toBeUndefined();
      expect(read.state).toEqual(state);
      expect(read.changes).toEqual([]);
    }
  });

  it('has nothing that a stored condition has beside its operands', () => {
    const condition = { columnId: 'customer', operator: 'atMost', value: 5 } as const;
    const written = orderSchema({ without: ['customer'] }).write({
      filters: { total: { conditions: [condition] } },
    });
    expect(written['filters']).toEqual([{ columnId: 'total', operator: 'atMost', value: 5 }]);
  });

  it.each<[string, object]>([
    ['a filter without conditions', { filters: { total: {} } }],
    ['no list of sort keys', { sort: null }],
    ['no columns', { visibility: null, groupBy: 'status' }],
  ])('takes a state that is not right as `setState` does, with %s', (_, wrong) => {
    const schema = orderSchema();
    expect(schema.write(wrong)).toEqual(schema.write({}));
    expect(schema.read({}, wrong)).toMatchObject({ state: {}, changes: [], kept: [] });
  });

  it('takes a column that is there twice as `setState` does, the first time', () => {
    const twice: WjGridState = {
      sort: [
        { columnId: 'total', direction: 'asc' },
        { columnId: 'total', direction: 'desc' },
      ],
      groupBy: ['status', 'status'],
    };
    const schema = orderSchema();
    const read = schema.read(schema.write(twice), twice);
    expect(read.state).toEqual({
      sort: [{ columnId: 'total', direction: 'asc' }],
      groupBy: ['status'],
    });
    expect(read.changes).toEqual([]);
  });

  it('is silent on more sort keys than the server takes', () => {
    expect(orderSchema({ maxSortKeys: 1 }).write(FULL)['sort']).toBeNull();
  });
});
