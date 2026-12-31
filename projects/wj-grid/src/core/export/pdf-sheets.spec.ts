import type { LaidRow } from './pdf-rows';
import { heightOf, sheetsOf } from './pdf-sheets';

type Row = Pick<LaidRow, 'kind' | 'holdsNext' | 'lineCount'> & { readonly name: string };

const rowOf = (name: string, lineCount = 1): Row => ({
  kind: 'row',
  holdsNext: false,
  lineCount,
  name,
});
const label = (name: string, lineCount = 1): Row => ({
  ...rowOf(name, lineCount),
  holdsNext: true,
});
const headerOf = (lineCount = 1): Row => ({ ...rowOf('head', lineCount), kind: 'header' });

const HEADER = heightOf(headerOf(), 1);
const ROW = heightOf(rowOf(''), 1);
/** The room for the header and so many rows of a line. */
const roomFor = (rows: number): number => HEADER + rows * ROW;

/** Each sheet as the names of its rows, with the lines of a cut one. */
function sheets(
  rows: readonly Row[],
  room: number,
  { titleLines = 0, header = headerOf(), scale = 1 } = {},
): readonly (readonly string[])[] {
  return sheetsOf({ titleLines, header, rows, room, scale }).map(({ title, parts }) => [
    ...(title.to > title.from ? [`title ${title.from}-${title.to}`] : []),
    ...parts.map(({ row, from, to }) => {
      const isWhole = from === 0 && to === row.lineCount;
      return isWhole ? row.name : `${row.name} ${from}-${to}`;
    }),
  ]);
}

describe('the sheets of a PDF', () => {
  it('are filled from the top, each with the header', () => {
    expect(
      sheets(
        ['a', 'b', 'c'].map((name) => rowOf(name)),
        roomFor(2),
      ),
    ).toEqual([
      ['head', 'a', 'b'],
      ['head', 'c'],
    ]);
  });

  it('have more rows when the table is drawn smaller', () => {
    const rows = ['a', 'b', 'c'].map((name) => rowOf(name));
    expect(sheets(rows, roomFor(3) * 0.7, { scale: 0.7 })).toEqual([['head', 'a', 'b', 'c']]);
  });

  it('have the header without any row', () => {
    expect(sheets([], roomFor(2))).toEqual([['head']]);
    expect(sheets([], roomFor(2), { titleLines: 1 })).toEqual([['title 0-1', 'head']]);
    expect(sheets([], roomFor(2), { titleLines: 2 })).toEqual([['title 0-2'], ['head']]);
  });

  it('do not cut a row that fits an empty one', () => {
    const rows = [rowOf('a'), rowOf('b', 3), rowOf('c')];
    expect(sheets(rows, HEADER + heightOf(rowOf(''), 3))).toEqual([
      ['head', 'a'],
      ['head', 'b'],
      ['head', 'c'],
    ]);
  });

  it('cut a higher one between its lines, from an empty sheet on', () => {
    const rows = [rowOf('a'), rowOf('b', 7), rowOf('c')];
    expect(sheets(rows, HEADER + heightOf(rowOf(''), 3))).toEqual([
      ['head', 'a'],
      ['head', 'b 0-3'],
      ['head', 'b 3-6'],
      ['head', 'b 6-7', 'c'],
    ]);
  });

  it('take one line each where there is no space for more', () => {
    expect(sheets([rowOf('a', 3)], HEADER)).toEqual([['head'], ['a 0-1'], ['a 1-2'], ['a 2-3']]);
  });

  it('come to an end where there is no space at all', () => {
    expect(sheets([rowOf('a', 2)], 5)).toEqual([['head'], ['a 0-1'], ['a 1-2']]);
  });

  describe('with a high header', () => {
    const room = 2 * heightOf(headerOf(), 3);

    it('have it all up to half of the room', () => {
      expect(sheets([rowOf('a'), rowOf('b', 3)], room, { header: headerOf(3) })).toEqual([
        ['head', 'a'],
        ['head', 'b'],
      ]);
    });

    it('have it once when it is higher', () => {
      expect(sheets([rowOf('a'), rowOf('b', 5)], room, { header: headerOf(4) })).toEqual([
        ['head', 'a'],
        ['b'],
      ]);
    });

    it('cut it as a row when it is higher than a sheet', () => {
      expect(sheets([rowOf('a')], room, { header: headerOf(9) })).toEqual([
        ['head 0-6'],
        ['head 6-9', 'a'],
      ]);
    });

    it('start a row that is higher than a sheet under one that is there once', () => {
      expect(sheets([rowOf('a', 14)], room, { header: headerOf(4) })).toEqual([
        ['head', 'a 0-2'],
        ['a 2-8'],
        ['a 8-14'],
      ]);
      // Under this one there is no space for a line.
      expect(sheets([rowOf('a', 7)], room, { header: headerOf(6) })).toEqual([
        ['head'],
        ['a 0-6'],
        ['a 6-7'],
      ]);
    });
  });

  describe('with groups', () => {
    it('keep the labels with the first row after them', () => {
      const rows = [rowOf('a'), rowOf('b'), label('Italy'), label('Rome'), rowOf('c')];
      expect(sheets(rows, roomFor(4))).toEqual([
        ['head', 'a', 'b'],
        ['head', 'Italy', 'Rome', 'c'],
      ]);
    });

    it('place them as other rows when they do not fit an empty one together', () => {
      const rows = [rowOf('a'), label('Italy'), label('Rome'), rowOf('c')];
      expect(sheets(rows, roomFor(2))).toEqual([
        ['head', 'a', 'Italy'],
        ['head', 'Rome', 'c'],
      ]);
    });

    it('cut a label that is higher than a sheet', () => {
      expect(sheets([label('Italy', 3), rowOf('c')], roomFor(2))).toEqual([
        ['head', 'Italy 0-2'],
        ['head', 'Italy 2-3', 'c'],
      ]);
    });
  });

  describe('with a title', () => {
    it('have it on the first one, over fewer rows', () => {
      const rows = ['a', 'b', 'c', 'd'].map((name) => rowOf(name));
      expect(sheets(rows, roomFor(3), { titleLines: 1 })).toEqual([
        ['title 0-1', 'head', 'a'],
        ['head', 'b', 'c', 'd'],
      ]);
    });

    it('have it alone where the first row does not fit under it', () => {
      expect(sheets([rowOf('a', 3)], heightOf(rowOf(''), 3) + HEADER, { titleLines: 1 })).toEqual([
        ['title 0-1'],
        ['head', 'a'],
      ]);
    });

    it('start a row that is higher than a sheet under it', () => {
      expect(sheets([rowOf('a', 8)], heightOf(rowOf(''), 5) + HEADER, { titleLines: 1 })).toEqual([
        ['title 0-1', 'head', 'a 0-2'],
        ['head', 'a 2-7'],
        ['head', 'a 7-8'],
      ]);
    });

    it('go on with one that is longer than a sheet', () => {
      expect(sheets([rowOf('a')], 60, { titleLines: 7 })).toEqual([
        ['title 0-3'],
        ['title 3-6'],
        ['title 6-7', 'head', 'a'],
      ]);
    });

    it('have it at its size over a table that is drawn smaller', () => {
      // 26.2 points for the title, 0.7 of 34 for the header and a row.
      expect(sheets([rowOf('a')], 26.2 + 0.7 * roomFor(1), { titleLines: 1, scale: 0.7 })).toEqual([
        ['title 0-1', 'head', 'a'],
      ]);
      expect(sheets([rowOf('a')], 25.9 + 0.7 * roomFor(1), { titleLines: 1, scale: 0.7 })).toEqual([
        ['title 0-1'],
        ['head', 'a'],
      ]);
    });
  });
});
