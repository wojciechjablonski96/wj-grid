import { Component, inject, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridIntl,
  WjGridState,
  wjGridStateSchema,
} from '@wojciechjablonski/grid-angular';

import { askProductModel, QUESTIONS } from '../data/product-model';
import { CATEGORIES, Product, PRODUCTS } from '../data/products';

const BOTH = { sortable: true, filterable: true, minWidth: 8 };

@Component({
  selector: 'example-model-state',
  imports: [WjGrid],
  templateUrl: './model-state.html',
})
export class ModelState {
  protected readonly questions = QUESTIONS;
  protected readonly products = PRODUCTS;
  protected readonly columns: readonly WjGridColumn<Product>[] = [
    { id: 'name', header: 'Product', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'category', header: 'Kind', field: 'category', ...BOTH, groupable: true },
    { id: 'price', header: 'Price', field: 'price', type: 'number', ...BOTH },
    { id: 'stock', header: 'Stock', field: 'stock', type: 'number', ...BOTH },
    { id: 'added', header: 'Since', field: 'added', type: 'date', ...BOTH },
  ];
  private readonly schema = wjGridStateSchema(this.columns, inject(WjGridIntl), {
    values: { category: CATEGORIES.map((key) => ({ key, label: key })) },
  });
  protected readonly api = signal<WjGridApi<Product> | null>(null);
  protected readonly words = signal('');
  /** The state before the last answer, until people change the table themselves. */
  protected readonly before = signal<WjGridState | null>(null);

  protected async ask(question: string): Promise<void> {
    const now = this.schema.write(this.api()!.getState());
    const answer = await askProductModel({ question, schema: this.schema.jsonSchema, now });
    const before = this.api()!.getState();
    const { state, changes, kept, cannot } = this.schema.read(answer, before);
    if (!state) {
      return this.words.set('That did not work: nothing changed.');
    }
    if (changes.length > 0) {
      this.api()!.setState(state);
      this.before.set(before);
    }
    const words = [...changes, ...kept, ...(cannot ? [cannot] : [])];
    this.words.set(words.join('. ') || 'The table shows that already.');
  }

  protected undo(): void {
    this.api()!.setState(this.before()!);
    this.before.set(null);
    this.words.set('The table is as it was before.');
  }
}
