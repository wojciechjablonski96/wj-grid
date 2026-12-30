import { Component, computed, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  type WjGridColumn,
  type WjGridFilters,
  WjGridFullWidthRow,
  type WjGridLazyChildren,
  WjGridPaginator,
  type WjGridPaginatorMode,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import type { FindPort } from '../../core/contracts/find-port';
import { gridPortsOf } from '../../core/services/grid-ports';
import { settle, useGrid } from './grid-dom';

/* The grid of the find specs (#882): people of some wards, as a list, in groups or in a tree. */

export interface Patient {
  readonly id: number;
  readonly name: string;
  readonly ward: string;
  readonly notes: string;
  readonly parentId?: number | null;
  /** Rows under it are still to load. */
  readonly hasMore?: boolean;
}

/** `count` patients: `P0`, `P1`…, the even ones in the East ward and the odd ones in the West. */
export function patients(count: number, from = 0): Patient[] {
  return Array.from({ length: count }, (_, index) => {
    const id = from + index;
    return { id, name: `P${id}`, ward: id % 2 === 0 ? 'East' : 'West', notes: `note ${id}` };
  });
}

export const COLUMNS: readonly WjGridColumn<Patient>[] = [
  {
    id: 'ward',
    header: 'Ward',
    field: 'ward',
    groupable: true,
    filterable: true,
    sortable: true,
    hideable: true,
  },
  { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true },
  { id: 'notes', header: 'Notes', field: 'notes', hideable: true },
];

@Component({
  imports: [WjGrid, WjGridCard, WjGridFullWidthRow, WjGridPaginator],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Patients"
      reorderColumns
      [cardBelow]="cards() ? 100 : undefined"
      [cellMenu]="hasCellMenu()"
      [columns]="columns()"
      [error]="error()"
      [growWithRows]="growWithRows()"
      [isFullWidthRow]="isFullWidth()"
      [lazyChildren]="lazy()"
      [moveRows]="moveRows()"
      [parentId]="isTree() ? parentOf : undefined"
      [pinnedBottomRows]="bottom()"
      [pinnedTopRows]="top()"
      [rowGroupsOpenByDefault]="areGroupsOpen()"
      [rowId]="hasRowId() ? rowId : undefined"
      [rows]="rows()"
      [style.height.rem]="growWithRows() ? null : height()"
      [style.width.rem]="width()"
      [(filters)]="filters"
      [(groupBy)]="groupBy"
      [(openRowGroups)]="openRowGroups"
      [(openRows)]="openRows"
      [(sort)]="sort"
      [(visibility)]="visibility"
      (stateChange)="states.push($event)"
    >
      @if (hasCardTemplate()) {
        <ng-template let-patient [wjGridCard]="rows()">
          <strong>{{ patient.name }}</strong>
        </ng-template>
      }
      <ng-template let-patient [wjGridFullWidthRow]="rows()">{{ patient.name }}</ng-template>
    </wj-grid>
    @if (paginator(); as mode) {
      <wj-grid-paginator
        [for]="grid"
        [mode]="mode"
        [pageSizeOptions]="[4]"
        [(pageIndex)]="pageIndex"
        [(pageSize)]="pageSize"
      />
    }
  `,
})
export class FindHost {
  readonly grid = viewChild.required<WjGrid<Patient>>('grid');
  readonly rows = signal<readonly Patient[]>(patients(6));
  readonly top = signal<readonly Patient[]>([]);
  readonly bottom = signal<readonly Patient[]>([]);
  readonly columns = signal(COLUMNS);
  readonly hasRowId = signal(true);
  readonly rowId = (row: Patient): number => row.id;
  readonly parentOf = (row: Patient): number | null | undefined => row.parentId;
  readonly isTree = signal(false);
  readonly loads: Patient[] = [];
  readonly isLazy = signal(false);
  readonly lazy = computed<WjGridLazyChildren<Patient> | undefined>(() =>
    this.isLazy()
      ? {
          hasMore: (row) => row.hasMore === true,
          load: (row) => {
            this.loads.push(row);
            return new Promise<void>(() => undefined);
          },
        }
      : undefined,
  );
  readonly isFullWidth = signal<((row: Patient) => boolean) | undefined>(undefined);
  readonly cards = signal(false);
  readonly hasCardTemplate = signal(false);
  readonly hasCellMenu = signal(false);
  readonly moveRows = signal(false);
  readonly error = signal(false);
  readonly growWithRows = signal(false);
  readonly height = signal(20);
  readonly width = signal(40);
  readonly areGroupsOpen = signal(false);
  readonly filters = signal<WjGridFilters>({});
  readonly groupBy = signal<readonly string[]>([]);
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly paginator = signal<WjGridPaginatorMode | null>(null);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(4);
  readonly states: WjGridState[] = [];
}

/** Shows the host, with the inputs that `configure` sets. */
export async function showPatients(
  configure: (host: FindHost) => void = () => undefined,
): Promise<{ readonly host: FindHost; readonly find: FindPort }> {
  const fixture = TestBed.createComponent(FindHost);
  useGrid(fixture);
  const host = fixture.componentInstance;
  configure(host);
  await settle();
  return { host, find: gridPortsOf(host.grid())!.find };
}
