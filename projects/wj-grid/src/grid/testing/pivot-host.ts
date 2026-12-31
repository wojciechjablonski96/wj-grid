import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_PIVOT_EN,
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  WjGridFormulas,
  WjGridPaginator,
  type WjGridPivot,
  WjGridPivotPanel,
  type WjGridRemoteRows,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { gridElement, settle, useGrid } from './grid-dom';

/* A grid that is pivoted (#888). */

export interface Shift {
  readonly id: number;
  readonly ward: string;
  readonly role: string | null;
  readonly year: number;
  readonly quarter: string;
  readonly hours: number | null;
}

/** 27 hours: 12 of A, 8 of B, 7 of C; 17 in 2025, 10 in 2026. */
export const SHIFTS: readonly Shift[] = [
  { id: 1, ward: 'B', role: 'Nurse', year: 2025, quarter: 'Q1', hours: 2 },
  { id: 2, ward: 'A', role: 'Nurse', year: 2025, quarter: 'Q1', hours: 3 },
  { id: 3, ward: 'A', role: 'Nurse', year: 2025, quarter: 'Q2', hours: 5 },
  { id: 4, ward: 'A', role: 'Doctor', year: 2026, quarter: 'Q1', hours: 4 },
  { id: 5, ward: 'B', role: 'Doctor', year: 2026, quarter: 'Q2', hours: null },
  { id: 6, ward: 'B', role: null, year: 2026, quarter: 'Q1', hours: 6 },
  { id: 7, ward: 'C', role: 'Nurse', year: 2025, quarter: 'Q2', hours: 7 },
];

const GROUPABLE = { groupable: true, sortable: true, filterable: true } as const;

export const SHIFT_COLUMNS: readonly WjGridColumn<Shift>[] = [
  { id: 'ward', header: 'Ward', field: 'ward', ...GROUPABLE },
  { id: 'role', header: 'Role', field: 'role', ...GROUPABLE },
  { id: 'year', header: 'Year', field: 'year', ...GROUPABLE },
  { id: 'quarter', header: 'Quarter', field: 'quarter', ...GROUPABLE },
  {
    id: 'hours',
    header: 'Hours',
    field: 'hours',
    type: 'number',
    aggregate: 'sum',
    sortable: true,
    filterable: true,
  },
];

/** The hours of the wards, by year. */
export const BY_YEAR: WjGridPivot = { columns: ['year'], values: [{ columnId: 'hours' }] };

@Component({
  imports: [WjGrid, WjGridCalculatedColumns, WjGridFormulas, WjGridPaginator, WjGridPivotPanel],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      cellSelection
      [calculatedColumns]="calculated()"
      [cardBelow]="cardBelow()"
      [columnGroups]="columnGroups()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [parentId]="parentId()"
      [pinnedBottomRows]="pinned()"
      [quickFilter]="quickFilter()"
      [remote]="remote()"
      [rowId]="rowId"
      [rowSelection]="rowSelection()"
      [rows]="remote()?.rows ?? rows()"
      [style.height.rem]="24"
      [style.width.rem]="width()"
      [(filters)]="filters"
      [(openColumnGroups)]="openColumnGroups"
      [(openRowGroups)]="openRowGroups"
      [(pivot)]="pivot"
      [(sort)]="sort"
      (apiReady)="api = $event"
      (stateChange)="states.push($event)"
    />
    @if (hasPivot()) {
      <wj-grid-pivot
        [for]="target() ?? grid"
        [hidden]="isPanelHidden()"
        [style.width.rem]="panelWidth()"
        [texts]="texts()"
        [maxColumns]="maxColumns()"
        (tooManyColumns)="excess.push($event)"
      />
    }
    @if (calculated().length > 0) {
      <wj-grid-calculated-columns [for]="grid" />
    }
    @if (hasFormulas()) {
      <wj-grid-formulas [for]="grid" />
    }
    @if (pageSize(); as size) {
      <wj-grid-paginator [for]="grid" [pageSize]="size" />
    }
    @if (hasSecond()) {
      <wj-grid-pivot [for]="grid" />
    }
  `,
})
export class PivotHost {
  api!: WjGridApi<Shift>;
  readonly grid = viewChild.required<WjGrid<Shift>>('grid');
  readonly columns = signal(SHIFT_COLUMNS);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly calculated = signal<readonly WjGridCalculatedColumn[]>([]);
  readonly rows = signal(SHIFTS);
  readonly pinned = signal<readonly Shift[]>([]);
  readonly groupBy = signal<readonly string[]>(['ward']);
  readonly pivot = signal<WjGridPivot | null>(BY_YEAR);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly quickFilter = signal('');
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly openColumnGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly rowSelection = signal<'multiple' | undefined>(undefined);
  readonly parentId = signal<((row: Shift) => number | undefined) | undefined>(undefined);
  readonly remote = signal<WjGridRemoteRows<Shift> | undefined>(undefined);
  readonly pageSize = signal<number | undefined>(undefined);
  readonly cardBelow = signal<number | undefined>(undefined);
  /** The width of the grid, in rem. */
  readonly width = signal(60);
  readonly hasPivot = signal(true);
  readonly hasSecond = signal(false);
  readonly hasFormulas = signal(false);
  readonly target = signal<object | undefined>(undefined);
  readonly maxColumns = signal(200);
  readonly texts = signal(WJ_GRID_PIVOT_EN);
  readonly isPanelHidden = signal(false);
  /** In rem; as wide as the page when it is not set. */
  readonly panelWidth = signal<number | undefined>(undefined);
  /** What `tooManyColumns` gave. */
  readonly excess: number[] = [];
  readonly states: WjGridState[] = [];

  readonly rowId = (row: Shift): number => row.id;
}

/** Renders the host once `configure` has set it. */
export async function showPivot(
  configure: (host: PivotHost) => void = () => undefined,
): Promise<{ fixture: ComponentFixture<PivotHost>; host: PivotHost }> {
  const fixture = TestBed.createComponent(PivotHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { fixture, host };
}

/** The texts of every row under the headers, one line for each: `C (1) | 7 | · | 7`, with `·` for a blank. */
export function pivotTable(): readonly string[] {
  const rows = gridElement().querySelectorAll('[role=row]:not(:has([role=columnheader]))');
  return Array.from(rows, (row) =>
    Array.from(
      row.querySelectorAll('[role=gridcell], [role=rowheader]'),
      (cell) => cell.textContent.trim().replaceAll(/\s+/g, ' ') || '·',
    ).join(' | '),
  );
}
