import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-select-rows',
  imports: [WjGrid],
  templateUrl: './select-rows.html',
  styleUrl: './select-rows.scss',
})
export class SelectRows {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'pick', header: 'Select', rowSelector: true },
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 8 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 7 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The ids of the selected rows. The grid writes here what the user selects. */
  protected readonly selected = signal<readonly unknown[]>([2, 3]);
}
