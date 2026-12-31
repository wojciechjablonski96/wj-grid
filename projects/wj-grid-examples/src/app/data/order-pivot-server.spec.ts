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
    // Lyon has 8 items in Q1 and Porto 15; the only order of Bergen is in Q2.
    const filters = { customer: { values: ['Birch 1', 'Cedar 2', 'Cedar 100'] } };
    const by = { path: ['Q1'], value: 0 };

    const ascending = await ask({ filters, sort: { by, direction: 'asc' } });
    expect(keys(ascending)).toEqual(['Lyon', 'Porto', 'Bergen']);
    const descending = await ask({ filters, sort: { by, direction: 'desc' } });
    expect(keys(descending)).toEqual(['Porto', 'Lyon', 'Bergen']);
  });

  it('orders equal groups by their own values, ascending in both directions', async () => {
    const values = [{ columnId: null, aggregate: 'count' as const }];
    const sort = { by: { path: [], value: 0 }, direction: 'desc' as const };
    expect(keys(await ask({ values, sort }))).toEqual(['Bergen', 'Lyon', 'Porto', 'Turin']);
  });

  it('gives the page that is asked, and how many groups there are', async () => {
    const page = await ask({ pageIndex: 1, pageSize: 3 });
    expect(keys(page)).toEqual(['Turin']);
    expect(page.total).toBe(4);
  });

  it('groups only the orders of the group that is opened', async () => {
    const page = await ask({ group: [{ columnId: 'city', key: 'Bergen' }], columnId: 'status' });
    expect(page.groups.map(({ key, count }) => [key, count])).toEqual([
      ['New', 26],
      ['Packed', 26],
      ['Sent', 26],
    ]);
  });

  it('leaves a total that it does not know blank', async () => {
    const { groups } = await ask({ values: [{ columnId: 'items', aggregate: 'custom' }] });
    expect(groups[0].totals).toEqual([null]);
  });
});
