import { WJ_GRID_FORMULAS_EN } from '../i18n/formula-texts';
import { SheetRows } from './sheet-rows';
import { type WrittenFormula, keysIn, readWritten, writtenPlace } from './written-formula';

const COLUMNS = [
  { id: 'price', header: 'Unit price' },
  { id: 'net', header: 'Net' },
];
const ROWS = new SheetRows(['R-1', 'R-2', 'R-3'], (row) => row);
const NONE: ReadonlySet<string> = new Set();

function read(text: string, { rows = ROWS, known = NONE, decimal = '.' as '.' | ',' } = {}) {
  const sheet = {
    notation: { decimal, columns: COLUMNS, rows },
    rows,
    calculated: [{ id: 'c-1', header: 'Margin' }],
  };
  return readWritten(text, sheet, known, WJ_GRID_FORMULAS_EN);
}

function faultOf(text: string, given: Parameters<typeof read>[1] = {}) {
  const written = read(text, given);
  return 'problem' in written
    ? [written.problem.text, text.slice(written.problem.start, written.problem.end)]
    : null;
}

describe('readWritten (#887, D13, D15)', () => {
  it('gives the text to store, with ids and keys', () => {
    expect(read('=[Unit price]2 * [net]')).toMatchObject({ stored: '=[price]"R-2" * [net]' });
    expect(read('=[Net]$3 * 1,5', { decimal: ',' })).toMatchObject({
      stored: '=[net]$"R-3" * 1.5',
    });
  });

  it.each([
    ['=[price]', 'There is no column “price”', '[price]'],
    ['=[Net]4', 'There is no row 4', '4'],
    ['=[Net] + [Net]"R-9"', 'There is no row “R-9”; texts are joined with &', '"R-9"'],
    ['=[Net]" kg"', 'There is no row “ kg”; texts are joined with &', '" kg"'],
    ['=[Margin]', '“Margin” is a calculated column, which formulas cannot use', '[Margin]'],
    ['=', 'The formula is empty', ''],
  ])('says what is wrong in %s, and where', (text, message, part) => {
    expect(faultOf(text)).toEqual([message, part]);
  });

  it('takes a key without a row only when it was there before', () => {
    const known = new Set(['R-9']);
    expect(read('=[Net]"R-9"', { known })).toMatchObject({ stored: '=[net]"R-9"' });
    expect(faultOf('=[Net]"R-9" + [Net]"R-8"', { known })).toEqual([
      'There is no row “R-8”; texts are joined with &',
      '"R-8"',
    ]);
  });

  it('names the other rows only by their keys', () => {
    const rows = new SheetRows(['R-1', 'R-2'], null);
    expect(faultOf('=[Net]2', { rows })).toEqual([
      'Other rows can be used only in a grid with a “rowId”',
      '2',
    ]);
    expect(read('=[Net] * 2', { rows })).toMatchObject({ stored: '=[net] * 2' });
  });
});

describe('writtenPlace (#887, D15)', () => {
  const partOf = (text: string, stored: string): string => {
    const written = read(text) as WrittenFormula;
    const start = written.stored.indexOf(stored);
    const place = writtenPlace({ start, end: start + stored.length }, written);
    return text.slice(place.start, place.end);
  };

  it('finds a piece of the stored text in the one on the screen', () => {
    expect(partOf('=  [Unit price]2 * "a"', '"a"')).toBe('"a"');
    expect(partOf('=  [Unit price]2 * "a"', '[price]"R-2"')).toBe('[Unit price]2');
    expect(partOf('=1 + [Unit price]2 * [Net]', '[price]"R-2" * [net]')).toBe(
      '[Unit price]2 * [Net]',
    );
  });

  it('goes on after the spaces before the sign', () => {
    expect(partOf(' = [Net]', '[net]')).toBe('[Net]');
  });
});

describe('keysIn', () => {
  it('gives the keys of a stored formula, each once', () => {
    expect([...keysIn('=[net]"R-1" + [net]$"R-9" + [net] + [net]"R-1"')]).toEqual(['R-1', 'R-9']);
  });
});
