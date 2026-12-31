import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridPivot,
  WjGridPivotPanel,
  wjGridRemotePivot,
} from '@wojciechjablonski/grid-angular';

import { OrderPivotServer, QuarterOrder } from '../data/order-pivot-server';

@Component({
  selector: 'example-server-pivot',
  imports: [WjGrid, WjGridPivotPanel],
  templateUrl: './server-pivot.html',
  styleUrl: './server-pivot.scss',
})
export class ServerPivot {
  private readonly server = new OrderPivotServer();
  protected readonly orders = wjGridRemotePivot<QuarterOrder>({
    maxSortKeys: 1,
    pageSize: 20,
    load: (request, abortSignal) => this.server.readRows(request, abortSignal),
    loadGroups: (request, abortSignal) => this.server.readGroups(request, abortSignal),
    loadPivot: (request, abortSignal) => this.server.readPivot(request, abortSignal),
  });
  protected readonly columns: readonly WjGridColumn<QuarterOrder>[] = [
    { id: 'customer', header: 'Customer', field: 'customer', rowHeader: true, minWidth: 8 },
    { id: 'city', header: 'City', field: 'city', groupable: true, sortable: true, minWidth: 9 },
    { id: 'status', header: 'Status', field: 'status', groupable: true, minWidth: 7 },
    { id: 'quarter', header: 'Quarter', field: 'quarter', groupable: true, minWidth: 6 },
    // The server makes the totals: the grid never has all the orders.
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
  protected readonly orderId = (order: QuarterOrder): number => order.id;

  /** The rows of the pivot. */
  protected readonly groupBy = signal<readonly string[]>(['city', 'status']);
  /** Its columns, and what the cells show; `null` for the orders in groups. */
  protected readonly pivot = signal<WjGridPivot | null>({
    columns: ['quarter'],
    values: [{ columnId: 'items' }],
  });
}
