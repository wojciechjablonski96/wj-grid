import { Component, computed, signal, TemplateRef, viewChild } from '@angular/core';
import { WjGrid, WjGridCellContext, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { amount, percent } from '../data/amount';
import { initialsOf, Seller, SELLERS, stateOf } from '../data/sellers';

type Cell = TemplateRef<WjGridCellContext<Seller>>;

/** The kinds of column: what the columns of a kind have in common. */
const DATA = { sortable: true, filterable: true, minWidth: 8 };
const NAME = { ...DATA, rowHeader: true, minWidth: 11.5 };
const PERCENT = { ...DATA, type: 'number', format: percent, minWidth: 8.5 } as const;
const SUM = { aggregate: 'sum', aggregateFormat: amount } as const;
const EURO = { ...DATA, ...SUM, type: 'number', format: amount, minWidth: 7 } as const;

@Component({
  selector: 'example-overview',
  imports: [WjGrid],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  private readonly name = viewChild.required<Cell>('name');
  private readonly target = viewChild.required<Cell>('target');
  private readonly reached = viewChild.required<Cell>('reached');

  protected readonly initialsOf = initialsOf;
  protected readonly stateOf = stateOf;
  protected readonly sellers = SELLERS;
  protected readonly columns = computed<readonly WjGridColumn<Seller>[]>(() => [
    { id: 'pick', header: 'Select', rowSelector: true, width: 3 },
    { ...NAME, id: 'name', header: 'Name', field: 'name', cell: this.name() },
    { ...DATA, id: 'team', header: 'Team', field: 'team', groupable: true, hideBelow: 53.5 },
    {
      id: 'target',
      header: 'Target',
      field: 'target',
      filterable: true,
      minWidth: 7.5,
      cell: this.target(),
    },
    { ...PERCENT, id: 'reached', header: 'Reached', field: 'reached', cell: this.reached() },
    { ...EURO, id: 'sold', header: 'Sold', field: 'sold' },
    { ...DATA, id: 'day', header: 'Last sale', field: 'lastSale', type: 'date', hideBelow: 45.5 },
  ]);
  protected readonly sellerId = (seller: Seller): number => seller.id;

  protected readonly groupBy = signal<readonly string[]>(['team']);
  protected readonly selected = signal<readonly unknown[]>([]);
}
