import type { WjGridTable } from '../model/wj-grid-table';
import { Pause } from './pause';
import { columnsIn, NaturalWidths, type PdfColumns, textWidthOf } from './pdf-columns';
import { hexText, PdfFile, ref } from './pdf-file';
import { PdfFonts, TEXT_SIZE } from './pdf-fonts';
import { LineBreaker, type LineWidth, type PdfLine, paragraphsOf } from './pdf-lines';
import { FOOT_HEIGHT, PdfPainter, TITLE_SIZE } from './pdf-page';
import { paperOf, type PdfPaper, type WjGridPaper } from './pdf-paper';
import { headerOf, type LaidRow, type PdfRow, rowsOf } from './pdf-rows';
import { NO_TITLE, type PdfSheet, sheetsOf } from './pdf-sheets';
import { PdfTags } from './pdf-tags';

/** How {@link wjGridPdf} writes the file. */
export interface WjGridPdfOptions {
  /** Above the table on the first sheet, and the title of the document. By default there is none. */
  readonly title?: string;
  /** The size of the sheets: `'a4'` by default. On a screen a wide one shows more columns. */
  readonly paper?: 'a4' | 'letter' | WjGridPaper;
  /** Whether the longer side of the paper is its width. */
  readonly landscape?: boolean;
  /** The space around each sheet, in mm: 12 by default. */
  readonly margin?: number;
}

/** What the file is made of, once it is known what is where. */
interface PdfDocument {
  readonly paper: PdfPaper;
  readonly columns: PdfColumns;
  /** All of the title, without the breaks of its lines. */
  readonly name: string;
  readonly title: readonly PdfLine[];
  readonly sheets: readonly PdfSheet<LaidRow>[];
  readonly locale: string;
  readonly isRtl: boolean;
}

/**
 * Writes what a grid shows as a PDF with real text, on numbered sheets with the header on each
 * (#893). Columns that do not fit side by side go on the next sheet, with the first column again.
 *
 * ```ts
 * const file = await wjGridPdf(gridApi.getTable(), { title: 'Orders', landscape: true });
 * wjGridDownload(file, 'orders.pdf');
 * ```
 */
export async function wjGridPdf(table: WjGridTable, options: WjGridPdfOptions = {}): Promise<Blob> {
  const { title = '', paper = 'a4', landscape = false, margin = 12 } = options;
  const sheet = paperOf(paper, landscape, margin);
  if (table.columns.length === 0) {
    throw new Error('wj-grid: a PDF needs a column at least.');
  }
  const fonts = new PdfFonts();
  const pause = new Pause();
  const document = await layOut(table, title, sheet, fonts, pause);
  return write(document, fonts, pause);
}

/** All of it before the first sheet is written, as that one says how many there are. */
async function layOut(
  table: WjGridTable,
  title: string,
  paper: PdfPaper,
  fonts: PdfFonts,
  pause: Pause,
): Promise<PdfDocument> {
  // Read before the first pause: the app may change its table while the file is written.
  const { locale, isRtl } = table;
  const header = headerOf(table);
  const rows = rowsOf(table);
  const gridWidths = table.columns.map(({ width }) => width);

  const widthOf: LineWidth = (line, isBold) => fonts.widthOf(line, isBold);
  const room = paper.width - 2 * paper.margin;
  const natural = new NaturalWidths(gridWidths, widthOf);
  for (const row of rows) {
    natural.add(row);
    await pause.ifDue();
  }
  const columns = columnsIn(room, natural.values());

  const breaker = new LineBreaker(locale, widthOf);
  const laidRows: LaidRow[] = [];
  for (const row of rows) {
    laidRows.push(layRow(row, columns, breaker));
    await pause.ifDue();
  }
  // The title is measured at the size of the table, so its room is that much smaller.
  const titleRoom = (room * TEXT_SIZE) / TITLE_SIZE;
  const name = nameOf(title);
  const titleLines = name ? breaker.linesOf(title, titleRoom, true) : [];
  const sheets = sheetsOf({
    titleLines: titleLines.length,
    header: layRow(header, columns, breaker),
    rows: laidRows,
    room: paper.height - 2 * paper.margin - FOOT_HEIGHT,
    scale: columns.scale,
  });
  return { paper, columns, name, title: titleLines, sheets, locale, isRtl };
}

function layRow(row: PdfRow, columns: PdfColumns, breaker: LineBreaker): LaidRow {
  const lines = row.cells.map(({ text }, column) =>
    breaker.linesOf(text, textWidthOf(columns, column, row.level), row.isBold),
  );
  return { ...row, lines, lineCount: Math.max(...lines.map(({ length }) => length)) };
}

/** None for a title of spaces. */
function nameOf(title: string): string {
  const texts = paragraphsOf(title).map(({ text }) => text);
  return texts.join(' ').trim();
}

/** A sheet of the file: some rows, and some of their columns. */
interface DrawnSheet {
  readonly sheet: PdfSheet<LaidRow>;
  readonly band: readonly number[];
}

async function write(document: PdfDocument, fonts: PdfFonts, pause: Pause): Promise<Blob> {
  const { paper, columns, title, sheets, locale, isRtl } = document;
  const file = new PdfFile();
  const tags = new PdfTags(file);
  const painter = new PdfPainter({ paper, columns, title, isRtl }, fonts, tags);
  const drawnSheets = sheets.flatMap((sheet) => inBands(sheet, columns));
  const numbers = new Intl.NumberFormat(locale, { useGrouping: false });
  const last = numbers.format(drawnSheets.length);

  const parent = file.reserve();
  const resources = file.reserve();
  const ids: number[] = [];
  for (const { sheet, band } of drawnSheets) {
    const id = file.reserve();
    ids.push(id);
    const content = file.reserve();
    const marks = tags.startSheet(id);
    const foot = { text: `${numbers.format(ids.length)} / ${last}`, isRtl: false };
    await file.setStream(content, painter.draw(sheet, band, foot));
    tags.endSheet();
    file.set(id, `<</Type/Page/Parent ${ref(parent)}/Contents ${ref(content)}${marks}>>`);
    await file.flush();
    await pause.ifDue();
  }
  tags.end();
  await fonts.write(file, resources, pause);
  const mediaBox = `/MediaBox[0 0 ${paper.width.toFixed(2)} ${paper.height.toFixed(2)}]`;
  file.set(
    parent,
    `<</Type/Pages/Count ${ids.length}${mediaBox}/Resources ${ref(resources)}` +
      `/Kids[${ids.map(ref).join(' ')}]>>`,
  );
  return file.end(entriesOf(file, document, parent, tags.root));
}

/** A sheet once for each band of columns; the title is only on the first one. */
function inBands(sheet: PdfSheet<LaidRow>, { bands }: PdfColumns): readonly DrawnSheet[] {
  const [first, ...others] = bands;
  const { parts } = sheet;
  // A title alone has no columns.
  const next = parts.length === 0 ? [] : others;
  return [
    { sheet, band: first },
    ...next.map((band) => ({ sheet: { title: NO_TITLE, parts }, band })),
  ];
}

/** What the end of the file names: the document, and its title for the programs that list files. */
function entriesOf(
  file: PdfFile,
  { name, locale, isRtl }: PdfDocument,
  pages: number,
  tags: number,
): string {
  // Without a title the window of the reader has the name of the file.
  const titleBar = name && '/DisplayDocTitle true';
  const direction = isRtl ? '/Direction/R2L' : '';
  const preferences = `/ViewerPreferences<<${titleBar}${direction}>>`;
  const language = `/Lang${hexText(locale)}/MarkInfo<</Marked true>>`;
  const root = file.add(
    `<</Type/Catalog/Pages ${ref(pages)}/StructTreeRoot ${ref(tags)}${language}${preferences}>>`,
  );
  const info = name && `/Info ${ref(file.add(`<</Title${hexText(name)}>>`))}`;
  return `/Root ${ref(root)}${info}`;
}
