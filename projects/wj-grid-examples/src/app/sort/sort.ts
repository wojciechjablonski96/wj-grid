import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-sort',
  imports: [WjGrid],
  templateUrl: './sort.html',
})
export class Sort {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 10 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 8.5 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', sortable: true, minWidth: 8.5 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true, minWidth: 8.5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** By role, then the newest first. The grid writes here what the user chooses. */
  protected readonly sort = signal<readonly WjGridSortKey[]>([
    { columnId: 'role', direction: 'asc' },
    { columnId: 'hired', direction: 'desc' },
  ]);
}
