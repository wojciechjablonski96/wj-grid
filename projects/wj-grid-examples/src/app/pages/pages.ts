import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridPaginator } from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from '../data/orders';

@Component({
  selector: 'example-pages',
  imports: [WjGrid, WjGridPaginator],
  templateUrl: './pages.html',
})
export class Pages {
  protected readonly orders = ordersOf(312);
  // As narrow as their headers allow, so they fit a phone.
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    {
      id: 'customer',
      header: 'Customer',
      field: 'customer',
      rowHeader: true,
      sortable: true,
      minWidth: 8.4,
    },
    { id: 'city', header: 'City', field: 'city', sortable: true, minWidth: 6.1 },
    { id: 'items', header: 'Items', field: 'items', type: 'number', sortable: true, minWidth: 6.8 },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  /** From 0. */
  protected readonly page = signal(0);
  protected readonly pageSize = signal(10);
}
