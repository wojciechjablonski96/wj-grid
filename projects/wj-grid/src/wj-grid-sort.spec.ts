import { WjGridSortKey, applySortAction, effectiveKeys } from './wj-grid-sort';

/* The state table of docs/designs/wj-grid-260-sorting.md, § 4 (Goal 1, D3, D4). */

const sortable = (id: string): boolean => ['a', 'b', 'c'].includes(id);
const asc = (columnId: string): WjGridSortKey => ({ columnId, direction: 'asc' });
const desc = (columnId: string): WjGridSortKey => ({ columnId, direction: 'desc' });

describe('effectiveKeys', () => {
  it('keeps the first key of each sortable column, in order', () => {
    expect(effectiveKeys([asc('x'), desc('b'), asc('a'), asc('b')], sortable)).toEqual([
      desc('b'),
      asc('a'),
    ]);
  });
});

describe('applySortAction', () => {
  describe('Enter or click (plain)', () => {
    it('sorts by a new column alone, ascending', () => {
      expect(applySortAction([desc('a'), asc('b')], 'c', false, sortable)).toEqual([asc('c')]);
    });

    it('reverses an ascending key and keeps it alone', () => {
      expect(applySortAction([asc('b'), asc('a')], 'a', false, sortable)).toEqual([desc('a')]);
    });

    it('reverses a descending key back to ascending', () => {
      expect(applySortAction([desc('a')], 'a', false, sortable)).toEqual([asc('a')]);
    });
  });

  describe('Shift+Enter or Shift+click (additive)', () => {
    it('appends a new column ascending', () => {
      expect(applySortAction([asc('a')], 'b', true, sortable)).toEqual([asc('a'), asc('b')]);
    });

    it('turns an ascending key descending in place', () => {
      expect(applySortAction([asc('a'), asc('b')], 'a', true, sortable)).toEqual([
        desc('a'),
        asc('b'),
      ]);
    });

    it('removes a descending key', () => {
      expect(applySortAction([asc('a'), desc('b')], 'b', true, sortable)).toEqual([asc('a')]);
    });

    it('removes the last key, back to the input order', () => {
      expect(applySortAction([desc('a')], 'a', true, sortable)).toEqual([]);
    });

    it('starts a sort from nothing', () => {
      expect(applySortAction([], 'a', true, sortable)).toEqual([asc('a')]);
    });
  });

  describe('ineffective keys (D3)', () => {
    it('keeps keys of missing or non-sortable columns after the effective ones', () => {
      expect(applySortAction([asc('gone'), asc('a')], 'b', true, sortable)).toEqual([
        asc('a'),
        asc('b'),
        asc('gone'),
      ]);
      expect(applySortAction([asc('gone'), asc('a')], 'a', false, sortable)).toEqual([
        desc('a'),
        asc('gone'),
      ]);
    });

    it('cycles a column whose first key is effective, not a ghost before it', () => {
      expect(applySortAction([asc('ghost'), asc('a')], 'a', false, sortable)).toEqual([
        desc('a'),
        asc('ghost'),
      ]);
    });

    it('drops repeated keys of a sortable column', () => {
      expect(applySortAction([asc('a'), desc('a')], 'a', true, sortable)).toEqual([desc('a')]);
    });
  });
});
