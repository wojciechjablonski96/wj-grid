import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WJ_GRID_CALCULATED_EN,
  type WjGridCalculatedColumn,
  wjGridCsv,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  COSTS,
  COST_COLUMNS,
  type CostLine,
  TOTAL_COLUMN,
  cellOf,
  problemOf,
  rowNumbers,
  showFormulas,
  textsIn,
} from './testing/formulas-host';
import { active, announcement, findCell, gridElement, press, settle } from './testing/grid-dom';

/* The results of formulas in cells, wherever the grid reads a value (#887), on a real grid. */

const DOUBLE: WjGridCalculatedColumn = {
  id: 'double',
  header: 'Double',
  expression: '[total] * 2',
};
const CHAIRS = 'Chair';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const warnings = (): string[] => warn.mock.calls.map(([message]: unknown[]) => String(message));
const rowTexts = (): string[] =>
  [...gridElement().querySelectorAll('[role=row]')].map((row) => row.textContent);
/** Moves a row down with the keys, this many places. */
async function moveDown({ quantity }: CostLine, places: number): Promise<void> {
  const rows = [...gridElement().querySelectorAll('[role=row][aria-level="2"]')];
  const row = rows.find((candidate) =>
    [...candidate.querySelectorAll('[role=gridcell]')].some(
      (shown) => shown.textContent.trim() === String(quantity),
    ),
  )!;
  row
    .querySelector<HTMLElement>('[data-wj-grid-row-handle]')!
    .closest<HTMLElement>('[data-col]')!
    .focus();
  await settle();
  await press(`{Enter}${'{ArrowDown}'.repeat(places)}{Enter}`);
}
const changedTotal = (value: CostLine['total']): CostLine => ({ ...COSTS[0], total: value });

describe('a cell with a formula shows its result (#887, D2, D13, D21)', () => {
  it('or a blank, with the sign that says why', async () => {
    await showFormulas();
    expect(textsIn('Total')).toEqual(['60', '50', '', '110']);
    expect(problemOf(cellOf('Total', 4))).toBe(
      'Cannot be calculated: there is no row “R-9”; texts are joined with &',
    );
    expect(problemOf(cellOf('Total', 2))).toBeUndefined();
    expect(warnings()).toEqual([]);
  });

  it('and says that it is a formula, right or wrong', async () => {
    await showFormulas();
    const spoken = [2, 3, 4, 5].map((row) => cellOf('Total', row).getAttribute('aria-description'));
    expect(spoken).toEqual(Array.from({ length: 4 }, () => 'Formula'));
    expect(cellOf('Price', 2).getAttribute('aria-description')).toBeNull();
  });

  it('never gives a blank to the `format` of the app', async () => {
    await showFormulas((host) =>
      host.columns.set([
        ...COST_COLUMNS.slice(0, -1),
        { ...TOTAL_COLUMN, format: (value) => `${Number(value).toFixed(2)} €` },
      ]),
    );
    expect(textsIn('Total')).toEqual(['60.00 €', '50.00 €', '', '110.00 €']);
  });

  it('follows the cells that it reads', async () => {
    const { host } = await showFormulas();
    host.put({ ...COSTS[0], price: 100 });
    await settle();
    expect(textsIn('Total')).toEqual(['200', '50', '', '250']);
  });

  it('follows a signal that the `value` of another column reads', async () => {
    const rate = signal(2);
    const { host } = await showFormulas((given) => {
      given.columns.set([
        ...COST_COLUMNS,
        { id: 'rate', header: 'Rate', type: 'number', value: () => rate() },
      ]);
      given.rows.set([changedTotal('=[quantity] * [rate]')]);
    });
    expect(textsIn('Total', 1)).toEqual(['4']);
    rate.set(5);
    await settle();
    expect(textsIn('Total', 1)).toEqual(['10']);
    expect(host.formulas()!.resultOf(host.rows()[0], 'total')).toBe(10);
  });

  it('is what `resultOf` gives', async () => {
    const { host } = await showFormulas();
    const results = COSTS.map((row) => host.formulas()!.resultOf(row, 'total'));
    expect(results).toEqual([60, 50, null, 110]);
    expect(host.formulas()!.resultOf(COSTS[0], 'item')).toBe('Lamp');
    expect(host.formulas()!.resultOf(COSTS[0], 'none')).toBeUndefined();
  });
});

describe('the grid reads the results (#887, D2)', () => {
  it('sorts by them, the wrong ones with the blanks', async () => {
    const { host } = await showFormulas((given) =>
      given.sort.set([{ columnId: 'total', direction: 'desc' }]),
    );
    expect(textsIn('Total')).toEqual(['110', '60', '50', '']);
    host.sort.set([{ columnId: 'total', direction: 'asc' }]);
    await settle();
    expect(textsIn('Total')).toEqual(['50', '60', '110', '']);
  });

  it('filters by them', async () => {
    const { host } = await showFormulas((given) =>
      given.filters.set({ total: { conditions: [{ operator: 'atLeast', value: 60 }] } }),
    );
    expect(textsIn('Total', 2)).toEqual(['60', '110']);
    expect(findCell(4, 0)).toBeNull();
    host.filters.set({ total: { conditions: [{ operator: 'blank' }] } });
    await settle();
    expect(rowNumbers()).toEqual(['3']);
  });

  it('looks for them in the quick filter, and not for the formulas', async () => {
    const { host } = await showFormulas((given) => given.quickFilter.set('110'));
    expect(textsIn('Total', 1)).toEqual(['110']);
    host.quickFilter.set('SUM');
    await settle();
    expect(findCell(2, 0)).toBeNull();
  });

  it('puts them in groups, and has no total of a group with a wrong one', async () => {
    const { host } = await showFormulas((given) => {
      given.columns.set([...COST_COLUMNS.slice(0, -1), { ...TOTAL_COLUMN, aggregate: 'sum' }]);
      given.groupBy.set(['item']);
    });
    expect(rowTexts().find((text) => text.includes(CHAIRS))).toContain('160');
    expect(rowTexts().find((text) => text.includes('Lamp'))).not.toContain('60');

    host.groupBy.set(['total']);
    await settle();
    const groups = [...gridElement().querySelectorAll('[aria-expanded]')].map((group) =>
      group.closest('[role=row]')!.textContent.trim(),
    );
    expect(groups).toHaveLength(4);
    expect(groups.join()).not.toContain('=');
  });

  it('writes them in a file', async () => {
    const { host } = await showFormulas();
    const lines = (await wjGridCsv(host.api.getTable()).text()).trim().split(/\r?\n/);
    expect(lines.map((line) => line.split(',').at(-1))).toEqual(['Total', '60', '50', '', '110']);
  });

  it('copies them', async () => {
    await showFormulas();
    cellOf('Total', 2).focus();
    await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}');
    const data = new DataTransfer();
    active().dispatchEvent(clipboardEvent('copy', data));
    expect(data.getData('text/plain').trimEnd().split(/\r?\n/)).toEqual(['60', '50', '', '110']);
  });

  it('gives them to a calculated column, which is wrong with a wrong one', async () => {
    await showFormulas((given) => given.calculated.set([DOUBLE]));
    expect(textsIn('Double')).toEqual(['120', '100', '', '220']);
    const why = problemOf(cellOf('Double', 4));
    expect(why).toContain(WJ_GRID_CALCULATED_EN.cannotCalculate('').split(':')[0]);
    expect(why).toContain('Total');
  });
});

describe('what the user does to a cell with a formula (#887, D10)', () => {
  it('Delete empties it, and undo brings the formula back', async () => {
    const { host } = await showFormulas();
    cellOf('Total', 2).focus();
    await press('{Delete}');
    expect(host.lastChange()).toMatchObject({ value: null, previous: '=[price] * [quantity]' });
    expect(textsIn('Total')).toEqual(['', '50', '', '50']);

    await press('{Control>}z{/Control}');
    expect(host.lastChange()).toMatchObject({ value: '=[price] * [quantity]', previous: null });
    expect(textsIn('Total')).toEqual(['60', '50', '', '110']);

    await press('{Control>}y{/Control}');
    expect(host.lastChange()).toMatchObject({ value: null, previous: '=[price] * [quantity]' });
  });

  it('undo says the error that comes back with the formula, though its message is the same', async () => {
    await showFormulas((given) => {
      const total = { ...TOTAL_COLUMN, cellError: () => 'Not approved' };
      given.columns.set(COST_COLUMNS.map((column) => (column.id === 'total' ? total : column)));
    });
    cellOf('Total', 2).focus();
    await press('{Delete}');
    await vi.waitFor(() => expect(announcement()).toContain('Not approved'));
    await press('{Control>}z{/Control}');
    expect(announcement()).not.toContain('Not approved');
    await vi.waitFor(() => expect(announcement()).toContain('Not approved'));
  });

  it('undo leaves alone a formula that the app changed since', async () => {
    const { host } = await showFormulas();
    cellOf('Total', 2).focus();
    await press('{Delete}');
    host.put(changedTotal('=1'));
    await settle();
    const asked = host.changes.length;
    await press('{Control>}z{/Control}');
    expect(host.changes).toHaveLength(asked);
  });

  it('a value that is written draws the cells that read it', async () => {
    const { host } = await showFormulas();
    cellOf('Price', 2).focus();
    await press('7{Enter}');
    expect(host.lastChange()).toMatchObject({ columnId: 'price', value: 7, previous: 30 });
    expect(textsIn('Total')).toEqual(['14', '50', '', '64']);
  });

  it('a row dragged to another group gets its result, and one with a formula stays out', async () => {
    const { host } = await showFormulas((given) => {
      given.columns.set(
        COST_COLUMNS.map((column) =>
          column.id === 'price' ? { ...column, groupable: true } : column,
        ),
      );
      given.groupBy.set(['price']);
      given.rows.set([
        { ...COSTS[0], price: '=4 + 5' },
        { ...COSTS[1], price: 9 },
        { ...COSTS[2], price: 20, quantity: 3 },
      ]);
    });
    const [formula, plain] = host.rows();
    await moveDown(plain, 1);
    expect(host.moves.map(({ changes }) => changes)).toEqual([
      [{ row: plain, columnId: 'price', value: 20, previous: 9 }],
    ]);
    await moveDown(formula, 3);
    expect(host.moves.slice(1).flatMap(({ changes }) => changes)).toEqual([]);
  });

  it('flashes the cell whose formula changed, not those whose result did', async () => {
    const { host } = await showFormulas((given) => given.flashes.set(true));
    const flashing = () => [...gridElement().querySelectorAll('[data-wj-grid-flash]')];
    host.put(changedTotal('=[price] * [quantity] + 0'));
    await settle();
    expect(flashing()).toEqual([cellOf('Total', 2)]);
  });
});

describe('wj-grid-formulas and its grid (#887, D23)', () => {
  it('may come late and go: without it the cells show the formulas', async () => {
    const { host } = await showFormulas((given) => given.hasFormulas.set(false));
    expect(textsIn('Total')[0]).toBe('=[price] * [quantity]');
    expect(cellOf('Total', 2).getAttribute('aria-description')).toBeNull();
    host.hasFormulas.set(true);
    await settle();
    expect(textsIn('Total')).toEqual(['60', '50', '', '110']);
    host.hasFormulas.set(false);
    await settle();
    expect(textsIn('Total')[0]).toBe('=[price] * [quantity]');
  });

  it('warns of a second one, which does nothing', async () => {
    const { host } = await showFormulas((given) => given.hasSecond.set(true));
    expect(warnings()).toEqual([expect.stringContaining('a second one is bound to this grid')]);
    host.hasSecond.set(false);
    await settle();
    expect(textsIn('Total')).toEqual(['60', '50', '', '110']);
  });

  it('warns when `for` is not a grid', async () => {
    const { host } = await showFormulas((given) => given.target.set({}));
    expect(warnings()).toContainEqual(expect.stringContaining('`for` is not a wj-grid'));
    expect(host.formulas()!.resultOf(COSTS[0], 'total')).toBeUndefined();
  });

  it('takes no room of its own', async () => {
    const { fixture } = await showFormulas();
    const element: HTMLElement = fixture.nativeElement.querySelector('wj-grid-formulas');
    expect(element.getBoundingClientRect().height).toBe(0);
  });
});

describe('formulas with the rows of a server (#887, D18)', () => {
  it('are texts, which the functions of the app never get', async () => {
    const { host } = await showFormulas((given) => {
      const remote = TestBed.runInInjectionContext(() =>
        wjGridRemoteRows<CostLine>({
          load: () => Promise.resolve({ rows: COSTS, total: COSTS.length }),
        }),
      );
      given.columns.set([
        ...COST_COLUMNS.slice(0, -1),
        { ...TOTAL_COLUMN, format: (value) => (value as number).toFixed(2) },
      ]);
      given.remote.set(remote);
    });
    await settle();
    expect(textsIn('Total', 1)).toEqual(['=[price] * [quantity]']);
    expect(rowNumbers()).toEqual(['1', '2', '3', '4']);
    expect(host.formulas()!.resultOf(COSTS[0], 'total')).toBeNull();
    expect(warnings()).toEqual([expect.stringContaining('not calculated with "remote"')]);
  });
});
