import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_CALCULATED_EN,
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  type WjGridCalculatedTexts,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { cell, headerCell, settle, useGrid } from './grid-dom';

/* A grid with calculated columns (#886). Row `i` of the data is `aria-rowindex` `i + 2`. */

export interface Order {
  readonly id: number;
  readonly product: string;
  readonly price: number | null;
  readonly quantity: number;
}

export const ORDERS: readonly Order[] = [
  { id: 1, product: 'Lamp', price: 30, quantity: 1 },
  { id: 2, product: 'Chair', price: 5, quantity: 10 },
  { id: 3, product: 'Lamp', price: 20, quantity: 2 },
  { id: 4, product: 'Chair', price: null, quantity: 3 },
];

export const ORDER_COLUMNS: readonly WjGridColumn<Order>[] = [
  { id: 'product', header: 'Product', field: 'product', groupable: true, rowHeader: true },
  { id: 'price', header: 'Price', field: 'price', type: 'number', sortable: true },
  { id: 'quantity', header: 'Quantity', field: 'quantity', type: 'number', filterable: true },
];

export const AMOUNT: WjGridCalculatedColumn = {
  id: 'amount',
  header: 'Amount',
  expression: '[price] * [quantity]',
};

@Component({
  imports: [WjGrid, WjGridCalculatedColumns],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    @if (place() === 'before') {
      <wj-grid-calculated-columns [column]="change()" [for]="grid" />
    }
    <wj-grid
      #grid
      ariaLabel="Orders"
      [cardBelow]="cards() ? 100 : undefined"
      [columnGroups]="columnGroups()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [initialState]="initialState()"
      [pinnedBottomRows]="pinned()"
      [rowEditing]="rowEditing()"
      [rowId]="rowId"
      [rows]="rows()"
      [showFilterRow]="showFilterRow()"
      [style.height.rem]="24"
      [style.width.rem]="50"
      [(calculatedColumns)]="calculated"
      [(filters)]="filters"
      [(sort)]="sort"
      (apiReady)="api = $event"
      (rowEditEnd)="ended.push($event.row.id)"
      (stateChange)="states.push($event)"
    />
    @if (hasOther()) {
      <wj-grid
        #other
        ariaLabel="Other"
        [calculatedColumns]="[]"
        [columns]="columns()"
        [rows]="[]"
      />
    }
    @if (place() === 'after') {
      <wj-grid-calculated-columns
        [column]="change()"
        [editable]="editable()"
        [for]="target() ?? grid"
        [texts]="texts()"
      />
    }
    @if (hasSecond()) {
      <wj-grid-calculated-columns #second [for]="grid" />
    }
  `,
})
export class CalculatedHost {
  api!: WjGridApi<Order>;
  readonly grid = viewChild.required<WjGrid<Order>>('grid');
  readonly other = viewChild<WjGrid<Order>>('other');
  readonly component = viewChild.required(WjGridCalculatedColumns);
  readonly second = viewChild('second', { read: WjGridCalculatedColumns });
  readonly editable = signal(true);
  readonly calculated = signal<readonly WjGridCalculatedColumn[]>([AMOUNT]);
  readonly columns = signal(ORDER_COLUMNS);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal(ORDERS);
  readonly pinned = signal<readonly Order[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly groupBy = signal<readonly string[]>([]);
  readonly initialState = signal<WjGridState | undefined>(undefined);
  readonly showFilterRow = signal(false);
  readonly cards = signal(false);
  readonly rowEditing = signal(false);
  readonly place = signal<'before' | 'after' | 'none'>('after');
  readonly target = signal<object | undefined>(undefined);
  readonly hasOther = signal(false);
  readonly hasSecond = signal(false);
  readonly change = signal<
    (column: WjGridColumn<unknown>, calculated: WjGridCalculatedColumn) => WjGridColumn<unknown>
  >((column) => column);
  readonly texts = signal<WjGridCalculatedTexts>(WJ_GRID_CALCULATED_EN);
  readonly states: WjGridState[] = [];
  /** The ids of the rows that people were done with. */
  readonly ended: number[] = [];

  readonly rowId = (row: Order): number => row.id;
}

/** Renders the host once `configure` has set it. */
export async function showCalculated(
  configure: (host: CalculatedHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<CalculatedHost>; host: CalculatedHost }> {
  const fixture = TestBed.createComponent(CalculatedHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host };
}

/** The texts of a column in the first `count` rows, after the `above` rows of the header. */
export function textsOf(header: string, count = ORDERS.length, above = 1): readonly string[] {
  const column = Number(headerCell(header).getAttribute('aria-colindex')) - 1;
  return Array.from({ length: count }, (_, row) =>
    cell(row + above + 1, column).textContent.trim(),
  );
}
