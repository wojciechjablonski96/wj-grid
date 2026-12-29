import { WjGridRowsRequest } from '@wojciechjablonski/grid-angular';

import { OrderServer } from './order-server';
import { Order, ordersOf } from './orders';

describe('OrderServer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const request = (changes: Partial<WjGridRowsRequest>): WjGridRowsRequest => ({
    group: [],
    pageIndex: 0,
    pageSize: 10,
    sort: [],
    filters: {},
    combinedFilter: null,
    quickFilter: '',
    params: undefined,
    ...changes,
  });

  it('gives one page of the orders found, sorted', async () => {
    const answer = new OrderServer().read(
      request({
        sort: [{ columnId: 'items', direction: 'desc' }],
        filters: { city: { values: ['Lyon'] } },
        quickFilter: 'ELM',
      }),
      new AbortController().signal,
    );
    vi.runAllTimers();
    const { rows, total } = await answer;

    expect(rows).toHaveLength(10);
    expect(total).toBeGreaterThan(10);
    expect(rows.every(({ city }) => city === 'Lyon')).toBe(true);
    expect(rows.every(({ customer }) => customer.startsWith('Elm'))).toBe(true);
    const items = rows.map((order) => order.items);
    expect(items).toEqual([...items].sort((one, other) => other - one));
  });

  it('filters by the conditions on the city (#745)', async () => {
    const answer = new OrderServer().read(
      request({ filters: { city: { conditions: [{ operator: 'contains', value: 'ly' }] } } }),
      new AbortController().signal,
    );
    vi.runAllTimers();
    const { rows, total } = await answer;

    expect(total).toBe(78);
    expect(rows.every(({ city }) => city === 'Lyon')).toBe(true);
  });

  it('wants the filters of all the columns, and the one across them (#787)', async () => {
    const answer = new OrderServer().read(
      request({
        pageSize: 400,
        filters: { items: { conditions: [{ operator: 'atLeast', value: 30 }] } },
        combinedFilter: {
          join: 'or',
          items: [
            { columnId: 'city', values: ['Lyon'] },
            { columnId: 'placed', operator: 'lessThan', value: '2026-02-01' },
          ],
        },
      }),
      new AbortController().signal,
    );
    vi.runAllTimers();
    const { rows, total } = await answer;

    const isWanted = ({ city, placed, items }: Order): boolean =>
      items >= 30 && (city === 'Lyon' || placed < '2026-02-01');
    expect(rows).toEqual(ordersOf(312).filter(isWanted));
    expect(total).toBe(rows.length);
    expect(total).toBeGreaterThan(0);
  });

  it('does no more work for an answer nobody waits for', () => {
    const question = new AbortController();
    void new OrderServer().read(request({}), question.signal);
    question.abort();
    expect(vi.getTimerCount()).toBe(0);
  });
});
