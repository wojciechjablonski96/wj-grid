import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  WjGridColumn,
} from '@wojciechjablonski/grid-angular';

import { PRODUCTS, Product } from '../data/products';

@Component({
  selector: 'example-calculated-columns',
  imports: [WjGrid, WjGridCalculatedColumns],
  templateUrl: './calculated-columns.html',
})
export class CalculatedColumns {
  protected readonly products = PRODUCTS;
  protected readonly productId = (product: Product): number => product.id;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Product', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'category', header: 'Category', field: 'category', groupable: true, minWidth: 7 },
    { id: 'price', header: 'Price', field: 'price', type: 'number', filterable: true, minWidth: 6 },
    { id: 'stock', header: 'Stock', field: 'stock', type: 'number', minWidth: 6 },
  ];

  protected readonly calculated = signal<readonly WjGridCalculatedColumn[]>([
    { id: 'value', header: 'Value', expression: '[price] * [stock]', aggregate: 'sum' },
    { id: 'order', header: 'To order', expression: 'IF([stock] < 5, 20 - [stock])' },
  ]);
}
