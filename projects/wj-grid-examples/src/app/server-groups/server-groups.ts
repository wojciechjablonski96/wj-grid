import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, wjGridRemoteRows } from '@wojciechjablonski/grid-angular';

import { OrderGroupServer } from '../data/order-group-server';
import { Order, ordersOf, STATUSES } from '../data/orders';

const STATUS_VALUES = STATUSES.map((status) => ({ key: status, label: status }));

@Component({
  selector: 'example-server-groups',
  imports: [WjGrid],
  templateUrl: './server-groups.html',
  styleUrl: './server-groups.scss',
})
export class ServerGroups {
  protected readonly server = new OrderGroupServer(ordersOf(312));
  protected readonly orders = wjGridRemoteRows<Order>({
    maxSortKeys: 1,
    conditionsWithValues: true,
    pageSize: 20,
    load: (request, abortSignal) => this.server.readRows(request, abortSignal),
    loadGroups: (request, abortSignal) => this.server.readGroups(request, abortSignal),
  });
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    { id: 'customer', header: 'Customer', field: 'customer', rowHeader: true, minWidth: 11 },
    { id: 'city', header: 'City', field: 'city', groupable: true, minWidth: 7 },
    {
      id: 'status',
      header: 'Status',
      field: 'status',
      groupable: true,
      filterable: true,
      filterValues: STATUS_VALUES,
      minWidth: 7,
    },
    // The server makes the sum: the grid has only some of the orders.
    {
      id: 'items',
      header: 'Items',
      field: 'items',
      type: 'number',
      sortable: true,
      aggregate: 'sum',
      minWidth: 7,
    },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  protected readonly groupBy = signal<readonly string[]>(['city', 'status']);
}
