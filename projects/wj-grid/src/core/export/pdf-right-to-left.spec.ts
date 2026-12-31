import { wjGridPdf, type WjGridPdfOptions } from './pdf';
import { objectsOf } from './pdf-files.testing';
import { type ReadPage, readPdf, type ReadText } from './pdf-pages.testing';
import { rowOf, tableOf } from './xlsx-files.testing';

const COLUMNS = [
  { id: 'name', header: 'שם', width: 10 },
  { id: 'price', header: 'Price', width: 6 },
];
const ORDERS = [
  rowOf([{ text: 'Rome' }, { text: '12', value: 12 }], { kind: 'group' }),
  rowOf([{ text: 'תפוח' }, { text: '7', value: 7 }], { level: 1 }),
];
const MARGIN = (12 * 72) / 25.4;
const SPACE = 4;
const INDENT = 8;

async function sheetOf(options?: WjGridPdfOptions): Promise<ReadPage> {
  const table = tableOf(ORDERS, { columns: COLUMNS, isRtl: true, locale: 'he' });
  const { pages } = await readPdf(await wjGridPdf(table, options));
  return pages[0];
}

const placeOf = ({ texts }: ReadPage, wanted: string): ReadText =>
  texts.find(({ text }) => text === wanted)!;
const endOf = (text: ReadText): number => text.x + text.width;

describe('a PDF of a grid from right to left', () => {
  it('starts at the right, with texts at the right and numbers at the left', async () => {
    const page = await sheetOf({ title: 'Orders' });
    const right = page.width - MARGIN;

    expect(endOf(placeOf(page, 'Orders'))).toBeCloseTo(right, 0);
    expect(endOf(placeOf(page, 'שם'))).toBeCloseTo(right - SPACE, 0);
    expect(endOf(placeOf(page, 'Rome'))).toBeCloseTo(right - SPACE, 0);
    expect(endOf(placeOf(page, 'תפוח'))).toBeCloseTo(right - SPACE - INDENT, 0);
    expect(placeOf(page, '7').x).toBeCloseTo(placeOf(page, '12').x, 0);
    expect(placeOf(page, 'Price').x).toBeCloseTo(placeOf(page, '12').x, 0);
    expect(endOf(placeOf(page, 'Price'))).toBeLessThan(placeOf(page, 'Rome').x);
  });

  it('is read from the first column', async () => {
    const page = await sheetOf();
    expect(page.tags.map((tag) => tag.trim())).toEqual([
      'Document',
      'Table',
      'THead',
      'TR',
      'TH שם',
      'TH Price',
      'TBody',
      'TR',
      'TH Rome',
      'TD 12',
      'TR',
      'TD תפוח',
      'TD 7',
    ]);
  });

  it('says it to the program that shows it', async () => {
    const objectsWith = async (isRtl: boolean): Promise<string> => {
      const file = await wjGridPdf(tableOf(ORDERS, { columns: COLUMNS, isRtl }));
      return [...(await objectsOf(file)).texts.values()].join('\n');
    };
    expect(await objectsWith(true)).toContain('/ViewerPreferences<</Direction/R2L>>');
    expect(await objectsWith(false)).not.toContain('/Direction');
  });

  it('has the bands of columns in the order of the grid', async () => {
    const columns = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, header: id, width: 30 }));
    const cells = columns.map(({ id }) => ({ text: `${id} ${'long '.repeat(12)}` }));
    const table = tableOf([rowOf(cells)], { columns, isRtl: true });
    const { pages } = await readPdf(
      await wjGridPdf(table, { paper: { width: 100, height: 100 }, margin: 5 }),
    );
    const headers = pages.map(({ texts }) =>
      texts.filter(({ text }) => /^[a-f]$/.test(text)).map(({ text }) => text),
    );
    expect(headers[0].slice(0, 2)).toEqual(['a', 'b']);
    expect(headers.at(-1)!.at(-1)).toBe('f');
    for (const { width, texts } of pages) {
      const first = texts.find(({ text }) => text === 'a')!;
      expect(endOf(first)).toBeGreaterThan(width - 30);
    }
  });
});
