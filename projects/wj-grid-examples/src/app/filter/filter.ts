import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridFilters } from '@wojciechjablonski/grid-angular';

import { amount } from '../data/amount';
import { Product, PRODUCTS } from '../data/products';

@Component({
  selector: 'example-filter',
  imports: [WjGrid],
  templateUrl: './filter.html',
})
export class Filter {
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, minWidth: 10 },
    { id: 'category', header: 'Category', field: 'category', filterable: true, minWidth: 8.5 },
    { id: 'added', header: 'Added', field: 'added', type: 'date', filterable: true, minWidth: 8.5 },
    {
      id: 'price',
      header: 'Price',
      field: 'price',
      type: 'number',
      format: amount,
      filterable: true,
      minWidth: 8.5,
    },
  ];
  protected readonly productId = (product: Product): number => product.id;

  /** By column. The grid writes here what the user filters by. */
  protected readonly filters = signal<WjGridFilters>({
    price: { conditions: [{ operator: 'atLeast', value: 20 }] },
  });

  protected showAll(): void {
    this.filters.set({});
  }
}
