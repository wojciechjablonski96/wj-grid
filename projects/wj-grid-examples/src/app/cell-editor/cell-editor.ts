import { Component, computed, signal, TemplateRef, viewChild } from '@angular/core';
import {
  WjGrid,
  WjGridCellsChange,
  WjGridColumn,
  WjGridEditorContext,
} from '@wojciechjablonski/grid-angular';

import { Product, PRODUCTS } from '../data/products';
import { withValues } from '../data/with-values';

@Component({
  selector: 'example-cell-editor',
  imports: [WjGrid],
  templateUrl: './cell-editor.html',
  styleUrl: './cell-editor.scss',
})
export class CellEditor {
  protected readonly products = signal(PRODUCTS);

  private readonly slider = viewChild.required<TemplateRef<WjGridEditorContext<Product>>>('slider');

  protected readonly columns = computed<readonly WjGridColumn<Product>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    {
      id: 'stock',
      header: 'Stock',
      field: 'stock',
      type: 'number',
      editable: true,
      editor: this.slider(),
      minWidth: 9,
    },
  ]);
  protected readonly productId = (product: Product): number => product.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Product>): void {
    this.products.update((products) => withValues(products, changes));
  }
}
