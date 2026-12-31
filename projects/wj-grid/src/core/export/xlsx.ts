import type { WjGridTable } from '../model/wj-grid-table';
import type { WjGridXlsxNoteParts, WjGridXlsxNotesWriter } from './xlsx-notes';
import { MAX_COLUMNS, MAX_LINES, type SheetFrame, sheetTexts } from './xlsx-sheet';
import { escapedXml } from './xlsx-text';
import { type ZipPart, zip } from './zip';

/** How {@link wjGridXlsx} writes. */
export interface WjGridXlsxOptions {
  /**
   * `Sheet1` by default. It is cut at 31 characters, and those Excel refuses become `_`.
   */
  readonly sheetName?: string;
  /** `wjGridXlsxNotes`, to write the notes of the cells. Without it the file has none. */
  readonly notes?: WjGridXlsxNotesWriter;
}

const FILE_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DEFAULT_NAME = 'Sheet1';
const LONGEST_NAME = 31;

const DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SCHEMAS = 'http://schemas.openxmlformats.org';
const MAIN = `${SCHEMAS}/spreadsheetml/2006/main`;
const PACKAGE = `${SCHEMAS}/package/2006`;
const LINKS = `${SCHEMAS}/officeDocument/2006/relationships`;
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/**
 * A table as an Excel file, with numbers as numbers and days as days (#290):
 *
 * ```ts
 * wjGridDownload(await wjGridXlsx(gridApi.getTable()), 'visits.xlsx');
 * ```
 *
 * It has every row of the table: groups open and close as in the grid, and totals are in bold. No text
 * is ever run as a formula. The promise is rejected with a `RangeError` when the table has more
 * lines or columns than a sheet can have, or the file is over 4 GiB, and with another error in a
 * browser without `CompressionStream('deflate-raw')`.
 */
export async function wjGridXlsx(
  table: WjGridTable,
  options: WjGridXlsxOptions = {},
): Promise<Blob> {
  // With the line of the headers.
  if (table.rows.length + 1 > MAX_LINES || table.columns.length > MAX_COLUMNS) {
    throw new RangeError(
      `wj-grid: a sheet has at most ${MAX_LINES} lines and ${MAX_COLUMNS} columns.`,
    );
  }
  // It is written later: the app may change its table meanwhile.
  const kept = { ...table, rows: [...table.rows], columns: [...table.columns] };
  const notes = options.notes?.(kept) ?? null;
  const sheet = sheetTexts(kept, notes ? NOTED_SHEET : PLAIN_SHEET);
  const parts = [
    part('[Content_Types].xml', contentTypes(notes ? NOTE_TYPES : '')),
    part('_rels/.rels', linksTo([['officeDocument', 'xl/workbook.xml']])),
    part('xl/workbook.xml', workbook(sheetNameOf(options.sheetName))),
    part(
      'xl/_rels/workbook.xml.rels',
      linksTo([
        ['worksheet', 'worksheets/sheet1.xml'],
        ['styles', 'styles.xml'],
      ]),
    ),
    part('xl/styles.xml', STYLES),
    { name: 'xl/worksheets/sheet1.xml', texts: withDeclaration(sheet) },
    ...(notes ? noteParts(notes) : []),
  ];
  return zip(parts, FILE_TYPE);
}

/** Excel finds them from the sheet: the texts by their type, the boxes by the id in the sheet. */
function noteParts({ comments, drawing }: WjGridXlsxNoteParts): readonly ZipPart[] {
  return [
    part(
      'xl/worksheets/_rels/sheet1.xml.rels',
      linksTo([
        ['vmlDrawing', '../drawings/vmlDrawing1.vml'],
        ['comments', '../comments1.xml'],
      ]),
    ),
    part('xl/comments1.xml', comments),
    // Not XML of today: Excel writes it without a declaration.
    { name: 'xl/drawings/vmlDrawing1.vml', texts: [drawing] },
  ];
}

function part(name: string, xml: string): ZipPart {
  return { name, texts: [DECLARATION, xml] };
}

function* withDeclaration(texts: Iterable<string>): Iterable<string> {
  yield DECLARATION;
  yield* texts;
}

const PLAIN_SHEET: SheetFrame = { attributes: `xmlns="${MAIN}"`, end: '' };
const NOTED_SHEET: SheetFrame = {
  attributes: `${PLAIN_SHEET.attributes} xmlns:r="${LINKS}"`,
  end: '<legacyDrawing r:id="rId1"/>',
};

const NOTE_TYPES = [
  '<Default Extension="vml" ',
  'ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>',
  `<Override PartName="/xl/comments1.xml" ContentType="${CONTENT}.comments+xml"/>`,
].join('');

const CONTENT_TYPES = [
  `<Types xmlns="${PACKAGE}/content-types">`,
  '<Default Extension="rels" ',
  'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
  '<Default Extension="xml" ContentType="application/xml"/>',
  `<Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/>`,
  `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CONTENT}.worksheet+xml"/>`,
  `<Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/>`,
].join('');

function contentTypes(more: string): string {
  return `${CONTENT_TYPES}${more}</Types>`;
}

/** The styles of cells, by the place of their `xf`: see `CellStyle`. */
const STYLES = [
  `<styleSheet xmlns="${MAIN}">`,
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>',
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>',
  // Excel expects these two.
  '<fills count="2"><fill><patternFill patternType="none"/></fill>',
  '<fill><patternFill patternType="gray125"/></fill></fills>',
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  '<cellXfs count="4">',
  xf(0, 0),
  xf(0, 1),
  // 14: a day as the reader's Excel writes it.
  xf(14, 0),
  xf(14, 1),
  '</cellXfs></styleSheet>',
].join('');

function xf(format: number, font: number): string {
  return (
    `<xf numFmtId="${format}" fontId="${font}" fillId="0" borderId="0" xfId="0" ` +
    'applyNumberFormat="1" applyFont="1"/>'
  );
}

function linksTo(targets: readonly (readonly [type: string, target: string])[]): string {
  const links = targets.map(
    ([type, target], index) =>
      `<Relationship Id="rId${index + 1}" Type="${LINKS}/${type}" Target="${target}"/>`,
  );
  return `<Relationships xmlns="${PACKAGE}/relationships">${links.join('')}</Relationships>`;
}

function workbook(name: string): string {
  return (
    `<workbook xmlns="${MAIN}" xmlns:r="${LINKS}"><sheets>` +
    `<sheet name="${escapedXml(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  );
}

/** A name Excel takes; it keeps "History" for itself. */
function sheetNameOf(name = ''): string {
  const allowed = name
    .slice(0, LONGEST_NAME)
    .replace(/[\\/?*[\]:\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, '_')
    .replace(/^'|'$/g, '_');
  if (allowed.trim() === '') {
    return DEFAULT_NAME;
  }
  return /^history$/i.test(allowed) ? `${allowed}_` : allowed;
}
