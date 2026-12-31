import type { WjGridGroupsRequest } from '@wojciechjablonski/grid-angular';

import { OrderGroupServer } from './order-group-server';
import { ordersOf } from './orders';

describe('OrderGroupServer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const request = (changes: Partial<WjGridGroupsRequest>): WjGridGroupsRequest => ({
    group: [],
    columnId: 'city',
    aggregates: { items: 'sum' },
    pageIndex: 0,
    pageSize: 10,
    sort: [],
    filters: {},
    combinedFilter: null,
    quickFilter: '',
    params: undefined,
    ...changes,
  });

  it('gives the cities by name, with every order counted', async () => {
    const answer = new OrderGroupServer(ordersOf(312)).readGroups(
      request({}),
      new AbortController().signal,
    );
    vi.runAllTimers();
    const { groups, total, rowCount } = await answer;

    expect(groups.map(({ key }) => key)).toEqual(['Bergen', 'Lyon', 'Porto', 'Turin']);
    expect(total).toBe(4);
    expect(rowCount).toBe(312);
  });

  it('gives the groups in a group, by their total', async () => {
    const answer = new OrderGroupServer(ordersOf(312)).readGroups(
      request({
        group: [{ columnId: 'city', key: 'Lyon' }],
        columnId: 'status',
        sort: [{ columnId: 'items', direction: 'desc' }],
      }),
      new AbortController().signal,
    );
    vi.runAllTimers();
    const { groups } = await answer;

    expect(groups.map(({ count }) => count)).toEqual([26, 26, 26]);
    const totals = groups.map((group) => group.totals!['items'] as number);
    expect(totals).toEqual([...totals].sort((one, other) => other - one));
  });

  it('groups only the orders that pass the filters, also both halves of one (#884)', async () => {
    const filters = {
      status: { conditions: [{ operator: 'contains', value: 'e' }], andValues: ['Sent'] },
    } as const;
    const server = new OrderGroupServer(ordersOf(312));
    const { signal } = new AbortController();
    const [groups, rows] = [
      server.readGroups(request({ columnId: 'status', filters }), signal),
      server.readRows(request({ filters }), signal),
    ];
    vi.runAllTimers();

    expect((await groups).groups).toMatchObject([{ key: 'Sent', count: 104 }]);
    expect((await rows).total).toBe(104);
  });

  it('does no more work for an answer nobody waits for', () => {
    const question = new AbortController();
    void new OrderGroupServer(ordersOf(312)).readGroups(request({}), question.signal);
    question.abort();
    expect(vi.getTimerCount()).toBe(0);
  });
});
