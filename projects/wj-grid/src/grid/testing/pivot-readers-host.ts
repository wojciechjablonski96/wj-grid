import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  WjGridCard,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridFilters,
  WjGridFind,
  type WjGridPin,
  type WjGridRowsReceive,
  WjGridSidePanel,
  WjGridSortControl,
  type WjGridSortKey,
  WjGridStatusBar,
} from '@wojciechjablonski/grid-angular';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { WjGridPivotPanel } from '../../features/pivot/wj-grid-pivot';
import { settle, useGrid } from './grid-dom';
import { BY_YEAR, SHIFTS, SHIFT_COLUMNS, type Shift } from './pivot-host';

/* A pivoted grid with all that reads its columns, in it and beside it (#888, D15 and D16). */

const COLUMNS: readonly WjGridColumn<Shift>[] = [
  { id: 'handle', header: 'Move', rowHandle: true, width: 3 },
  { id: 'number', header: 'No.', rowNumber: true, width: 4 },
  ...SHIFT_COLUMNS.map((column) => ({
    ...column,
    hideable: true,
    resizable: true,
    editable: column.id === 'hours',
  })),
];

@Component({
  imports: [
    WjGrid,
    WjGridCalculatedColumns,
    WjGridCard,
    WjGridFind,
    WjGridPivotPanel,
    WjGridSidePanel,
    WjGridSortControl,
    WjGridStatusBar,
  ],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      cellSelection
      pinColumns
      reorderColumns
      rowSelection="multiple"
      showFilterRow
      undo
      [calculatedColumns]="calculated()"
      [cardBelow]="cardBelow()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [moveRows]="true"
      [parentId]="parentId()"
      [rowExchange]="{ group: 'shifts', id: 'one', label: 'One' }"
      [rowId]="rowId"
      [rows]="rows()"
      [style.height.rem]="24"
      [style.width.rem]="60"
      [(filters)]="filters"
      [(order)]="order"
      [(pinning)]="pinning"
      [(pivot)]="pivot"
      [(quickFilter)]="quickFilter"
      [(selectedKeys)]="selected"
      [(sort)]="sort"
      [(visibility)]="visibility"
      (apiReady)="api = $event"
      (cellsChange)="write($event)"
      (rowsReceive)="received.push($event)"
    >
      @if (hasCardTemplate()) {
        <ng-template wjGridCard let-row>
          <p class="own-card">{{ row.ward }}</p>
        </ng-template>
      }
    </wj-grid>
    <wj-grid-pivot [for]="grid" />
    @if (hasTools()) {
      <wj-grid-calculated-columns editable [for]="grid" />
      <wj-grid-find text="Nurse" [for]="grid" />
      <wj-grid-side-panel [for]="grid" />
      <wj-grid-sort-control [for]="grid" />
      <wj-grid-status-bar [for]="grid" />
    }
    @if (hasSecond()) {
      <wj-grid
        ariaLabel="Others"
        class="second"
        [columns]="columns()"
        [moveRows]="true"
        [rowExchange]="{ group: 'shifts', id: 'two', label: 'Two' }"
        [rowId]="rowId"
        [rows]="others"
        [style.height.rem]="12"
        [style.width.rem]="60"
      />
    }
  `,
})
export class PivotReadersHost {
  api!: WjGridApi<Shift>;
  readonly columns = signal(COLUMNS);
  readonly calculated = signal<readonly WjGridCalculatedColumn[]>([]);
  readonly rows = signal(SHIFTS);
  readonly others: readonly Shift[] = [{ ...SHIFTS[0], id: 90 }];
  readonly groupBy = signal<readonly string[]>(['ward']);
  readonly parentId = signal<((row: Shift) => number | undefined) | undefined>(undefined);
  readonly pivot = signal<WjGridPivot | null>(BY_YEAR);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly quickFilter = signal('');
  readonly order = signal<readonly string[]>([]);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly selected = signal<readonly unknown[]>([]);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly hasCardTemplate = signal(false);
  readonly hasTools = signal(false);
  readonly hasSecond = signal(false);
  readonly received: WjGridRowsReceive<Shift>[] = [];

  readonly rowId = (row: Shift): number => row.id;

  write({ changes }: WjGridCellsChange<Shift>): void {
    for (const { row, columnId, value } of changes) {
      this.rows.update((rows) =>
        rows.map((other) => (other.id === row.id ? { ...other, [columnId]: value } : other)),
      );
    }
  }
}

/** Renders the host once `configure` has set it. */
export async function showReaders(
  configure: (host: PivotReadersHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<PivotReadersHost>; host: PivotReadersHost }> {
  const fixture = TestBed.createComponent(PivotReadersHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host };
}

/** An element of a component beside the grid. */
export function beside<E extends HTMLElement>(
  fixture: ComponentFixture<unknown>,
  selector: string,
): E | null {
  return (fixture.nativeElement as HTMLElement).querySelector<E>(selector);
}
