import { Component, ViewEncapsulation } from '@angular/core';
import { WjGrid, WjGridClass, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { LOW_STOCK, Product, PRODUCTS } from '../data/products';

@Component({
  selector: 'example-cell-colors',
  imports: [WjGrid],
  templateUrl: './cell-colors.html',
  styleUrl: './cell-colors.scss',
  encapsulation: ViewEncapsulation.None,
})
export class CellColors {
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'category', header: 'Category', field: 'category', minWidth: 6 },
    { id: 'stock', header: 'Stock', field: 'stock', type: 'number', minWidth: 5 },
  ];
  protected readonly productId = (product: Product): number => product.id;

  protected readonly rowClass = (product: Product): WjGridClass =>
    product.stock === 0 ? 'sold-out' : null;

  protected readonly cellClass = (
    value: unknown,
    _product: Product,
    column: WjGridColumn<Product>,
  ): WjGridClass => (column.id === 'stock' && Number(value) < LOW_STOCK ? 'low-stock' : null);
}
