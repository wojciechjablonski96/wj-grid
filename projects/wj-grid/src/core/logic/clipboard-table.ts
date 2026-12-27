import { FORMULA_SIGN } from './formula-sign';

/** Rows of cells, as text. */
export type TextTable = readonly (readonly string[])[];

/** A cell for the HTML: what it shows, and what is behind it. */
export interface HtmlCell {
  readonly text: string;
  readonly kind: 'text' | 'number' | 'other';
}

const NEEDS_QUOTES = /(?:^")|[\t\r\n]/;
const LINE_BREAK = /\r\n|\r|\n/g;
const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
/** A number with a sign, also with a currency or a percent sign. */
const SIGNED_NUMBER = /^[+-][\d\s.,'’%\p{Sc}]+$/u;
/** What a formula needs to do more than sums: a function, another sheet or another program. */
const FORMULA_PARTS = /[=@(|![]/;
/** Tells Excel that a cell is text: "007" keeps its zeros, "1-2" is no date, "=1+1" no formula. */
const TEXT_CELL = `<td style="mso-number-format:'\\@'">`;

/** A plain `<br>` would start a new row in Excel. */
const SAME_CELL_BREAK = '<br style="mso-data-placement:same-cell">';

/** The table as the plain text spreadsheets read (#277, D3). */
export function writeText(table: TextTable): string {
  const text = table.map((cells) => cells.map((cell) => quoted(cell)).join('\t')).join('\r\n');
  // A break at the end is dropped by whoever reads: an empty last row needs its own.
  const isLastRowEmpty = table.at(-1)?.join('\t') === '';
  return isLastRowEmpty ? `${text}\r\n` : text;
}

/** The table as HTML. What a spreadsheet would run as a formula is marked as text, of any kind. */
export function writeHtml(table: readonly (readonly HtmlCell[])[]): string {
  const rows = table.map((cells) => {
    const drawn = cells.map((cell) => {
      const isPlainText = cell.kind === 'text' || isFormula(cell);
      return `${isPlainText ? TEXT_CELL : '<td>'}${escaped(cell.text)}</td>`;
    });
    return `<tr>${drawn.join('')}</tr>`;
  });
  // Spaces in a row are part of the text.
  return `<table style="white-space:pre-wrap"><tbody>${rows.join('')}</tbody></table>`;
}

/** Reads the plain text of a spreadsheet (#277, D6); rows may have different lengths. */
export function readTable(text: string): TextTable {
  const rows: string[][] = [[]];
  let position = 0;
  while (position <= text.length) {
    const cell = quotedCellAt(text, position) ?? plainCellAt(text, position);
    rows.at(-1)!.push(cell.text);
    const [separator] = /^(?:\t|\r\n|\r|\n)/.exec(text.slice(cell.end, cell.end + 2)) ?? [''];
    position = cell.end + separator.length;
    const isLast = separator === '' || (separator !== '\t' && position === text.length);
    if (isLast) {
      break;
    }
    if (separator !== '\t') {
      rows.push([]);
    }
  }
  return rows;
}

/** A cell read from a text, and where its content ends. */
interface ReadCell {
  readonly text: string;
  readonly end: number;
}

function plainCellAt(text: string, start: number): ReadCell {
  const separators = /[\t\r\n]/g;
  separators.lastIndex = start;
  const end = separators.exec(text)?.index ?? text.length;
  return { text: text.slice(start, end), end };
}

/** The cell in quotes at `start`; `null` when the quotes belong to the text. */
function quotedCellAt(text: string, start: number): ReadCell | null {
  if (text[start] !== '"') {
    return null;
  }
  let closing = text.indexOf('"', start + 1);
  while (closing !== -1 && text[closing + 1] === '"') {
    closing = text.indexOf('"', closing + 2);
  }
  const end = closing + 1;
  const content = text.slice(start + 1, closing);
  const isClosed = closing !== -1 && (end === text.length || /[\t\r\n]/.test(text[end]));
  // Excel writes a text in quotes as it is, and adds quotes only around what needs them.
  return isClosed && /["\t\r\n]/.test(content)
    ? { text: content.replaceAll('""', '"'), end }
    : null;
}

function quoted(cell: string): string {
  return NEEDS_QUOTES.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

/**
 * Whether a spreadsheet could run the text, by the signs of the CSV export (#290, D7). A number
 * keeps its sign however its format writes it: "-5,00 kr." or "-1.2E3".
 */
function isFormula({ text, kind }: HtmlCell): boolean {
  if (!FORMULA_SIGN.test(text)) {
    return false;
  }
  return kind === 'number' ? FORMULA_PARTS.test(text) : !SIGNED_NUMBER.test(text);
}

function escaped(cell: string): string {
  return cell
    .replace(/[&<>"]/g, (character) => ESCAPES[character])
    .replace(LINE_BREAK, SAME_CELL_BREAK);
}
