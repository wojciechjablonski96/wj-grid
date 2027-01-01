import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { formulaProblems, sameTextProblem } from './formula-warnings';

const TOTAL = { id: 'total', header: 'Total', type: 'number', formulas: true } as const;
const NOTE: WjGridColumn<unknown> = {
  id: 'note',
  header: 'Note',
  formulas: true,
  format: (value) => `“${value}”`,
};

describe('formulaProblems (#887, D2, D18)', () => {
  it('says nothing where they are calculated, or there is none', () => {
    expect(formulaProblems([TOTAL], false)).toEqual([]);
    expect(formulaProblems([{ ...TOTAL, formulas: false }], true)).toEqual([]);
  });

  it('says once that those of a server are not', () => {
    expect(formulaProblems([TOTAL, TOTAL], true)).toEqual([expect.stringContaining('"remote"')]);
  });

  it('says that a column of texts with a `format` has none', () => {
    expect(formulaProblems([NOTE, TOTAL], false)).toEqual([
      expect.stringContaining('column "note" has "formulas" and a "format"'),
    ]);
  });
});

describe('sameTextProblem (#887, D6)', () => {
  it('names the text that two different keys have', () => {
    expect(sameTextProblem(['R-1', 12, 12, '12'])).toContain('the same text, "12"');
    expect(sameTextProblem(['0', 0])).toContain('the same text, "0"');
  });

  it('says nothing of keys that differ as texts, nor of equal ones', () => {
    expect(sameTextProblem([])).toBeNull();
    expect(sameTextProblem([1, '2', 'R-1'])).toBeNull();
    expect(sameTextProblem(['R-1', 'R-1', 3, 3])).toBeNull();
  });
});
