import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridSortControl,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-sort-control',
  imports: [WjGrid, WjGridSortControl],
  templateUrl: './sort-control.html',
  styleUrl: './sort-control.scss',
})
export class SortControl {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', groupable: true, minWidth: 7 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', sortable: true, minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true, minWidth: 6 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The control and the headers both write here. */
  protected readonly sort = signal<readonly WjGridSortKey[]>([]);
}
