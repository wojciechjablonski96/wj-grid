import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridCombinedFilter,
  WjGridCombinedFilterBar,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-combined-filter',
  imports: [WjGrid, WjGridCombinedFilterBar],
  templateUrl: './combined-filter.html',
})
export class CombinedFilter {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', filterable: true, minWidth: 8 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', filterable: true, minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', filterable: true, minWidth: 7 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** Who leads, or was hired since 2020 for 36 hours or less. */
  protected readonly filter = signal<WjGridCombinedFilter | null>({
    join: 'or',
    items: [
      { columnId: 'role', operator: 'equals', value: 'Lead' },
      {
        join: 'and',
        items: [
          { columnId: 'hired', operator: 'atLeast', value: '2020-01-01' },
          { columnId: 'hours', operator: 'atMost', value: 36 },
        ],
      },
    ],
  });
}
