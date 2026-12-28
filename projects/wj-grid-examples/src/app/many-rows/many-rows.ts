import { Component } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridQuickFilter } from '@wojciechjablonski/grid-angular';

import { Order, ordersOf } from '../data/orders';

@Component({
  selector: 'example-many-rows',
  imports: [WjGrid, WjGridQuickFilter],
  templateUrl: './many-rows.html',
  styleUrl: './many-rows.scss',
})
export class ManyRows {
  protected readonly orders = ordersOf(100_000);
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    {
      id: 'customer',
      header: 'Customer',
      field: 'customer',
      rowHeader: true,
      sortable: true,
      filterable: true,
      minWidth: 9,
    },
    { id: 'city', header: 'City', field: 'city', sortable: true, filterable: true, minWidth: 8 },
    {
      id: 'placed',
      header: 'Placed',
      field: 'placed',
      type: 'date',
      sortable: true,
      filterable: true,
      minWidth: 9,
    },
    {
      id: 'items',
      header: 'Items',
      field: 'items',
      type: 'number',
      sortable: true,
      filterable: true,
      minWidth: 8.5,
    },
  ];
  protected readonly orderId = (order: Order): number => order.id;
}
