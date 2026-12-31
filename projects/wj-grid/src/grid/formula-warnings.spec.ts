import type { WjGridColumn } from '@wojciechjablonski/grid-angular';
import { formulaProblems } from './formula-warnings';
import { COST_COLUMNS, showFormulas } from './testing/formulas-host';
import { settle } from './testing/grid-dom';

const TOTAL = { id: 'total', header: 'Total', type: 'number', formulas: true } as const;
const NOTE: WjGridColumn<unknown> = {
  id: 'note',
  header: 'Note',
  formulas: true,
  format: (value) => `“${value}”`,
};

describe('formulaProblems (#887, D2, D18)', () => {
  it('says nothing where they are calculated, or there is none', () => {
    expect(formulaProblems([TOTAL], null)).toEqual([]);
    expect(formulaProblems([{ ...TOTAL, formulas: false }], 'component')).toEqual([]);
  });

  it('says why they are not', () => {
    expect(formulaProblems([TOTAL, TOTAL], 'component')).toEqual([
      expect.stringContaining('no wj-grid-formulas'),
    ]);
    expect(formulaProblems([TOTAL], 'remote')[0]).toContain('"remote"');
  });

  it('says that a column of texts with a `format` has none', () => {
    expect(formulaProblems([NOTE, TOTAL], null)).toEqual([
      expect.stringContaining('column "note" has "formulas" and a "format"'),
    ]);
  });
});

describe('warnOfFormulas', () => {
  it('warns once, and only without the component', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host } = await showFormulas();
    expect(warn).not.toHaveBeenCalled();
    host.hasFormulas.set(false);
    await settle();
    host.columns.set([...COST_COLUMNS]);
    await settle();
    expect(warn.mock.calls).toEqual([[expect.stringContaining('no wj-grid-formulas')]]);
    warn.mockRestore();
  });
});
