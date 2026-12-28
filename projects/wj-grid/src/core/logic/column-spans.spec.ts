import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type ColumnSpan, nextCellOver, spanOver, spannedColumns, spansIn } from './column-spans';
import type { PinSide } from './pin-layout';
import { resolveColumn } from './resolve-column';

const IDS = ['a', 'b', 'c', 'd', 'e'];
type Named = Readonly<Record<string, readonly string[]>>;

/** The spans of a row whose cells name these columns. */
function spansOf(
  named: Named,
  extra: { sides?: Readonly<Record<string, PinSide>>; selector?: string } = {},
): readonly ColumnSpan[] {
  const columns = IDS.map((id) => {
    const column: WjGridColumnBase<Named> = {
      id,
      header: id,
      rowSelector: id === extra.selector,
      spanColumns: (row) => row[id] ?? [],
    };
    return resolveColumn(column, 'en', WJ_GRID_EN.texts);
  });
  const sideOf = (column: number): PinSide | undefined => extra.sides?.[IDS[column]];
  return spansIn(named, columns, { spanning: [0, 1, 2, 3, 4], sideOf });
}

describe('spansIn (#288, D4)', () => {
  it('covers the named columns that follow without a gap', () => {
    expect(spansOf({ b: ['c', 'd'] })).toEqual([{ first: 1, last: 3 }]);
    expect(spansOf({ b: ['d', 'c'] })).toEqual([{ first: 1, last: 3 }]);
    expect(spansOf({ b: ['c', 'e'] })).toEqual([{ first: 1, last: 2 }]);
    expect(spansOf({ b: ['a', 'd', 'gone'] })).toEqual([]);
  });

  it('lets a covered cell cover nothing', () => {
    expect(spansOf({ a: ['b'], b: ['c'], d: ['e'] })).toEqual([
      { first: 0, last: 1 },
      { first: 3, last: 4 },
    ]);
  });

  it('ends at the edge of the pinned columns and before the checkboxes', () => {
    expect(spansOf({ a: ['b', 'c'] }, { sides: { a: 'start', b: 'start' } })).toEqual([
      { first: 0, last: 1 },
    ]);
    expect(spansOf({ d: ['e'] }, { sides: { e: 'end' } })).toEqual([]);
    expect(spansOf({ a: ['b', 'c'] }, { selector: 'c' })).toEqual([{ first: 0, last: 1 }]);
  });
});

describe('spanOver', () => {
  it('gives the cell over a place, else the place alone', () => {
    const spans = [{ first: 1, last: 3 }];
    expect(spanOver(spans, 2)).toEqual({ first: 1, last: 3 });
    expect(spanOver(spans, 4)).toEqual({ first: 4, last: 4 });
  });
});

describe('spannedColumns (#288, D6)', () => {
  const widths = [1, 2, 3, 4, 5];
  const cellAt = (position: number) =>
    ({ kind: 'cell', key: `col:${IDS[position]}`, position }) as const;

  it('draws a cell that covers a drawn column, and gaps for the rest', () => {
    const spans = [{ first: 1, last: 3 }];
    expect(spannedColumns(IDS, widths, [cellAt(3), cellAt(4)], spans)).toEqual([
      { kind: 'gap', key: 'gap:b', width: 1 },
      cellAt(1),
      cellAt(4),
    ]);
    expect(spannedColumns(IDS, widths, [cellAt(0), cellAt(4)], spans)).toEqual([
      cellAt(0),
      { kind: 'gap', key: 'gap:e', width: 9 },
      cellAt(4),
    ]);
  });
});

describe('nextCellOver (#288, D7)', () => {
  const wide = { first: 1, last: 3 };
  const go = (column: number, key: string, rtl = false) =>
    nextCellOver(
      { row: 2, column },
      key,
      { ctrl: false, meta: false, shift: false, alt: false },
      { rowCount: 9, columnCount: 5, pageTarget: (row) => row, rtl },
      (row, at) => spanOver(row === 2 ? [wide] : [], at),
    );

  it('goes on from the sides of a cell, and stops in the own column of the next', () => {
    expect(go(2, 'ArrowRight')).toEqual({ row: 2, column: 4 });
    expect(go(2, 'ArrowLeft')).toEqual({ row: 2, column: 0 });
    expect(go(4, 'ArrowLeft')).toEqual({ row: 2, column: 1 });
    expect(go(2, 'ArrowLeft', true)).toEqual({ row: 2, column: 4 });
  });

  it('keeps a covered column up and down', () => {
    expect(go(2, 'ArrowDown')).toEqual({ row: 3, column: 2 });
    expect(go(2, 'ArrowUp')).toEqual({ row: 1, column: 2 });
  });

  it('stays where it is at the end of the row', () => {
    const last = nextCellOver(
      { row: 2, column: 3 },
      'ArrowRight',
      { ctrl: false, meta: false, shift: false, alt: false },
      { rowCount: 9, columnCount: 4, pageTarget: (row) => row, rtl: false },
      (_, at) => spanOver([wide], at),
    );
    expect(last).toEqual({ row: 2, column: 3 });
  });
});
