import type { WjGridState } from '../model/wj-grid-state';
import { orderSchema } from './orders.testing';

const NOT_JSON = 'The answer is not a JSON object.';

function problemsOf(answer: unknown, state: WjGridState = {}, schema = orderSchema()): unknown {
  return schema.read(answer, state).problems;
}

/** The problems of one item of the filters, without their place. */
function itemProblems(item: unknown): unknown {
  const problems = orderSchema().read({ filters: [item] }, {}).problems;
  return problems?.map((problem) => problem.replace('filters.0', ''));
}

describe('an answer that is refused (#894, D8)', () => {
  it.each([['{"sort": ['], ['[]'], ['null'], [''], [null], [undefined], [3], [[]]])(
    'is no JSON object: %j',
    (answer) => {
      expect(problemsOf(answer)).toEqual([NOT_JSON]);
    },
  );

  it('has the reasons and nothing else', () => {
    const read = orderSchema().read('no', {});
    expect(read).toEqual({ problems: [NOT_JSON] });
  });

  it.each<[string, unknown, string[]]>([
    ['no object', 'total', [': expected an object.']],
    ['no column', { operator: 'blank' }, ['.columnId: missing.']],
    ['a column of another type', { columnId: 3 }, ['.columnId: expected a text.']],
    [
      'a wrong column, and nothing of what follows',
      { columnId: 'totl', operator: 'near', value: 'x' },
      ['.columnId: no "totl" here; one of customer, status, total, placed, paid.'],
    ],
    [
      'a wrong operator, and nothing of what follows',
      { columnId: 'paid', operator: 'equals', value: 'x' },
      ['.operator: no "equals" here; one of is, blank, notBlank.'],
    ],
    [
      'a missing and a foreign field',
      { columnId: 'total', operator: 'atMost', unit: null },
      ['.value: missing.', '.unit: not in the schema.'],
    ],
    [
      'a number as a text',
      { columnId: 'total', operator: 'atMost', value: '1000' },
      ['.value: expected a number.'],
    ],
    [
      'both ends wrong',
      { columnId: 'total', operator: 'between', value: null, to: Number.NaN },
      ['.value: expected a number.', '.to: expected a number.'],
    ],
    [
      'a day that does not exist',
      { columnId: 'placed', operator: 'equals', value: '2026-02-30' },
      ['.value: "2026-02-30" is not a day.'],
    ],
    [
      'an empty day',
      { columnId: 'placed', operator: 'equals', value: '' },
      ['.value: "" is not a day.'],
    ],
    [
      'a day as a number',
      { columnId: 'placed', operator: 'equals', value: 2026 },
      ['.value: expected a text.'],
    ],
    [
      'a boolean as a text',
      { columnId: 'paid', operator: 'is', value: 'true' },
      ['.value: expected true or false.'],
    ],
    ['no text', { columnId: 'customer', operator: 'contains', values: [] }, ['.values: empty.']],
    [
      'one text without a list',
      { columnId: 'customer', operator: 'contains', values: 'a' },
      ['.values: expected a list.'],
    ],
    [
      'texts that say nothing, and a number',
      { columnId: 'customer', operator: 'contains', values: ['a', ' ', '', '\u00ad', 4] },
      ['.values.2: empty.', '.values.3: empty.', '.values.4: expected a text.'],
    ],
    [
      'a key that is not in the list',
      { columnId: 'status', operator: 'oneOf', values: ['open', 'lost'] },
      ['.values.1: no "lost" here; one of open, late, closed.'],
    ],
  ])('has in an item %s', (_, item, problems) => {
    expect(itemProblems(item)).toEqual(problems);
  });

  it('has all the problems, in the order of the answer', () => {
    const answer = {
      groupBy: ['customer', 'total', 'customer'],
      cannot: 4,
      colour: null,
      filters: [
        { columnId: 'total', operator: 'atMost', value: 5 },
        { columnId: 'total', operator: 'atLeast', value: 2 },
      ],
      sort: [
        { columnId: 'paid', direction: 'up' },
        { columnId: 'total', direction: 'ascending', nulls: 'last' },
        { columnId: 'total', direction: 'descending' },
        7,
      ],
      shownColumns: 'total',
    };
    expect(problemsOf(answer)).toEqual([
      'groupBy.1: no "total" here; one of customer, status.',
      'groupBy.2: "customer" is there twice.',
      'cannot: expected a text.',
      'colour: not in the schema.',
      'filters.1.columnId: "total" is already filtered; use one item with several values, or between.',
      'sort.0.columnId: no "paid" here; one of customer, status, total, placed.',
      'sort.0.direction: no "up" here; one of ascending, descending.',
      'sort.1.nulls: not in the schema.',
      'sort.2.columnId: "total" is there twice.',
      'sort.3: expected an object.',
      'shownColumns: expected a list.',
    ]);
  });

  it('has a part that is not offered, also as null', () => {
    const schema = orderSchema({ parts: ['filters'] });
    expect(problemsOf({ sort: null }, {}, schema)).toEqual(['sort: not in the schema.']);
  });

  it('has more sort keys than the server takes', () => {
    const sort = ['total', 'status'].map((columnId) => ({ columnId, direction: 'ascending' }));
    expect(problemsOf({ sort }, {}, orderSchema({ maxSortKeys: 1 }))).toEqual(['sort: at most 1.']);
    expect(problemsOf({ sort })).toBeUndefined();
  });

  it('changes something else than the filters of a pivot', () => {
    const state: WjGridState = {
      pivot: { columns: ['status'], values: [] },
      groupBy: ['customer'],
      sort: [{ columnId: 'total', direction: 'asc' }],
    };
    const refused = (part: string): string =>
      `${part}: the table shows a pivot; only filters can change.`;
    expect(problemsOf({ shownColumns: [], groupBy: ['status'], sort: [] }, state)).toEqual(
      ['shownColumns', 'groupBy', 'sort'].map(refused),
    );
    const same = {
      sort: [{ columnId: 'total', direction: 'ascending' }],
      groupBy: ['customer'],
      filters: [{ columnId: 'total', operator: 'atMost', value: 5 }],
    };
    expect(problemsOf(same, state)).toBeUndefined();
  });

  it('names a column of `without` only where the answer does', () => {
    const schema = orderSchema({ without: ['customer'] });
    const answer = { groupBy: ['x'], shownColumns: ['customer'], sort: [{ columnId: 'x' }] };
    expect(problemsOf(answer, {}, schema)).toEqual([
      'groupBy.0: no "x" here; one of status.',
      'shownColumns.0: no "customer" here; one of status, total, placed, paid.',
      'sort.0.columnId: no "x" here; one of status, total, placed.',
      'sort.0.direction: missing.',
    ]);
  });
});

describe('an answer that is taken though it is not exact (#894, D8)', () => {
  it('is a text, or without some of its parts', () => {
    const state: WjGridState = { quickFilter: 'a' };
    for (const answer of ['{}', {}, { sort: null }, { sort: undefined }]) {
      expect(orderSchema().read(answer, state)).toEqual({
        state,
        changes: [],
        kept: [],
        cannot: null,
      });
    }
  });

  it('has the words of the model, and none for an empty text', () => {
    expect(orderSchema().read({ cannot: 'No colours.' }, {}).cannot).toBe('No colours.');
    expect(orderSchema().read({ cannot: '' }, {}).cannot).toBeNull();
  });

  it('writes ids, operators, directions and keys with other capitals', () => {
    const answer = {
      sort: [{ columnId: 'TOTAL', direction: 'Descending' }],
      groupBy: ['Status'],
      filters: [{ columnId: 'STATUS', operator: 'ONEOF', values: ['Open'] }],
    };
    expect(orderSchema().read(answer, {}).state).toEqual({
      sort: [{ columnId: 'total', direction: 'desc' }],
      groupBy: ['status'],
      filters: { status: { values: ['open'] } },
    });
  });

  it('prefers the key that is equal, and refuses capitals that fit two', () => {
    const values = {
      status: [
        { key: 'a', label: 'Small' },
        { key: 'A', label: 'Large' },
        { key: 'Bb', label: 'One' },
        { key: 'bB', label: 'Two' },
      ],
    };
    const read = (key: string) =>
      orderSchema({ values }).read(
        { filters: [{ columnId: 'status', operator: 'oneOf', values: [key] }] },
        {},
      );
    expect(read('A').state?.filters).toEqual({ status: { values: ['A'] } });
    expect(read('bb').problems).toEqual(['filters.0.values.0: no "bb" here; one of a, A, Bb, bB.']);
  });

  it('shows the column that is always shown', () => {
    const { state, changes } = orderSchema().read({ shownColumns: ['customer', 'total'] }, {});
    expect(state?.visibility).toEqual({ status: false, paid: false });
    expect(changes).toEqual(['Status hidden', 'Paid hidden']);
  });

  it('never takes an id from what every object inherits', () => {
    expect(problemsOf('{"__proto__": [], "constructor": null}')).toEqual([
      '__proto__: not in the schema.',
      'constructor: not in the schema.',
    ]);
  });
});
