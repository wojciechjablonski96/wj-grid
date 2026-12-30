import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridFind, WjGridPaginator } from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from '../data/orders';

@Component({
  selector: 'example-find',
  imports: [WjGrid, WjGridFind, WjGridPaginator],
  templateUrl: './find.html',
})
export class Find {
  protected readonly orders = ordersOf(312);
  // As narrow as their headers allow, for a phone.
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    {
      id: 'customer',
      header: 'Customer',
      field: 'customer',
      rowHeader: true,
      sortable: true,
      minWidth: 8.7,
    },
    { id: 'city', header: 'City', field: 'city', sortable: true, minWidth: 6.2 },
    { id: 'items', header: 'Items', field: 'items', type: 'number', sortable: true, minWidth: 6.8 },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  protected readonly text = signal('');
}
