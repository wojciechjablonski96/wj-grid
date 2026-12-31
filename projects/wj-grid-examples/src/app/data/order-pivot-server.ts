import type {
  WjGridGroupStep,
  WjGridPivotCell,
  WjGridPivotGroup,
  WjGridPivotPage,
  WjGridPivotRequest,
  WjGridPivotRequestValue,
  WjGridPivotSort,
} from '@wojciechjablonski/grid-angular';

import { OrderGroupServer } from './order-group-server';
import { Order, ordersOf } from './orders';
import { slowAnswer } from './slow-answer';

export interface QuarterOrder extends Order {
  readonly quarter: string;
}

/** `Q1` for a day in January. */
const quarterOf = (day: string): string => `Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;

const TOTALS = {
  sum: sumOf,
  average: (items: readonly number[]) => sumOf(items) / items.length,
  min: (items: readonly number[]) => Math.min(...items),
  max: (items: readonly number[]) => Math.max(...items),
  count: (items: readonly number[]) => items.length,
};

/**
 * Stands for your server. It makes a pivot of the orders, next to their groups. No value of these
 * orders is blank: for one that is, the key is `null`, in a group and in a path.
 */
export class OrderPivotServer extends OrderGroupServer<QuarterOrder> {
  constructor() {
    super(ordersOf(312).map((order) => ({ ...order, quarter: quarterOf(order.placed) })));
  }

  /** One page of the groups in a group with their cells, or all the orders as one group. */
  readPivot(request: WjGridPivotRequest, abortSignal: AbortSignal): Promise<WjGridPivotPage> {
    const { group, filters, columnId } = request;
    const orders = this.ordersIn(group, filters);
    const answer = columnId === null ? allOf(orders, request) : pageOf(orders, columnId, request);
    return slowAnswer(answer, () => this.isDown, abortSignal);
  }
}

/** Its cells say which columns the grid makes, in which order. */
function allOf(orders: readonly QuarterOrder[], request: WjGridPivotRequest): WjGridPivotPage {
  if (orders.length === 0) {
    return { groups: [] };
  }
  const { cells, ...all } = groupOf(null, orders, request);
  // With too many columns their number is enough: the grid says it, and shows none of them.
  return cells.length > request.maxPaths
    ? { groups: [all], pathCount: cells.length }
    : { groups: [{ ...all, cells }] };
}

function pageOf(
  orders: readonly QuarterOrder[],
  columnId: string,
  request: WjGridPivotRequest,
): WjGridPivotPage {
  const { pageIndex, pageSize, sort } = request;
  const groups = [...grouped(orders, (order) => textOf(order, columnId))]
    .map(([key, ordersOfKey]) => groupOf(key, ordersOfKey, request))
    .sort((one, other) => compare(one, other, sort));
  return {
    total: groups.length,
    groups: groups.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
  };
}

function groupOf(
  key: WjGridGroupStep['key'],
  orders: readonly QuarterOrder[],
  { pivotColumns, values }: WjGridPivotRequest,
): WjGridPivotGroup & { readonly cells: readonly WjGridPivotCell[] } {
  return {
    key,
    count: orders.length,
    totals: totalsOf(orders, values),
    cells: cellsOf(orders, pivotColumns, values),
  };
}

/** A cell for "Q1", and with a second column one for "Q1, New" too, never made of the others. */
function cellsOf(
  orders: readonly QuarterOrder[],
  pivotColumns: readonly string[],
  values: readonly WjGridPivotRequestValue[],
): readonly WjGridPivotCell[] {
  return pivotColumns.flatMap((_, index) => {
    const columnIds = pivotColumns.slice(0, index + 1);
    const pathOf = (order: QuarterOrder): string =>
      JSON.stringify(columnIds.map((id) => textOf(order, id)));
    return [...grouped(orders, pathOf)]
      .sort(([one], [other]) => compareTexts(one, other))
      .map(([path, ordersOfPath]) => ({
        path: JSON.parse(path) as string[],
        totals: totalsOf(ordersOfPath, values),
      }));
  });
}

/** Of the items, the only column with a total. One of your own would be made here: it is blank. */
const totalsOf = (
  orders: readonly QuarterOrder[],
  values: readonly WjGridPivotRequestValue[],
): readonly (number | null)[] => {
  const items = orders.map((order) => order.items);
  return values.map(({ aggregate }) => (aggregate === 'custom' ? null : TOTALS[aggregate](items)));
};

/** Blank cells come last in both directions, and equal ones go by the value of the group, ascending. */
function compare(
  one: WjGridPivotGroup,
  other: WjGridPivotGroup,
  sort: WjGridPivotSort | null,
): number {
  const sign = sort?.direction === 'desc' ? -1 : 1;
  const byKey = compareTexts(one.key!, other.key!);
  if (!sort?.by) {
    return sign * byKey;
  }
  const [a, b] = [totalAt(one, sort.by), totalAt(other, sort.by)];
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null) || byKey;
  }
  return sign * (a - b) || byKey;
}

/** `null` for a blank cell. */
function totalAt(
  { totals, cells }: WjGridPivotGroup,
  { path, value }: NonNullable<WjGridPivotSort['by']>,
): number | null {
  const wanted = JSON.stringify(path);
  const found =
    path.length === 0
      ? totals
      : cells?.find((cell) => JSON.stringify(cell.path) === wanted)?.totals;
  return (found?.[value] ?? null) as number | null;
}

function grouped(
  orders: readonly QuarterOrder[],
  keyOf: (order: QuarterOrder) => string,
): ReadonlyMap<string, readonly QuarterOrder[]> {
  const groups = new Map<string, QuarterOrder[]>();
  for (const order of orders) {
    const key = keyOf(order);
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  return groups;
}

const textOf = (order: QuarterOrder, columnId: string): string =>
  String(order[columnId as keyof QuarterOrder]);

const compareTexts = (one: string, other: string): number => {
  if (one === other) {
    return 0;
  }
  return one < other ? -1 : 1;
};

function sumOf(items: readonly number[]): number {
  return items.reduce((sum, count) => sum + count, 0);
}
