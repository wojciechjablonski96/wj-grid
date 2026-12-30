import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn, wjGridPrint } from '@wojciechjablonski/grid-angular';

import { Product, PRODUCTS } from '../data/products';

@Component({
  selector: 'example-print-rows',
  imports: [WjGrid],
  templateUrl: './print-rows.html',
})
export class PrintRows {
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'category', header: 'Category', field: 'category', groupable: true, minWidth: 8.5 },
    { id: 'stock', header: 'Stock', field: 'stock', type: 'number', aggregate: 'sum', minWidth: 6 },
  ];
  protected readonly productId = (product: Product): number => product.id;
  protected readonly groupBy = signal<readonly string[]>(['category']);
  protected readonly api = signal<WjGridApi<Product> | null>(null);
  protected readonly failure = signal('');

  protected async print(): Promise<void> {
    this.failure.set('');
    try {
      await wjGridPrint(this.api()!.getTable(), { title: 'Products by category' });
    } catch {
      this.failure.set('This browser cannot print it.');
    }
  }
}
