import type { ExpressionNotation } from './expression-notation';
import {
  formulaTokens,
  isFormula,
  shownFormula,
  storedFormula,
  writtenTokens,
} from './formula-text';
import { SheetRows } from './sheet-rows';

const rows = new SheetRows(['R-1', 'a "b"', '3'], (key) => key);
const EN: ExpressionNotation = {
  decimal: '.',
  columns: [
    { id: 'price', header: 'Price' },
    { id: 'rate', header: 'Rate ] 1' },
  ],
  rows,
};
const IT: ExpressionNotation = { ...EN, decimal: ',' };

function stored(shown: string, notation = EN): string {
  return storedFormula(writtenTokens(shown, notation));
}

describe('the text of a formula', () => {
  it.each([
    ['=1', true],
    ['=', true],
    [' =1', false],
    ['1', false],
    [1, false],
    [null, false],
  ])('%j is a formula: %s', (value, expected) => {
    expect(isFormula(value)).toBe(expected);
  });

  it.each([
    ['=[Price]*1.5', '=[price]*1.5', '=[Price]*1,5'],
    ['=[Price]1', '=[price]"R-1"', '=[Price]1'],
    ['=[Price]$2+1', '=[price]$"a ""b"""+1', '=[Price]$2+1'],
    [
      '=SUM([Rate ]] 1]1:[Rate ]] 1], 2)',
      '=SUM([rate]"R-1":[rate], 2)',
      '=SUM([Rate ]] 1]1:[Rate ]] 1]; 2)',
    ],
    ['=[Price]"gone"', '=[price]"gone"', '=[Price]"gone"'],
  ])('%s is stored as %s and back', (shown, expected, italian) => {
    expect(stored(shown)).toBe(expected);
    expect(shownFormula(expected, EN)).toBe(shown);
    expect(shownFormula(expected, IT)).toBe(italian);
    expect(stored(italian, IT)).toBe(expected);
  });

  it('starts with one `=`, also when it is written without', () => {
    expect(stored('1+1')).toBe('=1+1');
    expect(stored('= 1+1')).toBe('=1+1');
  });

  it('keeps an address without a row', () => {
    expect(stored('=[Price]120')).toBe('=[price]120');
  });

  it('does not show another row than the one it is wrong about', () => {
    expect(shownFormula('=[price]"R-1"0', EN)).toBe('=[Price]"R-1"0');
    expect(stored('=[Price]"R-1"0')).toBe('=[price]"R-1"0');
  });

  it('has 2,000 characters at most, with its sign', () => {
    const longest = `=${'1'.repeat(1999)}`;
    expect(formulaTokens(longest).some(({ problem }) => problem)).toBe(false);
    expect(writtenTokens(longest, EN).some(({ problem }) => problem)).toBe(false);
    expect(formulaTokens(`${longest}1`)[0].problem?.code).toBe('too-long');
    expect(writtenTokens(`${longest}1`, EN)[0].problem?.code).toBe('too-long');
  });
});
