import { signal } from '@angular/core';
import type { DataItem } from '../core/logic/group-rows';
import { RowDetails } from './row-details';

interface Order {
  readonly id: number;
}

const orders: readonly Order[] = [1, 2, 3, 4, 5].map((id) => ({ id }));

function setUp() {
  const items = signal<readonly DataItem<Order>[]>(orders);
  const inputs = {
    isOn: signal(true),
    items,
    keys: () => (items() as readonly Order[]).map(({ id }) => id),
    openRowDetails: signal<Readonly<Record<string, boolean>>>({ 2: true, 4: true, 9: true }),
    hasRowDetail: signal<((row: Order) => boolean) | undefined>(undefined),
    rowKey: (row: Order): unknown => row.id,
  };
  return { inputs, details: new RowDetails<Order>({ ...inputs, keys: inputs.keys as never }) };
}

describe('RowDetails (#287, D2)', () => {
  it('knows which rows are open, and how many above each', () => {
    const { details } = setUp();
    expect([...details.openKeys()]).toEqual([2, 4]);
    expect(orders.map((_, index) => details.isOpenAt(index))).toEqual([
      false,
      true,
      false,
      true,
      false,
    ]);
    expect([0, 1, 2, 3, 4, 5].map((index) => details.countAbove(index))).toEqual([
      0, 0, 1, 1, 2, 2,
    ]);
    expect(details.count()).toBe(2);
  });

  it('follows the rows wherever they go, with the same set', () => {
    const { inputs, details } = setUp();
    const before = details.openKeys();
    inputs.items.set([...orders].reverse());
    expect(details.isOpenAt(3)).toBe(true);
    expect(new Set(details.openKeys())).toEqual(new Set(before));
    expect(details.openKeys()).toBe(before);
  });

  it('opens nothing the app says has no detail, nor without a template', () => {
    const { inputs, details } = setUp();
    inputs.hasRowDetail.set((row) => row.id !== 2);
    expect([...details.openKeys()]).toEqual([4]);
    expect(details.hasDetail(orders[1])).toBe(false);
    inputs.isOn.set(false);
    expect(details.count()).toBe(0);
    expect(details.hasDetail(orders[3])).toBe(false);
  });

  it('does not walk the rows while none is open', () => {
    const { inputs, details } = setUp();
    inputs.openRowDetails.set({ 2: false });
    const rowKey = vi.spyOn(inputs, 'rowKey');
    expect(details.count()).toBe(0);
    expect(rowKey).not.toHaveBeenCalled();
  });
});
