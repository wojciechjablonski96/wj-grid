import { sanitizePivot } from './pivot-model';

/** What is kept, and what is dropped. */
function clean(raw: unknown) {
  const dropped: string[] = [];
  return { pivot: sanitizePivot(raw, 'pivot', dropped), dropped };
}

describe('sanitizePivot (#888, D1)', () => {
  it('keeps what is right', () => {
    const pivot = {
      columns: ['year', 'quarter'],
      values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'average' }],
    };
    expect(clean(pivot)).toEqual({ pivot, dropped: [] });
  });

  it.each([['x'], [3], [[]], [true]])('is null for %j, which is no object', (raw) => {
    expect(clean(raw)).toEqual({ pivot: null, dropped: ['pivot'] });
  });

  it.each([[null], [undefined]])('is null for %j, which drops nothing', (raw) => {
    expect(clean(raw)).toEqual({ pivot: null, dropped: [] });
  });

  it('is empty without its lists', () => {
    expect(clean({})).toEqual({ pivot: { columns: [], values: [] }, dropped: [] });
  });

  it('drops a list that is none', () => {
    expect(clean({ columns: 'year', values: {} })).toEqual({
      pivot: { columns: [], values: [] },
      dropped: ['pivot.columns', 'pivot.values'],
    });
  });

  it('leaves out of the columns what is no text and what is there already', () => {
    expect(clean({ columns: ['year', 3, 'year', null, 'quarter'] })).toEqual({
      pivot: { columns: ['year', 'quarter'], values: [] },
      dropped: ['pivot.columns.1', 'pivot.columns.2', 'pivot.columns.3'],
    });
  });

  it('leaves out a value without a column, or with the total of one before', () => {
    const values = [
      { columnId: 'hours', aggregate: 'sum' },
      { aggregate: 'sum' },
      'hours',
      { columnId: 'hours', aggregate: 'sum' },
      { columnId: 'hours' },
      { columnId: 'hours' },
    ];
    expect(clean({ values })).toEqual({
      pivot: {
        columns: [],
        values: [{ columnId: 'hours', aggregate: 'sum' }, { columnId: 'hours' }],
      },
      dropped: ['pivot.values.1', 'pivot.values.2', 'pivot.values.3', 'pivot.values.5'],
    });
  });

  it('drops a wrong total alone, and nothing else that it does not know', () => {
    expect(clean({ values: [{ columnId: 'hours', aggregate: 'median', more: 1 }] })).toEqual({
      pivot: { columns: [], values: [{ columnId: 'hours' }] },
      dropped: ['pivot.values.0.aggregate'],
    });
  });
});
