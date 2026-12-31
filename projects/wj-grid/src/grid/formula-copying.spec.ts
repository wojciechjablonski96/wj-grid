import type { WjGridColumn } from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  COSTS,
  COST_COLUMNS,
  type CostLine,
  type FormulasHost,
  TOTAL_COLUMN,
  cellOf,
  problemOf,
  showFormulas,
  textsIn,
} from './testing/formulas-host';
import { active, announcement, keydown, settle } from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* Filling, copying and pasting cells with formulas (#887, D7 to D9, D16), on a real grid. */

/** The totals are 10, 11, 1 and 2. */
const LINES: readonly CostLine[] = COSTS.map((line, index) => ({
  ...line,
  price: 10 * (index + 1),
  total: [10, '=[total]"R-1" + 1', 1, 2][index],
}));
const [NUMBER, HANDLE, ITEM, PRICE, QUANTITY] = COST_COLUMNS;
const OPEN_QUANTITY: WjGridColumn<CostLine> = { ...QUANTITY, editable: true };

let host: FormulasHost;

async function show(configure: (host: FormulasHost) => void = () => undefined): Promise<void> {
  ({ host } = await showFormulas((created) => {
    created.rows.set(LINES);
    created.columns.set([NUMBER, HANDLE, ITEM, PRICE, OPEN_QUANTITY, TOTAL_COLUMN]);
    configure(created);
  }));
}

/** Marks the cells of a column between two rows, by their `aria-rowindex`. */
async function mark(header: string, from: number, to = from): Promise<void> {
  mouseDown(cellOf(header, from));
  await settle();
  mouseDown(cellOf(header, to), { shiftKey: true });
  await release();
}

async function fillDown(): Promise<void> {
  keydown({ key: 'd', ctrlKey: true });
  await settle();
}

function copied(): DataTransfer {
  const data = new DataTransfer();
  active().dispatchEvent(clipboardEvent('copy', data));
  return data;
}

async function paste(what: DataTransfer | string): Promise<void> {
  let data = what;
  if (typeof data === 'string') {
    data = new DataTransfer();
    data.setData('text/plain', what as string);
  }
  active().dispatchEvent(clipboardEvent('paste', data));
  await settle();
}

const written = (): unknown[] =>
  host.changes.flatMap(({ changes }) => changes.map(({ value }) => value));

describe('a fill repeats a formula (#887, D7)', () => {
  it('with its references moved', async () => {
    await show();
    await mark('Total', 3, 5);
    await fillDown();
    expect(written()).toEqual(['=[total]"R-2" + 1', '=[total]"R-3" + 1']);
    expect(textsIn('Total')).toEqual(['10', '11', '12', '13']);
    await vi.waitFor(() => expect(announcement()).toBe('2 cells filled'));
  });

  it('by the numbers of the rows, whatever the sort', async () => {
    // R-2, R-1, R-3, R-4
    await show((created) => {
      created.sort.set([{ columnId: 'quantity', direction: 'desc' }]);
    });
    await mark('Total', 2, 5);
    await fillDown();
    expect(host.changes[0].changes.map(({ row, value }) => [row.id, value])).toEqual([
      ['R-3', '=[total]"R-2" + 1'],
      ['R-4', '=[total]"R-3" + 1'],
    ]);
    // Over R-1 there is no row to name.
    await vi.waitFor(() => expect(announcement()).toMatch(/^2 cells filled.*1/));
  });

  it('over the rows that are shown, moved also by those that are not', async () => {
    // R-2 and R-4
    await show((created) => {
      created.quickFilter.set('Chair');
    });
    await mark('Total', 2, 3);
    await fillDown();
    expect(host.changes[0].changes.map(({ row, value }) => [row.id, value])).toEqual([
      ['R-4', '=[total]"R-3" + 1'],
    ]);
  });

  it('and nothing where it is not calculated', async () => {
    await show((created) => {
      created.hasFormulas.set(false);
    });
    await mark('Total', 3, 5);
    await fillDown();
    expect(host.changes).toEqual([]);
    await vi.waitFor(() => expect(announcement()).toMatch(/2/));
  });

  it('asks `validate` once for each cell, with the results of the whole block', async () => {
    const validate = vi.fn((value: unknown) => (value === 12 ? 'Not twelve' : null));
    await show((created) => {
      created.columns.set([NUMBER, ITEM, { ...TOTAL_COLUMN, validate }]);
    });
    validate.mockClear();
    await mark('Total', 3, 5);
    await fillDown();
    // The cell of row 4 is right, though the one that it reads was refused.
    expect(validate.mock.calls.map(([value]) => value)).toEqual([12, 13]);
    expect(host.lastChange()).toMatchObject({ row: { id: 'R-4' }, value: '=[total]"R-3" + 1' });
  });
});

describe('a copied formula (#887, D9)', () => {
  it('goes to a column with formulas, moved from where it was copied', async () => {
    await show();
    await mark('Total', 3);
    const data = copied();
    expect(data.getData('text/plain').trim()).toBe('11');
    host.rows.update((rows) => [{ ...rows[0], id: 'R-0', total: 5 }, ...rows]);
    await settle();
    await mark('Price', 6);
    await paste(data);
    expect(host.lastChange()).toMatchObject({
      row: { id: 'R-4' },
      columnId: 'price',
      value: '=[total]"R-3" + 1',
    });
  });

  it('gives its result to a column without them', async () => {
    await show();
    await mark('Total', 3);
    const data = copied();
    await mark('Quantity', 4);
    await paste(data);
    expect(host.lastChange()).toMatchObject({ columnId: 'quantity', value: 11 });
  });

  it('is written over a cell that shows the same', async () => {
    await show((created) => {
      created.rows.update(([first, second, third, last]) => [
        first,
        second,
        { ...third, total: 12 },
        last,
      ]);
    });
    await mark('Total', 3);
    const data = copied();
    await mark('Total', 4);
    await paste(data);
    expect(written()).toEqual(['=[total]"R-2" + 1']);
    await mark('Total', 4);
    await paste(data);
    expect(host.changes).toHaveLength(1);
  });

  it('is refused where its rows would be outside the sheet', async () => {
    await show();
    await mark('Total', 3);
    const data = copied();
    await mark('Total', 2);
    await paste(data);
    expect(host.changes).toEqual([]);
    expect(announcement()).toBe('Nothing pasted');
  });

  it('is refused if it was not calculated when it was copied', async () => {
    await show((created) => {
      created.hasFormulas.set(false);
    });
    await mark('Total', 3);
    const data = copied();
    host.hasFormulas.set(true);
    await settle();
    await mark('Total', 4);
    await paste(data);
    expect(host.changes).toEqual([]);
  });

  it('is written also when it makes a circle, which its cell shows', async () => {
    await show((created) => {
      created.rows.update(([first, ...others]) => [
        { ...first, total: '=[total]$"R-3"' },
        ...others,
      ]);
    });
    await mark('Total', 2);
    const data = copied();
    await mark('Total', 4);
    await paste(data);
    expect(written()).toEqual(['=[total]$"R-3"']);
    expect(problemOf(cellOf('Total', 4))).toContain('this formula reads itself');
  });
});

describe('a pasted text (#887, D9)', () => {
  it('that starts with `=` is a formula in a column with them', async () => {
    await show();
    await mark('Total', 4);
    await paste('=[Total]2 * 2\r\n=[Price]');
    expect(written()).toEqual(['=[total]"R-2" * 2', '=[price]']);
    expect(textsIn('Total')).toEqual(['10', '11', '22', '40']);
  });

  it('is refused when it is wrong', async () => {
    await show();
    await mark('Total', 2);
    await paste('=[Total]9\r\n=[Item]\r\n=[Price\r\n=1');
    expect(written()).toEqual(['=1']);
    expect(announcement()).toMatch(/3/);
  });

  it('stays a text elsewhere', async () => {
    await show((created) => {
      created.columns.set([NUMBER, { ...ITEM, editable: true }, TOTAL_COLUMN]);
    });
    await mark('Item', 2);
    await paste('=1 + 1');
    expect(host.lastChange().value).toBe('=1 + 1');
  });

  it('takes the place of a formula that gives the same', async () => {
    await show();
    await mark('Total', 3);
    await paste('11');
    expect(host.lastChange()).toMatchObject({ value: 11, previous: '=[total]"R-1" + 1' });
  });

  it('leaves a formula alone in a column whose texts only the app can read', async () => {
    await show((created) => {
      created.columns.set([
        NUMBER,
        ITEM,
        { ...TOTAL_COLUMN, format: (value: unknown) => `€ ${String(value)}` },
      ]);
    });
    await mark('Total', 3);
    await paste('€ 11');
    await paste('€ 12');
    expect(host.changes).toEqual([]);
  });
});
