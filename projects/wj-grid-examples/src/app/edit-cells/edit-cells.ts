import { Component, signal } from '@angular/core';
import { WjGrid, WjGridCellsChange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { CATEGORIES, Product, PRODUCTS } from '../data/products';
import { withValues } from '../data/with-values';

const OPTIONS = CATEGORIES.map((category) => ({ value: category, label: category }));

@Component({
  selector: 'example-edit-cells',
  imports: [WjGrid],
  templateUrl: './edit-cells.html',
})
export class EditCells {
  protected readonly products = signal(PRODUCTS);
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true, minWidth: 9 },
    {
      id: 'category',
      header: 'Category',
      field: 'category',
      editable: true,
      editor: { options: OPTIONS },
      minWidth: 7,
    },
    { id: 'added', header: 'Added', field: 'added', type: 'date', editable: true, minWidth: 9 },
    {
      id: 'price',
      header: 'Price (€)',
      field: 'price',
      type: 'number',
      editable: true,
      minWidth: 6,
    },
  ];
  protected readonly productId = (product: Product): number => product.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Product>): void {
    this.products.update((products) => withValues(products, changes));
  }
}
