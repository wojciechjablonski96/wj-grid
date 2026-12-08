import { bodyColumns, type BodyColumn, sameBodyColumns } from './body-columns';
import type { VisibleRange } from './visible-range';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const WIDTHS = new Array<number>(10).fill(8);

/** The body columns of ten 8 rem columns `a` to `j`, as short strings. */
function render(range: VisibleRange, kept: string[] = [], widths = WIDTHS): string[] {
  return bodyColumns(IDS, widths, range, new Set(kept)).map(describeColumn);
}

function describeColumn(column: BodyColumn): string {
  return column.kind === 'cell'
    ? `${column.key}@${column.position}`
    : `${column.key}=${column.width}`;
}

describe('bodyColumns', () => {
  it('renders the window after one gap, with no trailing gap', () => {
    expect(render({ first: 3, end: 7 })).toEqual([
      'gap:d=24',
      'col:d@3',
      'col:e@4',
      'col:f@5',
      'col:g@6',
    ]);
  });

  it('renders kept columns at both ends with a gap before each run of cells', () => {
    expect(render({ first: 3, end: 7 }, ['a', 'j'])).toEqual([
      'col:a@0',
      'gap:d=16',
      'col:d@3',
      'col:e@4',
      'col:f@5',
      'col:g@6',
      'gap:j=16',
      'col:j@9',
    ]);
  });

  it('renders a kept column inside the window once', () => {
    expect(render({ first: 3, end: 7 }, ['e'])).toEqual(render({ first: 3, end: 7 }));
  });

  it('gives no gap between a window and a kept column next to it', () => {
    expect(render({ first: 0, end: 3 }, ['d'])).toEqual([
      'col:a@0',
      'col:b@1',
      'col:c@2',
      'col:d@3',
    ]);
  });

  it('ignores a kept id that is not shown', () => {
    expect(render({ first: 0, end: 10 }, ['z'])).toEqual(
      IDS.map((id, index) => `col:${id}@${index}`),
    );
  });

  it('gives no gap for a run of width 0', () => {
    const widths = WIDTHS.map((width, index) => (index === 2 ? 0 : width));
    expect(render({ first: 3, end: 7 }, ['b'], widths)).toEqual([
      'gap:b=8',
      'col:b@1',
      'col:d@3',
      'col:e@4',
      'col:f@5',
      'col:g@6',
    ]);
  });

  it('keys a gap after the cell that follows it, so cells keep their keys as it moves', () => {
    expect(render({ first: 3, end: 7 }, ['a'])).toEqual([
      'col:a@0',
      'gap:d=16',
      'col:d@3',
      'col:e@4',
      'col:f@5',
      'col:g@6',
    ]);
    expect(render({ first: 4, end: 8 }, ['a'])).toEqual([
      'col:a@0',
      'gap:e=24',
      'col:e@4',
      'col:f@5',
      'col:g@6',
      'col:h@7',
    ]);
  });

  it('keeps the order of the cells shared when a leading gap goes', () => {
    expect(render({ first: 1, end: 5 }, ['g'])).toEqual([
      'gap:b=8',
      'col:b@1',
      'col:c@2',
      'col:d@3',
      'col:e@4',
      'gap:g=8',
      'col:g@6',
    ]);
    expect(render({ first: 0, end: 4 }, ['g'])).toEqual([
      'col:a@0',
      'col:b@1',
      'col:c@2',
      'col:d@3',
      'gap:g=16',
      'col:g@6',
    ]);
  });
});

describe('sameBodyColumns', () => {
  const columns: BodyColumn[] = [
    { kind: 'gap', key: 'gap:d', width: 24 },
    { kind: 'cell', key: 'col:d', position: 3 },
  ];

  it('is true for the same entries', () => {
    expect(
      sameBodyColumns(
        columns,
        columns.map((column) => ({ ...column })),
      ),
    ).toBe(true);
  });

  it('is false when a gap has another width', () => {
    expect(sameBodyColumns(columns, [{ kind: 'gap', key: 'gap:d', width: 16 }, columns[1]])).toBe(
      false,
    );
  });

  it('is false when a cell has another position', () => {
    expect(
      sameBodyColumns(columns, [columns[0], { kind: 'cell', key: 'col:d', position: 4 }]),
    ).toBe(false);
  });

  it('is false for lists of different lengths', () => {
    expect(sameBodyColumns(columns, columns.slice(1))).toBe(false);
  });
});
