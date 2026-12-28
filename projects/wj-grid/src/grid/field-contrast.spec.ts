import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  WjGridPaginator,
  WjGridQuickFilter,
  WjGridSortControl,
} from '@wojciechjablonski/grid-angular';
import { contrast } from './testing/contrast';
import { settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridQuickFilter, WjGridSortControl],
  template: `
    <wj-grid-quick-filter [for]="grid" />
    <wj-grid-sort-control [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      style="height: 20rem; width: 40rem"
      showFilterRow
      [columns]="columns"
      [rows]="rows"
    />
    <wj-grid-paginator [for]="grid" [pageSize]="2" />
  `,
})
class Host {
  readonly rows = people(3);
  readonly columns: WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, filterable: true },
  ];
}

describe('WjGrid, the edge of a field (#723)', () => {
  it.each(['light', 'dark'])('has enough contrast with what is in it, %s', async (scheme) => {
    const fixture = TestBed.createComponent(Host);
    const page = fixture.nativeElement as HTMLElement;
    page.style.colorScheme = scheme;
    useGrid(fixture);
    await settle();
    for (const field of [
      'wj-grid-quick-filter input',
      'wj-grid-sort-control select',
      'wj-grid-paginator select',
      '.filter-row input',
    ]) {
      const { borderTopColor, backgroundColor } = getComputedStyle(page.querySelector(field)!);
      expect(contrast(borderTopColor, backgroundColor), field).toBeGreaterThanOrEqual(3);
    }
  });
});
