import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridFilters } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-filter',
  imports: [WjGrid],
  templateUrl: './filter.html',
  styleUrl: './filter.scss',
})
export class Filter {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, minWidth: 10 },
    { id: 'role', header: 'Role', field: 'role', filterable: true, minWidth: 8.5 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', filterable: true, minWidth: 8.5 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      filterable: true,
      minWidth: 8.5,
    },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** By column. The grid writes here what the user filters by. */
  protected readonly filters = signal<WjGridFilters>({
    hours: { conditions: [{ operator: 'atLeast', value: 36 }] },
  });

  protected showEveryone(): void {
    this.filters.set({});
  }
}
