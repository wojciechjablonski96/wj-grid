import { quickTest, searchTexts, shownText, wordsOf } from './quick-filter';
import { textFold } from './text-fold';

interface Row {
  readonly name: string;
  readonly shift: string | null;
}

const fold = textFold('en');
const ROSSI: Row = { name: 'Ada Rossi', shift: 'Night' };
const CITTA: Row = { name: 'André Città', shift: null };
const COLUMNS = [
  { value: (row: Row) => row.name, text: (row: Row) => row.name },
  { value: (row: Row) => row.shift, text: (row: Row) => String(row.shift) },
];

const shown = (row: Row): string => shownText(row, COLUMNS);

function finds(quickFilter: string, row: Row): boolean {
  return quickTest(wordsOf(quickFilter, fold), searchTexts([ROSSI, CITTA], shown, fold))(row);
}

describe('quick filter (#274, D1 and D2)', () => {
  it('has the words between white space, folded, without empty ones', () => {
    expect(wordsOf('  Città\t NIGHT\u00a0x ', fold)).toEqual(['citta', 'night', 'x']);
    expect(wordsOf(' \n ', fold)).toEqual([]);
    expect(wordsOf('\u00ad', fold)).toEqual([]);
  });

  it.each([
    ['night rossi', true],
    ['ross ada', true],
    ['oss', true],
    ['rossi day', false],
    ['rossinight', false],
  ])('looks for every word in any column: %s', (quickFilter, found) => {
    expect(finds(quickFilter, ROSSI)).toBe(found);
  });

  it('finds a text without its accents, and nothing in a blank value', () => {
    expect(finds('citta andre', CITTA)).toBe(true);
    expect(finds('null', CITTA)).toBe(false);
  });
});

describe('searchTexts', () => {
  it('folds only the texts that are not the same as before', () => {
    let count = 0;
    const counting = (text: string): string => {
      count++;
      return fold(text);
    };
    const row = { ...ROSSI };
    const first = searchTexts([row, CITTA], shown, counting);
    count = 0;
    const next = searchTexts([CITTA, { ...ROSSI }], shown, counting, first);
    expect(count).toBe(1);
    expect([...next.values()]).toEqual([first.get(CITTA), first.get(row)]);
  });
});
