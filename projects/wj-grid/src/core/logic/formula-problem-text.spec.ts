import { WJ_GRID_FORMULAS_EN, WJ_GRID_FORMULAS_IT } from '../i18n/formula-texts';
import type { FormulaFault } from './formula-problem';
import { formulaProblemText, writtenProblemText } from './formula-problem-text';

const COLUMNS = [
  { id: 'price', header: 'Price' },
  { id: 'net', header: 'Total' },
  { id: 'gross', header: 'Total' },
];
const NOTATION = {
  decimal: ',' as const,
  columns: COLUMNS,
  rows: { keyAt: () => null, addressOf: (key: string) => (key === 'R-4' ? 4 : null) },
};
const STORED = '=[price]"R-4" * 1.5';

function said(fault: FormulaFault, place = { start: 0, end: 0 }, texts = WJ_GRID_FORMULAS_EN) {
  const read = { stored: STORED, notation: NOTATION, calculated: [{ id: 'c1', header: 'Margin' }] };
  return formulaProblemText({ ...fault, ...place }, read, texts);
}

describe('formulaProblemText (#887, D13)', () => {
  it.each<[FormulaFault, string]>([
    [{ code: 'row', name: '120' }, 'There is no row 120'],
    [{ code: 'key', name: 'R-12' }, 'There is no row “R-12”; texts are joined with &'],
    [{ code: 'no-row-ids' }, 'Other rows can be used only in a grid with a “rowId”'],
    [{ code: 'no-address' }, 'This row has no number, so a range cannot end at it'],
    [{ code: 'too-many-cells' }, 'The formula reads too many cells'],
    [{ code: 'too-long' }, 'The formula is too long'],
    [{ code: 'circle' }, 'This formula reads itself, also through others'],
    [{ code: 'column', name: 'cost' }, 'There is no column “cost”'],
  ])('says what is wrong: %o', (fault, text) => {
    expect(said(fault)).toBe(text);
  });

  it('writes the wrong cell that it reads as a formula does, with the number of its row', () => {
    expect(said({ code: 'wrong-cell', id: 'price', address: 4 })).toBe(
      '[Price]4 cannot be calculated',
    );
    expect(said({ code: 'wrong-cell', id: 'price', address: null })).toBe(
      '[Price] cannot be calculated',
    );
  });

  it('tells apart two columns with the same header', () => {
    expect(said({ code: 'wrong-cell', id: 'net', address: 1 })).toBe(
      '[#net]1 cannot be calculated',
    );
  });

  it('says that a calculated column cannot be used', () => {
    expect(said({ code: 'column', name: 'c1' })).toBe(
      '“Margin” is a calculated column, which formulas cannot use',
    );
  });

  it('shows a piece as people read it', () => {
    const fault: FormulaFault = { code: 'kind', found: 'number', expected: ['text'] };
    expect(said(fault, { start: 1, end: 13 })).toBe('“[Price]4” is a number, not text');
  });

  it('has the words of another language', () => {
    expect(said({ code: 'key', name: ' kg' }, undefined, WJ_GRID_FORMULAS_IT)).toBe(
      'Non c’è una riga “ kg”; i testi si uniscono con &',
    );
    expect(said({ code: 'row', name: '7' }, undefined, WJ_GRID_FORMULAS_IT)).toBe(
      'Non c’è una riga 7',
    );
  });
});

describe('writtenProblemText (#887, D15)', () => {
  const TEXT = '=[Price]4 * [margin]';

  function saidOf(fault: FormulaFault, place = { start: 0, end: 0 }) {
    const written = { text: TEXT, columns: COLUMNS, calculated: [{ id: 'c1', header: 'Margin' }] };
    return writtenProblemText({ ...fault, ...place }, written, WJ_GRID_FORMULAS_EN);
  }

  it('says that a calculated column cannot be used, by the name a person writes', () => {
    expect(saidOf({ code: 'column', name: 'margin' })).toBe(
      '“Margin” is a calculated column, which formulas cannot use',
    );
    expect(saidOf({ code: 'column', name: 'cost' })).toBe('There is no column “cost”');
  });

  it('shows a piece as it is written', () => {
    const fault: FormulaFault = { code: 'kind', found: 'number', expected: ['text'] };
    expect(saidOf(fault, { start: 1, end: 9 })).toBe('“[Price]4” is a number, not text');
  });
});
