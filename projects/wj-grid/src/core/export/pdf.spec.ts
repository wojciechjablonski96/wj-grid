import type { WjGridTable } from '../model/wj-grid-table';
import { Pause } from './pause';
import { wjGridPdf, type WjGridPdfOptions } from './pdf';
import { objectsOf } from './pdf-files.testing';
import { type ReadPage, readPdf, type ReadPdf } from './pdf-pages.testing';
import { rowOf, tableOf } from './xlsx-files.testing';

const NONE = { text: '' };
const NAMES = [
  { id: 'name', header: 'Name', width: 10 },
  { id: 'price', header: 'Price', width: 6 },
];
const order = (name: string, price: number) =>
  rowOf([{ text: name }, { text: `${price}`, value: price }]);

const read = async (table: WjGridTable, options?: WjGridPdfOptions): Promise<ReadPdf> =>
  readPdf(await wjGridPdf(table, options));

const textsOf = ({ texts }: ReadPage): readonly string[] => texts.map(({ text }) => text);

describe('a PDF of the grid', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has the title, the header and the rows, with what each is', async () => {
    const table = tableOf([order('Bolts (M8) \\ zinc', 3.5), order('Nuts', 12)], {
      columns: NAMES,
      locale: 'de',
    });
    const { title, language, pages } = await read(table, { title: 'Orders of May' });
    expect({ title, language }).toEqual({ title: 'Orders of May', language: 'de' });
    expect(pages.length).toBe(1);
    expect(pages[0].tags).toEqual([
      'Document',
      ' H1 Orders of May',
      ' Table',
      '  THead',
      '   TR',
      '    TH Name',
      '    TH Price',
      '  TBody',
      '   TR',
      '    TD Bolts (M8) \\ zinc',
      '    TD 3.5',
      '   TR',
      '    TD Nuts',
      '    TD 12',
    ]);
    expect(pages[0].artifacts).toEqual(['1 / 1']);
  });

  it('is an A4 sheet with margins of 12 mm, unless the app says otherwise', async () => {
    const table = tableOf([rowOf([{ text: 'x' }])]);
    const sizeOf = async (options?: WjGridPdfOptions) => {
      const { width, height } = (await read(table, options)).pages[0];
      return [Math.round(width), Math.round(height)];
    };
    expect(await sizeOf()).toEqual([595, 842]);
    expect(await sizeOf({ landscape: true })).toEqual([842, 595]);
    expect(await sizeOf({ paper: 'letter' })).toEqual([612, 792]);
    expect(await sizeOf({ paper: { width: 60, height: 60 }, margin: 5 })).toEqual([170, 170]);
  });

  it('has no title when the app gives none', async () => {
    for (const title of [undefined, '', '  ']) {
      const file = await wjGridPdf(tableOf([]), { title });
      const { title: read, pages } = await readPdf(file);
      expect(read).toBeUndefined();
      expect(pages[0].tags).not.toContain(' H1');
      const { texts, trailer } = await objectsOf(file);
      expect(trailer).not.toContain('/Info');
      expect([...texts.values()].join('')).not.toContain('DisplayDocTitle');
    }
  });

  it('says what the headers are headers of, and shows its title', async () => {
    const table = tableOf(
      [
        rowOf([{ text: 'Italy' }, NONE], { kind: 'group' }),
        rowOf([NONE, { text: '1' }], { level: 1 }),
      ],
      { columns: NAMES },
    );
    const file = await wjGridPdf(table, { title: 'Orders' });
    const texts = [...(await objectsOf(file)).texts.values()];
    const count = (part: string) => texts.filter((text) => text.includes(part)).length;
    expect(count('/S/TH/')).toBe(3);
    expect(count('/Scope/Column')).toBe(2);
    expect(count('/Scope/Row')).toBe(1);
    expect(count('/DisplayDocTitle true')).toBe(1);
    // Also the cells without a text are there.
    expect((await readPdf(file)).pages[0].tags.filter((tag) => /^ {4}T/.test(tag))).toEqual([
      '    TH Name',
      '    TH Price',
      '    TH Italy',
      '    TD',
      '    TD',
      '    TD 1',
    ]);
  });

  it('has the headers without any row', async () => {
    const { pages } = await read(tableOf([], { columns: NAMES }));
    expect(textsOf(pages[0])).toEqual(['Name', 'Price', '1 / 1']);
    expect(pages[0].tags.some((tag) => tag.includes('TBody'))).toBe(false);
  });

  it('has the header and a number on each sheet', async () => {
    const rows = Array.from({ length: 120 }, (_, index) => order(`Order ${index}`, index));
    const { pages } = await read(tableOf(rows, { columns: NAMES }), { title: 'Orders' });
    expect(pages.length).toBe(3);
    expect(pages.map(({ artifacts }) => artifacts)).toEqual([['1 / 3'], ['2 / 3'], ['3 / 3']]);
    expect(pages.map(({ tags }) => tags.filter((tag) => tag.includes('TH ')).length)).toEqual([
      2, 2, 2,
    ]);
    expect(pages.flatMap(textsOf).filter((text) => text.startsWith('Order '))).toEqual(
      rows.map((_, index) => `Order ${index}`),
    );
  });

  it('puts columns without space on the next sheet, after the first one again', async () => {
    const columns = [...'ABCDEF'].map((id) => ({ id, header: `Column ${id}`, width: 10 }));
    const table = tableOf([rowOf(columns.map(({ id }) => ({ text: `the value of ${id}` })))], {
      columns,
    });
    const { pages } = await read(table, { paper: { width: 80, height: 100 }, title: 'Orders' });
    const letters = pages.map((page) =>
      page.tags.filter((tag) => tag.includes('TD')).map((tag) => tag.at(-1)),
    );
    expect(letters).toEqual(['B', 'C', 'D', 'E', 'F'].map((id) => ['A', id]));
    expect(pages.filter((page) => textsOf(page).includes('Orders')).length).toBe(1);
  });

  it('goes on with a title over some sheets, which are one heading', async () => {
    const options = { title: 'word '.repeat(60), paper: { width: 60, height: 60 }, margin: 5 };
    const { title, pages } = await read(tableOf([rowOf([{ text: 'x' }])]), options);
    expect(title).toBe('word '.repeat(60).trim());
    expect(pages[0].tags[1]).toContain('H1 word');
    expect(pages[1].tags[1]).toContain('H1 word');
    expect(pages[0].tags.some((tag) => tag.includes('Table'))).toBe(false);
    expect(pages.at(-1)!.tags.at(-1)).toBe('    TD x');
  });

  it('goes on with a row that is higher than a sheet, with all its cells', async () => {
    const lines = Array.from({ length: 90 }, (_, index) => `line ${index}`);
    const table = tableOf([rowOf([{ text: lines.join('\n') }, { text: 'one' }])], {
      columns: NAMES,
    });
    const { pages } = await read(table);
    expect(pages.length).toBe(2);
    expect(pages[1].tags.filter((tag) => tag.startsWith('    TD')).length).toBe(2);
    expect(pages.flatMap(textsOf).filter((text) => text.startsWith('line'))).toEqual(lines);
  });

  it('waits for the page after each row and each sheet', async () => {
    let waiting = 0;
    let mostWaiting = 0;
    const ifDue = vi.spyOn(Pause.prototype, 'ifDue').mockImplementation(async () => {
      waiting++;
      mostWaiting = Math.max(mostWaiting, waiting);
      // Longer than a sheet takes, so that one which does not wait is seen.
      await new Promise((resolve) => setTimeout(resolve, 20));
      waiting--;
    });
    const table = tableOf(
      Array.from({ length: 20 }, (_, index) => order('Nuts', index)),
      { columns: NAMES },
    );
    const options = { paper: { width: 60, height: 60 }, margin: 5 };
    const { pages } = await read(table, options);
    expect(pages.length).toBeGreaterThan(1);
    expect({ waiting, mostWaiting }).toEqual({ waiting: 0, mostWaiting: 1 });
    // Each row is measured and then parted in lines.
    expect(ifDue).toHaveBeenCalledTimes(20 + 20 + pages.length);
  });

  it('leaves out what is in a closed group', async () => {
    const table = tableOf([
      rowOf([{ text: 'Italy' }], { kind: 'group', isOpen: false }),
      rowOf([{ text: 'Rome' }], { level: 1 }),
    ]);
    expect(textsOf((await read(table)).pages[0])).toEqual(['A', 'Italy', '1 / 1']);
  });

  it('is the same file each time, whatever the app does with its table meanwhile', async () => {
    const rows = [order('Nuts', 12)];
    const table = tableOf(rows, { columns: NAMES });
    const first = await wjGridPdf(table);
    const second = wjGridPdf(table);
    rows.length = 0;
    expect(await (await second).text()).toBe(await first.text());
    expect(first.type).toBe('application/pdf');
  });

  it('refuses what it cannot write', async () => {
    await expect(wjGridPdf(tableOf([], { columns: [] }))).rejects.toThrow('wj-grid: ');
    await expect(wjGridPdf(tableOf([]), { margin: 200 })).rejects.toThrow(RangeError);
    await expect(wjGridPdf(tableOf([], { isRtl: true }))).rejects.toThrow('wj-grid: ');
    await expect(wjGridPdf(tableOf([rowOf([{ text: 'Łódź' }])]))).rejects.toThrow('wj-grid: ');
  });
});

describe('the look of a PDF of the grid', () => {
  it('has numbers at the end of their column, and rows of groups further in', async () => {
    const table = tableOf(
      [
        rowOf([{ text: 'Italy' }, NONE], { kind: 'group' }),
        rowOf([{ text: 'Rome' }, { text: '1', value: 1 }], { level: 1 }),
        rowOf([{ text: 'Milan' }, { text: '1000', value: 1000 }], { level: 1 }),
      ],
      { columns: NAMES },
    );
    const { texts } = (await read(table)).pages[0];
    const find = (text: string) => texts.find((item) => item.text === text)!;
    const end = (text: string): number => find(text).x + find(text).width;
    expect(end('1')).toBeCloseTo(end('1000'), 0);
    expect(end('Price')).toBeCloseTo(end('1000'), 0);
    expect(find('Rome').x - find('Italy').x).toBeCloseTo(8, 1);
    expect(find('Name').y).toBeGreaterThan(find('Italy').y);
    expect(find('Rome').size).toBeCloseTo(9);
  });

  it('draws all of the table smaller when that makes the columns fit', async () => {
    const columns = [...'ABCDEF'].map((id) => ({ id, header: `Column ${id}`, width: 12 }));
    const row = rowOf(columns.map(({ id }) => ({ text: `the value of ${id}` })));
    const { width, texts } = (await read(tableOf([row, row], { columns }))).pages[0];
    const margin = (12 / 25.4) * 72;
    const scale = (width - 2 * margin) / 720;
    const [first, second] = texts.filter(
      ({ text }) => text.endsWith('F') && text.startsWith('the'),
    );
    expect(first.size).toBeCloseTo(9 * scale, 1);
    expect(first.x).toBeCloseTo(margin + (5 * 120 + 4) * scale, 1);
    expect(first.y - second.y).toBeCloseTo(16.2 * scale, 1);
  });

  it('has a grey header and a line under each row, with black texts', async () => {
    const file = await wjGridPdf(
      tableOf([order('Nuts', 12), order('Bolts', 3)], { columns: NAMES }),
    );
    const [content] = [...(await objectsOf(file)).streams.values()].filter((stream) =>
      stream.includes(' re f'),
    );
    const shapes = [...content.matchAll(/(\S+) \S+ \S+ rg 0 (\S+) (\S+) (\S+) re f/g)];
    expect(shapes.map((shape) => shape.slice(1).map(Number))).toEqual([
      [0.941, -16.5, 527.24, 16.5],
      [0.6, -16.5, 527.24, 0.8],
      [0.816, -32.7, 527.24, 0.5],
      [0.816, -48.9, 527.24, 0.5],
    ]);
    const black = content.indexOf('\n0 g\n');
    expect(black).toBeGreaterThan(content.lastIndexOf(' rg '));
    expect(black).toBeLessThan(content.indexOf('BT '));
  });
});
