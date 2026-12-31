import { Component, type TemplateRef, computed, inject, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCellContext,
  type WjGridColumn,
  type WjGridDensity,
  WjGridIntl,
  WjGridNotes,
  WjGridSparkline,
  type WjGridSparklineType,
  wjGridSparklineText,
} from '@wojciechjablonski/grid-angular';
import { settle, useGrid } from './grid-dom';

/* A grid with small charts in its cells (#890). Row `i` of the data is `aria-rowindex` `i + 2`. */

export const NAME = 0;
export const SALES = 1;

export interface Product {
  readonly id: number;
  readonly name: string;
  readonly sales: readonly (number | null)[] | null;
}

export const PRODUCTS: readonly Product[] = [
  { id: 1, name: 'Tea', sales: [3, 20, 2, 18] },
  { id: 2, name: 'Coffee', sales: [5, null, 7] },
  { id: 3, name: 'Water', sales: null },
];

export const TEA = '4 values: first 3, last 18, lowest 2, highest 20';
export const COFFEE = '2 of 3 values: first 5, last 7, lowest 5, highest 7';

@Component({
  imports: [WjGrid, WjGridNotes, WjGridSparkline],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <ng-template #trend let-value>
      <wj-grid-sparkline [type]="type()" [values]="value" />
    </ng-template>
    <button id="outside" type="button">Outside</button>
    <wj-grid
      #grid
      ariaLabel="Products"
      cellSelection
      rowSelection="multiple"
      [columns]="columns()"
      [density]="density()"
      [dir]="dir()"
      [pinnedTopRows]="pinned()"
      [quickFilter]="search()"
      [rowId]="rowId"
      [rows]="rows()"
      [selectedKeys]="[2]"
      [style.height.rem]="24"
      [style.width.rem]="40"
      (apiReady)="api = $event"
    />
    <wj-grid-notes [for]="grid" [notes]="notes()" />
  `,
})
export class SparklineHost {
  api!: WjGridApi<Product>;
  readonly rows = signal<readonly Product[]>(PRODUCTS);
  readonly pinned = signal<readonly Product[]>([]);
  readonly type = signal<WjGridSparklineType>('line');
  readonly density = signal<WjGridDensity>('comfortable');
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly search = signal('');
  readonly notes = signal<readonly { rowKey: number; columnId: string; text: string }[]>([]);
  /** More of the column of the charts, such as an error or a width. */
  readonly sales = signal<Partial<WjGridColumn<Product>>>({});

  protected readonly rowId = (row: Product): number => row.id;
  private readonly trend = viewChild.required<TemplateRef<WjGridCellContext<Product>>>('trend');
  private readonly salesText = wjGridSparklineText(inject(WjGridIntl));
  protected readonly columns = computed<readonly WjGridColumn<Product>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    {
      id: 'sales',
      header: 'Sales',
      field: 'sales',
      cell: this.trend(),
      format: this.salesText,
      ...this.sales(),
    } as WjGridColumn<Product>,
    { id: 'number', header: 'Number', field: 'id' },
  ]);
}

/** Renders the host once `configure` has set it. */
export async function showSparklines(
  configure: (host: SparklineHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<SparklineHost>; host: SparklineHost }> {
  const fixture = TestBed.createComponent(SparklineHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
  return { fixture, host: fixture.componentInstance };
}
