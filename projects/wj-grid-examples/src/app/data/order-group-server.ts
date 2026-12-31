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

import { Order } from './orders';
import { passesFilter } from './passes-filter';
import { slowAnswer } from './slow-answer';

/**
 * Stands for your server. It groups by city and by status, with the sum of the items, and filters
 * by the columns: a grid with a quick filter or a combined one needs those here too.
 */
export class OrderGroupServer<O extends Order> {
  /** Whether it fails. */
  isDown = false;

  constructor(private readonly orders: readonly O[]) {}

  /** One page of the orders of a group, or of all when there is none. */
  readRows(
    { group, filters, pageIndex, pageSize, sort }: WjGridRowsRequest,
    abortSignal: AbortSignal,
  ): Promise<WjGridRowsPage<O>> {
    const found = sorted(
      this.ordersIn(group, filters),
      sort[0],
      (order, id) => order[id as keyof Order],
    );
    const rows = found.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    return slowAnswer({ rows, total: found.length }, () => this.isDown, abortSignal);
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
    return slowAnswer(
      { groups, total: found.length, rowCount: orders.length },
      () => this.isDown,
      abortSignal,
    );
  }

  protected ordersIn(group: readonly WjGridGroupStep[], filters: WjGridFilters): readonly O[] {
    return this.orders.filter(
      (order) =>
        group.every(({ columnId, key }) => order[columnId as keyof Order] === key) &&
        Object.entries(filters).every(([columnId, filter]) =>
          passesFilter(order[columnId as keyof Order], filter),
        ),
    );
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
