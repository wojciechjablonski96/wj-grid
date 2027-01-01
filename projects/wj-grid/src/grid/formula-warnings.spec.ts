import { TestBed } from '@angular/core/testing';
import { wjGridRemoteRows } from '@wojciechjablonski/grid-angular';
import { COSTS, type CostLine, type FormulasHost, showFormulas } from './testing/formulas-host';
import { settle } from './testing/grid-dom';

const SAME_TEXT = 'two rows have keys with the same text';

/** Lines with these keys; the type of the host has texts alone. */
function linesWith(...keys: readonly (string | number)[]): readonly CostLine[] {
  return keys.map((id) => ({ ...COSTS[0], id: id as string }));
}

describe('the keys of the rows, with formulas on (#967)', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => warn.mockRestore());

  /** What was said of the keys, once this is shown. */
  async function saidOf(
    keys: readonly (string | number)[],
    configure: (host: FormulasHost) => void = () => undefined,
  ) {
    const { host } = await showFormulas((given) => {
      given.rows.set(linesWith(...keys));
      configure(given);
    });
    return { host, said: () => warn.mock.calls.flat().map(String) };
  }

  it('warns once when two differ and have the same text', async () => {
    const { host, said } = await saidOf([12, 'R-2', '12']);
    expect(said()).toEqual([expect.stringContaining(`${SAME_TEXT}, "12"`)]);
    host.rows.set(linesWith(7, '7'));
    await settle();
    expect(said()).toHaveLength(1);
  });

  it('warns when rows that come later have them', async () => {
    const { host, said } = await saidOf(['R-1']);
    expect(said()).toEqual([]);
    host.rows.set(linesWith('12', 'R-1', 12));
    await settle();
    expect(said()).toEqual([expect.stringContaining(SAME_TEXT)]);
  });

  it('leaves two equal keys to the warning about them', async () => {
    const { said } = await saidOf(['R-1', 'R-1']);
    expect(said()).toContainEqual(expect.stringContaining('duplicate row keys'));
    expect(said()).not.toContainEqual(expect.stringContaining(SAME_TEXT));
  });

  it('says nothing without formulas', async () => {
    const { said } = await saidOf([12, '12'], (host) =>
      host.columns.update((columns) => columns.map((column) => ({ ...column, formulas: false }))),
    );
    expect(said()).toEqual([]);
  });

  it('says nothing of the rows of a server, where no formula is calculated', async () => {
    const { said } = await saidOf([], (host) => {
      const rows = linesWith(12, '12');
      const load = () => Promise.resolve({ rows, total: rows.length });
      host.remote.set(TestBed.runInInjectionContext(() => wjGridRemoteRows<CostLine>({ load })));
    });
    await settle();
    expect(said()).toEqual([expect.stringContaining('not calculated with "remote"')]);
  });
});
