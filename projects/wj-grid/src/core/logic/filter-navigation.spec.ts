import { filterFocusAt, nextFilterCell, recoverFilterFocus } from './filter-navigation';
import { type GridDims, type KeyMods, RESERVED, cellFocusAt } from './grid-navigation';

const IDS = ['a', 'b', 'c'];
const KEYS = { top: [], data: [1, 2], bottom: [] };
const NONE: KeyMods = { ctrl: false, meta: false, shift: false, alt: false };

function dims(options: Partial<GridDims> = {}): GridDims {
  return { rowCount: 2, columnCount: 3, rtl: false, pageTarget: (row) => row, ...options };
}

describe('nextFilterCell (#273, D15)', () => {
  const onB = filterFocusAt(1, IDS);

  it.each([
    ['ArrowUp', { row: 0, column: 1 }],
    ['ArrowDown', { row: 1, column: 1 }],
    ['ArrowLeft', { filterColumn: 0 }],
    ['ArrowRight', { filterColumn: 2 }],
    ['Home', { filterColumn: 0 }],
    ['End', { filterColumn: 2 }],
    ['PageDown', null],
    [' ', null],
  ])('moves from a filter cell with %s', (key, target) => {
    expect(nextFilterCell(onB, key, NONE, dims())).toEqual(target);
  });

  it('swaps Left and Right in right-to-left', () => {
    expect(nextFilterCell(onB, 'ArrowLeft', NONE, dims({ rtl: true }))).toEqual({
      filterColumn: 2,
    });
  });

  it('stops at the edges, and stays without rows', () => {
    expect(nextFilterCell(filterFocusAt(2, IDS), 'ArrowRight', NONE, dims())).toEqual({
      filterColumn: 2,
    });
    expect(nextFilterCell(onB, 'ArrowDown', NONE, dims({ rowCount: 0 }))).toBe(RESERVED);
  });

  it('goes in from the leaf header and from the first row only', () => {
    const at = (row: number) => cellFocusAt(row, 2, KEYS, IDS, 'navigation');
    expect(nextFilterCell(at(0), 'ArrowDown', NONE, dims())).toEqual({ filterColumn: 2 });
    expect(nextFilterCell(at(1), 'ArrowUp', NONE, dims())).toEqual({ filterColumn: 2 });
    expect(nextFilterCell(at(2), 'ArrowUp', NONE, dims())).toBeNull();
    expect(nextFilterCell(at(0), 'ArrowUp', NONE, dims())).toBeNull();
  });

  it('leaves keys with a modifier, and group cells', () => {
    expect(nextFilterCell(onB, 'Home', { ...NONE, ctrl: true }, dims())).toBeNull();
    const group = {
      kind: 'group',
      groupId: 'g',
      originColumnId: 'a',
      mode: 'navigation',
    } as const;
    expect(nextFilterCell(group, 'ArrowDown', NONE, dims())).toBeNull();
  });
});

describe('recoverFilterFocus (#273, D18)', () => {
  const open = { ...filterFocusAt(1, IDS), mode: 'interaction' } as const;

  it('keeps the same object while nothing changes, and the mode while the column moves', () => {
    expect(recoverFilterFocus(open, IDS, true)).toBe(open);
    expect(recoverFilterFocus(open, ['b', 'a', 'c'], true)).toEqual({ ...open, column: 0 });
  });

  it('takes the column in the place of one that went, in navigation mode', () => {
    expect(recoverFilterFocus(open, ['a', 'c'], true)).toEqual(filterFocusAt(1, ['a', 'c']));
    expect(recoverFilterFocus(open, ['a'], true)).toEqual(filterFocusAt(0, ['a']));
  });

  it('gives nothing when the row or the columns go', () => {
    expect(recoverFilterFocus(open, IDS, false)).toBeNull();
    expect(recoverFilterFocus(open, [], true)).toBeNull();
  });
});
