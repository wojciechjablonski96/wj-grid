import { sanitizeState } from './grid-state';

describe('sanitizeState (#266, D6)', () => {
  it('keeps a well-formed state as it is', () => {
    const state = {
      sort: [{ columnId: 'name', direction: 'asc' as const }],
      filters: { name: { values: ['Ann', null] } },
      widths: { name: 12 },
      order: ['name', 'age'],
      visibility: { age: false },
      pinning: { name: 'start' as const },
      openColumnGroups: { details: true },
      groupBy: ['ward'],
      openRowGroups: { '[["ward","A"]]': false },
    };

    expect(sanitizeState(state)).toEqual({ state, dropped: [] });
  });

  it('gives an empty state for nothing, and drops a value that is not an object', () => {
    expect(sanitizeState(undefined)).toEqual({ state: {}, dropped: [] });
    expect(sanitizeState(null)).toEqual({ state: {}, dropped: [] });
    expect(sanitizeState([1])).toEqual({ state: {}, dropped: ['state'] });
    expect(sanitizeState('view')).toEqual({ state: {}, dropped: ['state'] });
  });

  it('drops a field of the wrong type whole, and leaves out an absent one', () => {
    const { state, dropped } = sanitizeState({ sort: {}, widths: [], order: 'name' });

    expect(state).toEqual({});
    expect(dropped).toEqual(['sort', 'order', 'widths']);
  });

  it('keeps the first well-formed sort key of each column', () => {
    const { state, dropped } = sanitizeState({
      sort: [
        { columnId: 'name', direction: 'desc' },
        { columnId: 'name', direction: 'asc' },
        { columnId: 'age', direction: 'up' },
        { columnId: 3, direction: 'asc' },
        'age',
        { columnId: 'gone', direction: 'asc' },
      ],
    });

    expect(state.sort).toEqual([
      { columnId: 'name', direction: 'desc' },
      { columnId: 'gone', direction: 'asc' },
    ]);
    expect(dropped).toEqual(['sort.1', 'sort.2', 'sort.3', 'sort.4']);
  });

  it('keeps the first of each id in the order', () => {
    const { state, dropped } = sanitizeState({ order: ['age', 4, 'name', 'age'] });

    expect(state.order).toEqual(['age', 'name']);
    expect(dropped).toEqual(['order.1', 'order.3']);
  });

  it('keeps finite widths above zero, unclamped', () => {
    const { state, dropped } = sanitizeState({
      widths: { a: 0.5, b: 900, c: 0, d: -2, e: '12', f: Number.NaN, g: Infinity },
    });

    expect(state.widths).toEqual({ a: 0.5, b: 900 });
    expect(dropped).toEqual(['widths.c', 'widths.d', 'widths.e', 'widths.f', 'widths.g']);
  });

  it('keeps booleans in visibility and open groups, and known sides in pinning', () => {
    const { state, dropped } = sanitizeState({
      visibility: { a: false, b: 'no' },
      openColumnGroups: { g: true, h: 1 },
      pinning: { a: 'end', b: 'none', c: 'left' },
    });

    expect(state).toEqual({
      visibility: { a: false },
      openColumnGroups: { g: true },
      pinning: { a: 'end', b: 'none' },
    });
    expect(dropped).toEqual(['visibility.b', 'pinning.c', 'openColumnGroups.h']);
  });

  it('keeps the texts of groupBy, once each, and booleans in openRowGroups (#285)', () => {
    const { state, dropped } = sanitizeState({
      groupBy: ['a', 'a', 3],
      openRowGroups: { x: true, y: null },
    });
    expect(state).toEqual({ groupBy: ['a'], openRowGroups: { x: true } });
    expect(dropped).toEqual(['groupBy.1', 'groupBy.2', 'openRowGroups.y']);
  });

  it('keeps a combined filter, and "none" as a value (#787, D11)', () => {
    const combinedFilter = { join: 'or', items: [{ columnId: 'name', operator: 'blank' }] };
    expect(sanitizeState({ combinedFilter })).toEqual({ state: { combinedFilter }, dropped: [] });
    expect(sanitizeState({ combinedFilter: null })).toEqual({
      state: { combinedFilter: null },
      dropped: [],
    });
  });

  it('drops a combined filter that is no group, and a wrong part of one (#787, D11)', () => {
    expect(sanitizeState({ combinedFilter: [] })).toEqual({
      state: {},
      dropped: ['combinedFilter'],
    });
    expect(sanitizeState({ combinedFilter: { join: 'and', items: ['x'] } })).toEqual({
      state: { combinedFilter: { join: 'and', items: [] } },
      dropped: ['combinedFilter.items[0]'],
    });
  });

  it('keeps a pivot, and "none" as a value (#888, D1)', () => {
    const pivot = { columns: ['year'], values: [{ columnId: 'hours', aggregate: 'sum' }] };
    expect(sanitizeState({ pivot })).toEqual({ state: { pivot }, dropped: [] });
    expect(sanitizeState({ pivot: null })).toEqual({ state: { pivot: null }, dropped: [] });
  });

  it('drops a pivot that is no object, and a wrong part of one (#888, D1)', () => {
    expect(sanitizeState({ pivot: 'year' })).toEqual({ state: {}, dropped: ['pivot'] });
    expect(sanitizeState({ pivot: { columns: ['year', 1] } })).toEqual({
      state: { pivot: { columns: ['year'], values: [] } },
      dropped: ['pivot.columns.1'],
    });
  });

  it('ignores members it does not know', () => {
    expect(sanitizeState({ grouping: [], version: 2 })).toEqual({ state: {}, dropped: [] });
  });

  describe('filters (#272, D10)', () => {
    const filtersOf = (filters: unknown): unknown => sanitizeState({ filters }).state.filters;

    it('keeps conditions, a join, and an empty set, which matches no row', () => {
      const filters = {
        name: {
          conditions: [{ operator: 'contains', value: 'a' }, { operator: 'blank' }],
          join: 'or',
        },
        age: { conditions: [{ operator: 'between', value: 1, to: 5 }] },
        role: { values: [] },
      };
      expect(sanitizeState({ filters })).toEqual({ state: { filters }, dropped: [] });
    });

    it('drops a wrong condition, key or join alone, and names each', () => {
      const filters = {
        name: {
          conditions: [{ operator: 'like', value: 'a' }, { operator: 'blank' }],
          join: 'xor',
        },
        age: {
          conditions: [
            { operator: 'equals', value: NaN },
            { operator: 'between', value: 1 },
            { operator: 'equals', value: 1 },
          ],
        },
        role: { values: ['LEAD', 42] },
      };
      expect(sanitizeState({ filters })).toEqual({
        state: {
          filters: {
            name: { conditions: [{ operator: 'blank' }] },
            age: { conditions: [{ operator: 'equals', value: 1 }] },
            role: { values: ['LEAD'] },
          },
        },
        dropped: [
          'filters.name.conditions.0',
          'filters.name.join',
          'filters.age.conditions.0',
          'filters.age.conditions.1',
          'filters.role.values.1',
        ],
      });
    });

    it('keeps only the parts a condition has (#720)', () => {
      const filters = {
        a: {
          conditions: [
            { operator: 'blank', value: 'x', other: [1] },
            { operator: 'equals', value: 1, to: 2, other: 'x' },
            { operator: 'between', value: 1, to: 2, other: 'x' },
          ],
        },
      };
      expect(filtersOf(filters)).toEqual({
        a: {
          conditions: [
            { operator: 'blank' },
            { operator: 'equals', value: 1 },
            { operator: 'between', value: 1, to: 2 },
          ],
        },
      });
    });

    it('drops an entry with nothing right in it, or with both kinds of filter', () => {
      const blank = { operator: 'blank' };
      expect(
        filtersOf({
          a: { values: [42] },
          b: { conditions: ['blank'] },
          c: { values: ['x'], conditions: [blank] },
          d: 'x',
          e: {},
          f: { conditions: [blank] },
        }),
      ).toEqual({ f: { conditions: [blank] } });
      expect(filtersOf(['name'])).toBeUndefined();
    });
  });
});

describe('The set beside the conditions of a filter (#884, D3)', () => {
  it('keeps a set beside the conditions', () => {
    const conditions = [{ operator: 'startsWith', value: 'a' }];
    const filters = {
      name: { conditions, join: 'or', andValues: ['Ada', null] },
      role: { conditions, andValues: [] },
      city: { conditions: [], andValues: ['Rome'] },
    };
    expect(sanitizeState({ filters })).toEqual({ state: { filters }, dropped: [] });
  });

  it('drops a wrong set, or a wrong key of it, and keeps the conditions', () => {
    const conditions = [{ operator: 'blank' }];
    const filters = {
      a: { conditions, andValues: ['x', 42] },
      b: { conditions, andValues: [42] },
      c: { conditions, andValues: 'x' },
      d: { conditions, andValues: null },
      e: { values: ['x'], andValues: ['y'] },
    };
    expect(sanitizeState({ filters })).toEqual({
      state: {
        filters: {
          a: { conditions, andValues: ['x'] },
          b: { conditions },
          c: { conditions },
          d: { conditions },
          e: { values: ['x'] },
        },
      },
      dropped: [
        'filters.a.andValues.1',
        'filters.b.andValues.0',
        'filters.b.andValues',
        'filters.c.andValues',
        'filters.d.andValues',
        'filters.e.andValues',
      ],
    });
  });

  it('keeps a right set whose conditions are all wrong, not one without a list', () => {
    const filters = {
      a: { conditions: ['blank'], andValues: ['x'] },
      b: { andValues: ['x'] },
      c: { conditions: ['blank'], andValues: [42] },
    };
    expect(sanitizeState({ filters })).toEqual({
      state: { filters: { a: { conditions: [], andValues: ['x'] } } },
      dropped: [
        'filters.a.conditions.0',
        'filters.b',
        'filters.c.conditions.0',
        'filters.c.andValues.0',
        'filters.c.andValues',
        'filters.c',
      ],
    });
  });
});
