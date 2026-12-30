import type {
  WjGridFilters,
  WjGridGroupStep,
  WjGridGroupsPage,
  WjGridGroupsRequest,
  WjGridRowsPage,
  WjGridRowsRequest,
  WjGridServerGroup,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from './orders';
import { passesFilter } from './passes-filter';

const ANSWER_AFTER = 600;

/** Stands for your server. It groups by city and by status, with the sum of the items, and filters. */
export class OrderGroupServer {
  private readonly orders = ordersOf(312);
  /** Whether it fails. */
  isDown = false;

  /** One page of the orders of a group, or of all when there is none. */
  readRows(
    { group, filters, pageIndex, pageSize, sort }: WjGridRowsRequest,
    abortSignal: AbortSignal,
  ): Promise<WjGridRowsPage<Order>> {
    const found = sorted(
      this.ordersIn(group, filters),
      sort[0],
      (order, id) => order[id as keyof Order],
    );
    const rows = found.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    return this.answer({ rows, total: found.length }, abortSignal);
  }

  /** One page of the groups in a group, or of the outermost ones. */
  readGroups(
    { group, columnId, filters, pageIndex, pageSize, sort }: WjGridGroupsRequest,
    abortSignal: AbortSignal,
  ): Promise<WjGridGroupsPage> {
    const orders = this.ordersIn(group, filters);
    const keyOf = (order: Order): string => String(order[columnId as keyof Order]);
    const all = [...new Set(orders.map(keyOf))].map((key) =>
      groupOf(
        key,
        orders.filter((order) => keyOf(order) === key),
      ),
    );
    // The grid sorts by the column of the groups, or by one with a total.
    const found = sorted(all, sort[0] ?? { columnId }, (one, id) =>
      id === columnId ? one.key! : (one.totals![id] as number),
    );
    const groups = found.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    return this.answer({ groups, total: found.length, rowCount: orders.length }, abortSignal);
  }

  private ordersIn(group: readonly WjGridGroupStep[], filters: WjGridFilters): readonly Order[] {
    return this.orders.filter(
      (order) =>
        group.every(({ columnId, key }) => order[columnId as keyof Order] === key) &&
        Object.entries(filters).every(([columnId, filter]) =>
          passesFilter(order[columnId as keyof Order], filter),
        ),
    );
  }

  private answer<A>(page: A, abortSignal: AbortSignal): Promise<A> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.isDown) {
          reject(new Error('The server is down'));
        } else {
          resolve(page);
        }
      }, ANSWER_AFTER);
      abortSignal.addEventListener('abort', () => clearTimeout(timer));
    });
  }
}

const groupOf = (key: string, orders: readonly Order[]): WjGridServerGroup => ({
  key,
  count: orders.length,
  totals: { items: orders.reduce((sum, { items }) => sum + items, 0) },
});

function sorted<E>(
  entries: readonly E[],
  key: Partial<WjGridSortKey> | undefined,
  valueOf: (entry: E, columnId: string) => string | number,
): readonly E[] {
  if (!key) {
    return entries;
  }
  const sign = key.direction === 'desc' ? -1 : 1;
  return [...entries].sort((one, other) => {
    const [a, b] = [valueOf(one, key.columnId!), valueOf(other, key.columnId!)];
    return a === b ? 0 : sign * (a < b ? -1 : 1);
  });
}
