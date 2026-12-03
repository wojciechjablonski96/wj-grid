import { sanitizeState } from './grid-state';

describe('sanitizeState (#266, D6)', () => {
  it('keeps a well-formed state as it is', () => {
    const state = {
      sort: [{ columnId: 'name', direction: 'asc' as const }],
      widths: { name: 12 },
      order: ['name', 'age'],
      visibility: { age: false },
      pinning: { name: 'start' as const },
      openColumnGroups: { details: true },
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

  it('ignores members it does not know', () => {
    expect(sanitizeState({ filters: [], version: 2 })).toEqual({ state: {}, dropped: [] });
  });
});
