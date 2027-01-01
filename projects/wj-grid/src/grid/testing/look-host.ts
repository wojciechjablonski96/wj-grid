import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridColumnGroup,
  WjGridCombinedFilterBar,
  type WjGridFilters,
  WjGridNotes,
  WjGridSidePanel,
  type WjGridSortKey,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { cell, press, settle, useGrid } from './grid-dom';
import { type Person, people } from './people';

/*
 * A page with all that the default look colours (#854): a grid with a sorted column, a filter, a
 * selected row and marked cells, its filter bar and side panel, and a grid that waits for a server.
 */

@Component({
  imports: [WjGrid, WjGridCombinedFilterBar, WjGridNotes, WjGridSidePanel],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <div id="outside">Outside</div>
    <wj-grid-combined-filter [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      cellSelection
      reorderColumns
      rowSelection="multiple"
      style="height: 20rem; width: 40rem"
      [cellClass]="cellClass"
      [columnGroups]="columnGroups()"
      [columns]="hasColumnGroup() ? columnsInGroup : columns"
      [groupBy]="isGrouped() ? ['city'] : []"
      [rowId]="rowId"
      [rows]="rows"
      [selectedKeys]="[SELECTED]"
      [filters]="filters"
      [sort]="sort"
      (apiReady)="api = $event"
    />
    <wj-grid-notes [for]="grid" [notes]="notes" />
    <wj-grid-side-panel [for]="grid" />
    <wj-grid
      ariaLabel="Slow"
      class="slow"
      style="height: 10rem; width: 40rem"
      [columns]="columns"
      [remote]="slow"
      [rowId]="rowId"
      [rows]="slow.rows"
    />
  `,
})
export class LookHost {
  api!: WjGridApi<Person>;
  readonly isGrouped = signal(false);
  /** Whether the age and the city are in a group, which is closed: the city is not shown. */
  readonly hasColumnGroup = signal(false);
  protected readonly SELECTED = 2;
  protected readonly notes = [0, 2].map((rowKey) => ({ rowKey, columnId: 'city', text: 'Check' }));
  protected readonly rows = people(5);
  protected readonly rowId = (row: Person): number => row.id;
  protected readonly cellClass = (): string => 'app-cell';
  protected readonly filters: WjGridFilters = {
    age: { conditions: [{ operator: 'lessThan', value: 100 }] },
  };
  protected readonly sort: readonly WjGridSortKey[] = [{ columnId: 'name', direction: 'asc' }];
  protected readonly columnGroups = computed((): readonly WjGridColumnGroup[] =>
    this.hasColumnGroup() ? [{ id: 'person', header: 'Person' }] : [],
  );
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      sortable: true,
      resizable: true,
      headerCellClass: 'app-header',
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, filterable: true },
    { id: 'city', header: 'City', field: 'city', groupable: true, hideable: true },
    { id: 'number', header: 'Row number', rowNumber: true },
  ];
  protected readonly columnsInGroup = this.columns.map((column): WjGridColumn<Person> => {
    switch (column.id) {
      case 'age':
        return { ...column, columnGroup: 'person' };
      case 'city':
        return { ...column, columnGroup: 'person', showWhen: 'open' };
      default:
        return column;
    }
  });

  /** Asks and never gets an answer. */
  protected readonly slow = wjGridRemoteRows<Person>({
    pageSize: 5,
    load: () => new Promise(() => undefined),
  });
}

/** The row of `LookHost` that is selected, as `aria-rowindex`. */
export const SELECTED_ROW = 4;

export interface Look {
  /** What is around the grids: the colours of an app are set on it. */
  readonly page: HTMLElement;
  readonly host: LookHost;
}

/** Shows the page in `scheme`, with `theme` as the only properties the app sets. */
export async function showLook(
  scheme: string,
  theme: Readonly<Record<string, string>> = {},
): Promise<Look> {
  const fixture = TestBed.createComponent(LookHost);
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

/** Marks the cells of two columns in three rows, the selected one in the middle. */
export async function markCells(): Promise<void> {
  await userEvent.click(cell(SELECTED_ROW - 1, 1));
  await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowRight}{/Shift}');
}
