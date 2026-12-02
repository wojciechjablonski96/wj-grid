import {
  CellFocus,
  GridDims,
  GridPosition,
  KeyMods,
  RESERVED,
  nextCell,
  pageRows,
  recoverFocus,
} from './grid-navigation';

const NONE: KeyMods = { ctrl: false, meta: false, shift: false, alt: false };
const CTRL: KeyMods = { ...NONE, ctrl: true };
const CMD: KeyMods = { ...NONE, meta: true };
const SHIFT: KeyMods = { ...NONE, shift: true };
const ALT: KeyMods = { ...NONE, alt: true };
const DIMS: GridDims = { rowCount: 100, columnCount: 5, pageRows: 9, rtl: false };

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
    ['PageDown moves by pageRows', at(5, 2), 'PageDown', NONE, at(14, 2)],
    ['PageDown stops at the last row', at(95, 2), 'PageDown', NONE, at(100, 2)],
    ['PageDown from the header', at(0, 2), 'PageDown', NONE, at(9, 2)],
    ['PageUp moves by pageRows', at(20, 2), 'PageUp', NONE, at(11, 2)],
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

describe('recoverFocus', () => {
  const ids = ['name', 'age', 'city'];

  function cell(
    row: number,
    column: number,
    rowKey: unknown,
    mode: CellFocus['mode'] = 'navigation',
  ) {
    return { kind: 'cell', row, column, rowKey, columnId: ids[column], mode } satisfies CellFocus;
  }

  it('has no active cell without columns', () => {
    expect(recoverFocus(cell(1, 0, 'a'), ['a'], [], true)).toBeNull();
  });

  it('starts on the first data cell, or on the first header cell without rows', () => {
    expect(recoverFocus(null, ['a', 'b'], ids, false)).toEqual(cell(1, 0, 'a'));
    expect(recoverFocus(null, [], ids, false)).toEqual(cell(0, 0, null));
  });

  it('follows the row key to its new index', () => {
    expect(recoverFocus(cell(7, 1, 'k7'), ['x', 'y', 'k7'], ids, true)).toEqual(cell(3, 1, 'k7'));
  });

  it('keeps the mode when the same cell only changed index', () => {
    const active = cell(7, 1, 'k7', 'interaction');
    expect(recoverFocus(active, ['x', 'y', 'k7'], ids, true)?.mode).toBe('interaction');
  });

  it('falls back to the old index when the row is gone, in navigation mode', () => {
    const active = cell(2, 1, 'gone', 'interaction');
    expect(recoverFocus(active, ['a', 'b', 'c'], ids, true)).toEqual(cell(2, 1, 'b'));
  });

  it('clamps the index to a shorter list', () => {
    expect(recoverFocus(cell(9, 0, 'gone'), ['a', 'b'], ids, true)).toEqual(cell(2, 0, 'b'));
  });

  it('goes to the header when the list is empty', () => {
    expect(recoverFocus(cell(3, 2, 'c'), [], ids, true)).toEqual(cell(0, 2, null));
  });

  it('takes rows arriving after an empty load before the first move, and only then', () => {
    expect(recoverFocus(cell(0, 1, null), ['a'], ids, false)).toEqual(cell(1, 1, 'a'));
    const header = cell(0, 1, null);
    expect(recoverFocus(header, ['a'], ids, true)).toBe(header);
  });

  it('finds a moved column by id, and clamps a removed one', () => {
    expect(recoverFocus(cell(1, 0, 'a'), ['a'], ['age', 'name'], true)).toEqual({
      ...cell(1, 1, 'a'),
      columnId: 'name',
    });
    expect(recoverFocus(cell(1, 2, 'a'), ['a'], ['name', 'age'], true)).toEqual(cell(1, 1, 'a'));
  });

  it('returns the same object when nothing changed', () => {
    const active = cell(2, 1, 'b');
    expect(recoverFocus(active, ['a', 'b'], ids, true)).toBe(active);
  });
});

describe('pageRows', () => {
  it('counts the rows fully below the header, minus one', () => {
    expect(pageRows(440, 40, 40)).toBe(9);
  });

  it('gives the same rows at 200 % font size, where every height doubles', () => {
    expect(pageRows(880, 80, 80)).toBe(9);
  });

  it('is at least 1', () => {
    expect(pageRows(60, 40, 40)).toBe(1);
    expect(pageRows(400, 40, 0)).toBe(1);
  });
});
