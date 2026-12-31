import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridCellsChange,
  WjGridColumn,
  WjGridFormulas,
} from '@wojciechjablonski/grid-angular';
import { withValues } from '../data/with-values';

/** A line of the budget. Each number can be a formula, which is kept as a text. */
interface BudgetLine {
  readonly id: number;
  readonly item: string;
  readonly quantity: number | string | null;
  readonly price: number | string | null;
  readonly total: number | string | null;
}

@Component({
  selector: 'example-cell-formulas',
  imports: [WjGrid, WjGridFormulas],
  templateUrl: './cell-formulas.html',
})
export class CellFormulas {
  protected readonly lineId = (line: BudgetLine): number => line.id;
  protected readonly lines = signal<readonly BudgetLine[]>([
    { id: 1, item: 'Hall', quantity: 1, price: 900, total: '=[quantity] * [price]' },
    { id: 2, item: 'Chairs', quantity: 80, price: 2.5, total: '=[quantity] * [price]' },
    { id: 3, item: 'Meals', quantity: 80, price: 18, total: '=[quantity] * [price]' },
    { id: 4, item: 'Music', quantity: 4, price: 120, total: '=[quantity] * [price]' },
    {
      id: 5,
      item: 'All',
      quantity: null,
      price: null,
      total: '=SUM([total]"1":[total]"4")',
    },
  ]);

  protected readonly columns: readonly WjGridColumn<BudgetLine>[] = [
    { id: 'number', header: 'Row number', rowNumber: true, pinned: 'start' },
    { id: 'item', header: 'Item', field: 'item', rowHeader: true, minWidth: 8 },
    this.amount('quantity', 'Quantity'),
    this.amount('price', 'Price'),
    this.amount('total', 'Total'),
  ];

  protected save(change: WjGridCellsChange<BudgetLine>): void {
    this.lines.update((lines) => withValues(lines, change.changes));
  }

  private amount(id: 'quantity' | 'price' | 'total', header: string): WjGridColumn<BudgetLine> {
    return { id, header, field: id, type: 'number', formulas: true, editable: true, minWidth: 7 };
  }
}
