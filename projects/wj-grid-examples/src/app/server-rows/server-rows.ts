import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridCombinedFilterBar,
  WjGridPaginator,
  WjGridQuickFilter,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';

import { OrderServer } from '../data/order-server';
import { CITIES, Order } from '../data/orders';

const CITY_VALUES = CITIES.map((city) => ({ key: city, label: city }));

@Component({
  selector: 'example-server-rows',
  imports: [WjGrid, WjGridCombinedFilterBar, WjGridPaginator, WjGridQuickFilter],
  templateUrl: './server-rows.html',
  styleUrl: './server-rows.scss',
})
export class ServerRows {
  protected readonly server = new OrderServer();
  protected readonly orders = wjGridRemoteRows<Order>({
    maxSortKeys: 1,
    conditionsWithValues: true,
    load: (request, abortSignal) => this.server.read(request, abortSignal),
  });
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    {
      id: 'customer',
      header: 'Customer',
      field: 'customer',
      rowHeader: true,
      sortable: true,
      minWidth: 9,
    },
    // The grid has only one page, so it is told which values there are.
    { id: 'city', header: 'City', field: 'city', filterable: true, filterValues: CITY_VALUES },
    { id: 'placed', header: 'Placed', field: 'placed', type: 'date', sortable: true, minWidth: 8 },
    { id: 'items', header: 'Items', field: 'items', type: 'number', filterable: true, minWidth: 7 },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  /** One list whose next rows come as the reader scrolls, or pages. */
  protected readonly isList = signal(false);
}
