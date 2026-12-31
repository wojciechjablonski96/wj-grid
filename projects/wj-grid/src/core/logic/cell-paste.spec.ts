import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type CopiedCells, pasteBlock } from './cell-paste';
import type { CellRect } from './cell-range';
import { formulaColumn } from './formula-column.testing';
import { NO_FORMULAS } from './formula-writing';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly id: number;
  readonly a: number | null;
  readonly b: string;
}

const COLUMNS: readonly WjGridColumnBase<Row>[] = [
  { id: 'a', header: 'A', field: 'a', type: 'number', editable: true },
  { id: 'pick', header: 'Pick', rowSelector: true },
  { id: 'b', header: 'B', field: 'b', editable: (row) => row.id !== 2 },
];

const rows = [0, 1, 2, 3, 4].map((id): Row => ({ id, a: id, b: `b${id}` }));

function rect(firstRow: number, firstColumn: number, lastRow = firstRow, lastColumn = firstColumn) {
  return { firstRow, firstColumn, lastRow, lastColumn } satisfies CellRect;
}

function paste(
  block: readonly (readonly string[])[],
  marked: CellRect,
  copied: CopiedCells | null = null,
  columns = COLUMNS,
) {
  const { changes, ...rest } = pasteBlock({
    block,
    marked,
    copied,
    rows,
    columns: columns.map((column) => resolveColumn(column, 'en', WJ_GRID_EN.texts)),
    locale: 'en',
    texts: WJ_GRID_EN.texts,
    formulas: NO_FORMULAS,
  });
  const cells = changes.map((change) => `${change.row.id}${change.columnId}=${change.value}`);
  return { cells: cells.join(' '), ...rest };
}

describe('pasteBlock (#277, D7)', () => {
  it('writes the block from the first marked cell, over a column of checkboxes', () => {
    expect(paste([['7', 'x'], ['8']], rect(0, 0))).toEqual({
      cells: '0a=7 0b=x 1a=8',
      pasted: 3,
      refused: 0,
      target: rect(0, 0, 1, 2),
    });
  });

  it('repeats in each direction the marked cells are a multiple of', () => {
    expect(paste([['7']], rect(0, 0, 1, 2)).cells).toBe('0a=7 0b=7 1a=7 1b=7');
    expect(paste([['7', 'x']], rect(0, 0, 1, 0)).cells).toBe('0a=7 0b=x 1a=7 1b=x');
    expect(paste([['7'], ['8']], rect(0, 0, 3)).cells).toBe('0a=7 1a=8 2a=7 3a=8');
    expect(paste([['7'], ['8']], rect(0, 0, 2)).cells).toBe('0a=7 1a=8');
  });

  it('stops at the edges, and counts what falls outside', () => {
    expect(paste([['x', 'y'], ['z', 'w'], ['v']], rect(3, 2))).toEqual({
      cells: '3b=x 4b=z',
      pasted: 2,
      refused: 3,
      target: rect(3, 2, 4, 2),
    });
  });

  it('takes no longer for a clipboard far larger than the grid', () => {
    const wide = Array.from({ length: 1000 }, () => 'x');
    const block = [wide, ...Array.from({ length: 100_000 }, () => ['x'])];
    const start = performance.now();
    const { pasted, refused } = paste(block, rect(3, 2));
    expect(performance.now() - start).toBeLessThan(500);
    expect({ pasted, refused }).toEqual({ pasted: 2, refused: 100_998 });
  });

  it('counts each cell that is not editable or cannot be read', () => {
    const { cells, pasted, refused } = paste([['one', 'x']], rect(1, 0, 2));
    expect({ cells, pasted, refused }).toEqual({ cells: '1b=x', pasted: 1, refused: 3 });
    // Its own text on a cell that is not editable is not pasted either.
    expect(paste([['b2']], rect(2, 2)).refused).toBe(1);
  });

  it('counts a cell that had the value as pasted, without a change', () => {
    expect(paste([['1']], rect(1, 0))).toMatchObject({ cells: '', pasted: 1, refused: 0 });
    expect(paste([['1.0']], rect(1, 0))).toMatchObject({ cells: '', pasted: 1, refused: 0 });
  });
});

describe('exact values (#277, D5)', () => {
  const copied: CopiedCells = {
    text: '0.123\t2',
    columnIds: ['a', 'x'],
    values: [[{ value: 0.12345 }, { value: 2 }]],
  };

  it('come back in the column they were copied from, else the text is read', () => {
    expect(paste([['0.123', '2']], rect(0, 0), copied).cells).toBe('0a=0.12345 0b=2');
  });

  it('win over the text the cell shows, and need no parse', () => {
    const day = { ...COLUMNS[0], format: () => 'same' };
    const same: CopiedCells = { text: 'same', columnIds: ['a'], values: [[{ value: 5 }]] };
    expect(paste([['same']], rect(1, 0), same, [day]).cells).toBe('1a=5');
    expect(paste([['same']], rect(1, 0), null, [day])).toMatchObject({ cells: '', pasted: 1 });
    expect(paste([['other']], rect(1, 0), null, [day])).toMatchObject({ pasted: 0, refused: 1 });
  });
});

describe('formulas (#887, D9)', () => {
  const FORMULAS = formulaColumn({ '=1+1': 2 });

  function pasteText(text: string, value: unknown, copied: CopiedCells | null = null) {
    const { changes, pasted, refused } = pasteBlock({
      block: [[text]],
      marked: rect(0, 0),
      copied,
      rows: [{ value }],
      columns: [FORMULAS],
      locale: 'en',
      texts: WJ_GRID_EN.texts,
      formulas: NO_FORMULAS,
    });
    return { values: changes.map((change) => change.value), pasted, refused };
  }

  it('are refused where none is calculated, copied ones too', () => {
    const none = { values: [], pasted: 0, refused: 1 };
    const formula = { lifted: null };
    const copied = { text: '2', columnIds: ['value'], values: [[{ value: 2, formula }]] };
    expect(pasteText('=1+1', 5)).toEqual(none);
    expect(pasteText('2', 5, copied)).toEqual(none);
  });

  it('give way to a value that is the same as their result', () => {
    expect(pasteText('2', '=1+1')).toEqual({ values: [2], pasted: 1, refused: 0 });
    expect(pasteText('2', 2)).toEqual({ values: [], pasted: 1, refused: 0 });
  });
});
