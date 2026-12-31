import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';
import { type WjGridCsvOptions, wjGridCsv } from './csv';

/* A table as a CSV file (#290, D6 and D7). */

type Kind = WjGridTableRow['kind'];

const rowOf = (cells: readonly WjGridTableCell[], kind: Kind = 'row'): WjGridTableRow => ({
  kind,
  level: 0,
  isOpen: true,
  cells,
});

function tableOf(rows: readonly WjGridTableRow[], locale = 'en', headers = ['A']): WjGridTable {
  const columns = headers.map((header) => ({ id: header, header, width: 5 }));
  return { locale, isRtl: false, columns, rows };
}

/** The file without its mark; `Blob.text()` would drop it unseen. */
async function read(table: WjGridTable, options?: WjGridCsvOptions): Promise<string> {
  const bytes = new Uint8Array(await wjGridCsv(table, options).arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  return new TextDecoder().decode(bytes);
}

const cellIn = async (cell: WjGridTableCell, locale = 'en'): Promise<string> =>
  (await read(tableOf([rowOf([cell])], locale))).slice('A\r\n'.length, -'\r\n'.length);

describe('wjGridCsv (#290, D6)', () => {
  it('writes the headers, then a line for each row', async () => {
    const table = tableOf([rowOf([{ text: 'x' }, { text: '' }])], 'en', ['Name', 'Day']);
    expect(await read(table)).toBe('Name,Day\r\nx,\r\n');
    expect(wjGridCsv(table).type).toBe('text/csv;charset=utf-8');
  });

  it('has only the headers without rows', async () => {
    expect(await read(tableOf([]))).toBe('A\r\n');
  });

  it('leaves out what is no record', async () => {
    const kinds: readonly Kind[] = ['pinned', 'group', 'context', 'row', 'footer'];
    const table = tableOf(kinds.map((kind) => rowOf([{ text: kind }], kind)));
    expect(await read(table)).toBe('A\r\nrow\r\n');
  });

  it('has every row of a pivot, which are groups and totals (#888)', async () => {
    const rows = (['group', 'footer'] as const).map((kind) => rowOf([{ text: kind }], kind));
    expect(await read({ ...tableOf(rows), isPivoted: true })).toBe('A\r\ngroup\r\nfooter\r\n');
  });

  it.each([
    ['en', '1,2\r\n'],
    ['it', '1;2\r\n'],
    ['fr', '1;2\r\n'],
  ])('separates as a spreadsheet in %s expects', async (locale, line) => {
    const table = tableOf([rowOf([{ text: '1' }, { text: '2' }])], locale, ['1', '2']);
    expect(await read(table)).toBe(line + line);
  });

  it('separates as it is told', async () => {
    const table = tableOf([rowOf([{ text: 'a|b' }, { text: 'c,d' }])], 'en', ['A', 'B']);
    expect(await read(table, { separator: '|' })).toBe('A|B\r\n"a|b"|c,d\r\n');
  });

  it.each([
    ['a,b', '"a,b"'],
    ['a "b"', '"a ""b"""'],
    ['a\nb', '"a\nb"'],
    [' a', '" a"'],
    ['a\u00A0', '"a\u00A0"'],
    ['a b', 'a b'],
  ])('writes the text %j as %j', async (text, written) => {
    expect(await cellIn({ text })).toBe(written);
  });

  it.each<[WjGridTableCell['value'], string, string]>([
    [1234.56789, '1234.56789', '1234,56789'],
    [-5, '-5', '-5'],
    [12345678901234567890n, '12345678901234567890', '12345678901234567890'],
    [new Date(2026, 11, 26, 0, 0), '2026-12-26', '2026-12-26'],
    [new Date(2026, 11, 26, 23, 59), '2026-12-26', '2026-12-26'],
  ])('writes the value %s for a spreadsheet, not the text', async (value, en, it) => {
    expect(await cellIn({ text: 'shown', value })).toBe(en);
    expect(await cellIn({ text: 'shown', value }, 'it')).toBe(it);
  });
});

describe('wjGridCsv: values an app put there (#290, D5)', () => {
  it.each<unknown>([NaN, Infinity, new Date(NaN), null, '', '5'])(
    'writes the text for %j',
    async (value) => {
      expect(await cellIn({ text: 'none', value: value as number })).toBe('none');
    },
  );

  it('quotes a number with the separator in it', async () => {
    const table = tableOf([rowOf([{ text: '', value: 1.5 }])], 'it');
    expect(await read(table, { separator: ',' })).toBe('A\r\n"1,5"\r\n');
  });
});

describe('wjGridCsv: formulas (#290, D7)', () => {
  it.each([
    ['=1+1', "'=1+1"],
    ['+A1', "'+A1"],
    ['-5-3', "'-5-3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\uFF1D1+1', "'\uFF1D1+1"],
    [' =1', '" \'=1"'],
    ['\u200B=1', "\u200B'=1"],
    ['\u200E=1', "\u200E'=1"],
    ['+1-555-0100', "'+1-555-0100"],
    ['-', "'-"],
    ['\t=1', '"\t\'=1"'],
    ['x\n=1', '"x\n\'=1"'],
    ['x\r\n\r\n  @a', '"x\r\n\r\n  \'@a"'],
    ['x;=1+1;y', "x;'=1+1;y"],
    ['x; =1', "x; '=1"],
    ['x,=1', '"x,\'=1"'],
    ['x;"=1&"', '"x;""\'=1&"""'],
  ])('puts an apostrophe before the sign of %j', async (text, written) => {
    expect(await cellIn({ text })).toBe(written);
  });

  it.each(['-5', '-5.20', '+39 02 1234', 'a-b', 'a =1', '1-2', 'a@b.it', '007', '', 'x;-5'])(
    'leaves %j',
    async (text) => {
      expect(await cellIn({ text })).toBe(text);
    },
  );

  it('leaves a number with a thousands sign', async () => {
    expect(await cellIn({ text: '-1,234.5' })).toBe('"-1,234.5"');
  });

  it('does so with headers too', async () => {
    expect(await read(tableOf([], 'en', ['=A1']))).toBe("'=A1\r\n");
  });

  it('is quick on a long text of blanks', () => {
    const started = performance.now();
    wjGridCsv(tableOf([rowOf([{ text: '\n '.repeat(50_000) }])]));
    expect(performance.now() - started).toBeLessThan(200);
  });
});
