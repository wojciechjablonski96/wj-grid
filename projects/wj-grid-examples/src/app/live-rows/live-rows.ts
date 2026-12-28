import { Component, DestroyRef, inject, signal } from '@angular/core';
import { WjGrid, WjGridColumn, wjGridChangeRows } from '@wojciechjablonski/grid-angular';

import { Order, orderOf, ordersOf } from '../data/orders';

@Component({
  selector: 'example-live-rows',
  imports: [WjGrid],
  templateUrl: './live-rows.html',
  styleUrl: './live-rows.scss',
})
export class LiveRows {
  protected readonly orders = signal(ordersOf(200));
  protected readonly columns: readonly WjGridColumn<Order>[] = [
    {
      id: 'customer',
      header: 'Customer',
      field: 'customer',
      rowHeader: true,
      sortable: true,
      minWidth: 9,
    },
    { id: 'city', header: 'City', field: 'city', sortable: true, minWidth: 7 },
    { id: 'placed', header: 'Placed', field: 'placed', type: 'date', sortable: true, minWidth: 8 },
    { id: 'items', header: 'Items', field: 'items', type: 'number', sortable: true, minWidth: 6 },
  ];
  protected readonly orderId = (order: Order): number => order.id;

  protected readonly isLive = signal(false);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  /** What moves by itself needs a button that stops it. */
  protected toggle(): void {
    this.isLive.update((isLive) => !isLive);
    clearInterval(this.timer);
    if (this.isLive()) {
      this.timer = setInterval(() => this.change(), 1000);
    }
  }

  /** One order comes, one changes and one goes, as your server would tell you. */
  private change(): void {
    const [newest, , , changed] = this.orders();
    const oldest = this.orders().at(-1)!;
    this.orders.update((orders) =>
      wjGridChangeRows(orders, {
        rowId: this.orderId,
        put: [orderOf(newest.id + 200), { ...changed, items: changed.items + 1 }],
        remove: [oldest.id],
        at: 'start',
      }),
    );
  }
}
