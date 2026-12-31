import type { WjGridPivotPage, WjGridPivotRequest } from '@wojciechjablonski/grid-angular';

import { OrderPivotServer } from './order-pivot-server';

describe('OrderPivotServer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function ask(changes: Partial<WjGridPivotRequest>): Promise<WjGridPivotPage> {
    const request: WjGridPivotRequest = {
      group: [],
      columnId: 'city',
      pivotColumns: ['quarter'],
      values: [{ columnId: 'items', aggregate: 'sum' }],
      sort: null,
      maxPaths: 100,
      pageIndex: 0,
      pageSize: 10,
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      params: undefined,
      ...changes,
    };
    const answer = new OrderPivotServer().readPivot(request, new AbortController().signal);
    vi.runAllTimers();
    return answer;
  }

  const keys = ({ groups }: WjGridPivotPage) => groups.map(({ key }) => key);

  it('gives all the orders as one group, with a cell for each quarter', async () => {
    const { groups } = await ask({ columnId: null });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: null, count: 312 });
    expect(groups[0].cells!.map(({ path }) => path)).toEqual([['Q1'], ['Q2'], ['Q3'], ['Q4']]);
  });

  it('gives cells that add up to the total of their group', async () => {
    const { groups, total } = await ask({});
    expect(total).toBe(4);
    for (const { cells, totals } of groups) {
      const sum = cells!.reduce((items, cell) => items + (cell.totals[0] as number), 0);
      expect(sum).toBe(totals[0]);
    }
  });

  it('has a cell for each quarter too when there are two columns', async () => {
    const { groups } = await ask({ columnId: null, pivotColumns: ['quarter', 'status'] });
    const paths = groups[0].cells!.map(({ path }) => path.join());
    expect(paths.slice(0, 5)).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Q1,New']);
    expect(paths).toHaveLength(16);
  });

  it('gives the number of the paths alone when there are too many', async () => {
    const { groups, pathCount } = await ask({ columnId: null, maxPaths: 3 });
    expect(pathCount).toBe(4);
    expect(groups[0].cells).toBeUndefined();
  });

  it('gives no group when no order passes', async () => {
    const filters = { status: { values: ['Lost'] } };
    expect((await ask({ columnId: null, filters })).groups).toEqual([]);
  });

  it('sorts by the group, by its total and by a cell', async () => {
    expect(keys(await ask({ sort: { by: null, direction: 'desc' } }))).toEqual([
      'Turin',
      'Porto',
      'Lyon',
      'Bergen',
    ]);
    const totals = await ask({ sort: { by: { path: [], value: 0 }, direction: 'asc' } });
    const sums = totals.groups.map((group) => group.totals[0] as number);
    expect(sums).toEqual([...sums].sort((one, other) => one - other));
    const byCell = await ask({ sort: { by: { path: ['Q4'], value: 0 }, direction: 'desc' } });
    const cells = byCell.groups.map(({ cells: all }) => all!.at(-1)!.totals[0] as number);
    expect(cells).toEqual([...cells].sort((one, other) => other - one));
  });

  it('leaves blank cells last in both directions', async () => {
    const by = { path: ['Q9'], value: 0 };
    expect(keys(await ask({ sort: { by, direction: 'desc' } }))[0]).toBe('Bergen');
  });
});
