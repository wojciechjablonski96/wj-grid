import type { WjGridGroupsRequest } from '@wojciechjablonski/grid-angular';

import { OrderGroupServer } from './order-group-server';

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
    const answer = new OrderGroupServer().readGroups(request({}), new AbortController().signal);
    vi.runAllTimers();
    const { groups, total, rowCount } = await answer;

    expect(groups.map(({ key }) => key)).toEqual(['Bergen', 'Lyon', 'Porto', 'Turin']);
    expect(total).toBe(4);
    expect(rowCount).toBe(312);
  });

  it('gives the groups in a group, by their total', async () => {
    const answer = new OrderGroupServer().readGroups(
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

  it('does no more work for an answer nobody waits for', () => {
    const question = new AbortController();
    void new OrderGroupServer().readGroups(request({}), question.signal);
    question.abort();
    expect(vi.getTimerCount()).toBe(0);
  });
});
