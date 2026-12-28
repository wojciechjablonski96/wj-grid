import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-grid-api',
  imports: [WjGrid],
  templateUrl: './grid-api.html',
})
export class GridApi {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 10 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      filterable: true,
      minWidth: 8.5,
    },
    { id: 'role', header: 'Role', field: 'role', groupable: true, minWidth: 8.5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly groupBy = signal<readonly string[]>(['role']);
  /** The grid gives it once, after it is first drawn. */
  protected readonly api = signal<WjGridApi<Person> | null>(null);
}
