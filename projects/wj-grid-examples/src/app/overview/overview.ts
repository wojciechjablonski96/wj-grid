import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

/** What every column of data can do. */
const EVERY = { sortable: true, filterable: true, minWidth: 8.5 };

@Component({
  selector: 'example-overview',
  imports: [WjGrid],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'pick', header: 'Select', rowSelector: true, width: 3.5 },
    { ...EVERY, id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 12 },
    { ...EVERY, id: 'role', header: 'Role', field: 'role', groupable: true },
    { ...EVERY, id: 'hired', header: 'Hired', field: 'hired', type: 'date' },
    { ...EVERY, id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum' },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly groupBy = signal<readonly string[]>(['role']);
  protected readonly selected = signal<readonly unknown[]>([]);
}
