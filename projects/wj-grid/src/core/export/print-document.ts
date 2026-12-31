import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';
import { isSummary, Outline } from './outline';
import type { WjGridPrintOptions } from './print';
import { usableValue } from './usable-value';

const TITLE_ID = 'title';
/** Deeper rows are no further in, or the first column would have no room for its text. */
const DEEPEST_INDENT = 10;
/** In pt: the space at the sides of a cell, and that of a level. */
const CELL_SPACE = 4;
const LEVEL_SPACE = 8;

/** The look of the paper (#291, D4); it sets no margin, where browsers write their page numbers. */
const LOOK = `
  :root { color-scheme: light; }
  body { margin: 0; font: 9pt/1.3 system-ui, sans-serif; color: #000; background: #fff; }
  h1 { margin: 0 0 8pt; font-size: 14pt; break-after: avoid; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td {
    padding: 2pt ${CELL_SPACE}pt; border: 0.5pt solid #999; vertical-align: top;
    font-weight: normal; overflow-wrap: anywhere; white-space: pre-line;
  }
  h1, th, td { unicode-bidi: plaintext; text-align: left; }
  :is(h1, th, td):dir(rtl) { text-align: right; }
  :is(th, td).number { text-align: right; font-variant-numeric: tabular-nums; }
  :is(th, td).number:dir(rtl) { text-align: left; }
  td.number { white-space: pre; overflow-wrap: normal; }
  thead th, .summary > * { font-weight: bold; }
  .holds-next { break-after: avoid; }
`;

/** Fills an empty document with a table for paper (#291). */
export function fillPrintDocument(
  target: Document,
  table: WjGridTable,
  options: WjGridPrintOptions,
): void {
  const { title } = options;
  target.documentElement.lang = table.locale;
  target.documentElement.dir = table.isRtl ? 'rtl' : 'ltr';
  target.title = title || document.title;
  target.adoptedStyleSheets = [styleSheetOf(target, table, options)];
  const element = target.createElement('table');
  if (title) {
    const heading = target.createElement('h1');
    heading.id = TITLE_ID;
    heading.textContent = title;
    element.setAttribute('aria-labelledby', TITLE_ID);
    target.body.append(heading);
  }
  element.append(columnsOf(target, table), headOf(target, table));
  // One by one: a call takes only so many arguments, and each group has a body.
  bodiesOf(target, table).forEach((body) => element.append(body));
  target.body.append(element);
}

function styleSheetOf(
  target: Document,
  { columns }: WjGridTable,
  { landscape }: WjGridPrintOptions,
): CSSStyleSheet {
  const whole = columns.reduce((sum, { width }) => sum + width, 0);
  const widths = columns.map(
    ({ width }, index) => `col:nth-child(${index + 1}) { width: ${(width / whole) * 100}%; }`,
  );
  const indents = Array.from({ length: DEEPEST_INDENT }, (_, index) => {
    const space = CELL_SPACE + (index + 1) * LEVEL_SPACE;
    return `.level-${index + 1} > :first-child { padding-inline-start: ${space}pt; }`;
  });
  const page = landscape ? '@page { size: landscape; }' : '';
  // One made by another window is refused.
  const sheet = new target.defaultView!.CSSStyleSheet();
  sheet.replaceSync([LOOK, page, ...widths, ...indents].join('\n'));
  return sheet;
}

function columnsOf(target: Document, { columns }: WjGridTable): HTMLElement {
  const group = target.createElement('colgroup');
  group.append(...columns.map(() => target.createElement('col')));
  return group;
}

function headOf(target: Document, { columns, rows }: WjGridTable): HTMLElement {
  const data = rows.filter(({ kind }) => kind === 'row' || kind === 'context');
  // A group may have a count in a column of names. But a pivot has only groups.
  const typical = data.length > 0 ? data : rows;
  const row = target.createElement('tr');
  row.append(
    ...columns.map(({ header }, column) => {
      const cell = target.createElement('th');
      cell.scope = 'col';
      cell.textContent = header;
      cell.classList.toggle('number', hasNumbers(typical, column));
      return cell;
    }),
  );
  const head = target.createElement('thead');
  head.append(row);
  return head;
}

/** By its first value. */
function hasNumbers(rows: readonly WjGridTableRow[], column: number): boolean {
  const first = rows.find(
    ({ cells }) => cells[column] !== undefined && usableValue(cells[column]) !== undefined,
  );
  return first !== undefined && isNumber(first.cells[column]);
}

function isNumber(cell: WjGridTableCell | undefined): boolean {
  const value = cell && usableValue(cell);
  return value !== undefined && !(value instanceof Date);
}

/** A body for each outermost group, whose label is its header, and one for what comes after. */
function bodiesOf(target: Document, { columns, rows }: WjGridTable): readonly HTMLElement[] {
  const outline = new Outline();
  const shown = rows.filter((row) => !outline.placeOf(row).isHidden);
  const bodies = [target.createElement('tbody')];
  shown.forEach((row, index) => {
    const isAfterGroups = isBesideGroups(row) && !isBesideGroups(shown[index - 1]);
    if (isOutermostGroup(row) || isAfterGroups) {
      bodies.push(target.createElement('tbody'));
    }
    const element = rowOf(target, row, columns.length);
    element.classList.toggle('holds-next', holdsNext(row, shown[index + 1]));
    bodies.at(-1)!.append(element);
  });
  return bodies.filter((body) => body.hasChildNodes());
}

/** A pinned row, or the total of all the rows: the footer of a group is in it. */
function isBesideGroups(row: WjGridTableRow | undefined): boolean {
  return row?.kind === 'pinned' || (row?.kind === 'footer' && row.level === 0);
}

/** The label of an inner group would be the header of the groups after it too. */
function isOutermostGroup({ kind, level }: WjGridTableRow): boolean {
  return kind === 'group' && level === 0;
}

/** A label alone at the end of a sheet says nothing. */
function holdsNext(row: WjGridTableRow, next: WjGridTableRow | undefined): boolean {
  return row.kind === 'group' && next !== undefined && next.level > row.level;
}

function rowOf(target: Document, row: WjGridTableRow, columnCount: number): HTMLElement {
  const element = target.createElement('tr');
  element.classList.toggle('summary', isSummary(row));
  if (row.level > 0) {
    element.classList.add(`level-${Math.min(row.level, DEEPEST_INDENT)}`);
  }
  for (let column = 0; column < columnCount; column++) {
    const isLabel = isOutermostGroup(row) && column === 0;
    const cell = target.createElement(isLabel ? 'th' : 'td');
    if (isLabel) {
      cell.setAttribute('scope', 'rowgroup');
    }
    cell.textContent = row.cells[column]?.text ?? '';
    cell.classList.toggle('number', isNumber(row.cells[column]));
    element.append(cell);
  }
  return element;
}
