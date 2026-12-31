import type { WjGridTable } from '../model/wj-grid-table';
import { columnName } from './xlsx-sheet';
import { cellText } from './xlsx-text';

/** The parts of an Excel file for the notes of a table. */
export interface WjGridXlsxNoteParts {
  /** `xl/comments1.xml`: the texts. */
  readonly comments: string;
  /** `xl/drawings/vmlDrawing1.vml`: the box of each. */
  readonly drawing: string;
}

/** What writes the notes of a table; `null` when it has none. */
export type WjGridXlsxNotesWriter = (table: WjGridTable) => WjGridXlsxNoteParts | null;

/** A note at its place, from 0; the line of the headers is the first. */
interface PlacedNote {
  readonly line: number;
  readonly column: number;
  /** Where its column ends, in points. */
  readonly end: number;
  /** As XML. */
  readonly text: string;
}

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const MICROSOFT = 'urn:schemas-microsoft-com';
/** Excel numbers the boxes of a sheet from here, and wants to know each block of so many. */
const BLOCK = 1024;
/** The type of a box with a text. */
const TEXT_BOX = '_x0000_t202';
/** 15 by 6 rem. */
const BOX_SIZE = 'width:180pt;height:72pt';
const LINE_HEIGHT = 15;
/** Two characters of a sheet, which are a rem of the grid there. */
const POINTS_IN_REM = 10.5;

/**
 * Writes the notes of the cells as notes of Excel (#892), when `wjGridXlsx` is given it:
 *
 * ```ts
 * await wjGridXlsx(gridApi.getTable(), { notes: wjGridXlsxNotes });
 * ```
 *
 * The notes are in the table when the grid has a `wj-grid-notes`. They may be for colleagues only, so
 * a file has them only if you ask. An app that does not name this function does not get its code.
 */
export function wjGridXlsxNotes(table: WjGridTable): WjGridXlsxNoteParts | null {
  const notes = notesOf(table);
  return notes.length > 0 ? { comments: commentsXml(notes), drawing: drawingXml(notes) } : null;
}

function notesOf({ columns, rows }: WjGridTable): readonly PlacedNote[] {
  let end = 0;
  const ends = columns.map(({ width }) => (end += width * POINTS_IN_REM));
  return rows.flatMap(({ cells }, row) =>
    columns.flatMap((_, column) => {
      const text = cellText(cells[column]?.note ?? '');
      return text === '' ? [] : [{ line: row + 1, column, end: ends[column], text }];
    }),
  );
}

function commentsXml(notes: readonly PlacedNote[]): string {
  const comments = notes.map(
    ({ line, column, text }) =>
      `<comment ref="${columnName(column)}${line + 1}" authorId="0">` +
      `<text><t xml:space="preserve">${text}</t></text></comment>`,
  );
  return (
    `<comments xmlns="${MAIN}"><authors><author></author></authors>` +
    `<commentList>${comments.join('')}</commentList></comments>`
  );
}

/** Excel shows a note only when it has a box, in the language for drawings that it had before. */
function drawingXml(notes: readonly PlacedNote[]): string {
  const blocks = Math.floor((BLOCK + notes.length) / BLOCK);
  const ids = Array.from({ length: blocks }, (_, block) => block + 1);
  return [
    `<xml xmlns:v="${MICROSOFT}:vml" xmlns:o="${MICROSOFT}:office:office" `,
    `xmlns:x="${MICROSOFT}:office:excel">`,
    `<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${ids.join()}"/></o:shapelayout>`,
    `<v:shapetype id="${TEXT_BOX}" coordsize="21600,21600" o:spt="202" `,
    'path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/>',
    '<v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>',
    ...notes.map((note, index) => boxXml(note, index)),
    '</xml>',
  ].join('');
}

/**
 * The box is about where its cell is: a long value makes a column wider, and closed rows have no
 * height. Without a place LibreOffice shows it in the corner of the sheet.
 */
function boxXml({ line, column, end }: PlacedNote, index: number): string {
  const place = `margin-left:${end}pt;margin-top:${line * LINE_HEIGHT}pt`;
  return [
    `<v:shape id="_x0000_s${BLOCK + 1 + index}" type="#${TEXT_BOX}" `,
    `style="position:absolute;${place};${BOX_SIZE};visibility:hidden" `,
    'fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/>',
    '<v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/>',
    // A text of Arabic or Hebrew goes from right to left.
    '<v:textbox style="mso-direction-alt:auto"/>',
    '<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/>',
    `<x:AutoFill>False</x:AutoFill><x:Row>${line}</x:Row><x:Column>${column}</x:Column>`,
    '</x:ClientData></v:shape>',
  ].join('');
}
