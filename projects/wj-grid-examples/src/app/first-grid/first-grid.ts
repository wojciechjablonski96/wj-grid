import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-first-grid',
  imports: [WjGrid],
  templateUrl: './first-grid.html',
})
export class FirstGrid {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 10 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 8.5 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 8.5 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 8.5 },
  ];
  protected readonly personId = (person: Person): number => person.id;
}
