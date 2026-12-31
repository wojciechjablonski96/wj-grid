import { COST_COLUMNS, showFormulas } from './testing/formulas-host';
import { settle } from './testing/grid-dom';

describe('warnWithoutFormulas (#887, D2)', () => {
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

  it('says nothing of a grid without formulas', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await showFormulas((given) => {
      given.hasFormulas.set(false);
      given.columns.set(COST_COLUMNS.map((column) => ({ ...column, formulas: false })));
    });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
