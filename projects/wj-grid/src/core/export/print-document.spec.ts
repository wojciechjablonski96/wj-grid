import type { WjGridTable, WjGridTableCell, WjGridTableRow } from '../model/wj-grid-table';
import type { WjGridPrintOptions } from './print';
import { fillPrintDocument } from './print-document';

/* The document a table is printed from (#291, D3 to D8). */

const COLUMNS = [
  { id: 'name', header: 'Name', width: 15 },
  { id: 'hours', header: 'Hours', width: 5 },
];

const texts = (...cells: readonly string[]): readonly WjGridTableCell[] =>
  cells.map((text) => ({ text }));

const rowOf = (
  cells: readonly WjGridTableCell[],
  place: Partial<WjGridTableRow> = {},
): WjGridTableRow => ({ kind: 'row', level: 0, isOpen: true, cells, ...place });

const tableOf = (
  rows: readonly WjGridTableRow[],
  change: Partial<WjGridTable> = {},
): WjGridTable => ({ locale: 'en', isRtl: false, columns: COLUMNS, rows, ...change });

let frame: HTMLIFrameElement;

beforeEach(() => {
  frame = document.createElement('iframe');
  frame.style.width = '800px';
  document.body.append(frame);
});

afterEach(() => frame.remove());

function filled(table: WjGridTable, options: WjGridPrintOptions = {}): Document {
  fillPrintDocument(frame.contentDocument!, table, options);
  return frame.contentDocument!;
}

const styleOf = (element: Element): CSSStyleDeclaration =>
  frame.contentWindow!.getComputedStyle(element);

/** The text of each row of the body; "*" before one in bold. */
function lines(paper: Document): readonly string[] {
  return [...paper.querySelectorAll('tbody tr')].map((row) => {
    const cells = [...row.children];
    const isBold = styleOf(cells[0]).fontWeight === '700';
    return (isBold ? '*' : '') + cells.map((cell) => cell.textContent).join('|');
  });
}

describe('the printed document (#291)', () => {
  it('has the headers, the rows in order and the title that names the table', () => {
    const paper = filled(tableOf([rowOf(texts('Ada', '8')), rowOf(texts('Bea', '6'))]), {
      title: 'Visits',
    });
    const headers = [...paper.querySelectorAll<HTMLTableCellElement>('thead th')];
    expect(headers.map(({ textContent, scope }) => `${textContent} ${scope}`)).toEqual([
      'Name col',
      'Hours col',
    ]);
    expect(lines(paper)).toEqual(['Ada|8', 'Bea|6']);
    const heading = paper.querySelector('h1')!;
    expect(heading.textContent).toBe('Visits');
    expect(paper.querySelector('table')!.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(paper.title).toBe('Visits');
  });

  it('has the title of the page, and no heading, without one', () => {
    const paper = filled(tableOf([]));
    expect(paper.title).toBe(document.title);
    expect(paper.querySelector('h1')).toBeNull();
    expect(paper.querySelectorAll('thead th')).toHaveLength(2);
  });

  it('has the language and the direction of the grid, black on white', () => {
    const paper = filled(tableOf([], { locale: 'ar', isRtl: true }));
    expect(paper.documentElement.lang).toBe('ar');
    expect(styleOf(paper.querySelector('table')!).direction).toBe('rtl');
    expect(styleOf(paper.body).color).toBe('rgb(0, 0, 0)');
    expect(styleOf(paper.body).backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('shows text that looks like HTML, and its line breaks', () => {
    const paper = filled(tableOf([rowOf(texts('<b>x</b>\ny', ''))]), { title: '<i>t</i>' });
    expect(lines(paper)).toEqual(['<b>x</b>\ny|']);
    expect(paper.querySelector('b, i')).toBeNull();
    expect(styleOf(paper.querySelector('td')!).whiteSpace).toBe('pre-line');
  });

  it('leaves out rows in a closed group, but not its footer', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('A (1)'), { kind: 'group', isOpen: false }),
        rowOf(texts('Ada', '8'), { level: 1 }),
        rowOf(texts('Total A', '8'), { kind: 'footer', level: 1 }),
        rowOf(texts('B (1)'), { kind: 'group' }),
        rowOf(texts('Bea', '6'), { level: 1 }),
        rowOf(texts('All', '14'), { kind: 'pinned' }),
      ]),
    );
    expect(lines(paper)).toEqual(['*A (1)|', '*Total A|8', '*B (1)|', 'Bea|6', '*All|14']);
  });

  it('leaves out what is under a closed row of a tree', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('Depot'), { isOpen: false }),
        rowOf(texts('Team'), { level: 1 }),
        rowOf(texts('Ada'), { level: 2 }),
        rowOf(texts('Office')),
        rowOf(texts('Bea'), { level: 1 }),
      ]),
    );
    expect(lines(paper)).toEqual(['Depot|', 'Office|', 'Bea|']);
  });

  it('leaves out what is under a closed row at any depth', () => {
    const rows = [6, 7, 8, 7].map((level) =>
      rowOf(texts(`${level}`, ''), { level, isOpen: level !== 7 }),
    );
    expect(lines(filled(tableOf(rows)))).toEqual(['6|', '7|', '7|']);
  });

  it('writes the parents a filter keeps as other rows', () => {
    expect(lines(filled(tableOf([rowOf(texts('Unit', ''), { kind: 'context' })])))).toEqual([
      'Unit|',
    ]);
  });

  it('has a body for each outermost group, with its label as the header', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('A'), { kind: 'group' }),
        rowOf(texts('A1'), { kind: 'group', level: 1 }),
        rowOf(texts('Ada'), { level: 2 }),
        rowOf(texts('B'), { kind: 'group' }),
        rowOf(texts('All'), { kind: 'pinned' }),
        rowOf(texts('Rest'), { kind: 'pinned' }),
      ]),
    );
    const bodies = [...paper.querySelectorAll('tbody')].map((body) => body.rows.length);
    expect(bodies).toEqual([3, 1, 2]);
    const labels = [...paper.querySelectorAll('th[scope=rowgroup]')];
    expect(labels.map(({ textContent }) => textContent)).toEqual(['A', 'B']);
  });

  it('has the total of all the rows after the groups, not in the last one (#888)', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('A', '8'), { kind: 'group' }),
        rowOf(texts('Nurse', '8'), { kind: 'group', level: 1 }),
        rowOf(texts('Total A', '8'), { kind: 'footer', level: 1 }),
        rowOf(texts('Total', '8'), { kind: 'footer' }),
      ]),
    );
    const bodies = [...paper.querySelectorAll('tbody')].map((body) => body.rows.length);
    expect(bodies).toEqual([3, 1]);
  });

  it('keeps a group with what is in it, and only then', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('A'), { kind: 'group', isOpen: false }),
        rowOf(texts('Ada'), { level: 1 }),
        rowOf(texts('B'), { kind: 'group' }),
        rowOf(texts('Bea'), { level: 1 }),
      ]),
    );
    const kept = [...paper.querySelectorAll('tbody tr')].map((row) => styleOf(row).breakAfter);
    expect(kept).toEqual(['auto', 'avoid', 'auto']);
  });

  it('moves the first cell in by its level, down to ten', () => {
    const rows = [0, 1, 10, 11].map((level) => rowOf(texts('x', 'y'), { level }));
    const cells = [...filled(tableOf(rows)).querySelectorAll('td:first-child')];
    const spaces = cells.map((cell) => Math.round(parseFloat(styleOf(cell).paddingLeft) * 0.75));
    expect(spaces).toEqual([4, 12, 84, 84]);
  });
});

describe('the columns of the printed document (#291)', () => {
  it('has numbers at the end, with their header', () => {
    const value = new Date(2026, 11, 26);
    const columns = [...COLUMNS, { id: 'day', header: 'Day', width: 5 }];
    const cells = [{ text: 'Ada' }, { text: '1 234,5 h', value: 1234.5 }, { text: 'today', value }];
    const count = [{ text: '1', value: 1 }];
    const rows = [rowOf(count, { kind: 'group' }), rowOf(cells, { level: 1 })];
    const paper = filled(tableOf(rows, { columns }));
    const numbers = [...paper.querySelectorAll('.number')].map(({ textContent }) => textContent);
    expect(numbers).toEqual(['Hours', '1', '1 234,5 h']);
    expect(styleOf(paper.querySelector('td.number')!).textAlign).toBe('right');
  });

  it('has the headers of numbers at the end when all the rows are groups (#888)', () => {
    const cells = [{ text: 'A (2)' }, { text: '8', value: 8 }];
    const paper = filled(tableOf([rowOf(cells, { kind: 'group' })]));
    const numbers = [...paper.querySelectorAll('.number')].map(({ textContent }) => textContent);
    expect(numbers).toEqual(['Hours', '8']);
  });

  it('keeps the sides and the order of its texts in both directions', () => {
    const rows = [rowOf([{ text: 'Ada' }, { text: '-5', value: -5 }])];
    for (const isRtl of [false, true]) {
      const paper = filled(tableOf(rows, { isRtl }), { title: 'Shifts' });
      const [start, end] = isRtl ? ['right', 'left'] : ['left', 'right'];
      const sides = ['h1', 'td:not(.number)', 'td.number'].map((selector) => {
        const style = styleOf(paper.querySelector(selector)!);
        expect(style.unicodeBidi).toBe('plaintext');
        return style.textAlign;
      });
      expect(sides).toEqual([start, start, end]);
    }
  });

  it('looks for numbers in the rows of data alone', () => {
    const number = [{ text: '1', value: 1 }];
    const day = [{ text: 'today', value: new Date(2026, 11, 26) }];
    const pinned = rowOf(number, { kind: 'pinned' });
    const header = (...rows: readonly WjGridTableRow[]): string =>
      filled(tableOf(rows)).querySelector('thead th')!.className;
    expect(header(pinned, rowOf(day))).toBe('');
    frame.contentDocument!.body.replaceChildren();
    expect(header(rowOf(number, { kind: 'context' }))).toBe('number');
  });

  it('has the pinned rows above the groups in a body of their own', () => {
    const paper = filled(
      tableOf([
        rowOf(texts('All'), { kind: 'pinned' }),
        rowOf(texts('A'), { kind: 'group' }),
        rowOf(texts('Ada'), { level: 1 }),
      ]),
    );
    expect([...paper.querySelectorAll('tbody')].map((body) => body.rows.length)).toEqual([1, 2]);
  });

  it('gives the columns their shares, and a number the room it needs', () => {
    const paper = filled(tableOf([rowOf(texts('a', 'b'))]));
    const [name, hours] = [...paper.querySelectorAll('td')].map((cell) => cell.offsetWidth);
    expect(name / hours).toBeCloseTo(3, 0);
    const long = { text: '1'.repeat(60), value: 1 };
    const cell = filled(tableOf([rowOf([{ text: 'a' }, long])])).querySelectorAll('td.number')[0];
    expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
  });

  it('wraps a long header over short numbers', () => {
    const columns = [COLUMNS[0], { id: 'n', header: 'Visits in the month '.repeat(9), width: 5 }];
    const paper = filled(tableOf([rowOf([{ text: 'Ada' }, { text: '8', value: 8 }])], { columns }));
    expect(paper.querySelector('table')!.offsetWidth).toBeLessThanOrEqual(paper.body.clientWidth);
  });

  it('writes as many cells as there are columns', () => {
    const rows = [rowOf(texts('a')), rowOf(texts('a', 'b', 'c'))];
    expect(lines(filled(tableOf(rows)))).toEqual(['a|', 'a|b']);
  });

  it('asks for landscape only when told', () => {
    const rules = (paper: Document): string =>
      [...paper.adoptedStyleSheets[0].cssRules].map(({ cssText }) => cssText).join();
    expect(rules(filled(tableOf([])))).not.toContain('@page');
    expect(rules(filled(tableOf([]), { landscape: true }))).toContain('size: landscape');
  });
});
