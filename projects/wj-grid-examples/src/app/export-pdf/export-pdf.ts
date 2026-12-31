import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridSortKey,
  wjGridDownload,
  wjGridPdf,
} from '@wojciechjablonski/grid-angular';

import { amount } from '../data/amount';
import { Product, PRODUCTS } from '../data/products';

@Component({
  selector: 'example-export-pdf',
  imports: [WjGrid],
  templateUrl: './export-pdf.html',
})
export class ExportPdf {
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Product', field: 'name', sortable: true, minWidth: 9 },
    { id: 'added', header: 'Since', field: 'added', type: 'date', sortable: true, minWidth: 8.5 },
    // The file has the text of the cell: the price with its currency.
    {
      id: 'price',
      header: 'Price',
      field: 'price',
      type: 'number',
      format: amount,
      sortable: true,
      minWidth: 7,
    },
  ];
  /** The file has the rows in this order. */
  protected readonly sort = signal<readonly WjGridSortKey[]>([
    { columnId: 'price', direction: 'desc' },
  ]);
  protected readonly api = signal<WjGridApi<Product> | null>(null);
  protected readonly landscape = signal(false);
  protected readonly hasFailed = signal(false);

  protected async save(): Promise<void> {
    this.hasFailed.set(false);
    const options = { title: 'Price list', landscape: this.landscape() };
    try {
      const file = await wjGridPdf(this.api()!.getTable(), options);
      wjGridDownload(file, 'price-list.pdf');
    } catch {
      this.hasFailed.set(true);
    }
  }
}
