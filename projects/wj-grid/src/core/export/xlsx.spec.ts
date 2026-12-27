import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';
import { type WjGridXlsxOptions, wjGridXlsx } from './xlsx';

/* A table as an Excel file (#290, D8 to D11), taken apart again. */

const rowOf = (
  cells: readonly WjGridTableCell[],
  place: Partial<WjGridTableRow> = {},
): WjGridTableRow => ({ kind: 'row', level: 0, isOpen: true, cells, ...place });

function tableOf(rows: readonly WjGridTableRow[], change: Partial<WjGridTable> = {}): WjGridTable {
  return {
    locale: 'en',
    isRtl: false,
    columns: [{ id: 'a', header: 'A', width: 5 }],
    rows,
    ...change,
  };
}

async function unpacked(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

/** As the browser counts it: `gzip` ends with the checksum and the size. */
async function checksumOf(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new DataView(buffer).getUint32(buffer.byteLength - 8, true);
}

/** The files of a ZIP by name, found from its end as a program does. */
async function filesOf(file: Blob): Promise<ReadonlyMap<string, string>> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const end = buffer.byteLength - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const packedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    const local = view.getUint32(at + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true);
    const text = await unpacked(new Uint8Array(buffer, start, packedSize));
    expect(new TextEncoder().encode(text)).toHaveLength(view.getUint32(at + 24, true));
    expect(view.getUint32(at + 16, true)).toBe(await checksumOf(text));
    // The checksum and both sizes, said twice.
    const said = (from: number): string => new Uint8Array(buffer, from, 12).join();
    expect(said(local + 14)).toBe(said(at + 16));
    files.set(name, text);
    at += 46 + nameLength;
  }
  return files;
}

function parsed(xml: string): Document {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  expect(document.querySelector('parsererror')).toBeNull();
  return document;
}

async function partOf(name: string, table: WjGridTable, options?: WjGridXlsxOptions) {
  return parsed((await filesOf(await wjGridXlsx(table, options))).get(name)!);
}

const sheetOf = (table: WjGridTable): Promise<Document> =>
  partOf('xl/worksheets/sheet1.xml', table);

/** The one cell under the header: its type, its style and what it holds. */
async function cellIn(cell: WjGridTableCell, place?: Partial<WjGridTableRow>): Promise<string> {
  const found = (await sheetOf(tableOf([rowOf([cell], place)]))).querySelector('c[r="A2"]');
  const type = found?.getAttribute('t') ?? 'n';
  return found ? `${type}${found.getAttribute('s')} ${found.textContent}` : 'none';
}

const nameOf = async (sheetName?: string): Promise<string | null> => {
  const document = await partOf('xl/workbook.xml', tableOf([]), { sheetName });
  return document.querySelector('sheet')!.getAttribute('name');
};

describe('wjGridXlsx: the file (#290, D8)', () => {
  it('has the six parts, each of them XML, and the type of the first', async () => {
    const file = await wjGridXlsx(tableOf([rowOf([{ text: 'x' }])]));
    const files = await filesOf(file);
    expect([...files.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    files.forEach((xml) => parsed(xml));
    expect(file.type).toContain('spreadsheetml.sheet');
  });

  it('gives the same bytes for the same table', async () => {
    const bytes = async (): Promise<string> =>
      new Uint8Array(
        await (await wjGridXlsx(tableOf([rowOf([{ text: 'x' }])]))).arrayBuffer(),
      ).join();
    expect(await bytes()).toBe(await bytes());
  });

  it.each([
    [undefined, 'Sheet1'],
    ['', 'Sheet1'],
    ['Visits & "more"', 'Visits & "more"'],
    ['a/b\\c?d*e[f]g:h', 'a_b_c_d_e_f_g_h'],
    ["'a'", '_a_'],
    ['x'.repeat(40), 'x'.repeat(31)],
    [`${'x'.repeat(30)}😀`, `${'x'.repeat(30)}_`],
    ['History', 'History_'],
    ['a\uFFFF', 'a_'],
  ])('names the sheet for %j', async (name, written) => {
    expect(await nameOf(name)).toBe(written);
  });
});

describe('wjGridXlsx: cells (#290, D9)', () => {
  it.each<[WjGridTableCell['value'], string]>([
    [0.1 + 0.2, 'n0 0.30000000000000004'],
    [1 / 3, 'n0 0.3333333333333333'],
    [-5, 'n0 -5'],
    [12n, 'n0 12'],
    [1e15 - 1, 'n0 999999999999999'],
    [1e15, 'inlineStr0 1000000000000000'],
    [-1e15, 'inlineStr0 -1000000000000000'],
    [1e21, 'inlineStr0 1000000000000000000000'],
    [12345678901234567890n, 'inlineStr0 12345678901234567890'],
    [new Date(2026, 11, 26), 'n2 46382'],
    [new Date(2026, 11, 26, 23, 59), 'n2 46382'],
    [new Date(1900, 2, 1), 'n2 61'],
    [new Date(1900, 1, 28), 'inlineStr0 1900-02-28'],
    [new Date(9999, 11, 31), 'n2 2958465'],
    [new Date(10_000, 0, 1), 'inlineStr0 10000-01-01'],
    [NaN, 'inlineStr0 shown'],
  ])('writes the value %s', async (value, written) => {
    expect(await cellIn({ text: 'shown', value })).toBe(written);
  });

  it.each([
    ['=1+1', '=1+1'],
    [' a <b> & "c" ', ' a <b> & "c" '],
    ['a\r\nb\rc\td', 'a\nb\nc\td'],
    ['a\u0000\u0008b\uFFFF', 'ab'],
    ['\uD83D half', ' half'],
    ['😀', '😀'],
    ['_x0041_', '_x005F_x0041_'],
    ['_x0041_x0042_', '_x005F_x0041_x005F_x0042_'],
    ['x'.repeat(40_000), 'x'.repeat(32_767)],
  ])('writes the text %j as text', async (text, written) => {
    expect(await cellIn({ text })).toBe(`inlineStr0 ${written}`);
  });

  it('leaves out an empty cell', async () => {
    expect(await cellIn({ text: '' })).toBe('none');
  });

  it('has labels, totals and pinned rows in bold', async () => {
    expect(await cellIn({ text: 'A' }, { kind: 'group' })).toBe('inlineStr1 A');
    expect(await cellIn({ text: '5', value: 5 }, { kind: 'footer' })).toBe('n1 5');
    const value = new Date(2026, 11, 26);
    expect(await cellIn({ text: '', value }, { kind: 'pinned' })).toBe('n3 46382');
    expect(await cellIn({ text: 'A' }, { kind: 'context' })).toBe('inlineStr0 A');
  });
});

describe('wjGridXlsx: the sheet (#290, D10)', () => {
  it('has a bold header that stays, and the direction of the grid', async () => {
    const sheet = await sheetOf(tableOf([], { isRtl: true }));
    expect(sheet.querySelector('c[r="A1"]')!.getAttribute('s')).toBe('1');
    expect(sheet.querySelector('pane')!.getAttribute('state')).toBe('frozen');
    expect(sheet.querySelector('sheetView')!.getAttribute('rightToLeft')).toBe('1');
  });

  it('gives a column its width, and more for a long number', async () => {
    const columns = [5, 5, 200].map((width, id) => ({ id: `${id}`, header: '', width }));
    const cells = [{ text: 'a long text' }, { text: '', value: 123456789012 }, { text: '' }];
    const sheet = await sheetOf(tableOf([rowOf(cells)], { columns }));
    const widths = [...sheet.querySelectorAll('col')].map((col) => col.getAttribute('width'));
    expect(widths).toEqual(['10', '13', '255']);
  });

  it('names the columns after Z', async () => {
    const columns = Array.from({ length: 703 }, (_, id) => ({
      id: `${id}`,
      header: 'x',
      width: 5,
    }));
    const sheet = await sheetOf(tableOf([], { columns }));
    const names = [...sheet.querySelectorAll('c')].map((cell) => cell.getAttribute('r'));
    expect([names[25], names[26], names[701], names[702]]).toEqual(['Z1', 'AA1', 'ZZ1', 'AAA1']);
  });

  it('closes what is closed, and only that', async () => {
    const places: readonly (readonly [number, boolean])[] = [
      [0, false],
      [1, false],
      [2, true],
      [1, true],
      [0, true],
      [1, true],
    ];
    const rows = places.map(([level, isOpen]) => rowOf([{ text: 'x' }], { level, isOpen }));
    const sheet = await sheetOf(tableOf(rows));
    const written = [...sheet.querySelectorAll('row')].slice(1).map((row) => {
      const has = (name: string): string => (row.getAttribute(name) === '1' ? ` ${name}` : '');
      return `${row.getAttribute('outlineLevel') ?? 0}${has('hidden')}${has('collapsed')}`;
    });
    expect(written).toEqual([
      '0 collapsed',
      '1 hidden collapsed',
      '2 hidden',
      '1 hidden',
      '0',
      '1',
    ]);
    expect(sheet.querySelector('outlinePr')!.getAttribute('summaryBelow')).toBe('0');
    expect(sheet.querySelector('sheetFormatPr')!.getAttribute('outlineLevelRow')).toBe('2');
  });

  it('shows the footer of a closed group, which alone has its totals', async () => {
    const rows = [
      rowOf([], { kind: 'group', isOpen: false }),
      rowOf([], { level: 1 }),
      rowOf([], { kind: 'footer', level: 1 }),
      rowOf([], { kind: 'group', isOpen: false }),
      rowOf([], { kind: 'group', level: 1, isOpen: false }),
      rowOf([], { level: 2 }),
      rowOf([], { kind: 'footer', level: 2 }),
      rowOf([], { kind: 'footer', level: 1 }),
    ];
    const sheet = await sheetOf(tableOf(rows));
    const shown = [...sheet.querySelectorAll('row:not([hidden])')].map((row) =>
      row.getAttribute('r'),
    );
    expect(shown).toEqual(['1', '2', '4', '5', '9']);
  });

  it('keeps rows deeper than an outline goes on its last level, open', async () => {
    const rows = [6, 7, 8, 9].map((level) =>
      rowOf([{ text: 'x' }], { level, isOpen: level !== 7 }),
    );
    const sheet = await sheetOf(tableOf(rows));
    const levels = [...sheet.querySelectorAll('row')].map((row) =>
      row.getAttribute('outlineLevel'),
    );
    expect(levels).toEqual([null, '6', '7', '7', '7']);
    expect(sheet.querySelector('[hidden]')).toBeNull();
  });
});

describe('wjGridXlsx: limits (#290, D11)', () => {
  it('refuses more lines or columns than a sheet has', async () => {
    const row = rowOf([]);
    const rows = Array.from({ length: 1_048_576 }, () => row);
    await expect(wjGridXlsx(tableOf(rows))).rejects.toThrow(RangeError);
    const columns = Array.from({ length: 16_385 }, () => ({ id: '', header: '', width: 5 }));
    await expect(wjGridXlsx(tableOf([], { columns }))).rejects.toThrow(RangeError);
  });

  it('is rejected where the browser cannot compress', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    try {
      await expect(wjGridXlsx(tableOf([]))).rejects.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('writes the table as it was when asked', async () => {
    const rows = [rowOf([{ text: 'x' }])];
    const file = wjGridXlsx(tableOf(rows));
    rows.push(rowOf([{ text: 'later' }]));
    const sheet = (await filesOf(await file)).get('xl/worksheets/sheet1.xml')!;
    expect(sheet).not.toContain('later');
  });

  it('writes as many cells as there are columns', async () => {
    const columns = ['a', 'b'].map((id) => ({ id, header: id, width: 5 }));
    const rows = [rowOf([{ text: '1' }]), rowOf(['1', '2', '3'].map((text) => ({ text })))];
    const sheet = await sheetOf(tableOf(rows, { columns }));
    const names = [...sheet.querySelectorAll('c')].map((cell) => cell.getAttribute('r'));
    expect(names).toEqual(['A1', 'B1', 'A2', 'A3', 'B3']);
    expect(sheet.querySelectorAll('col')).toHaveLength(2);
  });

  it('writes a table without columns', async () => {
    const sheet = await sheetOf(tableOf([], { columns: [] }));
    expect(sheet.querySelector('cols')).toBeNull();
  });

  it('writes every row of a long table once', async () => {
    const rows = Array.from({ length: 2500 }, (_, value) => rowOf([{ text: '', value }]));
    const sheet = await sheetOf(tableOf(rows));
    const values = [...sheet.querySelectorAll('v')].map(({ textContent }) => Number(textContent));
    expect(values).toEqual(rows.map((_, index) => index));
  });
});
