import type {
  WjGridRowsPage,
  WjGridRowsRequest,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from './orders';
import { passesCombinedFilter, passesFilter } from './passes-filter';

const ANSWER_AFTER = 600;

/** Stands for your server. It sorts by one column, filters by all and searches customers. */
export class OrderServer {
  private readonly orders = ordersOf(312);
  /** Whether it fails. */
  isDown = false;

  read(request: WjGridRowsRequest, abortSignal: AbortSignal): Promise<WjGridRowsPage<Order>> {
    const { pageIndex, pageSize, sort } = request;
    const found = sorted(this.find(request), sort[0]);
    const rows = found.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.isDown) {
          reject(new Error('The server is down'));
        } else {
          resolve({ rows, total: found.length });
        }
      }, ANSWER_AFTER);
      abortSignal.addEventListener('abort', () => clearTimeout(timer));
    });
  }

  private find({ quickFilter, filters, combinedFilter }: WjGridRowsRequest): readonly Order[] {
    const wanted = quickFilter.toLowerCase();
    return this.orders.filter(
      (order) =>
        order.customer.toLowerCase().includes(wanted) &&
        Object.entries(filters).every(([columnId, filter]) =>
          passesFilter(order[columnId as keyof Order], filter),
        ) &&
        passesCombinedFilter(order, combinedFilter),
    );
  }
}

function sorted(orders: readonly Order[], key: WjGridSortKey | undefined): readonly Order[] {
  if (!key) {
    return orders;
  }
  const field = key.columnId as keyof Order;
  const sign = key.direction === 'asc' ? 1 : -1;
  return [...orders].sort((one, other) => sign * compare(one[field], other[field]));
}

function compare(one: string | number, other: string | number): number {
  if (one === other) {
    return 0;
  }
  return one < other ? -1 : 1;
}
