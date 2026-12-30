import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  WjGridCombinedFilterBar,
  type WjGridDensity,
  type WjGridFilters,
  WjGridFind,
  WjGridPaginator,
  WjGridQuickFilter,
  WjGridSidePanel,
  WjGridSortControl,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { gridElement, press, settle, useGrid } from './grid-dom';
import { type Person, people } from './people';
import { finishTransitions } from './transitions';

/* A page with every field, checkbox and radio button of the library (#859): a grid with its filter
   row, selection and editors, and all that stands beside it. */

@Component({
  imports: [
    WjGrid,
    WjGridCombinedFilterBar,
    WjGridFind,
    WjGridPaginator,
    WjGridQuickFilter,
    WjGridSidePanel,
    WjGridSortControl,
  ],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <div id="outside">Outside</div>
    <wj-grid-quick-filter [for]="grid" />
    <wj-grid-find [for]="grid" />
    <wj-grid-sort-control [for]="grid" />
    <wj-grid-combined-filter [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      rowSelection="multiple"
      showFilterRow
      striped
      [cardBelow]="cardBelow()"
      [columns]="columns"
      [density]="density()"
      [rowId]="rowId"
      [rows]="rows"
      [selectedKeys]="[SELECTED]"
      [style.height.rem]="24"
      [style.width.rem]="60"
      [(filters)]="filters"
      (apiReady)="api = $event"
    />
    <wj-grid-paginator [for]="grid" [pageSize]="10" />
    <wj-grid-side-panel [for]="grid" />
  `,
})
export class FieldsHost {
  api!: WjGridApi<Person>;
  readonly density = signal<WjGridDensity>('comfortable');
  readonly filters = signal<WjGridFilters>({});
  /** Over the width of the grid, it shows cards, and the sort control. */
  readonly cardBelow = signal(1);
  protected readonly SELECTED = 2;
  protected readonly rows = people(12);
  protected readonly rowId = (row: Person): number => row.id;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'select', header: 'Selected', rowSelector: true },
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      editable: true,
      filterable: true,
      sortable: true,
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true },
    {
      id: 'adult',
      header: 'Adult',
      value: (row) => row.age >= 18,
      type: 'boolean',
      editable: true,
      filterable: true,
    },
    {
      id: 'since',
      header: 'Since',
      value: (row) => `${2000 + row.age}-06-15`,
      type: 'date',
      filterable: true,
    },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      editable: true,
      editor: {
        options: [
          { value: 'C0', label: 'C0' },
          { value: 'C1', label: 'C1' },
        ],
      },
      hideable: true,
    },
  ];
}

/** Shows the page in `scheme`, with `theme` as the only properties the app sets. */
export async function showFields(
  scheme = 'light',
  theme: Readonly<Record<string, string>> = {},
): Promise<{ page: HTMLElement; host: FieldsHost }> {
  const fixture = TestBed.createComponent(FieldsHost);
  const page = fixture.nativeElement as HTMLElement;
  page.style.colorScheme = scheme;
  page.style.background = 'light-dark(#fff, #1a1b21)';
  for (const [name, value] of Object.entries(theme)) {
    page.style.setProperty(`--wj-grid-${name}`, value);
  }
  useGrid(fixture);
  await settle();
  // Wherever the test before left the mouse.
  await userEvent.hover(page.querySelector('#outside')!);
  return { page, host: fixture.componentInstance };
}

/** The first element of the page that matches; it must be there. */
export function part<E extends HTMLElement = HTMLElement>(selector: string): E {
  const found = document.querySelector<E>(selector);
  if (!found) {
    throw new Error(`Nothing matches "${selector}"`);
  }
  return found;
}

/** The field of a column in the filter row. */
export function filterField(columnId: string): HTMLInputElement {
  return part(`[data-wj-grid-filter="${columnId}"] .control`);
}

/** The style of an element or of a part of it, as it stays. */
export function styleOf(element: Element, pseudo?: string): CSSStyleDeclaration {
  finishTransitions();
  return getComputedStyle(element, pseudo);
}

/** Opens the dialog of the filter of a column, by condition (0) or by value (1). */
export async function openFilter(host: FieldsHost, columnId: string, kind: 0 | 1): Promise<void> {
  host.api.openColumnFilter(columnId);
  await settle();
  gridElement().querySelectorAll<HTMLElement>('wj-grid-filter-dialog .radio')[kind].click();
  await settle();
}

/** Opens the dialog of the filter across columns, with one condition on it. */
export async function openCombinedFilter(): Promise<void> {
  await userEvent.click(part('wj-grid-combined-filter .action'));
  await settle();
}

/** Opens the editor of a cell of the first row. */
export async function edit(column: number): Promise<void> {
  part(`.sizer .row [data-col="${column}"]`).focus();
  await press('{F2}');
  await settle();
}
