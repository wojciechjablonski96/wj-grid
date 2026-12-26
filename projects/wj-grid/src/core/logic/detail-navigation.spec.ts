import { detailUnder, masterCellOf, nextDetailCell } from './detail-navigation';
import { type CellFocus, type KeyMods, RESERVED } from './grid-navigation';

const PLAIN: KeyMods = { alt: false, ctrl: false, meta: false, shift: false };
const cellAt = (row: number): CellFocus => ({
  kind: 'cell',
  row,
  column: 2,
  place: { section: 'data', index: row - 1 },
  rowKey: `r${row}`,
  columnId: 'c',
  mode: 'navigation',
});
/** Rows 1 to 4, of which 1 and 4 have an open detail. */
const rows = { rowCount: 4, hasDetail: (row: number): boolean => row === 1 || row === 4 };

describe('nextDetailCell (#287, D5)', () => {
  it.each([
    ['Down from a master', cellAt(1), 'ArrowDown', { detailRow: 1, column: 2 }],
    ['Up from the row below', cellAt(2), 'ArrowUp', { detailRow: 1, column: 2 }],
    ['Down from a row without one', cellAt(2), 'ArrowDown', null],
    ['Up from a master', cellAt(1), 'ArrowUp', null],
    ['Up from a detail', detailUnder(cellAt(1)), 'ArrowUp', { row: 1, column: 2 }],
    ['Down from a detail', detailUnder(cellAt(1)), 'ArrowDown', { row: 2, column: 2 }],
    ['Down from the last one', detailUnder(cellAt(4)), 'ArrowDown', RESERVED],
    ['Left on a detail', detailUnder(cellAt(1)), 'ArrowLeft', RESERVED],
    ['End on a detail', detailUnder(cellAt(1)), 'End', RESERVED],
    ['a Page key on a detail', detailUnder(cellAt(1)), 'PageDown', null],
  ])('%s', (_, active, key, expected) => {
    expect(nextDetailCell(active, key, PLAIN, rows)).toEqual(expected);
  });

  it.each(['alt', 'ctrl', 'meta', 'shift'] as const)('leaves keys with %s to others', (mod) => {
    const mods = { ...PLAIN, [mod]: true };
    expect(nextDetailCell(cellAt(1), 'ArrowDown', mods, rows)).toBeNull();
    expect(nextDetailCell(detailUnder(cellAt(1)), 'ArrowDown', mods, rows)).toBeNull();
  });

  it('has nothing to say of the header', () => {
    const filter = { kind: 'filter', columnId: 'c', column: 2, mode: 'navigation' } as const;
    expect(nextDetailCell(filter, 'ArrowDown', PLAIN, rows)).toBeNull();
  });

  it('goes from a detail to its master and back', () => {
    expect(masterCellOf(detailUnder(cellAt(3)))).toEqual(cellAt(3));
  });
});
