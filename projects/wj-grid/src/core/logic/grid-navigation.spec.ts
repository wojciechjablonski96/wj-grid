import {
  CellFocus,
  GridDims,
  GridPosition,
  KeyMods,
  RESERVED,
  RowKeys,
  cardFocusAt,
  cellFocusAt,
  nextCell,
  recoverFocus,
} from './grid-navigation';
import type { RowPlace } from './row-sections';
import { fixedOffsets, pageTarget } from './row-offsets';

const NONE: KeyMods = { ctrl: false, meta: false, shift: false, alt: false };
const CTRL: KeyMods = { ...NONE, ctrl: true };
const CMD: KeyMods = { ...NONE, meta: true };
const SHIFT: KeyMods = { ...NONE, shift: true };
const ALT: KeyMods = { ...NONE, alt: true };
// 100 rows of 2 rem and a page of 18 rem: Page keys move by 9 rows.
const DIMS: GridDims = {
  rowCount: 100,
  columnCount: 5,
  pageTarget: (row, direction) => pageTarget(fixedOffsets(100, 2), row, direction, 18, 2),
  rtl: false,
};

function at(row: number, column: number): GridPosition {
  return { row, column };
}

describe('nextCell', () => {
  it.each<[string, GridPosition, string, KeyMods, GridPosition | null | typeof RESERVED]>([
    ['ArrowDown moves one row down', at(5, 2), 'ArrowDown', NONE, at(6, 2)],
    ['ArrowDown stops at the last row', at(100, 2), 'ArrowDown', NONE, at(100, 2)],
    ['ArrowUp moves into the header', at(1, 2), 'ArrowUp', NONE, at(0, 2)],
    ['ArrowUp stops at the header', at(0, 2), 'ArrowUp', NONE, at(0, 2)],
    ['ArrowRight moves one column', at(5, 2), 'ArrowRight', NONE, at(5, 3)],
    ['ArrowRight does not wrap', at(5, 4), 'ArrowRight', NONE, at(5, 4)],
    ['ArrowLeft does not wrap', at(5, 0), 'ArrowLeft', NONE, at(5, 0)],
    ['Home goes to the first column', at(5, 3), 'Home', NONE, at(5, 0)],
    ['End goes to the last column', at(5, 1), 'End', NONE, at(5, 4)],
    ['Home works on the header', at(0, 3), 'Home', NONE, at(0, 0)],
    ['Ctrl+Home goes to the first header cell', at(50, 3), 'Home', CTRL, at(0, 0)],
    ['Ctrl+End goes to the last cell', at(5, 1), 'End', CTRL, at(100, 4)],
    ['Cmd counts as Ctrl', at(50, 3), 'Home', CMD, at(0, 0)],
    ['PageDown moves by a page', at(5, 2), 'PageDown', NONE, at(14, 2)],
    ['PageDown stops at the last row', at(95, 2), 'PageDown', NONE, at(100, 2)],
    ['PageDown from the header', at(0, 2), 'PageDown', NONE, at(9, 2)],
    ['PageUp moves by a page', at(20, 2), 'PageUp', NONE, at(11, 2)],
    ['PageUp stops at row 1', at(5, 2), 'PageUp', NONE, at(1, 2)],
    ['PageUp on row 1 stays', at(1, 2), 'PageUp', NONE, at(1, 2)],
    ['PageUp on the header stays', at(0, 2), 'PageUp', NONE, at(0, 2)],
    ['Space is reserved', at(5, 2), ' ', NONE, RESERVED],
    ['Shift+Space is reserved', at(5, 2), ' ', SHIFT, RESERVED],
    ['Ctrl+Space is left alone', at(5, 2), ' ', CTRL, null],
    ['Shift+ArrowDown is reserved', at(5, 2), 'ArrowDown', SHIFT, RESERVED],
    ['Shift+Home is left alone', at(5, 2), 'Home', SHIFT, null],
    ['Alt+ArrowDown is left alone', at(5, 2), 'ArrowDown', ALT, null],
    ['Ctrl+ArrowDown is left alone', at(5, 2), 'ArrowDown', CTRL, null],
    ['Cmd+ArrowLeft is left alone', at(5, 2), 'ArrowLeft', CMD, null],
    ['Ctrl+PageDown is left alone', at(5, 2), 'PageDown', CTRL, null],
    ['Enter belongs to the interaction mode', at(5, 2), 'Enter', NONE, null],
    ['F2 belongs to the interaction mode', at(5, 2), 'F2', NONE, null],
    ['a letter is left alone', at(5, 2), 'a', NONE, null],
  ])('%s', (_, pos, key, mods, expected) => {
    expect(nextCell(pos, key, mods, DIMS)).toEqual(expected);
  });

  it('swaps left and right in right-to-left', () => {
    const rtl = { ...DIMS, rtl: true };
    expect(nextCell(at(5, 2), 'ArrowLeft', NONE, rtl)).toEqual(at(5, 3));
    expect(nextCell(at(5, 2), 'ArrowRight', NONE, rtl)).toEqual(at(5, 1));
  });

  it('keeps PageDown and Ctrl+End on the header when there are no rows', () => {
    const empty = { ...DIMS, rowCount: 0 };
    expect(nextCell(at(0, 1), 'PageDown', NONE, empty)).toEqual(at(0, 1));
    expect(nextCell(at(0, 1), 'End', CTRL, empty)).toEqual(at(0, 4));
  });
});

describe('nextCell in card layout (#328, D8 and D10)', () => {
  const CARDS: GridDims = { ...DIMS, columnCount: 1, firstRow: 1 };

  it.each<[string, number, string, KeyMods, number]>([
    ['ArrowUp stops at the first card', 1, 'ArrowUp', NONE, 1],
    ['ArrowUp moves to the previous card', 6, 'ArrowUp', NONE, 5],
    ['ArrowDown moves to the next card', 5, 'ArrowDown', NONE, 6],
    ['ArrowDown stops at the last card', 100, 'ArrowDown', NONE, 100],
    ['ArrowLeft stays', 5, 'ArrowLeft', NONE, 5],
    ['ArrowRight stays', 5, 'ArrowRight', NONE, 5],
    ['Home stays', 5, 'Home', NONE, 5],
    ['End stays', 5, 'End', NONE, 5],
    ['Ctrl+Home goes to the first card', 50, 'Home', CTRL, 1],
    ['Ctrl+End goes to the last card', 5, 'End', CTRL, 100],
    ['PageDown moves by a page', 5, 'PageDown', NONE, 14],
    ['PageUp stops at the first card', 5, 'PageUp', NONE, 1],
  ])('%s', (_, row, key, mods, expected) => {
    expect(nextCell(at(row, 0), key, mods, CARDS)).toEqual(at(expected, 0));
  });

  it('leaves Enter and F2 to the interaction mode, and keeps Space', () => {
    expect(nextCell(at(5, 0), 'Enter', NONE, CARDS)).toBeNull();
    expect(nextCell(at(5, 0), 'F2', NONE, CARDS)).toBeNull();
    expect(nextCell(at(5, 0), ' ', NONE, CARDS)).toBe(RESERVED);
  });
});

describe('cardFocusAt (#328, D9)', () => {
  const ids = ['photo', 'name', 'city'];
  const home = { column: 1, columnId: 'name' };
  const keys: RowKeys = { top: ['t'], data: ['a', 'b'], bottom: [] };

  it('keeps the table column of the previous cell, in navigation mode', () => {
    const previous = cellFocusAt(2, 2, keys, ids, 'interaction');

    expect(cardFocusAt(3, keys, previous, home)).toEqual(
      cellFocusAt(3, 2, keys, ids, 'navigation'),
    );
  });

  it('starts on the home column without a previous cell, or from a group cell', () => {
    const onHome = cellFocusAt(2, 1, keys, ids, 'navigation');

    expect(cardFocusAt(2, keys, null, home)).toEqual(onHome);
    expect(
      cardFocusAt(
        2,
        keys,
        { kind: 'group', groupId: 'g', originColumnId: 'city', mode: 'navigation' },
        home,
      ),
    ).toEqual(onHome);
  });

  it('takes the header row to the first card', () => {
    expect(cardFocusAt(0, keys, null, home)).toMatchObject({
      row: 1,
      place: { section: 'top', index: 0 },
      rowKey: 't',
    });
  });
});

describe('recoverFocus in card layout (#328, D8 and D9)', () => {
  const ids = ['photo', 'name', 'city'];
  const home = { column: 1, columnId: 'name' };
  const CARDS = { layout: 'cards', home } as const;
  const EMPTY: RowKeys = { top: [], data: [], bottom: [] };
  const KEYS: RowKeys = { top: [], data: ['a', 'b', 'c'], bottom: [] };

  function focusAt(
    row: number,
    column: number,
    keys = KEYS,
    mode: CellFocus['mode'] = 'navigation',
  ) {
    return cellFocusAt(row, column, keys, ids, mode);
  }

  it('has no active card without columns', () => {
    expect(recoverFocus(focusAt(1, 0), KEYS, [], true, CARDS)).toBeNull();
  });

  it('parks the focus as it is while every section is empty, the header row included', () => {
    const card = focusAt(2, 2, KEYS, 'interaction');
    const header = focusAt(0, 2);

    expect(recoverFocus(card, EMPTY, ids, true, CARDS)).toBe(card);
    expect(recoverFocus(header, EMPTY, ids, true, CARDS)).toBe(header);
    expect(recoverFocus(null, EMPTY, ids, false, CARDS)).toBeNull();
  });

  it('starts on the first card and the home column', () => {
    expect(recoverFocus(null, KEYS, ids, false, CARDS)).toEqual(focusAt(1, 1));
  });

  it('takes the first card of the pinned top rows, when there are some', () => {
    const keys = { ...KEYS, top: ['t'] };

    expect(recoverFocus(null, keys, ids, false, CARDS)).toEqual(focusAt(1, 1, keys));
  });

  it('goes from the header row to the first card, keeping the column of a user who moved', () => {
    expect(recoverFocus(focusAt(0, 2), KEYS, ids, true, CARDS)).toEqual(focusAt(1, 2));
  });

  it('takes the home column until the user moves, after the first render as a table', () => {
    expect(recoverFocus(focusAt(1, 0), KEYS, ids, false, CARDS)).toEqual(focusAt(1, 1));
  });

  it('finds a parked card by its key, with the table column', () => {
    const parked = { ...CARDS, parked: true };
    const keys = { ...KEYS, data: ['x', 'b'] };

    expect(recoverFocus(focusAt(2, 2), KEYS, ids, true, parked)).toEqual(focusAt(2, 2));
    expect(recoverFocus(focusAt(2, 2), keys, ids, true, parked)).toEqual(focusAt(2, 2, keys));
  });

  it('goes to the first card when the key of a parked card is gone', () => {
    const keys = { ...KEYS, data: ['x', 'y', 'z'] };

    expect(recoverFocus(focusAt(3, 2), keys, ids, true, { ...CARDS, parked: true })).toEqual(
      focusAt(1, 2, keys),
    );
  });

  it('goes to the first card from a parked header', () => {
    expect(recoverFocus(focusAt(0, 2), KEYS, ids, true, { ...CARDS, parked: true })).toEqual(
      focusAt(1, 2),
    );
  });

  it('follows the key, else keeps the index clamped, as in table layout', () => {
    const moved = { ...KEYS, data: ['c', 'a', 'b'] };
    const shorter = { ...KEYS, data: ['a', 'b'] };

    expect(recoverFocus(focusAt(3, 2), moved, ids, true, CARDS)).toEqual(focusAt(1, 2, moved));
    expect(recoverFocus(focusAt(3, 2), shorter, ids, true, CARDS)).toEqual(focusAt(2, 2, shorter));
  });

  it('goes to the data card next to an emptied pinned section', () => {
    const pinned = { top: ['t'], data: ['a', 'b'], bottom: ['total'] };
    const noTop = { ...pinned, top: [] };
    const noBottom = { ...pinned, bottom: [] };

    expect(recoverFocus(focusAt(1, 2, pinned), noTop, ids, true, CARDS)).toEqual(
      focusAt(1, 2, noTop),
    );
    expect(recoverFocus(focusAt(4, 2, pinned), noBottom, ids, true, CARDS)).toEqual(
      focusAt(3, 2, noBottom),
    );
  });

  it('keeps the mode on the same card, and drops it on another', () => {
    const open = focusAt(2, 2, KEYS, 'interaction');

    expect(recoverFocus(open, { ...KEYS, data: ['b'] }, ids, true, CARDS)?.mode).toBe(
      'interaction',
    );
    expect(recoverFocus(open, { ...KEYS, data: ['a', 'c'] }, ids, true, CARDS)?.mode).toBe(
      'navigation',
    );
  });

  it('returns the same object when nothing changed', () => {
    const active = focusAt(2, 2);

    expect(recoverFocus(active, { ...KEYS, data: [...KEYS.data] }, ids, true, CARDS)).toBe(active);
  });

  it('brings the table column back after table, cards, table, even while it is hidden', () => {
    const narrow = ['name'];
    const inTable = focusAt(2, 2);

    const inCards = recoverFocus(inTable, KEYS, narrow, true, CARDS);
    const next = cardFocusAt(3, KEYS, inCards, home);

    expect(inCards).toBe(inTable);
    expect(recoverFocus(next, KEYS, ids, true)).toEqual(focusAt(3, 2));
    expect(recoverFocus(next, KEYS, narrow, true)).toMatchObject({
      row: 3,
      column: 0,
      columnId: 'name',
    });
  });
});

describe('recoverFocus with rows in groups (#285, D7)', () => {
  const ids = ['name'];
  const group = { path: 'g' };
  const at = (row: number, rowKey: unknown): CellFocus => ({
    kind: 'cell',
    row,
    column: 0,
    rowKey,
    columnId: 'name',
    place: { section: 'data', index: row - 1 },
    mode: 'navigation',
  });
  const keys = (data: readonly unknown[], heir: unknown): RowKeys => ({
    top: [],
    data,
    bottom: [],
    heirOf: () => heir,
  });

  it('goes to the group row that stands for a row no longer shown', () => {
    expect(recoverFocus(at(3, 'b'), keys([group, 'x', 'y', 'z'], group), ids, true)).toEqual(
      at(1, group),
    );
  });

  it('keeps the index when there is none, or it is on another page', () => {
    const next = at(3, 'y');
    expect(recoverFocus(at(3, 'b'), keys([group, 'x', 'y', 'z'], null), ids, true)).toEqual(next);
    expect(recoverFocus(at(3, 'b'), keys(['w', 'x', 'y', 'z'], group), ids, true)).toEqual(next);
  });
});

describe('recoverFocus', () => {
  const ids = ['name', 'age', 'city'];

  function cell(
    row: number,
    column: number,
    rowKey: unknown,
    mode: CellFocus['mode'] = 'navigation',
  ) {
    const place: RowPlace = row === 0 ? { section: 'header' } : { section: 'data', index: row - 1 };
    return {
      kind: 'cell',
      row,
      column,
      place,
      rowKey,
      columnId: ids[column],
      mode,
    } satisfies CellFocus;
  }

  /** The keys of a grid without pinned rows. */
  function plain(data: readonly unknown[]): RowKeys {
    return { top: [], data, bottom: [] };
  }

  it('has no active cell without columns', () => {
    expect(recoverFocus(cell(1, 0, 'a'), plain(['a']), [], true)).toBeNull();
  });

  it('starts on the first data cell, or on the first header cell without rows', () => {
    expect(recoverFocus(null, plain(['a', 'b']), ids, false)).toEqual(cell(1, 0, 'a'));
    expect(recoverFocus(null, plain([]), ids, false)).toEqual(cell(0, 0, null));
  });

  it('follows the row key to its new index', () => {
    expect(recoverFocus(cell(7, 1, 'k7'), plain(['x', 'y', 'k7']), ids, true)).toEqual(
      cell(3, 1, 'k7'),
    );
  });

  it('keeps the mode when the same cell only changed index', () => {
    const active = cell(7, 1, 'k7', 'interaction');
    expect(recoverFocus(active, plain(['x', 'y', 'k7']), ids, true)?.mode).toBe('interaction');
  });

  it('falls back to the old index when the row is gone, in navigation mode', () => {
    const active = cell(2, 1, 'gone', 'interaction');
    expect(recoverFocus(active, plain(['a', 'b', 'c']), ids, true)).toEqual(cell(2, 1, 'b'));
  });

  it('clamps the index to a shorter list', () => {
    expect(recoverFocus(cell(9, 0, 'gone'), plain(['a', 'b']), ids, true)).toEqual(cell(2, 0, 'b'));
  });

  it('goes to the header when the list is empty', () => {
    expect(recoverFocus(cell(3, 2, 'c'), plain([]), ids, true)).toEqual(cell(0, 2, null));
  });

  it('takes rows arriving after an empty load before the first move, and only then', () => {
    expect(recoverFocus(cell(0, 1, null), plain(['a']), ids, false)).toEqual(cell(1, 1, 'a'));
    const header = cell(0, 1, null);
    expect(recoverFocus(header, plain(['a']), ids, true)).toBe(header);
  });

  it('finds a moved column by id, and clamps a removed one', () => {
    expect(recoverFocus(cell(1, 0, 'a'), plain(['a']), ['age', 'name'], true)).toEqual({
      ...cell(1, 1, 'a'),
      columnId: 'name',
    });
    expect(recoverFocus(cell(1, 2, 'a'), plain(['a']), ['name', 'age'], true)).toEqual(
      cell(1, 1, 'a'),
    );
  });

  it('returns the same object when nothing changed', () => {
    const active = cell(2, 1, 'b');
    expect(recoverFocus(active, plain(['a', 'b']), ids, true)).toBe(active);
  });
});

describe('recoverFocus with pinned rows', () => {
  const ids = ['name', 'age'];
  const range = (count: number) => Array.from({ length: count }, (_, i) => i);
  // Data 0 is row 3, data 49 row 52, the totals row 53.
  const KEYS: RowKeys = { top: ['t0', 't1'], data: range(50), bottom: ['total'] };

  function focusAt(row: number, keys: RowKeys = KEYS, mode: CellFocus['mode'] = 'interaction') {
    return cellFocusAt(row, 0, keys, ids, mode);
  }

  /** The row, place and mode of a recovered cell. */
  function summary(focus: CellFocus | null) {
    return focus && { row: focus.row, place: focus.place, mode: focus.mode };
  }

  it('keeps the totals row when the app gives a new array of equal keys', () => {
    const active = focusAt(53);
    expect(recoverFocus(active, { ...KEYS, bottom: ['total'] }, ids, true)).toBe(active);
  });

  it('keeps the totals row below more data rows, in its mode', () => {
    const next = recoverFocus(focusAt(53), { ...KEYS, data: range(60) }, ids, true);
    expect(summary(next)).toEqual({
      row: 63,
      place: { section: 'bottom', index: 0 },
      mode: 'interaction',
    });
  });

  it('keeps the bottom index when the bottom key is gone, in navigation mode', () => {
    const before = { ...KEYS, bottom: ['a'] };
    const next = recoverFocus(
      focusAt(53, before),
      { ...KEYS, bottom: ['b'], data: range(60) },
      ids,
      true,
    );
    expect(summary(next)).toEqual({
      row: 63,
      place: { section: 'bottom', index: 0 },
      mode: 'navigation',
    });
  });

  it('looks for a key in its own section only', () => {
    const before = { ...KEYS, bottom: [0] };
    const next = recoverFocus(focusAt(53, before), before, ids, true);
    expect(summary(next)).toEqual({
      row: 53,
      place: { section: 'bottom', index: 0 },
      mode: 'interaction',
    });
  });

  it('goes to the first data row when the top rows are removed', () => {
    const before = { ...KEYS, top: [0, 't1'] };
    const after = { ...KEYS, top: [], data: [5, ...range(50)] };
    expect(summary(recoverFocus(focusAt(1, before), after, ids, true))).toEqual({
      row: 1,
      place: { section: 'data', index: 0 },
      mode: 'navigation',
    });
  });

  it('goes to the last data row when the bottom rows are removed', () => {
    expect(summary(recoverFocus(focusAt(53), { ...KEYS, bottom: [] }, ids, true))).toEqual({
      row: 52,
      place: { section: 'data', index: 49 },
      mode: 'navigation',
    });
  });

  it('keeps the top index when the top key is gone', () => {
    const before = { ...KEYS, top: ['a', 'b'] };
    const next = recoverFocus(focusAt(2, before), { ...KEYS, top: ['a', 'c'] }, ids, true);
    expect(summary(next)).toEqual({
      row: 2,
      place: { section: 'top', index: 1 },
      mode: 'navigation',
    });
  });

  it('keeps the data index below new top rows when the data key is gone', () => {
    const before = { ...KEYS, data: ['x', 'y'] };
    const active = focusAt(3, before);
    const next = recoverFocus(active, { ...KEYS, top: ['p', 'q', 'r'], data: ['y'] }, ids, true);
    expect(summary(next)).toEqual({
      row: 4,
      place: { section: 'data', index: 0 },
      mode: 'navigation',
    });
    expect(next).not.toBe(active);
  });

  it('gives a new object when the same row keeps its number in a new place', () => {
    const before = { top: [], data: ['w', 'x', 'y'], bottom: [] };
    const active = focusAt(2, before);
    const next = recoverFocus(active, { top: ['p'], data: ['x', 'y'], bottom: [] }, ids, true);
    expect(summary(next)).toEqual({
      row: 2,
      place: { section: 'data', index: 0 },
      mode: 'interaction',
    });
    expect(next).not.toBe(active);
  });

  it('returns the same object for a new data array of equal keys', () => {
    const active = focusAt(3);
    expect(recoverFocus(active, { ...KEYS, data: range(50) }, ids, true)).toBe(active);
  });

  it('clamps a removed column, in navigation mode', () => {
    const next = recoverFocus(cellFocusAt(3, 1, KEYS, ids, 'interaction'), KEYS, ['name'], true);
    expect(next).toMatchObject({ row: 3, column: 0, columnId: 'name', mode: 'navigation' });
  });

  it.each([1, 53])('goes to the header from row %s when every section empties', (row) => {
    const empty = { top: [], data: [], bottom: [] };
    expect(summary(recoverFocus(focusAt(row), empty, ids, true))).toEqual({
      row: 0,
      place: { section: 'header' },
      mode: 'navigation',
    });
  });

  it('takes rows arriving before the first move to row 1, the first top row', () => {
    const none = { top: [], data: [], bottom: [] };
    const header = focusAt(0, none, 'navigation');
    const after = { top: ['t'], data: [0, 1, 2], bottom: [] };
    expect(summary(recoverFocus(header, after, ids, false))).toEqual({
      row: 1,
      place: { section: 'top', index: 0 },
      mode: 'navigation',
    });
  });

  it('keeps the header, in its mode, once the user moved', () => {
    const header = focusAt(0, { top: [], data: [], bottom: [] });
    const after = { top: ['t'], data: [0, 1, 2], bottom: [] };
    expect(recoverFocus(header, after, ids, true)).toBe(header);
  });

  it('starts on row 1, the first top row, column 0', () => {
    const after = { top: ['t'], data: [0, 1, 2], bottom: [] };
    expect(recoverFocus(null, after, ids, false)).toMatchObject({
      row: 1,
      column: 0,
      place: { section: 'top', index: 0 },
      rowKey: 't',
      mode: 'navigation',
    });
  });
});
