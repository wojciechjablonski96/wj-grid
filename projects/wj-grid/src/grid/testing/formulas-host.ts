import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  type WjGridCellChange,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridFilters,
  WjGridFind,
  WjGridFormulas,
  type WjGridNote,
  WjGridNotes,
  type WjGridRemoteRows,
  type WjGridRowsMove,
  type WjGridSortKey,
  WjGridStatusBar,
  wjGridChangeRows,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, headerCell, settle, useGrid } from './grid-dom';

/* A grid with formulas in its cells (#887). Row `i` of the data is `aria-rowindex` `i + 2`. */

export interface CostLine {
  readonly id: string;
  readonly item: string;
  readonly price: number | string | null;
  readonly quantity: number;
  readonly total: number | string | null;
  readonly parent?: string;
  readonly due?: Date | string | null;
  readonly paid?: boolean | string | null;
  readonly grade?: number | string | null;
}

/** The totals are 60, 50, wrong and 110. */
export const COSTS: readonly CostLine[] = [
  { id: 'R-1', item: 'Lamp', price: 30, quantity: 2, total: '=[price] * [quantity]' },
  { id: 'R-2', item: 'Chair', price: 5, quantity: 10, total: '=[price] * [quantity]' },
  { id: 'R-3', item: 'Lamp', price: 20, quantity: 2, total: '=[price]"R-9"' },
  { id: 'R-4', item: 'Chair', price: 1, quantity: 1, total: '=SUM([total]"R-1":[total]"R-2")' },
];

export const TOTAL_COLUMN: WjGridColumn<CostLine> = {
  id: 'total',
  header: 'Total',
  field: 'total',
  type: 'number',
  formulas: true,
  editable: true,
  sortable: true,
  filterable: true,
  groupable: true,
};

export const COST_COLUMNS: readonly WjGridColumn<CostLine>[] = [
  { id: 'number', header: 'Row number', rowNumber: true, pinned: 'start' },
  { id: 'handle', header: 'Move', rowHandle: true, pinned: 'start' },
  { id: 'item', header: 'Item', field: 'item', groupable: true, rowHeader: true },
  { id: 'price', header: 'Price', field: 'price', type: 'number', formulas: true, editable: true },
  { id: 'quantity', header: 'Quantity', field: 'quantity', type: 'number', sortable: true },
  TOTAL_COLUMN,
];

@Component({
  imports: [
    WjGrid,
    WjGridCalculatedColumns,
    WjGridFind,
    WjGridFormulas,
    WjGridNotes,
    WjGridStatusBar,
  ],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Costs"
      cellSelection
      moveRows
      rowsOpenByDefault
      undo
      [cellMenu]="true"
      [columns]="columns()"
      [flashChanges]="flashes()"
      [groupBy]="groupBy()"
      [parentId]="parentId()"
      [pinnedBottomRows]="pinned()"
      [quickFilter]="quickFilter()"
      [rowFilter]="rowFilter()"
      [rowId]="rowId"
      [remote]="remote()"
      [rows]="remote()?.rows ?? rows()"
      [style.height.rem]="24"
      [style.width.rem]="50"
      [(calculatedColumns)]="calculated"
      [(filters)]="filters"
      [(sort)]="sort"
      (apiReady)="api = $event"
      (cellsChange)="onChange($event)"
      (rowsMove)="moves.push($event)"
    />
    <wj-grid-find [for]="grid" [text]="found()" />
    <wj-grid-notes [for]="grid" [notes]="notes()" />
    <wj-grid-status-bar [for]="grid" />
    <wj-grid-calculated-columns [for]="grid" />
    @if (hasFormulas()) {
      <wj-grid-formulas #formulas [for]="target() ?? grid" />
    }
    @if (hasSecond()) {
      <wj-grid-formulas [for]="grid" />
    }
  `,
})
export class FormulasHost {
  api!: WjGridApi<CostLine>;
  readonly formulas = viewChild<WjGridFormulas>('formulas');
  readonly columns = signal(COST_COLUMNS);
  readonly rows = signal(COSTS);
  readonly pinned = signal<readonly CostLine[]>([]);
  readonly calculated = signal<readonly WjGridCalculatedColumn[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly quickFilter = signal('');
  readonly rowFilter = signal<((row: CostLine) => boolean) | undefined>(undefined);
  readonly groupBy = signal<readonly string[]>([]);
  readonly parentId = signal<((row: CostLine) => string | undefined) | undefined>(undefined);
  readonly flashes = signal(false);
  /** What `wj-grid-find` marks. */
  readonly found = signal('');
  readonly notes = signal<readonly WjGridNote[]>([]);
  readonly remote = signal<WjGridRemoteRows<CostLine> | undefined>(undefined);
  readonly hasFormulas = signal(true);
  readonly hasSecond = signal(false);
  readonly target = signal<object | undefined>(undefined);
  /** What the grid asked the app to write, the last one at the end. */
  readonly changes: WjGridCellsChange<CostLine>[] = [];
  readonly moves: WjGridRowsMove<CostLine>[] = [];

  readonly rowId = (row: CostLine): string => row.id;

  onChange(change: WjGridCellsChange<CostLine>): void {
    this.changes.push(change);
    this.put(...change.changes.map(({ row, columnId, value }) => ({ ...row, [columnId]: value })));
  }

  put(...put: readonly CostLine[]): void {
    this.rows.update((rows) => wjGridChangeRows(rows, { rowId: this.rowId, put }));
  }

  /** The only cell of the last change. */
  lastChange(): WjGridCellChange<CostLine> {
    const { changes } = this.changes.at(-1)!;
    expect(changes).toHaveLength(1);
    return changes[0];
  }
}

/** Renders the host once `configure` has set it. */
export async function showFormulas(
  configure: (host: FormulasHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<FormulasHost>; host: FormulasHost }> {
  const fixture = TestBed.createComponent(FormulasHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host };
}

/** The cell of a column in the row with this `aria-rowindex`. */
export function cellOf(header: string, ariaRowIndex: number): HTMLElement {
  return cell(ariaRowIndex, Number(headerCell(header).getAttribute('aria-colindex')) - 1);
}

/** The texts of a column in the first `count` rows under the header. */
export function textsIn(header: string, count = COSTS.length): readonly string[] {
  return Array.from({ length: count }, (_, row) => cellOf(header, row + 2).textContent.trim());
}

/** The numbers of the rows, those that the app pinned included. */
export function rowNumbers(): readonly string[] {
  const numbers = gridElement().querySelectorAll('.wj-grid-row-number:not([role=columnheader])');
  return Array.from(numbers, (number) => number.textContent.trim());
}

/** Why the formula of a cell is wrong; `undefined` when it is not. */
export function problemOf(shown: HTMLElement): string | undefined {
  return shown.querySelector('.cell-error')?.getAttribute('aria-label') ?? undefined;
}
