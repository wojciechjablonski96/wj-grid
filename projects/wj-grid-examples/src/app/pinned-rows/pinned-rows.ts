import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from '../data/orders';

const sumOfItems = (orders: readonly Order[]): number =>
  orders.reduce((sum, { items }) => sum + items, 0);

@Component({
  selector: 'example-pinned-rows',
  imports: [WjGrid],
  templateUrl: './pinned-rows.html',
  styleUrl: './pinned-rows.scss',
})
export class PinnedRows {
  protected readonly orders = ordersOf(20);
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    { id: 'customer', header: 'Customer', field: 'customer', rowHeader: true, minWidth: 8 },
    { id: 'city', header: 'City', field: 'city', minWidth: 6 },
    { id: 'items', header: 'Items', field: 'items', type: 'number' },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  /** A row as the others: the grid does not count it, you do. */
  protected readonly totals: readonly Order[] = [
    { id: 0, customer: 'Total', city: '', status: '', placed: '', items: sumOfItems(this.orders) },
  ];
}
