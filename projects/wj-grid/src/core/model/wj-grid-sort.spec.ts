import {
  WjGridSortKey,
  applySortAction,
  applySortChoice,
  applySortCommand,
  effectiveKeys,
} from './wj-grid-sort';

/* The sort after a header sort, plain and additive, and after a sort item of the header menu. */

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

describe('applySortChoice (#606, D5)', () => {
  it('sorts by the key alone, after which come the keys without effect', () => {
    expect(applySortChoice([asc('x'), asc('a'), desc('b')], desc('c'), sortable)).toEqual([
      desc('c'),
      asc('x'),
    ]);
  });

  it('removes every key that has effect', () => {
    expect(applySortChoice([asc('x'), asc('a')], null, sortable)).toEqual([asc('x')]);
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

  describe('ineffective keys', () => {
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

describe('applySortCommand', () => {
  describe('asc and desc', () => {
    it('sets the direction of a key and keeps its position', () => {
      expect(applySortCommand([asc('a'), asc('b')], 'b', 'desc', sortable)).toEqual([
        asc('a'),
        desc('b'),
      ]);
      expect(applySortCommand([desc('a'), asc('b')], 'a', 'asc', sortable)).toEqual([
        asc('a'),
        asc('b'),
      ]);
    });

    it('leaves a key already in that direction as it is', () => {
      expect(applySortCommand([asc('a'), desc('b')], 'b', 'desc', sortable)).toEqual([
        asc('a'),
        desc('b'),
      ]);
    });

    it('makes another column the only key', () => {
      expect(applySortCommand([asc('a'), asc('b')], 'c', 'desc', sortable)).toEqual([desc('c')]);
      expect(applySortCommand([], 'c', 'asc', sortable)).toEqual([asc('c')]);
    });
  });

  describe('add', () => {
    it('appends a column that is not a key, ascending', () => {
      expect(applySortCommand([desc('a')], 'b', 'add', sortable)).toEqual([desc('a'), asc('b')]);
    });

    it('leaves a key unchanged', () => {
      expect(applySortCommand([asc('a'), desc('b')], 'b', 'add', sortable)).toEqual([
        asc('a'),
        desc('b'),
      ]);
    });
  });

  describe('remove', () => {
    it('removes a key; the others keep their order', () => {
      expect(applySortCommand([asc('a'), desc('b'), asc('c')], 'b', 'remove', sortable)).toEqual([
        asc('a'),
        asc('c'),
      ]);
    });

    it('leaves a column that is not a key unchanged', () => {
      expect(applySortCommand([asc('a')], 'b', 'remove', sortable)).toEqual([asc('a')]);
    });
  });

  describe('ineffective keys', () => {
    it('keeps keys of missing or non-sortable columns in place', () => {
      const sort = [asc('a'), asc('gone'), desc('b')];
      expect(applySortCommand(sort, 'b', 'asc', sortable)).toEqual([
        asc('a'),
        asc('gone'),
        asc('b'),
      ]);
      expect(applySortCommand(sort, 'a', 'remove', sortable)).toEqual([asc('gone'), desc('b')]);
      expect(applySortCommand(sort, 'c', 'add', sortable)).toEqual([...sort, asc('c')]);
      expect(applySortCommand(sort, 'c', 'desc', sortable)).toEqual([desc('c'), asc('gone')]);
    });

    it('acts on the effective key of a column, not a ghost before it', () => {
      expect(applySortCommand([asc('ghost'), asc('a')], 'a', 'desc', sortable)).toEqual([
        asc('ghost'),
        desc('a'),
      ]);
    });

    it('drops repeated keys of a sortable column', () => {
      expect(applySortCommand([asc('a'), desc('a')], 'a', 'remove', sortable)).toEqual([]);
    });

    it('changes nothing for a column that is not sortable', () => {
      expect(applySortCommand([asc('a')], 'ghost', 'add', sortable)).toEqual([asc('a')]);
    });
  });

  it('does not change its input', () => {
    const sort = Object.freeze([asc('a'), desc('b')]);
    for (const command of ['asc', 'desc', 'add', 'remove'] as const) {
      applySortCommand(sort, 'b', command, sortable);
      applySortCommand(sort, 'c', command, sortable);
    }
    expect(sort).toEqual([asc('a'), desc('b')]);
  });
});
