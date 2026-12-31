import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { formulaProblems } from './formula-warnings';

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
