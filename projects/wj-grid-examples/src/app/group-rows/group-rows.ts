import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-group-rows',
  imports: [WjGrid],
  templateUrl: './group-rows.html',
})
export class GroupRows {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 10 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum', minWidth: 6 },
    // The day the first of them came.
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', aggregate: 'min', minWidth: 8 },
    { id: 'role', header: 'Role', field: 'role', groupable: true, minWidth: 8.5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The ids of the columns, the outermost first. The grid writes here what the user groups by. */
  protected readonly groupBy = signal<readonly string[]>(['role']);
}
