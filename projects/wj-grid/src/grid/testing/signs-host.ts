import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  WjGridRowDetail,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { settle, useGrid } from './grid-dom';

/* A grid with all the signs of its controls (#856): sorted and filtered headers, a group of columns
   that opens, rows with a handle, and rows in groups, in a tree or with a detail. */

export interface Part {
  readonly id: number;
  readonly name: string;
  readonly kind: string;
  readonly size: number;
  readonly madeOf: number | null;
}

const PARTS: readonly Part[] = [
  { id: 1, name: 'Wheel', kind: 'Round', size: 3, madeOf: null },
  { id: 2, name: 'Tyre', kind: 'Round', size: 2, madeOf: 1 },
  { id: 3, name: 'Frame', kind: 'Long', size: 9, madeOf: null },
];

@Component({
  imports: [WjGrid, WjGridRowDetail],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <div [dir]="dir()">
      <wj-grid
        ariaLabel="Parts"
        [columnGroups]="groups"
        [columns]="columns"
        [filters]="filters()"
        [groupBy]="show() === 'groups' ? ['kind'] : []"
        [moveRows]="moveRows()"
        [parentId]="show() === 'tree' ? madeOf : undefined"
        [rowId]="rowId"
        [rows]="rows"
        [sort]="sort()"
        [style.height.rem]="height()"
        [style.width.rem]="50"
        [(openColumnGroups)]="openColumnGroups"
        [(openRowDetails)]="openRows"
        [(openRowGroups)]="openRows"
        [(openRows)]="openRows"
        [(widths)]="widths"
      >
        @if (show() === 'details') {
          <ng-template let-part [wjGridRowDetail]="rows">{{ part.name }}</ng-template>
        }
      </wj-grid>
    </div>
  `,
})
export class SignsHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly show = signal<'groups' | 'tree' | 'details'>('groups');
  readonly moveRows = signal(true);
  readonly height = signal(24);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly openColumnGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  protected readonly rows = PARTS;
  protected readonly rowId = (row: Part): number => row.id;
  protected readonly madeOf = (row: Part): number | null => row.madeOf;
  protected readonly groups: readonly WjGridColumnGroup[] = [{ id: 'size', header: 'Size' }];
  protected readonly columns: readonly WjGridColumn<Part>[] = [
    { id: 'handle', header: 'Move', rowHandle: true },
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      sortable: true,
      filterable: true,
      resizable: true,
    },
    { id: 'kind', header: 'Kind', field: 'kind', sortable: true, groupable: true },
    { id: 'size', header: 'Total', field: 'size', columnGroup: 'size', resizable: true },
    { id: 'more', header: 'More', field: 'size', columnGroup: 'size', showWhen: 'open' },
  ];
}

export async function showSigns(
  configure: (host: SignsHost) => void = () => undefined,
): Promise<SignsHost> {
  const fixture = TestBed.createComponent(SignsHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
  return fixture.componentInstance;
}
