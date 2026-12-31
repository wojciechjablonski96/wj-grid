import type { WjGridTable } from '../model/wj-grid-table';
import { filesOf, parsed, rowOf, tableOf } from './xlsx-files.testing';
import { wjGridXlsx } from './xlsx';
import { wjGridXlsxNotes } from './xlsx-notes';

/* The notes of a table in its Excel file (#892, D13). */

const TWO_COLUMNS = [
  { id: 'a', header: 'A', width: 5 },
  { id: 'b', header: 'B', width: 5 },
];

const WITH_NOTES = tableOf(
  [
    rowOf([{ text: 'x' }, { text: 'y', note: 'Check\nAnna, 30 Dec' }]),
    rowOf([{ text: '' }, { text: 'z' }]),
    rowOf([{ text: '', note: 'Why?' }, { text: 'z' }]),
  ],
  { columns: TWO_COLUMNS },
);

const filesWith = async (table: WjGridTable): Promise<ReadonlyMap<string, string>> =>
  filesOf(await wjGridXlsx(table, { notes: wjGridXlsxNotes }));

const bytesOf = async (file: Promise<Blob>): Promise<string> =>
  new Uint8Array(await (await file).arrayBuffer()).join();

function commentsOf(table: WjGridTable): readonly (readonly [string | null, string | null])[] {
  const comments = parsed(wjGridXlsxNotes(table)!.comments).querySelectorAll('comment');
  return [...comments].map((comment) => [comment.getAttribute('ref'), comment.textContent]);
}

describe('wjGridXlsxNotes (#892, D13)', () => {
  it('has the text of each note, at its cell', () => {
    expect(commentsOf(WITH_NOTES)).toEqual([
      ['B2', 'Check\nAnna, 30 Dec'],
      ['A4', 'Why?'],
    ]);
  });

  it('has a hidden box for each, all of one size', () => {
    const drawing = parsed(wjGridXlsxNotes(WITH_NOTES)!.drawing);
    const boxes = [...drawing.getElementsByTagName('v:shape')];
    const placeOf = (box: Element): readonly (string | null)[] =>
      ['x:Row', 'x:Column'].map((name) => box.getElementsByTagName(name)[0].textContent);
    expect(boxes.map(placeOf)).toEqual([
      ['1', '1'],
      ['3', '0'],
    ]);
    boxes.forEach((box) => {
      expect(box.getAttribute('style')).toContain('width:180pt;height:72pt');
      expect(box.getAttribute('style')).toContain('visibility:hidden');
    });
    expect(new Set(boxes.map(({ id }) => id)).size).toBe(2);
  });

  it('has each box at the right of its cell, on its line', () => {
    const boxes = parsed(wjGridXlsxNotes(WITH_NOTES)!.drawing).getElementsByTagName('v:shape');
    const styles = [...boxes].map((box) => box.getAttribute('style'));
    expect(styles[0]).toContain('margin-left:105pt;margin-top:15pt;');
    expect(styles[1]).toContain('margin-left:52.5pt;margin-top:45pt;');
  });

  it('says every thousand of boxes that it numbers', () => {
    const idsFor = (count: number): string | null => {
      const rows = Array.from({ length: count }, () => rowOf([{ text: '', note: 'n' }]));
      const drawing = parsed(wjGridXlsxNotes(tableOf(rows))!.drawing);
      return drawing.getElementsByTagName('o:idmap')[0].getAttribute('data');
    };
    expect([idsFor(1), idsFor(1023), idsFor(1024)]).toEqual(['1', '1', '1,2']);
  });

  it('writes what XML and Excel cannot hold as a cell does', () => {
    const noted = (note: string): string | null =>
      commentsOf(tableOf([rowOf([{ text: '', note }])]))[0][1];
    expect(noted('<b> & "c"\u0001')).toBe('<b> & "c"');
    expect(noted('x'.repeat(40_000))).toHaveLength(32_767);
  });

  it('has none for a table without notes, a blank one, or one of no column', () => {
    const none = [
      rowOf([{ text: 'x' }]),
      rowOf([{ text: 'x', note: '' }]),
      rowOf([]),
      rowOf([{ text: 'x' }, { text: 'y', note: 'Outside' }]),
    ];
    expect(wjGridXlsxNotes(tableOf(none))).toBeNull();
  });
});

describe('wjGridXlsx with notes (#892, D13)', () => {
  it('has three more parts, linked from the sheet', async () => {
    const files = await filesWith(WITH_NOTES);
    files.forEach((xml) => parsed(xml));
    expect([...files.keys()].slice(6)).toEqual([
      'xl/worksheets/_rels/sheet1.xml.rels',
      'xl/comments1.xml',
      'xl/drawings/vmlDrawing1.vml',
    ]);
    const links = parsed(files.get('xl/worksheets/_rels/sheet1.xml.rels')!);
    const linkOf = (type: string): Element =>
      links.querySelector(`Relationship[Type$="/${type}"]`)!;
    expect(linkOf('comments').getAttribute('Target')).toBe('../comments1.xml');
    expect(linkOf('vmlDrawing').getAttribute('Target')).toBe('../drawings/vmlDrawing1.vml');
    const sheet = parsed(files.get('xl/worksheets/sheet1.xml')!).documentElement;
    expect(sheet.lastElementChild!.nodeName).toBe('legacyDrawing');
    expect(sheet.lastElementChild!.getAttribute('r:id')).toBe('rId1');
    expect(linkOf('vmlDrawing').getAttribute('Id')).toBe('rId1');
  });

  it('says the types of the parts', async () => {
    const types = parsed((await filesWith(WITH_NOTES)).get('[Content_Types].xml')!);
    const typeOf = (selector: string): string | null | undefined =>
      types.querySelector(selector)?.getAttribute('ContentType');
    expect(typeOf('[Extension="vml"]')).toContain('officedocument.vmlDrawing');
    expect(typeOf('[PartName="/xl/comments1.xml"]')).toContain('spreadsheetml.comments+xml');
  });

  it('is the file without them when there are none, or nobody asks', async () => {
    const rows = [rowOf([{ text: 'x' }])];
    const plain = await bytesOf(wjGridXlsx(tableOf(rows)));
    expect(await bytesOf(wjGridXlsx(tableOf(rows), { notes: wjGridXlsxNotes }))).toBe(plain);
    const noted = tableOf([rowOf([{ text: 'x', note: 'For us only' }])]);
    expect(await bytesOf(wjGridXlsx(noted))).toBe(plain);
  });
});
