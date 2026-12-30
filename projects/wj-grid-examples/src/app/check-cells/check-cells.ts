import { Component, signal } from '@angular/core';
import { WjGrid, WjGridCellsChange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Product, PRODUCTS } from '../data/products';
import { withValues } from '../data/with-values';

@Component({
  selector: 'example-check-cells',
  imports: [WjGrid],
  templateUrl: './check-cells.html',
})
export class CheckCells {
  protected readonly products = signal(PRODUCTS);
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'cost', header: 'Cost (€)', field: 'cost', type: 'number', minWidth: 6 },
    {
      id: 'price',
      header: 'Price (€)',
      field: 'price',
      type: 'number',
      editable: true,
      minWidth: 6,
      // Never gets into the cell.
      validate: (price) => (Number(price) > 500 ? 'At most €500' : null),
      // May stay in the cell, with a mark.
      cellError: ({ cost, price }) => (price < cost ? 'Below its cost' : null),
    },
  ];
  protected readonly productId = (product: Product): number => product.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Product>): void {
    this.products.update((products) => withValues(products, changes));
  }
}
