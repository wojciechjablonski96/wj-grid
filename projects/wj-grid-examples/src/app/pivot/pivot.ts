import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridPivot,
  WjGridPivotPanel,
} from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from '../data/orders';

/** The quarter of a day written as `YYYY-MM-DD`. */
const quarterOf = (day: string): string => `Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;

@Component({
  selector: 'example-pivot',
  imports: [WjGrid, WjGridPivotPanel],
  templateUrl: './pivot.html',
  styleUrl: './pivot.scss',
})
export class Pivot {
  protected readonly orders = ordersOf(600);
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    { id: 'customer', header: 'Customer', field: 'customer', rowHeader: true, minWidth: 8 },
    { id: 'city', header: 'City', field: 'city', groupable: true, sortable: true, minWidth: 9 },
    { id: 'status', header: 'Status', field: 'status', groupable: true, minWidth: 6 },
    {
      id: 'quarter',
      header: 'Quarter',
      value: (order) => quarterOf(order.placed),
      groupable: true,
      minWidth: 6,
    },
    // What the cells of the pivot can show: a column with an `aggregate`.
    { id: 'items', header: 'Items', field: 'items', type: 'number', aggregate: 'sum', minWidth: 6 },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  /** The rows of the pivot. */
  protected readonly groupBy = signal<readonly string[]>(['city']);
  /** Its columns, and what the cells show; `null` for the orders, grouped by city. */
  protected readonly pivot = signal<WjGridPivot | null>({
    columns: ['quarter'],
    values: [{ columnId: 'items' }],
  });
}
