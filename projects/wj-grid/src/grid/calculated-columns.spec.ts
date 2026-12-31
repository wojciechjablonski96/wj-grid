import { Component, Injector, afterNextRender, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WJ_GRID_CALCULATED_IT,
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  type WjGridColumn,
  type WjGridRowsRequest,
  type WjGridState,
  wjGridCsv,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import {
  AMOUNT,
  ORDERS,
  ORDER_COLUMNS,
  type Order,
  showCalculated,
  textsOf,
} from './testing/calculated-host';
import {
  cell,
  description,
  findCell,
  gridElement,
  headerCell,
  headers,
  settle,
  useGrid,
} from './testing/grid-dom';

/* Columns that people calculate from the others, on a real grid (#886). */

const BY_AMOUNT = [{ columnId: 'amount', direction: 'desc' }] as const;
const DOUBLE: WjGridCalculatedColumn = {
  id: 'double',
  header: 'Double',
  expression: '[amount] * 2',
};

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => (warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)));
afterEach(() => vi.restoreAllMocks());

const warnings = (): string[] => warn.mock.calls.map(([message]: unknown[]) => String(message));

describe('a calculated column is a column (#886, D2)', () => {
  it('comes after those of the app, and says its expression', async () => {
    const { host } = await showCalculated((given) => given.calculated.set([DOUBLE, AMOUNT]));
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Double', 'Amount']);
    expect(textsOf('Amount')).toEqual(['30', '50', '40', '']);
    expect(textsOf('Double')).toEqual(['60', '100', '80', '']);
    expect(description(headerCell('Amount'))).toContain('= [Price] * [Quantity]');

    host.columns.set(
      ORDER_COLUMNS.map((column) =>
        column.id === 'price' ? { ...column, header: 'Cost' } : column,
      ),
    );
    await settle();
    expect(description(headerCell('Amount'))).toContain('= [Cost] * [Quantity]');
    expect(warnings()).toEqual([]);
  });

  it('is sorted, with the blanks last, and filtered', async () => {
    const { host } = await showCalculated((given) => given.sort.set(BY_AMOUNT));
    expect(textsOf('Amount')).toEqual(['50', '40', '30', '']);
    expect(headerCell('Amount').getAttribute('aria-sort')).toBe('descending');

    host.filters.set({ amount: { conditions: [{ operator: 'atLeast', value: 40 }] } });
    await settle();
    expect(textsOf('Amount', 2)).toEqual(['50', '40']);
    expect(findCell(4, 0)).toBeNull();
  });

  it('has a total in each group', async () => {
    await showCalculated((given) => {
      given.calculated.set([{ ...AMOUNT, aggregate: 'sum' }]);
      given.groupBy.set(['product']);
    });
    const rows = [...gridElement().querySelectorAll('[role=row]')].map((row) => row.textContent);
    expect(rows.find((text) => text.includes('Lamp'))).toContain('70');
    expect(rows.find((text) => text.includes('Chair'))).toContain('50');
  });

  it('goes into a file', async () => {
    const { host } = await showCalculated();
    const file = await wjGridCsv(host.api.getTable()).text();
    expect(file).toContain('Amount');
    expect(file).toContain('Lamp,30,1,30');
  });

  it('is on a card', async () => {
    await showCalculated((given) => given.cards.set(true));
    expect(gridElement().textContent).toContain('Amount');
    expect(gridElement().textContent).toContain('50');
  });

  it('is blank in a row that the app pinned, but not in a data row that is also pinned', async () => {
    const total: Order = { id: 99, product: 'Total', price: 55, quantity: 16 };
    const { host } = await showCalculated((given) => given.pinned.set([total]));
    const amount = headers().indexOf('Amount');
    expect(cell(6, amount - 2).textContent.trim()).toBe('55');
    expect(cell(6, amount).textContent.trim()).toBe('');

    host.pinned.set([ORDERS[0]]);
    await settle();
    expect(cell(6, amount).textContent.trim()).toBe('30');
    expect(textsOf('Amount')).toEqual(['30', '50', '40', '']);
  });

  it('follows the rows', async () => {
    const { host } = await showCalculated();
    host.rows.set([{ ...ORDERS[0], quantity: 3 }]);
    await settle();
    expect(textsOf('Amount', 1)).toEqual(['90']);
  });

  it('is what the app makes of it (D10)', async () => {
    await showCalculated((given) => {
      given.columnGroups.set([{ id: 'money', header: 'Money' }]);
      given.change.set((column) => ({
        ...column,
        columnGroup: 'money',
        format: (value) => `${Number(value).toFixed(2)} €`,
      }));
    });
    expect(textsOf('Amount', 4, 2)).toEqual(['30.00 €', '50.00 €', '40.00 €', '']);
    expect(gridElement().textContent).toContain('Money');
    // The group has only a calculated column.
    expect(warnings()).toEqual([]);
  });

  it('can be what a closed column group shows, until the app changes it', async () => {
    const { host } = await showCalculated((given) => {
      given.columnGroups.set([{ id: 'money', header: 'Money' }]);
      given.columns.set(
        ORDER_COLUMNS.map((column) =>
          column.id === 'price' ? { ...column, columnGroup: 'money', showWhen: 'open' } : column,
        ),
      );
      given.change.set((column) => ({ ...column, columnGroup: 'money', showWhen: 'closed' }));
    });
    expect(headers()).toContain('Amount');
    expect(headers()).not.toContain('Price');
    expect(warnings()).toEqual([]);

    // With the price alone the closed group would be empty, so it does not close.
    host.change.set((column) => column);
    await settle();
    expect(headers()).toContain('Price');
    expect(warnings()).toEqual([expect.stringContaining('would show no column when closed')]);
  });

  it('is not sorted again when only the pinned rows change', async () => {
    const read = vi.fn((row: Order) => row.price);
    const total = (price: number): Order => ({ id: 99, product: 'Total', price, quantity: 1 });
    const { host } = await showCalculated((given) => {
      given.columns.set(
        ORDER_COLUMNS.map((column) =>
          column.id === 'price' ? { ...column, field: undefined, value: read } : column,
        ),
      );
      given.rows.set(Array.from({ length: 1000 }, (_, id) => ({ ...ORDERS[0], id, price: id })));
      given.sort.set(BY_AMOUNT);
      given.pinned.set([total(1)]);
    });
    read.mockClear();
    host.pinned.set([total(2)]);
    await settle();
    // The rows on the screen are drawn again, and the others are not read.
    expect(read.mock.calls.length).toBeLessThan(200);
  });

  it('is enough for the filter row', async () => {
    await showCalculated((given) => {
      given.columns.set(ORDER_COLUMNS.map((column) => ({ ...column, filterable: false })));
      given.change.set((column) => ({ ...column, filterable: true }));
      given.showFilterRow.set(true);
    });
    expect(gridElement().querySelector('.filter-row')).not.toBeNull();
    expect(warnings()).toEqual([]);
  });
});

describe('a calculated column that is wrong (#886, D9)', () => {
  it('is blank and says why, until its column comes back', async () => {
    const { host } = await showCalculated((given) => given.calculated.set([AMOUNT, DOUBLE]));
    host.columns.set(ORDER_COLUMNS.filter(({ id }) => id !== 'price'));
    await settle();
    expect(textsOf('Amount')).toEqual(['', '', '', '']);
    expect(description(headerCell('Amount'))).toContain('there is no column “price”');
    expect(description(headerCell('Double'))).toContain('“Amount” cannot be calculated');

    host.columns.set(ORDER_COLUMNS);
    await settle();
    expect(textsOf('Double')).toEqual(['60', '100', '80', '']);
  });

  it('is left out when the app has its id, with one warning', async () => {
    const { host } = await showCalculated((given) =>
      given.calculated.set([{ ...AMOUNT, id: 'price' }, AMOUNT]),
    );
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Amount']);
    host.rows.set([...ORDERS]);
    await settle();
    expect(warnings()).toEqual([
      'wj-grid-calculated-columns: "price" in "calculatedColumns" is the id of a column in "columns", and is left out.',
    ]);
  });

  it('is not warned of again when the app makes the same columns anew', async () => {
    const { host } = await showCalculated((given) =>
      given.calculated.set([{ ...AMOUNT, id: 'price' }]),
    );
    host.columns.set([...ORDER_COLUMNS]);
    await settle();
    expect(warnings()).toHaveLength(1);

    host.calculated.set([{ ...AMOUNT, id: 'quantity' }]);
    await settle();
    expect(warnings()).toHaveLength(2);
  });

  it('is one of 50 at most (D16)', async () => {
    const list = Array.from({ length: 60 }, (_, index) => ({ ...AMOUNT, id: `c${index}` }));
    await showCalculated((given) => given.calculated.set(list));
    expect(headers()).toHaveLength(53);
  });

  it('says why in other words when they change', async () => {
    const { host } = await showCalculated((given) =>
      given.calculated.set([{ ...AMOUNT, expression: '' }]),
    );
    host.texts.set(WJ_GRID_CALCULATED_IT);
    await settle();
    expect(description(headerCell('Amount'))).toContain('l’espressione è vuota');
  });

  it('is left out when it has not its texts, or an id that came before (D1)', async () => {
    const list = [{ id: 'x' }, AMOUNT, null, { ...DOUBLE, id: 'amount' }];
    await showCalculated((given) => given.calculated.set(list as WjGridCalculatedColumn[]));
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Amount']);
  });
});

describe('the state (#886, D1)', () => {
  const SAVED: WjGridState = { calculatedColumns: [AMOUNT], sort: BY_AMOUNT };

  it.each(['before', 'after'] as const)(
    'is restored with the component %s the grid, sorted in the first render',
    async (place) => {
      let first: readonly string[] = [];
      const { host } = await showCalculated((given) => {
        afterNextRender(() => (first = textsOf('Amount')), { injector: TestBed.inject(Injector) });
        given.calculated.set([]);
        given.place.set(place);
        given.initialState.set(SAVED);
      });
      expect(first).toEqual(['50', '40', '30', '']);
      expect(textsOf('Amount')).toEqual(first);
      expect(host.calculated()).toEqual([AMOUNT]);
      expect(host.api.getState()).toMatchObject(SAVED);
      expect(warnings()).toEqual([]);
    },
  );

  it('keeps the list when a view has none, and empties it for an empty one', async () => {
    const { host } = await showCalculated();
    host.api.setState({ sort: BY_AMOUNT });
    await settle();
    expect(headers()).toContain('Amount');
    expect(textsOf('Amount')[0]).toBe('50');

    host.api.setState({ calculatedColumns: [] });
    await settle();
    expect(headers()).not.toContain('Amount');
    expect(host.calculated()).toEqual([]);
  });

  it('is held by a grid without the component, which calculates nothing', async () => {
    const { host } = await showCalculated((given) => given.place.set('none'));
    expect(headers()).toEqual(['Product', 'Price', 'Quantity']);
    expect(host.api.getState().calculatedColumns).toEqual([AMOUNT]);
    host.place.set('after');
    await settle();
    expect(headers()).toContain('Amount');
    host.place.set('none');
    await settle();
    expect(headers()).not.toContain('Amount');
  });
});

describe('wj-grid-calculated-columns and its grid (#886, D18)', () => {
  it('warns of a second one, which adds nothing', async () => {
    await showCalculated((given) => given.hasSecond.set(true));
    expect(headers()).toEqual(['Product', 'Price', 'Quantity', 'Amount']);
    expect(warnings()).toEqual([
      'wj-grid-calculated-columns: a second one is bound to this grid and is ignored; bind one per grid.',
    ]);
  });

  it('warns when `for` is not a grid', async () => {
    await showCalculated((given) => given.target.set({}));
    expect(headers()).not.toContain('Amount');
    expect(warnings()).toEqual([
      'wj-grid-calculated-columns: `for` is not a wj-grid; bind it with a template reference.',
    ]);
  });

  it('leaves its grid when `for` changes, and when the other is destroyed', async () => {
    const { host } = await showCalculated((given) => given.hasOther.set(true));
    host.target.set(host.other());
    await settle();
    expect(headers()).not.toContain('Amount');
    host.hasOther.set(false);
    await settle();
    host.target.set(undefined);
    await settle();
    expect(headers()).toContain('Amount');
    expect(warnings()).toEqual([]);
  });

  it('takes no room of its own', async () => {
    await showCalculated();
    const element = document.querySelector('wj-grid-calculated-columns')!;
    expect(getComputedStyle(element).display).toBe('contents');
  });
});

@Component({
  imports: [WjGrid, WjGridCalculatedColumns],
  template: `
    <wj-grid
      #grid
      ariaLabel="Orders"
      style="height: 20rem"
      [calculatedColumns]="calculated"
      [columns]="columns"
      [initialState]="{ sort }"
      [remote]="remote"
      [rowId]="rowId"
      [rows]="remote.rows"
      (apiReady)="api = $event"
    />
    <wj-grid-calculated-columns [column]="change()" [for]="grid" />
  `,
})
class RemoteCalculatedHost {
  api!: WjGridApi<Order>;
  readonly requests: WjGridRowsRequest[] = [];
  readonly remote = wjGridRemoteRows<Order>({
    load: (request) => {
      this.requests.push(request);
      return Promise.resolve({ rows: ORDERS, total: ORDERS.length });
    },
  });
  readonly calculated: readonly WjGridCalculatedColumn[] = [{ ...AMOUNT, aggregate: 'sum' }];
  readonly columns = ORDER_COLUMNS;
  readonly sort = BY_AMOUNT;
  readonly rowId = (row: Order): number => row.id;
  readonly change = signal<(column: WjGridColumn<unknown>) => WjGridColumn<unknown>>(
    (column) => column,
  );
}

describe('with rows of a server (#886, D15)', () => {
  async function showRemote(isSortable: boolean): Promise<RemoteCalculatedHost> {
    const fixture = TestBed.createComponent(RemoteCalculatedHost);
    useGrid(fixture);
    const host = fixture.componentInstance;
    if (isSortable) {
      host.change.set((column) => ({ ...column, sortable: true }));
    }
    await settle();
    await settle();
    return host;
  }

  it('is calculated from the rows that are loaded, and is not in the request', async () => {
    const { requests } = await showRemote(false);
    expect(textsOf('Amount')).toEqual(['30', '50', '40', '']);
    expect(requests.at(-1)!.sort).toEqual([]);
    expect(headerCell('Amount').querySelector('button.sort')).toBeNull();
  });

  it('is asked for when the app says that its server can', async () => {
    const { requests } = await showRemote(true);
    expect(requests.at(-1)!.sort).toEqual(BY_AMOUNT);
  });
});
