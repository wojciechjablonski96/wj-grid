import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  wjGridCsv,
  wjGridDownload,
  wjGridXlsx,
} from '@wojciechjablonski/grid-angular';

import { Product, PRODUCTS } from '../data/products';

@Component({
  selector: 'example-export-files',
  imports: [WjGrid],
  templateUrl: './export-files.html',
})
export class ExportFiles {
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'category', header: 'Category', field: 'category', groupable: true, minWidth: 8.5 },
    { id: 'added', header: 'Added', field: 'added', type: 'date', minWidth: 8 },
    { id: 'stock', header: 'Stock', field: 'stock', type: 'number', aggregate: 'sum', minWidth: 6 },
  ];
  protected readonly productId = (product: Product): number => product.id;
  protected readonly groupBy = signal<readonly string[]>(['category']);
  protected readonly api = signal<WjGridApi<Product> | null>(null);
  protected readonly failure = signal('');

  protected async saveExcel(): Promise<void> {
    this.failure.set('');
    try {
      const table = this.api()!.getTable();
      wjGridDownload(await wjGridXlsx(table, { sheetName: 'Products' }), 'products.xlsx');
    } catch {
      this.failure.set('The file could not be made.');
    }
  }

  protected saveCsv(): void {
    wjGridDownload(wjGridCsv(this.api()!.getTable()), 'products.csv');
  }
}
