import { columnsIn, indentOf, NaturalWidths } from './pdf-columns';
import type { LineWidth } from './pdf-lines';
import type { PdfRow } from './pdf-rows';

/** A character is 5 points wide, 6 in bold. */
const widthOf: LineWidth = ({ text }, isBold) => text.length * (isBold ? 6 : 5);

const row = (
  cells: readonly (string | number)[],
  { level = 0, isBold = false }: Partial<PdfRow> = {},
): PdfRow => ({
  kind: 'row',
  isBold,
  level,
  holdsNext: false,
  cells: cells.map((cell) => ({ text: `${cell}`, isNumber: typeof cell === 'number' })),
});

function naturalWidths(columns: readonly number[], ...rows: readonly PdfRow[]): readonly number[] {
  const widths = new NaturalWidths(columns, widthOf);
  rows.forEach((each) => widths.add(each));
  return widths.values();
}

describe('the natural width of a column', () => {
  it('is that of the grid, a rem for 10 points', () => {
    expect(naturalWidths([5, 12.5])).toEqual([50, 125]);
  });

  it('is 30 points at least, also when the grid has no real width', () => {
    expect(naturalWidths([1, 0, -3, NaN])).toEqual([30, 30, 30, 30]);
  });

  it('holds its longest number with the spaces, not its longest text', () => {
    expect(naturalWidths([5, 5], row(['a long, long name', 1234567890123]))).toEqual([50, 73]);
  });

  it('holds a number in bold', () => {
    const total = row([1234567890123], { isBold: true });
    expect(naturalWidths([5], row([1234567890123]), total)).toEqual([86]);
  });

  it('holds each line of a number that has more', () => {
    const lines: PdfRow = {
      ...row([]),
      cells: [{ text: '1234567890\n12345678901', isNumber: true }],
    };
    expect(naturalWidths([5], lines)).toEqual([63]);
  });

  it('has the deepest indent in the first column alone', () => {
    expect(naturalWidths([1, 1], row([1234567, 1], { level: 2 }), row(['x', 2]))).toEqual([59, 30]);
  });
});

describe('the columns on the sheets', () => {
  it('grow in proportion to fill the room', () => {
    expect(columnsIn(300, [50, 100])).toEqual({ widths: [100, 200], scale: 1, bands: [[0, 1]] });
  });

  it('are drawn smaller, down to two thirds', () => {
    expect(columnsIn(300, [150, 250])).toEqual({
      widths: [150, 250],
      scale: 0.75,
      bands: [[0, 1]],
    });
    expect(columnsIn(300, [200, 250]).scale).toBeCloseTo(2 / 3);
  });

  it('are limited when one is too wide, and tried again', () => {
    // 200 for the first one, 200 for the other: they fit.
    expect(columnsIn(400, [900, 900])).toEqual({ widths: [200, 200], scale: 1, bands: [[0, 1]] });
    // 60, and 340 at most for the others: 740 would be too small.
    expect(columnsIn(400, [60, 900, 80])).toEqual({
      widths: [60, 340, 80],
      scale: 400 / 480,
      bands: [[0, 1, 2]],
    });
  });

  it('has the whole room for a column alone, also a very wide one', () => {
    expect(columnsIn(400, [900])).toEqual({ widths: [400], scale: 1, bands: [[0]] });
    expect(columnsIn(400, [Infinity])).toEqual({ widths: [400], scale: 1, bands: [[0]] });
  });

  it('come in bands otherwise, each with the first one', () => {
    expect(columnsIn(300, [100, 100, 100, 150, 60, 200])).toEqual({
      widths: [100, 100, 100, 150, 60, 200],
      scale: 1,
      bands: [
        [0, 1, 2],
        [0, 3],
        [0, 4],
        [0, 5],
      ],
    });
  });

  it('have one column in a band at least, however wide', () => {
    expect(columnsIn(300, [600, 600, 600, 600]).bands).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
    ]);
  });

  it('fit in spite of a rounding error', () => {
    expect(columnsIn(300, [100.004, 200]).scale).toBe(1);
    const bands = columnsIn(300, [100, 100.002, 100.002, 200, 200]).bands;
    expect(bands[0]).toEqual([0, 1, 2]);
  });
});

describe('the indent of a row', () => {
  it('is 8 points for each level, and leaves 22 for the text', () => {
    expect(indentOf(0, 100)).toBe(0);
    expect(indentOf(3, 100)).toBe(24);
    expect(indentOf(10, 70)).toBe(40);
    expect(indentOf(2, 20)).toBe(0);
  });
});
