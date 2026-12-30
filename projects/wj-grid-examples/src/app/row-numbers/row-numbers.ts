import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { amount, percent } from '../data/amount';
import { Seller, SELLERS } from '../data/sellers';

const NUMBER = { type: 'number', sortable: true } as const;

@Component({
  selector: 'example-row-numbers',
  imports: [WjGrid],
  templateUrl: './row-numbers.html',
})
export class RowNumbers {
  protected readonly sellers = SELLERS;
  protected readonly columns: readonly WjGridColumn<Seller>[] = [
    { id: 'number', header: 'Row number', rowNumber: true, pinned: 'start' },
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 8.5 },
    { ...NUMBER, id: 'sold', header: 'Sold', field: 'sold', format: amount, minWidth: 7 },
    {
      ...NUMBER,
      id: 'reached',
      header: 'Reached',
      field: 'reached',
      format: percent,
      minWidth: 8.5,
    },
    { id: 'team', header: 'Team', field: 'team', groupable: true, minWidth: 6 },
  ];
  protected readonly sellerId = (seller: Seller): number => seller.id;

  protected readonly groupBy = signal<readonly string[]>(['team']);

  /** One group starts closed, to show that its rows keep their numbers. */
  protected readonly openGroups = signal<Readonly<Record<string, boolean>>>({
    '[["team","South"]]': false,
  });
}
