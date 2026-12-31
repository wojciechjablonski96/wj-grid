import { COST_COLUMNS, TOTAL_COLUMN, cellOf, showFormulas } from './testing/formulas-host';
import { elapse, fakeDelays, keydown, settle } from './testing/grid-dom';

/* The results of formulas in the parts next to the grid (#887, D13, D21). */

const statusParts = (): string[] =>
  [...document.querySelector('wj-grid-status-bar [role=group]')!.children].map((part) =>
    part.textContent.trim(),
  );

/** Marks the totals from the first one to the one this many rows below. */
async function markTotals(rowsBelow: number): Promise<void> {
  cellOf('Total', 2).focus();
  await settle();
  for (let row = 0; row < rowsBelow; row++) {
    keydown({ key: 'ArrowDown', shiftKey: true });
    await settle();
  }
  await elapse(100);
}

describe('the status bar and the finding of results (#887, D13)', () => {
  it('sums the marked results', async () => {
    fakeDelays();
    await showFormulas();
    await markTotals(1);
    expect(statusParts()).toEqual(expect.arrayContaining(['Count: 2', 'Sum: 110', 'Max: 60']));
  });

  it('leaves out the sum when a marked cell is wrong', async () => {
    fakeDelays();
    await showFormulas();
    await markTotals(3);
    expect(statusParts().join()).not.toMatch(/Sum|Average|Min|Max/);
  });

  it('finds what a cell shows, not its formula', async () => {
    const { host } = await showFormulas((given) => given.found.set('110'));
    const matches = (): string[] => [...(CSS.highlights.get('wj-grid-find') ?? [])].map(String);
    expect(matches()).toEqual(['110']);
    host.found.set('SUM');
    await settle();
    expect(matches()).toEqual([]);
  });
});

describe('a formula and a note in one cell (#887, D21)', () => {
  it('are both said in a row header', async () => {
    await showFormulas((given) => {
      given.columns.set([...COST_COLUMNS.slice(3, 5), { ...TOTAL_COLUMN, rowHeader: true }]);
      given.notes.set([{ rowKey: 'R-1', columnId: 'total', text: 'Check' }]);
    });
    const [noted, plain] = [2, 3].map((row) => cellOf('Total', row));
    expect(noted.getAttribute('aria-description')).toBe('Note: Check, Formula');
    expect(plain.getAttribute('aria-description')).toBe('Formula');
  });
});
