import { cellChange, hasFormulaAt } from './cell-change';
import { formulaColumn } from './formula-column.testing';

const RIGHT = { value: '=1 + 1' };
const WRONG = { value: '=1 +' };
const column = formulaColumn({ '=1 + 1': 2 });

describe('cellChange (#887, D23)', () => {
  it('has the formula for what was there, never its result', () => {
    expect(cellChange(column, RIGHT, 5)).toEqual({
      row: RIGHT,
      columnId: 'value',
      value: 5,
      previous: '=1 + 1',
    });
    expect(cellChange(column, WRONG, 5).previous).toBe('=1 +');
    expect(cellChange(column, { value: 3 }, 5).previous).toBe(3);
  });
});

describe('hasFormulaAt', () => {
  it('finds a formula, right or wrong, in a column that has them', () => {
    expect([RIGHT, WRONG, { value: 2 }].map((row) => hasFormulaAt(column, row))).toEqual([
      true,
      true,
      false,
    ]);
    expect(hasFormulaAt(formulaColumn({}, { formulas: false }), RIGHT)).toBe(false);
  });
});
